export type CitationFormat =
  | 'BibTeX'
  | 'GB/T 7714'
  | 'IEEE'
  | 'APA'
  | 'Markdown/Plaintext';

export type VerificationStatus =
  | 'VERIFIED'
  | 'MISMATCH'
  | 'RETRACTED'
  | 'HALLUCINATED';

export type VerificationMode = 'offline' | 'online';

export type PaperDomain =
  | '高分子物理'
  | '材料科学'
  | '轴承故障诊断'
  | 'AI 多智能体'
  | '通用/跨学科';

export type IssueSeverity = 'critical' | 'warning' | 'info';

export type IssueField =
  | 'retraction'
  | 'hallucination'
  | 'doi'
  | 'title'
  | 'authors'
  | 'year'
  | 'journal';

export interface ParsedCitation {
  id: string;
  index: number;
  format: CitationFormat;
  citeKey: string;
  entryType: string;
  raw: string;
  title: string;
  authors: string[];
  year: number | null;
  journal: string;
  volume?: string;
  issue?: string;
  pages?: string;
  doi: string | null;
  url?: string;
}

export interface OpenPaperRecord {
  id: string;
  doi: string;
  title: string;
  authors: string[];
  year: number;
  journal: string;
  volume?: string;
  issue?: string;
  pages?: string;
  domain: PaperDomain;
  citedByCount: number;
  isRetracted: boolean;
  retractionNoticeDoi?: string;
  retractionDate?: string;
  retractionReason?: string;
  evidenceSummary: string;
  keyContribution: string;
  milestoneTag?: string;
  source: 'builtin-benchmark' | 'crossref' | 'openalex' | 'crossref+openalex';
  openAccessUrl?: string;
}

export interface CitationIssue {
  field: IssueField;
  severity: IssueSeverity;
  label: string;
  citedValue: string;
  officialValue: string;
  plainAdvice: string;
}

export interface ForensicSignals {
  titleSimilarity: number;
  authorOverlap: number;
  yearDelta: number | null;
  doiStatus:
    | 'exact_match'
    | 'doi_title_mismatch'
    | 'invalid_syntax'
    | 'suspicious_placeholder'
    | 'not_found'
    | 'missing';
  hallucinationFlags: string[];
}

export interface VerificationResult {
  citation: ParsedCitation;
  status: VerificationStatus;
  confidence: number;
  matchedRecord: OpenPaperRecord | null;
  sourceLabel: string;
  issues: CitationIssue[];
  signals: ForensicSignals;
  plainSummary: string;
  actionAdvice: string;
  excludedFromExport?: boolean;
  repairedFromMismatch?: boolean;
}

export interface AuditSummary {
  total: number;
  verified: number;
  mismatch: number;
  retracted: number;
  hallucinated: number;
  healthScore: number;
  riskLevel: 'safe' | 'caution' | 'danger';
  verdictHeadline: string;
  verdictSubtext: string;
}

export interface LineageEdge {
  fromDoi: string;
  toDoi: string;
  relation: string;
}

export interface VerifyOptions {
  mode: VerificationMode;
  timeoutMs?: number;
  onProgress?: (completed: number, total: number, currentTitle: string) => void;
}

export interface PresetCase {
  id: string;
  name: string;
  shortLabel: string;
  badge: string;
  badgeTone: 'danger' | 'warning' | 'safe';
  description: string;
  recommendedFormat: string;
  content: string;
}
