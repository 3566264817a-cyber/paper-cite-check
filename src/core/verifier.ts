import {
  BENCHMARK_BY_DOI,
  BENCHMARK_PAPERS,
  normalizeDoiKey,
} from './benchmarkDb.ts';
import { lookupDoiOnline, searchTitleOnline } from './liveApi.ts';
import { extractPrimarySurname } from './parser.ts';
import type {
  AuditSummary,
  CitationIssue,
  ForensicSignals,
  OpenPaperRecord,
  ParsedCitation,
  VerificationResult,
  VerificationStatus,
  VerifyOptions,
} from './types.ts';

const VALID_DOI_SYNTAX = /^10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+$/;

const SUSPICIOUS_DOI_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  {
    pattern: /(9999|8888|7777|00001|12345|54321|99412|88412|119999)/,
    reason: 'DOI 尾号含高度疑似 AI 顺手编造的规律/占位数字序列',
  },
  {
    pattern: /^10\.(9999|0000|1234)\//,
    reason: 'DOI 出版商前缀（Registrant Prefix）不属于合法注册机构',
  },
];

const LLM_CHIMERA_BUZZWORDS = [
  'quantum-informed',
  'hyper-entangled',
  'zero-shot',
  'meta-cognitive',
  'self-evolving',
  'ultra-high-entropy',
  'neuromorphic',
  'omni-modal',
  'autonomous foundation',
];

function stripDiacritics(input: string): string {
  return input.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export function normalizeTitle(title: string): string {
  return stripDiacritics(title)
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9\u4e00-\u9fa5\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getBigrams(str: string): Set<string> {
  const s = str.replace(/\s+/g, '');
  const set = new Set<string>();
  if (s.length < 2) {
    if (s) set.add(s);
    return set;
  }
  for (let i = 0; i < s.length - 1; i++) {
    set.add(s.slice(i, i + 2));
  }
  return set;
}

/**
 * Deterministic title similarity combining token Jaccard and character bigram Dice.
 */
export function computeTitleSimilarity(a: string, b: string): number {
  const na = normalizeTitle(a);
  const nb = normalizeTitle(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;

  const tokensA = new Set(na.split(' ').filter((w) => w.length > 1));
  const tokensB = new Set(nb.split(' ').filter((w) => w.length > 1));
  let tokenInter = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) tokenInter++;
  }
  const tokenUnion = new Set([...tokensA, ...tokensB]).size;
  const jaccard = tokenUnion > 0 ? tokenInter / tokenUnion : 0;

  const bigramsA = getBigrams(na);
  const bigramsB = getBigrams(nb);
  let biInter = 0;
  for (const bg of bigramsA) {
    if (bigramsB.has(bg)) biInter++;
  }
  const dice =
    bigramsA.size + bigramsB.size > 0
      ? (2 * biInter) / (bigramsA.size + bigramsB.size)
      : 0;

  return Number((0.55 * jaccard + 0.45 * dice).toFixed(3));
}

function normalizeSurname(author: string): string {
  return stripDiacritics(extractPrimarySurname(author))
    .toLowerCase()
    .replace(/[^a-z\u4e00-\u9fa5]/g, '');
}

/**
 * Compute normalized surname overlap ratio between cited authors and official authors.
 */
export function computeAuthorOverlap(
  citedAuthors: string[],
  officialAuthors: string[],
): { ratio: number; firstAuthorMatched: boolean } {
  if (citedAuthors.length === 0 || officialAuthors.length === 0) {
    return { ratio: 1, firstAuthorMatched: true };
  }
  const citedSurnames = citedAuthors.map(normalizeSurname).filter(Boolean);
  const officialSurnames = officialAuthors.map(normalizeSurname).filter(Boolean);
  if (citedSurnames.length === 0 || officialSurnames.length === 0) {
    return { ratio: 1, firstAuthorMatched: true };
  }

  const officialSet = new Set(officialSurnames);
  let matched = 0;
  for (const cs of citedSurnames) {
    if (
      officialSet.has(cs) ||
      officialSurnames.some((os) => os.endsWith(cs) || cs.endsWith(os))
    ) {
      matched++;
    }
  }

  const citedFirst = citedSurnames[0];
  const officialFirst = officialSurnames[0];
  const firstAuthorMatched =
    officialSet.has(citedFirst) ||
    citedFirst === officialFirst ||
    officialFirst.endsWith(citedFirst) ||
    citedFirst.endsWith(officialFirst);

  return {
    ratio: Number((matched / citedSurnames.length).toFixed(3)),
    firstAuthorMatched,
  };
}

function findBestTitleCandidate(
  title: string,
  pool: OpenPaperRecord[],
): { record: OpenPaperRecord | null; similarity: number } {
  let bestRecord: OpenPaperRecord | null = null;
  let bestSim = 0;

  for (const paper of pool) {
    const sim = computeTitleSimilarity(title, paper.title);
    if (sim > bestSim) {
      bestSim = sim;
      bestRecord = paper;
    }
  }

  return { record: bestRecord, similarity: bestSim };
}

function inspectDoiForensics(doi: string | null): {
  validSyntax: boolean;
  suspiciousReasons: string[];
} {
  if (!doi) return { validSyntax: false, suspiciousReasons: [] };
  const normalized = normalizeDoiKey(doi);
  const validSyntax = VALID_DOI_SYNTAX.test(normalized);
  const suspiciousReasons: string[] = [];
  if (!validSyntax) {
    suspiciousReasons.push('DOI 格式不符合国际注册规范（应为 10.xxxx/后缀）');
  }
  for (const rule of SUSPICIOUS_DOI_PATTERNS) {
    if (rule.pattern.test(normalized)) {
      suspiciousReasons.push(rule.reason);
    }
  }
  return { validSyntax, suspiciousReasons };
}

function detectHallucinationSignals(
  citation: ParsedCitation,
  bestSim: number,
  doiCheck: { validSyntax: boolean; suspiciousReasons: string[] },
): string[] {
  const flags: string[] = [];
  if (citation.doi && !doiCheck.validSyntax) {
    flags.push('DOI 语法异常：未通过 10.xxxx/yyyy 国际标准校验');
  }
  for (const reason of doiCheck.suspiciousReasons) {
    if (!flags.includes(reason)) flags.push(reason);
  }
  if (citation.doi) {
    flags.push('官方开放元数据检索查无此 DOI（疑似不存在或杜撰编号）');
  } else {
    flags.push('缺失 DOI 标识且标题在官方开放库中完全查无记录');
  }
  if (bestSim < 0.35) {
    flags.push(`与公开文献库最高标题相似度仅 ${Math.round(bestSim * 100)}%，高度疑似凭空编造`);
  }
  const lowerTitle = citation.title.toLowerCase();
  const matchedBuzz = LLM_CHIMERA_BUZZWORDS.filter((b) => lowerTitle.includes(b));
  if (matchedBuzz.length >= 2) {
    flags.push(`标题堆砌典型大模型热词拼盘（${matchedBuzz.slice(0, 3).join(' / ')}）`);
  }
  const currentYear = new Date().getFullYear();
  if (citation.year && citation.year > currentYear + 1) {
    flags.push(`标注年份（${citation.year}）超前于当前年份，属于典型时间线幻觉`);
  }
  return flags;
}

/**
 * Evaluate a single ParsedCitation against a resolved OpenPaperRecord (or null if unmatched).
 */
export function evaluateCitationAgainstRecord(
  citation: ParsedCitation,
  matchedRecord: OpenPaperRecord | null,
  matchedBy: 'doi' | 'title' | 'none',
  bestFallbackSim: number,
  sourceLabel: string,
): VerificationResult {
  const doiCheck = inspectDoiForensics(citation.doi);

  // Case 1: No record found -> HALLUCINATED
  if (!matchedRecord) {
    const flags = detectHallucinationSignals(citation, bestFallbackSim, doiCheck);
    const doiStatus: ForensicSignals['doiStatus'] = !citation.doi
      ? 'missing'
      : !doiCheck.validSyntax
        ? 'invalid_syntax'
        : doiCheck.suspiciousReasons.length > 0
          ? 'suspicious_placeholder'
          : 'not_found';

    const issues: CitationIssue[] = [
      {
        field: 'hallucination',
        severity: 'critical',
        label: '官方开放库查无此文（AI 高度疑似捏造）',
        citedValue: citation.doi ? `${citation.title} (DOI: ${citation.doi})` : citation.title,
        officialValue: 'Crossref / OpenAlex / 基准库均无匹配记录',
        plainAdvice:
          '这条文献大概率是 AI 写作助手“一本正经胡说八道”拼凑出来的假文献。切勿直接放进论文或毕设，请立刻删掉并用真实核验文献替换！',
      },
    ];

    if (citation.doi && doiCheck.suspiciousReasons.length > 0) {
      issues.push({
        field: 'doi',
        severity: 'critical',
        label: 'DOI 编码异常',
        citedValue: citation.doi,
        officialValue: '无合法注册记录',
        plainAdvice: doiCheck.suspiciousReasons[0],
      });
    }

    return {
      citation,
      status: 'HALLUCINATED',
      confidence: Math.min(99, Math.max(78, 86 + flags.length * 3)),
      matchedRecord: null,
      sourceLabel,
      issues,
      signals: {
        titleSimilarity: bestFallbackSim,
        authorOverlap: 0,
        yearDelta: null,
        doiStatus,
        hallucinationFlags: flags,
      },
      plainSummary:
        '🚨 高危拦截：官方库查无此 DOI 与标题，高度疑似 AI 捏造的假参考文献！',
      actionAdvice:
        '请立即删除该条假引文！若你想论证相关观点，可切换到「2D 学术脉络时间轴」挑选已核验的真实奠基文献；若该文为极新预印本，可切换顶部「联网 API 实测」二次复核。',
      excludedFromExport: true,
    };
  }

  // Case 2: Matched a real record — compute forensic field comparisons
  const titleSim = computeTitleSimilarity(citation.title, matchedRecord.title);
  const authorCheck = computeAuthorOverlap(citation.authors, matchedRecord.authors);
  const yearDelta =
    citation.year !== null && matchedRecord.year > 0
      ? citation.year - matchedRecord.year
      : null;

  const citedDoiNorm = normalizeDoiKey(citation.doi);
  const officialDoiNorm = normalizeDoiKey(matchedRecord.doi);

  let doiStatus: ForensicSignals['doiStatus'] = 'exact_match';
  if (!citation.doi) {
    doiStatus = 'missing';
  } else if (citedDoiNorm === officialDoiNorm) {
    doiStatus = titleSim < 0.45 ? 'doi_title_mismatch' : 'exact_match';
  } else {
    doiStatus = 'doi_title_mismatch';
  }

  const issues: CitationIssue[] = [];

  // Retraction check has top priority!
  if (matchedRecord.isRetracted) {
    issues.push({
      field: 'retraction',
      severity: 'critical',
      label: '官方已正式撤稿（高危学术雷区）',
      citedValue: `${citation.title} (${citation.year ?? '未知年份'})`,
      officialValue: `撤稿日期 ${matchedRecord.retractionDate ?? '官方已撤稿'}${
        matchedRecord.retractionNoticeDoi ? ` · 撤稿声明 DOI: ${matchedRecord.retractionNoticeDoi}` : ''
      }`,
      plainAdvice:
        matchedRecord.retractionReason ||
        '该论文已被出版商正式撤稿，实验数据或结论不再可信，盲目引用会被审稿人/答辩评委一票否决！',
    });
  }

  // DOI-Title Hijack (Frankenstein citation: real DOI pasted onto a different paper title)
  if (matchedBy === 'doi' && titleSim < 0.45) {
    issues.push({
      field: 'doi',
      severity: 'critical',
      label: 'DOI 嫁接/张冠李戴（DOI 与标题对不上）',
      citedValue: `你写的标题：“${citation.title}”`,
      officialValue: `该 DOI 真实对应：“${matchedRecord.title}” (${matchedRecord.year})`,
      plainAdvice:
        '你给的 DOI 确实存在，但它指向的是另一篇完全不同的论文！这是大模型写参考文献时最隐蔽的“真实 DOI 嫁接假标题”坑，请务必核实你真正想引的是哪一篇。',
    });
  } else if (titleSim < 0.7) {
    issues.push({
      field: 'title',
      severity: 'warning',
      label: '论文标题与官方存档存在较大偏差',
      citedValue: citation.title,
      officialValue: matchedRecord.title,
      plainAdvice: `标题匹配度仅 ${Math.round(titleSim * 100)}%，可能存在漏词、翻译走样或 AI 改写标题的情况，建议一键修正为官方英文原题。`,
    });
  }

  // Wrong DOI when matched by title
  if (matchedBy === 'title' && citation.doi && citedDoiNorm !== officialDoiNorm) {
    issues.push({
      field: 'doi',
      severity: 'critical',
      label: 'DOI 编号写错或被 AI 编造替换',
      citedValue: citation.doi,
      officialValue: matchedRecord.doi,
      plainAdvice: `论文标题是真的，但你写的 DOI 并不对！官方真实 DOI 是 ${matchedRecord.doi}，点击右侧「一键按官方档案修正」即可自动替换。`,
    });
  }

  // Year mismatch
  if (yearDelta !== null && Math.abs(yearDelta) >= 1) {
    issues.push({
      field: 'year',
      severity: Math.abs(yearDelta) >= 2 ? 'critical' : 'warning',
      label: `发表年份错配（相差 ${Math.abs(yearDelta)} 年）`,
      citedValue: `${citation.year} 年`,
      officialValue: `${matchedRecord.year} 年`,
      plainAdvice: `官方正式刊出年份是 ${matchedRecord.year} 年，你写成了 ${citation.year} 年（差了 ${Math.abs(yearDelta)} 年），答辩老师一眼就能看出破绽。`,
    });
  }

  // Author mismatch
  if (
    citation.authors.length > 0 &&
    matchedRecord.authors.length > 0 &&
    (!authorCheck.firstAuthorMatched || authorCheck.ratio < 0.4)
  ) {
    issues.push({
      field: 'authors',
      severity: authorCheck.ratio === 0 ? 'critical' : 'warning',
      label: '作者姓名错配或张冠李戴',
      citedValue: citation.authors.slice(0, 3).join(', '),
      officialValue: matchedRecord.authors.slice(0, 4).join(', '),
      plainAdvice:
        '你列出的作者与官方档案对不上（常见问题：把二作写错、把别的课题组姓名张冠李戴，或大模型胡乱补齐作者）。请按官方档案修正。',
    });
  }

  // Determine final traffic-light status
  let status: VerificationStatus = 'VERIFIED';
  if (matchedRecord.isRetracted) {
    status = 'RETRACTED';
  } else if (issues.some((i) => i.severity === 'critical' || i.severity === 'warning')) {
    status = 'MISMATCH';
  }

  let plainSummary = '';
  let actionAdvice = '';

  if (status === 'RETRACTED') {
    plainSummary = `☠️ 致命撤稿雷：该文已于 ${matchedRecord.retractionDate ?? '官方通告日期'} 被 ${matchedRecord.journal || '出版商'} 正式撤稿！`;
    actionAdvice =
      '请立即从正文论述和参考文献列表中彻底删去该篇撤稿论文（除非你专门在讨论学术不端案例并明确注明已撤稿）。导出干净 .bib 时系统已默认帮你自动拦截隔离。';
  } else if (status === 'MISMATCH') {
    const issueNames = issues.map((i) => i.label.split('（')[0]).join(' + ');
    plainSummary = `⚠️ 元数据错配：论文库有记录，但发现「${issueNames}」，直接投稿会扣印象分！`;
    actionAdvice =
      '点击右侧「一键按官方档案修正」即可自动把年份、作者、标题和 DOI 对齐为 Crossref/OpenAlex 标准档案，省去手改排版之苦。';
  } else {
    plainSummary = `✅ 核验通过：DOI、标题、作者与发表年份（${matchedRecord.year}）与官方开放档案高度一致，可放心引用！`;
    actionAdvice = `该文发表于 ${matchedRecord.journal || '权威期刊'}（公开统计被引 ${matchedRecord.citedByCount.toLocaleString()} 次），已自动纳入下方「2D 学术脉络时间轴」与干净 .bib 导出清单。`;
  }

  const confidence =
    status === 'RETRACTED'
      ? 99
      : status === 'VERIFIED'
        ? Math.min(99, Math.round(70 + titleSim * 29))
        : Math.min(96, Math.max(72, Math.round(68 + titleSim * 25)));

  return {
    citation,
    status,
    confidence,
    matchedRecord,
    sourceLabel,
    issues,
    signals: {
      titleSimilarity: titleSim,
      authorOverlap: authorCheck.ratio,
      yearDelta,
      doiStatus,
      hallucinationFlags: [],
    },
    plainSummary,
    actionAdvice,
    excludedFromExport: status === 'RETRACTED',
  };
}

/**
 * Offline deterministic verification against built-in open metadata benchmark DB.
 */
export function verifyCitationOffline(citation: ParsedCitation): VerificationResult {
  const doiKey = normalizeDoiKey(citation.doi);
  if (doiKey && BENCHMARK_BY_DOI.has(doiKey)) {
    const record = BENCHMARK_BY_DOI.get(doiKey)!;
    return evaluateCitationAgainstRecord(
      citation,
      record,
      'doi',
      computeTitleSimilarity(citation.title, record.title),
      '离线开放基准库（精准 DOI 匹配）',
    );
  }

  const best = findBestTitleCandidate(citation.title, BENCHMARK_PAPERS);
  if (best.record && best.similarity >= 0.58) {
    return evaluateCitationAgainstRecord(
      citation,
      best.record,
      'title',
      best.similarity,
      '离线开放基准库（标题相似度匹配）',
    );
  }

  return evaluateCitationAgainstRecord(
    citation,
    null,
    'none',
    best.similarity,
    '离线开放基准库（未命中）',
  );
}

/**
 * Verify a single citation either offline (zero-latency deterministic) or online
 * via official Crossref + OpenAlex APIs (100% legal open metadata only).
 */
export async function verifyCitation(
  citation: ParsedCitation,
  options: VerifyOptions,
): Promise<VerificationResult> {
  if (options.mode === 'offline') {
    return verifyCitationOffline(citation);
  }

  const timeoutMs = options.timeoutMs ?? 8000;
  let anyNetworkSuccess = false;

  // 1. Live DOI lookup first
  if (citation.doi) {
    const doiCheck = inspectDoiForensics(citation.doi);
    if (doiCheck.validSyntax) {
      const { record, networkReachable } = await lookupDoiOnline(citation.doi, timeoutMs);
      if (networkReachable) anyNetworkSuccess = true;
      if (record) {
        return evaluateCitationAgainstRecord(
          citation,
          record,
          'doi',
          computeTitleSimilarity(citation.title, record.title),
          record.source === 'crossref+openalex'
            ? 'Crossref + OpenAlex 实时联网核验'
            : record.source === 'crossref'
              ? 'Crossref 官方 API 实时核验'
              : 'OpenAlex 官方 API 实时核验',
        );
      }
    }
  }

  // 2. Live title search via Crossref + OpenAlex
  const { candidates, networkReachable } = await searchTitleOnline(citation.title, timeoutMs);
  if (networkReachable) anyNetworkSuccess = true;

  if (candidates.length > 0) {
    const best = findBestTitleCandidate(citation.title, candidates);
    if (best.record && best.similarity >= 0.62) {
      return evaluateCitationAgainstRecord(
        citation,
        best.record,
        'title',
        best.similarity,
        'Crossref / OpenAlex 实时标题检索匹配',
      );
    }
    return evaluateCitationAgainstRecord(
      citation,
      null,
      'none',
      best.similarity,
      'Crossref + OpenAlex 实时联网（官方库查无此文）',
    );
  }

  // 3. Graceful fallback if device has no internet access
  if (!anyNetworkSuccess) {
    const offlineFallback = verifyCitationOffline(citation);
    return {
      ...offlineFallback,
      sourceLabel: `${offlineFallback.sourceLabel}（当前网络不可达，已自动降级离线核验）`,
    };
  }

  return evaluateCitationAgainstRecord(
    citation,
    null,
    'none',
    0,
    'Crossref + OpenAlex 实时联网（官方库查无此文）',
  );
}

/**
 * Verify a list of parsed citations cleanly with progress reporting.
 */
export async function verifyCitations(
  citations: ParsedCitation[],
  options: VerifyOptions,
): Promise<VerificationResult[]> {
  if (options.mode === 'offline') {
    return citations.map((cit, idx) => {
      const res = verifyCitationOffline(cit);
      options.onProgress?.(idx + 1, citations.length, cit.title);
      return res;
    });
  }

  // Polite sequential / low-concurrency online verification (concurrency = 3)
  const results: VerificationResult[] = new Array(citations.length);
  let completed = 0;
  const concurrency = 3;
  let nextIdx = 0;

  async function worker(): Promise<void> {
    while (nextIdx < citations.length) {
      const idx = nextIdx++;
      const cit = citations[idx];
      results[idx] = await verifyCitation(cit, options);
      completed++;
      options.onProgress?.(completed, citations.length, cit.title);
    }
  }

  const workers = Array.from(
    { length: Math.min(concurrency, Math.max(1, citations.length)) },
    () => worker(),
  );
  await Promise.all(workers);
  return results;
}

/**
 * Apply canonical official open metadata to auto-repair a MISMATCH citation into VERIFIED.
 */
export function applyOfficialFix(result: VerificationResult): VerificationResult {
  if (!result.matchedRecord || result.matchedRecord.isRetracted) {
    return result;
  }

  const rec = result.matchedRecord;
  const repairedCitation: ParsedCitation = {
    ...result.citation,
    title: rec.title,
    authors: [...rec.authors],
    year: rec.year,
    journal: rec.journal,
    volume: rec.volume ?? result.citation.volume,
    issue: rec.issue ?? result.citation.issue,
    pages: rec.pages ?? result.citation.pages,
    doi: rec.doi,
  };

  return {
    ...result,
    citation: repairedCitation,
    status: 'VERIFIED',
    confidence: 99,
    issues: [],
    signals: {
      titleSimilarity: 1,
      authorOverlap: 1,
      yearDelta: 0,
      doiStatus: 'exact_match',
      hallucinationFlags: [],
    },
    plainSummary: `✅ 已按官方档案自动修正：标题、作者、年份（${rec.year}）与 DOI (${rec.doi}) 现已 100% 规范一致！`,
    actionAdvice: '该条目已自动更新为规范元数据，可直接随「导出干净 .bib」导入 Overleaf / Zotero。',
    excludedFromExport: false,
    repairedFromMismatch: true,
  };
}

/**
 * Compute aggregate traffic-light audit metrics and human-friendly risk headline.
 */
export function computeAuditSummary(results: VerificationResult[]): AuditSummary {
  const total = results.length;
  let verified = 0;
  let mismatch = 0;
  let retracted = 0;
  let hallucinated = 0;

  for (const r of results) {
    if (r.status === 'VERIFIED') verified++;
    else if (r.status === 'MISMATCH') mismatch++;
    else if (r.status === 'RETRACTED') retracted++;
    else hallucinated++;
  }

  if (total === 0) {
    return {
      total: 0,
      verified: 0,
      mismatch: 0,
      retracted: 0,
      hallucinated: 0,
      healthScore: 100,
      riskLevel: 'safe',
      verdictHeadline: '等待输入参考文献开始照妖体检',
      verdictSubtext: '支持粘贴或拖入 .bib、GB/T 7714 国标、IEEE、APA 或 Markdown 文本',
    };
  }

  // Deterministic health score: Verified=100%, Mismatch=55%, Retracted=0% (+heavy penalty), Hallucinated=0%
  const rawScore =
    ((verified * 100 + mismatch * 55) / total) -
    retracted * 12 -
    hallucinated * 8;
  const healthScore = Math.max(0, Math.min(100, Math.round(rawScore)));

  let riskLevel: AuditSummary['riskLevel'] = 'safe';
  let verdictHeadline = '';
  let verdictSubtext = '';

  if (retracted > 0 || hallucinated > 0) {
    riskLevel = 'danger';
    const dangerParts: string[] = [];
    if (retracted > 0) dangerParts.push(`${retracted} 篇已撤稿高危论文`);
    if (hallucinated > 0) dangerParts.push(`${hallucinated} 篇 AI 疑似假引文`);
    verdictHeadline = `拦截到高危雷区：揪出 ${dangerParts.join('、')}`;
    verdictSubtext = `共体检 ${total} 条引文，${verified} 条绿灯通过${mismatch > 0 ? `，另有 ${mismatch} 条年份/作者/DOI 错配可一键修复` : ''}。强烈建议先清理雷区再投稿或提交查重！`;
  } else if (mismatch > 0) {
    riskLevel = 'caution';
    verdictHeadline = `无撤稿与假引文，但有 ${mismatch} 条元数据错配待修正`;
    verdictSubtext = `共体检 ${total} 条引文，${verified} 条完全规范，${mismatch} 条存在年份/作者/DOI 小错配，可一键按官方档案自动修齐。`;
  } else {
    riskLevel = 'safe';
    verdictHeadline = `全绿合规！全部 ${total} 条参考文献均已核验真实无撤稿`;
    verdictSubtext = '未检出 AI 捏造假引文、未检出已撤稿论文、无年份/作者/DOI 错配，可直接安心导出提交。';
  }

  return {
    total,
    verified,
    mismatch,
    retracted,
    hallucinated,
    healthScore,
    riskLevel,
    verdictHeadline,
    verdictSubtext,
  };
}
