import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  exportCleanBibtex,
  exportJsonReport,
  exportMarkdownReport,
  exportMeetingBrief,
} from '../src/core/exporter.ts';
import {
  ALLOWED_OPEN_METADATA_HOSTS,
  assertAllowedOpenMetadataUrl,
  parseCrossrefWork,
  parseOpenAlexWork,
} from '../src/core/liveApi.ts';
import {
  extractDoi,
  extractPrimarySurname,
  parseBibtexEntries,
  parseCitations,
} from '../src/core/parser.ts';
import {
  applyOfficialFix,
  computeAuditSummary,
  computeTitleSimilarity,
  verifyCitationOffline,
  verifyCitations,
} from '../src/core/verifier.ts';
import { PRESET_CASES } from '../src/data/presets.ts';

describe('PaperCiteCheck Multi-Format Dirty Citation Parser', () => {
  it('parses BibTeX entries with nested braces and LaTeX escapes', () => {
    const bib = `
      @article{flory1942,
        author = {P. J. Flory},
        title = {{Thermodynamics} of High Polymer Solutions},
        journal = {The Journal of Chemical Physics},
        year = {1942},
        volume = {10},
        pages = {51--61},
        doi = {10.1063/1.1723621}
      }
    `;
    const entries = parseBibtexEntries(bib);
    expect(entries).toHaveLength(1);
    expect(entries[0].format).toBe('BibTeX');
    expect(entries[0].citeKey).toBe('flory1942');
    expect(entries[0].title).toBe('Thermodynamics of High Polymer Solutions');
    expect(entries[0].year).toBe(1942);
    expect(entries[0].doi).toBe('10.1063/1.1723621');
    expect(entries[0].authors).toEqual(['P. J. Flory']);
  });

  it('parses GB/T 7714 Chinese & English uppercase-surname citations', () => {
    const raw = `
      [1] DE GENNES P G. Reptation of a Polymer Chain in the Presence of Fixed Obstacles[J]. The Journal of Chemical Physics, 1971, 55(2): 572-579. DOI: 10.1063/1.1675789.
      [2] 张三, 李四, 等. 高分子纳米复合材料界面力学研究[J]. 高分子学报, 2023, 54(2): 110-120.
    `;
    const entries = parseCitations(raw);
    expect(entries).toHaveLength(2);
    expect(entries[0].format).toBe('GB/T 7714');
    expect(entries[0].year).toBe(1971);
    expect(entries[0].doi).toBe('10.1063/1.1675789');
    expect(extractPrimarySurname(entries[0].authors[0])).toBe('degennes');
    expect(entries[1].format).toBe('GB/T 7714');
    expect(entries[1].authors).toEqual(['张三', '李四']);
    expect(entries[1].year).toBe(2023);
  });

  it('parses IEEE quoted-title citations accurately', () => {
    const raw = `[3] W. A. Smith and R. B. Randall, "Rolling element bearing diagnostics using the Case Western Reserve University data: A benchmark study," Mechanical Systems and Signal Processing, vol. 64-65, pp. 100-131, 2015. doi: 10.1016/j.ymssp.2015.04.021.`;
    const entries = parseCitations(raw);
    expect(entries).toHaveLength(1);
    expect(entries[0].format).toBe('IEEE');
    expect(entries[0].year).toBe(2015);
    expect(entries[0].authors).toEqual(['W. A. Smith', 'R. B. Randall']);
    expect(entries[0].doi).toBe('10.1016/j.ymssp.2015.04.021');
  });

  it('parses APA and Markdown bullet reference lists while skipping headings', () => {
    const raw = `
      ## References
      - Vaswani, A., Shazeer, N., & Polosukhin, I. (2017). Attention Is All You Need. Advances in Neural Information Processing Systems, 30. https://doi.org/10.48550/arXiv.1706.03762
    `;
    const entries = parseCitations(raw);
    expect(entries).toHaveLength(1);
    expect(entries[0].format).toBe('APA');
    expect(entries[0].year).toBe(2017);
    expect(entries[0].title).toBe('Attention Is All You Need');
    expect(entries[0].doi).toBe('10.48550/arXiv.1706.03762');
  });

  it('normalizes DOIs from https://doi.org, dx.doi.org, and dirty trailing punctuation', () => {
    expect(extractDoi('https://doi.org/10.1038/nmat1849.')).toBe('10.1038/nmat1849');
    expect(extractDoi('http://dx.doi.org/10.1126/science.1102896,')).toBe('10.1126/science.1102896');
    expect(extractDoi('DOI: 10.1016/j.ymssp.2010.07.017;')).toBe('10.1016/j.ymssp.2010.07.017');
    expect(extractDoi('no doi present here')).toBeNull();
  });
});

describe('PaperCiteCheck Deterministic Verification & Traffic-Light Engine', () => {
  it('marks authentic verified papers as VERIFIED with high confidence', () => {
    const [cit] = parseCitations(
      `[1] A. K. Geim and K. S. Novoselov, "The rise of graphene," Nature Materials, vol. 6, pp. 183-191, 2007. doi: 10.1038/nmat1849.`,
    );
    const res = verifyCitationOffline(cit);
    expect(res.status).toBe('VERIFIED');
    expect(res.matchedRecord?.doi).toBe('10.1038/nmat1849');
    expect(res.issues).toHaveLength(0);
    expect(res.confidence).toBeGreaterThanOrEqual(90);
  });

  it('flags publicly retracted papers (Dias Nature 2023 & Schön Science 2000) as RETRACTED', () => {
    const raw = `
      [1] DASENBROCK-GAMMON N, SNIDER E, DIAS R P. Evidence of near-ambient superconductivity in a N-doped lutetium hydride[J]. Nature, 2023, 615: 244-250. DOI: 10.1038/s41586-023-05742-0.
      [2] J. H. Schön, S. Berg, C. Kloc, and B. Batlogg, "Ambipolar Pentacene Field-Effect Transistors and Inverters," Science, vol. 287, pp. 1022-1023, 2000. doi: 10.1126/science.287.5455.1022.
    `;
    const results = parseCitations(raw).map(verifyCitationOffline);
    expect(results[0].status).toBe('RETRACTED');
    expect(results[0].matchedRecord?.retractionNoticeDoi).toBe('10.1038/s41586-023-06774-2');
    expect(results[0].excludedFromExport).toBe(true);
    expect(results[1].status).toBe('RETRACTED');
    expect(results[1].matchedRecord?.retractionNoticeDoi).toBe('10.1126/science.298.5595.961b');
  });

  it('detects year and author mismatches accurately as MISMATCH', () => {
    const [cit] = parseCitations(
      `[1] L. Chen and Y. Zhao, "Generalized Gradient Approximation Made Simple," Physical Review Letters, vol. 77, 2004. doi: 10.1103/PhysRevLett.77.3865.`,
    );
    const res = verifyCitationOffline(cit);
    expect(res.status).toBe('MISMATCH');
    expect(res.issues.some((i) => i.field === 'year')).toBe(true);
    expect(res.issues.some((i) => i.field === 'authors')).toBe(true);
    expect(res.signals.yearDelta).toBe(8);
  });

  it('detects DOI-Title hijack (real DOI grafted onto unrelated title) as MISMATCH', () => {
    const [cit] = parseCitations(
      `[1] P. J. Flory, "Completely Unrelated Deep Reinforcement Learning for Autonomous Drones," J. Chem. Phys., 1942. doi: 10.1063/1.1723621.`,
    );
    const res = verifyCitationOffline(cit);
    expect(res.status).toBe('MISMATCH');
    expect(res.signals.doiStatus).toBe('doi_title_mismatch');
    expect(res.issues.some((i) => i.field === 'doi')).toBe(true);
  });

  it('detects AI-fabricated citations with synthetic DOIs and chimera titles as HALLUCINATED', () => {
    const [cit] = parseCitations(
      `[1] ZHANG W, LIU H. Quantum-Informed Hyper-Entangled Self-Evolving MXene Polymer Nanocomposites[J]. Macromolecules, 2024. DOI: 10.1021/acs.macromol.2024.99412.`,
    );
    const res = verifyCitationOffline(cit);
    expect(res.status).toBe('HALLUCINATED');
    expect(res.matchedRecord).toBeNull();
    expect(res.signals.doiStatus).toBe('suspicious_placeholder');
    expect(res.signals.hallucinationFlags.length).toBeGreaterThanOrEqual(2);
    expect(res.excludedFromExport).toBe(true);
  });

  it('repairs MISMATCH citations into VERIFIED via applyOfficialFix', () => {
    const [cit] = parseCitations(
      `@article{bad2019, author={H. Wang and M. Chen}, title={Rolling element bearing diagnostics using the Case Western Reserve University data: A benchmark study}, year={2019}, doi={10.1016/j.ymssp.2015.04.021}}`,
    );
    const mismatch = verifyCitationOffline(cit);
    expect(mismatch.status).toBe('MISMATCH');

    const fixed = applyOfficialFix(mismatch);
    expect(fixed.status).toBe('VERIFIED');
    expect(fixed.citation.year).toBe(2015);
    expect(fixed.citation.authors[0]).toContain('Smith');
    expect(fixed.issues).toHaveLength(0);
    expect(fixed.repairedFromMismatch).toBe(true);
  });

  it('computes high title similarity for minor punctuation differences and low for unrelated titles', () => {
    expect(
      computeTitleSimilarity(
        'Rolling element bearing diagnostics---A tutorial',
        'Rolling element bearing diagnostics—A tutorial',
      ),
    ).toBeGreaterThan(0.9);
    expect(
      computeTitleSimilarity(
        'Attention Is All You Need',
        'Thermodynamics of High Polymer Solutions',
      ),
    ).toBeLessThan(0.2);
  });

  it('verifies all 3 built-in university presets with expected risk profiles', async () => {
    const thesis = await verifyCitations(parseCitations(PRESET_CASES[0].content), { mode: 'offline' });
    const thesisSum = computeAuditSummary(thesis);
    expect(thesisSum.verified).toBe(5);
    expect(thesisSum.retracted).toBe(1);
    expect(thesisSum.hallucinated).toBe(2);
    expect(thesisSum.mismatch).toBe(1);
    expect(thesisSum.riskLevel).toBe('danger');

    const bearing = await verifyCitations(parseCitations(PRESET_CASES[1].content), { mode: 'offline' });
    const bearingSum = computeAuditSummary(bearing);
    expect(bearingSum.verified).toBe(5);
    expect(bearingSum.mismatch).toBe(1);
    expect(bearingSum.hallucinated).toBe(1);
    expect(bearingSum.retracted).toBe(0);

    const clean = await verifyCitations(parseCitations(PRESET_CASES[2].content), { mode: 'offline' });
    const cleanSum = computeAuditSummary(clean);
    expect(cleanSum.total).toBe(8);
    expect(cleanSum.verified).toBe(8);
    expect(cleanSum.retracted).toBe(0);
    expect(cleanSum.hallucinated).toBe(0);
    expect(cleanSum.mismatch).toBe(0);
    expect(cleanSum.healthScore).toBe(100);
    expect(cleanSum.riskLevel).toBe('safe');
  });
});

describe('PaperCiteCheck Clean Exporters & Reports', () => {
  it('strips retracted and hallucinated entries from clean BibTeX and repairs mismatches', () => {
    const results = parseCitations(PRESET_CASES[0].content).map(verifyCitationOffline);
    const cleanBib = exportCleanBibtex(results, { autoRepairMismatch: true });

    // Retracted and hallucinated DOIs must NEVER appear in clean BibTeX
    expect(cleanBib).not.toContain('10.1038/s41586-023-05742-0');
    expect(cleanBib).not.toContain('10.1021/acs.macromol.2024.99412');
    expect(cleanBib).not.toContain('10.1038/s41563-025-88412-x');

    // Verified & repaired official entries must appear cleanly
    expect(cleanBib).toContain('10.1063/1.1723621');
    expect(cleanBib).toContain('10.1103/PhysRevLett.77.3865');
    expect(cleanBib).toContain('J. P. Perdew');
    expect(cleanBib).toContain('year = {1996}');
  });

  it('generates Markdown self-audit report, meeting brief, and machine-readable JSON', () => {
    const results = parseCitations(PRESET_CASES[0].content).map(verifyCitationOffline);
    const summary = computeAuditSummary(results);

    const md = exportMarkdownReport(results, summary, '毕业论文体检');
    expect(md).toContain('PaperCiteCheck');
    expect(md).toContain('https://doi.org/10.1038/s41586-023-06774-2');
    expect(md).toContain('已撤稿');

    const brief = exportMeetingBrief(results, summary, '材料课题组会');
    expect(brief).toContain('核心学术演进脉络');
    expect(brief).toContain('已提前排雷隔离的风险文献');

    const json = JSON.parse(exportJsonReport(results, summary));
    expect(json.summary.total).toBe(9);
    expect(json.compliance).toContain('Crossref');
  });
});

describe('100% Open Metadata Compliance & Live API Parsers', () => {
  it('strictly restricts online API requests to Crossref and OpenAlex HTTPS hosts', () => {
    expect(ALLOWED_OPEN_METADATA_HOSTS).toEqual(['api.crossref.org', 'api.openalex.org']);
    expect(() =>
      assertAllowedOpenMetadataUrl('https://api.crossref.org/works/10.1063/1.1723621'),
    ).not.toThrow();
    expect(() =>
      assertAllowedOpenMetadataUrl('https://api.openalex.org/works/https://doi.org/10.1063/1.1723621'),
    ).not.toThrow();
    expect(() =>
      assertAllowedOpenMetadataUrl('https://sci-hub.se/10.1063/1.1723621'),
    ).toThrow(/Compliance violation/);
    expect(() =>
      assertAllowedOpenMetadataUrl('http://api.crossref.org/works/10.1063/1.1723621'),
    ).toThrow(/Compliance violation/);
  });

  it('parses Crossref official retraction payloads accurately', () => {
    const parsed = parseCrossrefWork({
      DOI: '10.1038/s41586-023-05742-0',
      title: ['Evidence of near-ambient superconductivity in a N-doped lutetium hydride'],
      author: [{ given: 'Nathan', family: 'Dasenbrock-Gammon' }],
      'container-title': ['Nature'],
      issued: { 'date-parts': [[2023, 3, 8]] },
      'is-referenced-by-count': 300,
      'updated-by': [
        {
          type: 'retraction',
          label: 'Retraction',
          DOI: '10.1038/s41586-023-06774-2',
          updated: { 'date-parts': [[2023, 11, 7]] },
        },
      ],
    });
    expect(parsed).not.toBeNull();
    expect(parsed?.isRetracted).toBe(true);
    expect(parsed?.retractionNoticeDoi).toBe('10.1038/s41586-023-06774-2');
    expect(parsed?.retractionDate).toBe('2023-11-07');
  });

  it('parses OpenAlex native is_retracted payloads accurately', () => {
    const parsed = parseOpenAlexWork({
      id: 'https://openalex.org/W123456',
      doi: 'https://doi.org/10.1038/nature12968',
      display_name: 'Stimulus-triggered fate conversion of somatic cells into pluripotency',
      publication_year: 2014,
      cited_by_count: 520,
      is_retracted: true,
      authorships: [{ author: { display_name: 'Haruko Obokata' } }],
      primary_location: { source: { display_name: 'Nature' } },
    });
    expect(parsed).not.toBeNull();
    expect(parsed?.isRetracted).toBe(true);
    expect(parsed?.doi).toBe('10.1038/nature12968');
    expect(parsed?.year).toBe(2014);
  });

  it('verifies zero paywall-bypass or shadow-library strings exist in src/', () => {
    const srcRoot = path.resolve(process.cwd(), 'src');
    const forbidden = ['sci-hub', 'scihub', 'libgen', 'z-lib', 'annnas-archive', 'annas-archive'];
    const walk = (dir: string): string[] => {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      return entries.flatMap((e) =>
        e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)],
      );
    };
    const files = walk(srcRoot);
    expect(files.length).toBeGreaterThan(5);
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8').toLowerCase();
      for (const word of forbidden) {
        expect(content).not.toContain(word);
      }
    }
  });
});

describe('Local CLI End-to-End Verification (cli/cite-check.mjs)', () => {
  const cliPath = path.resolve(process.cwd(), 'cli/cite-check.mjs');

  it('exits with code 0 on clean compliant bibliography (--offline --json)', () => {
    const stdout = execFileSync(
      process.execPath,
      [cliPath, 'check', 'examples/clean-refs.bib', '--offline', '--json'],
      { encoding: 'utf8' },
    );
    const report = JSON.parse(stdout);
    expect(report.summary.verified).toBe(5);
    expect(report.summary.retracted).toBe(0);
    expect(report.summary.hallucinated).toBe(0);
    expect(report.summary.healthScore).toBe(100);
  });

  it('exits with code 2 when retracted or AI-hallucinated citations are detected', () => {
    let exitCode = 0;
    let output = '';
    try {
      execFileSync(
        process.execPath,
        [cliPath, 'check', 'examples/thesis-draft-risky.txt', '--offline', '--json'],
        { encoding: 'utf8' },
      );
    } catch (err: unknown) {
      const e = err as { status?: number; stdout?: string };
      exitCode = e.status ?? -1;
      output = e.stdout ?? '';
    }
    expect(exitCode).toBe(2);
    const report = JSON.parse(output);
    expect(report.summary.retracted).toBe(1);
    expect(report.summary.hallucinated).toBe(2);
  });
});
