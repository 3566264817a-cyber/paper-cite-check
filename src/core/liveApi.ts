import { normalizeDoiKey } from './benchmarkDb.ts';
import type { OpenPaperRecord, PaperDomain } from './types.ts';

/**
 * Strict compliance allowlist: PaperCiteCheck ONLY queries official open metadata APIs.
 * Zero paywall bypass, zero shadow libraries, zero PDF scraping.
 */
export const ALLOWED_OPEN_METADATA_HOSTS = [
  'api.crossref.org',
  'api.openalex.org',
] as const;

const POLITE_MAILTO = 'opensource@papercitecheck.org';

export function assertAllowedOpenMetadataUrl(urlString: string): URL {
  const parsed = new URL(urlString);
  const host = parsed.hostname.toLowerCase();
  const isAllowed = (ALLOWED_OPEN_METADATA_HOSTS as readonly string[]).includes(host);
  if (!isAllowed || parsed.protocol !== 'https:') {
    throw new Error(`Compliance violation blocked: unauthorized host "${parsed.origin}"`);
  }
  return parsed;
}

async function fetchOpenJson(urlString: string, timeoutMs = 8000): Promise<unknown | null> {
  assertAllowedOpenMetadataUrl(urlString);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(urlString, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function inferDomainFromText(text: string): PaperDomain {
  const lower = text.toLowerCase();
  if (/polymer|copolymer|macromol|reptation|viscoelastic|flory|melt|elastomer/.test(lower)) {
    return '高分子物理';
  }
  if (/bearing|kurtosis|kurtogram|vibration|fault diagnosis|cwru|envelope spectrum|gearbox/.test(lower)) {
    return '轴承故障诊断';
  }
  if (/multi-agent|language model|transformer|attention is all|react:|autogen|metagpt|llm|agent/.test(lower)) {
    return 'AI 多智能体';
  }
  if (/graphene|nanotube|perovskite|mxene|superconduct|crystal|alloy|semiconductor|dft|material/.test(lower)) {
    return '材料科学';
  }
  return '通用/跨学科';
}

interface CrossrefAuthor {
  given?: string;
  family?: string;
  name?: string;
}

interface CrossrefUpdateItem {
  type?: string;
  label?: string;
  DOI?: string;
  updated?: { 'date-parts'?: number[][] };
}

interface CrossrefWorkPayload {
  DOI?: string;
  title?: string[];
  author?: CrossrefAuthor[];
  'container-title'?: string[];
  volume?: string;
  issue?: string;
  page?: string;
  'is-referenced-by-count'?: number;
  issued?: { 'date-parts'?: number[][] };
  published?: { 'date-parts'?: number[][] };
  'published-print'?: { 'date-parts'?: number[][] };
  'published-online'?: { 'date-parts'?: number[][] };
  'updated-by'?: CrossrefUpdateItem[];
  'update-to'?: CrossrefUpdateItem[];
  relation?: Record<string, Array<{ id?: string; 'id-type'?: string }>>;
}

function formatDateParts(parts?: number[][]): string | undefined {
  const p = parts?.[0];
  if (!p || p.length === 0) return undefined;
  const y = String(p[0]);
  const m = p[1] ? String(p[1]).padStart(2, '0') : '01';
  const d = p[2] ? String(p[2]).padStart(2, '0') : '01';
  return `${y}-${m}-${d}`;
}

/**
 * Pure parser for Crossref REST API `work` JSON (including official retraction detection).
 */
export function parseCrossrefWork(rawWork: unknown): OpenPaperRecord | null {
  if (!rawWork || typeof rawWork !== 'object') return null;
  const work = rawWork as CrossrefWorkPayload;
  const doi = work.DOI ? normalizeDoiKey(work.DOI) : '';
  const title = Array.isArray(work.title) ? (work.title[0] || '').trim() : '';
  if (!doi || !title) return null;

  const authors = Array.isArray(work.author)
    ? work.author
        .map((a) => {
          if (a.name) return a.name.trim();
          const given = (a.given || '').trim();
          const family = (a.family || '').trim();
          return given && family ? `${given} ${family}` : family || given;
        })
        .filter(Boolean)
    : [];

  const year =
    work.issued?.['date-parts']?.[0]?.[0] ||
    work['published-print']?.['date-parts']?.[0]?.[0] ||
    work['published-online']?.['date-parts']?.[0]?.[0] ||
    work.published?.['date-parts']?.[0]?.[0] ||
    0;

  const journal = Array.isArray(work['container-title']) ? (work['container-title'][0] || '').trim() : '';

  // Crossref official retraction signal detection
  const updatedBy = Array.isArray(work['updated-by']) ? work['updated-by'] : [];
  const retractionUpdate = updatedBy.find(
    (item) =>
      (item.type && /retract/i.test(item.type)) ||
      (item.label && /retract/i.test(item.label)),
  );
  const retractedByRel = work.relation?.['is-retracted-by']?.[0];
  const titleMarkedRetracted = /^\s*(retracted(?:\s+article)?|retraction\s*:)/i.test(title);
  const isRetracted = Boolean(retractionUpdate || retractedByRel || titleMarkedRetracted);

  const retractionNoticeDoi = retractionUpdate?.DOI || retractedByRel?.id;
  const retractionDate = formatDateParts(retractionUpdate?.updated?.['date-parts']);

  const domain = inferDomainFromText(`${title} ${journal}`);

  return {
    id: `cr-${doi}`,
    doi,
    title,
    authors,
    year,
    journal,
    volume: work.volume,
    issue: work.issue,
    pages: work.page,
    domain,
    citedByCount: typeof work['is-referenced-by-count'] === 'number' ? work['is-referenced-by-count'] : 0,
    isRetracted,
    retractionNoticeDoi,
    retractionDate,
    retractionReason: isRetracted
      ? 'Crossref 官方开放元数据标记该论文已被撤稿（存在官方 Retraction 记录），请立即核实撤稿声明并从参考文献中剔除。'
      : undefined,
    evidenceSummary: isRetracted
      ? '【Crossref 官方撤稿预警】该文献已被出版商撤稿，严禁作为有效论据引用。'
      : `经 Crossref 开放元数据接口实时核验（被引用 ${work['is-referenced-by-count'] ?? 0} 次）。`,
    keyContribution: `${journal || '官方收录期刊'} (${year || '年份待补充'}) 公开文献记录`,
    source: 'crossref',
  };
}

interface OpenAlexWorkPayload {
  id?: string;
  doi?: string;
  title?: string;
  display_name?: string;
  publication_year?: number;
  cited_by_count?: number;
  is_retracted?: boolean;
  authorships?: Array<{ author?: { display_name?: string } }>;
  primary_location?: {
    source?: { display_name?: string };
    landing_page_url?: string;
  };
  biblio?: {
    volume?: string;
    issue?: string;
    first_page?: string;
    last_page?: string;
  };
  open_access?: {
    oa_url?: string;
  };
}

/**
 * Pure parser for OpenAlex REST API `work` JSON (exposes native `is_retracted`).
 */
export function parseOpenAlexWork(rawWork: unknown): OpenPaperRecord | null {
  if (!rawWork || typeof rawWork !== 'object') return null;
  const work = rawWork as OpenAlexWorkPayload;
  const doi = work.doi ? normalizeDoiKey(work.doi) : '';
  const title = (work.title || work.display_name || '').trim();
  if (!title) return null;

  const authors = Array.isArray(work.authorships)
    ? work.authorships
        .map((a) => (a.author?.display_name || '').trim())
        .filter(Boolean)
    : [];

  const journal = (work.primary_location?.source?.display_name || '').trim();
  const year = typeof work.publication_year === 'number' ? work.publication_year : 0;
  const isRetracted = Boolean(work.is_retracted);
  const pages =
    work.biblio?.first_page && work.biblio?.last_page
      ? `${work.biblio.first_page}-${work.biblio.last_page}`
      : work.biblio?.first_page;

  const domain = inferDomainFromText(`${title} ${journal}`);

  return {
    id: `oa-${doi || work.id || title.slice(0, 24)}`,
    doi: doi || '',
    title,
    authors,
    year,
    journal,
    volume: work.biblio?.volume,
    issue: work.biblio?.issue,
    pages,
    domain,
    citedByCount: typeof work.cited_by_count === 'number' ? work.cited_by_count : 0,
    isRetracted,
    retractionReason: isRetracted
      ? 'OpenAlex 官方开放知识图谱标记该论文状态为 is_retracted = true，属于已撤稿高危文献。'
      : undefined,
    evidenceSummary: isRetracted
      ? '【OpenAlex 官方撤稿预警】OpenAlex 标记该论文已撤稿，请立即移除。'
      : `经 OpenAlex 开放学术图谱实时核验（被引 ${work.cited_by_count ?? 0} 次）。`,
    keyContribution: `${journal || 'OpenAlex 收录出版物'} (${year || '年份待补充'}) 公开文献记录`,
    source: 'openalex',
    openAccessUrl: work.open_access?.oa_url,
  };
}

function mergeOpenRecords(
  crossref: OpenPaperRecord | null,
  openalex: OpenPaperRecord | null,
): OpenPaperRecord | null {
  if (!crossref && !openalex) return null;
  if (crossref && !openalex) return crossref;
  if (!crossref && openalex) return openalex;

  const cr = crossref!;
  const oa = openalex!;
  const isRetracted = cr.isRetracted || oa.isRetracted;

  return {
    ...cr,
    title: cr.title || oa.title,
    authors: cr.authors.length > 0 ? cr.authors : oa.authors,
    year: cr.year || oa.year,
    journal: cr.journal || oa.journal,
    volume: cr.volume || oa.volume,
    issue: cr.issue || oa.issue,
    pages: cr.pages || oa.pages,
    citedByCount: Math.max(cr.citedByCount, oa.citedByCount),
    isRetracted,
    retractionNoticeDoi: cr.retractionNoticeDoi || oa.retractionNoticeDoi,
    retractionDate: cr.retractionDate || oa.retractionDate,
    retractionReason: isRetracted ? cr.retractionReason || oa.retractionReason : undefined,
    evidenceSummary: isRetracted
      ? cr.evidenceSummary
      : `经 Crossref + OpenAlex 双官方开放 API 实时交叉核验（被引 ${Math.max(cr.citedByCount, oa.citedByCount)} 次）。`,
    source: 'crossref+openalex',
    openAccessUrl: oa.openAccessUrl,
  };
}

/**
 * Live lookup by DOI via Crossref + OpenAlex official open metadata APIs.
 */
export async function lookupDoiOnline(
  doi: string,
  timeoutMs = 8000,
): Promise<{ record: OpenPaperRecord | null; networkReachable: boolean }> {
  const cleanDoi = normalizeDoiKey(doi);
  if (!cleanDoi) return { record: null, networkReachable: true };

  const crUrl = `https://api.crossref.org/works/${encodeURIComponent(cleanDoi)}?mailto=${encodeURIComponent(POLITE_MAILTO)}`;
  const oaUrl = `https://api.openalex.org/works/https://doi.org/${encodeURIComponent(cleanDoi)}?mailto=${encodeURIComponent(POLITE_MAILTO)}`;

  const [crRaw, oaRaw] = await Promise.all([
    fetchOpenJson(crUrl, timeoutMs),
    fetchOpenJson(oaUrl, timeoutMs),
  ]);

  const crRecord =
    crRaw && typeof crRaw === 'object' && 'message' in crRaw
      ? parseCrossrefWork((crRaw as { message: unknown }).message)
      : null;
  const oaRecord = parseOpenAlexWork(oaRaw);

  const merged = mergeOpenRecords(crRecord, oaRecord);
  const networkReachable = crRaw !== null || oaRaw !== null;
  return { record: merged, networkReachable };
}

/**
 * Live bibliographic title search via Crossref + OpenAlex open APIs (for entries missing DOI or checking DOI hijacks).
 */
export async function searchTitleOnline(
  title: string,
  timeoutMs = 8000,
): Promise<{ candidates: OpenPaperRecord[]; networkReachable: boolean }> {
  const cleanTitle = title.trim();
  if (!cleanTitle || cleanTitle.length < 6) {
    return { candidates: [], networkReachable: true };
  }

  const crUrl = `https://api.crossref.org/works?query.bibliographic=${encodeURIComponent(cleanTitle)}&rows=3&mailto=${encodeURIComponent(POLITE_MAILTO)}`;
  const oaUrl = `https://api.openalex.org/works?search=${encodeURIComponent(cleanTitle)}&per-page=3&mailto=${encodeURIComponent(POLITE_MAILTO)}`;

  const [crRaw, oaRaw] = await Promise.all([
    fetchOpenJson(crUrl, timeoutMs),
    fetchOpenJson(oaUrl, timeoutMs),
  ]);

  const candidates: OpenPaperRecord[] = [];

  if (crRaw && typeof crRaw === 'object' && 'message' in crRaw) {
    const items = (crRaw as { message?: { items?: unknown[] } }).message?.items;
    if (Array.isArray(items)) {
      for (const item of items) {
        const parsed = parseCrossrefWork(item);
        if (parsed) candidates.push(parsed);
      }
    }
  }

  if (oaRaw && typeof oaRaw === 'object' && 'results' in oaRaw) {
    const results = (oaRaw as { results?: unknown[] }).results;
    if (Array.isArray(results)) {
      for (const item of results) {
        const parsed = parseOpenAlexWork(item);
        if (parsed) candidates.push(parsed);
      }
    }
  }

  // Deduplicate by normalized DOI while preferring merged records
  const byKey = new Map<string, OpenPaperRecord>();
  for (const cand of candidates) {
    const key = cand.doi ? normalizeDoiKey(cand.doi) : cand.title.toLowerCase();
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, cand);
    } else if (existing.source !== cand.source) {
      const merged =
        existing.source === 'crossref'
          ? mergeOpenRecords(existing, cand)
          : mergeOpenRecords(cand, existing);
      if (merged) byKey.set(key, merged);
    }
  }

  return {
    candidates: Array.from(byKey.values()),
    networkReachable: crRaw !== null || oaRaw !== null,
  };
}
