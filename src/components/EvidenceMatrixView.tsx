import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  FileText,
  Table2,
  Wrench,
} from 'lucide-react';
import {
  exportCleanBibtex,
  exportJsonReport,
  exportMarkdownReport,
  exportMeetingBrief,
} from '../core/exporter.ts';
import type { AuditSummary, VerificationResult } from '../core/types.ts';

interface EvidenceMatrixViewProps {
  results: VerificationResult[];
  summary: AuditSummary;
  caseTitle: string;
  onSelectInspect: (id: string) => void;
  onApplyFix: (id: string) => void;
}

type ExportTab = 'bib' | 'markdown' | 'meeting' | 'json';

export function EvidenceMatrixView({
  results,
  summary,
  caseTitle,
  onSelectInspect,
  onApplyFix,
}: EvidenceMatrixViewProps) {
  const [exportTab, setExportTab] = useState<ExportTab>('bib');
  const [autoRepairMismatch, setAutoRepairMismatch] = useState(true);
  const [onlyVerifiedRows, setOnlyVerifiedRows] = useState(false);
  const [copied, setCopied] = useState(false);

  const visibleRows = useMemo(() => {
    const base = onlyVerifiedRows
      ? results.filter((r) => r.status === 'VERIFIED' || r.status === 'MISMATCH')
      : results;
    return [...base].sort(
      (a, b) =>
        (a.matchedRecord?.year ?? a.citation.year ?? 9999) -
        (b.matchedRecord?.year ?? b.citation.year ?? 9999),
    );
  }, [results, onlyVerifiedRows]);

  const exportOutput = useMemo(() => {
    switch (exportTab) {
      case 'bib':
        return {
          filename: 'papercitecheck-clean.bib',
          mime: 'application/x-bibtex;charset=utf-8',
          content: exportCleanBibtex(results, { autoRepairMismatch }),
        };
      case 'markdown':
        return {
          filename: 'papercitecheck-audit-report.md',
          mime: 'text/markdown;charset=utf-8',
          content: exportMarkdownReport(results, summary, caseTitle),
        };
      case 'meeting':
        return {
          filename: 'papercitecheck-meeting-brief.md',
          mime: 'text/markdown;charset=utf-8',
          content: exportMeetingBrief(results, summary, caseTitle),
        };
      case 'json':
        return {
          filename: 'papercitecheck-report.json',
          mime: 'application/json;charset=utf-8',
          content: exportJsonReport(results, summary),
        };
    }
  }, [exportTab, results, summary, caseTitle, autoRepairMismatch]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(exportOutput.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDownload = () => {
    const blob = new Blob([exportOutput.content], { type: exportOutput.mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = exportOutput.filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const statusPill = (status: VerificationResult['status']) => {
    switch (status) {
      case 'VERIFIED':
        return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35';
      case 'MISMATCH':
        return 'bg-amber-500/15 text-amber-300 border-amber-500/35';
      case 'RETRACTED':
        return 'bg-rose-500/20 text-rose-200 border-rose-500/45';
      case 'HALLUCINATED':
        return 'bg-rose-500/20 text-rose-200 border-rose-500/45';
    }
  };

  const statusText = (status: VerificationResult['status']) => {
    switch (status) {
      case 'VERIFIED':
        return '✅ 已核验';
      case 'MISMATCH':
        return '⚠️ 错配';
      case 'RETRACTED':
        return '☠️ 已撤稿';
      case 'HALLUCINATED':
        return '🚨 假引文';
    }
  };

  return (
    <div className="space-y-4">
      {/* DOI-Traceable Evidence Comparison Matrix */}
      <div className="rounded-xl border border-slate-800 bg-[#111C2E]/90 shadow-xl shadow-slate-950/40">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-4 py-3">
          <div className="flex items-center gap-2">
            <Table2 className="h-4 w-4 text-cyan-400" />
            <h2 className="text-sm font-bold text-white">
              强 DOI 溯源 · 综述证据对比矩阵
            </h2>
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={onlyVerifiedRows}
              onChange={(e) => setOnlyVerifiedRows(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-900 accent-emerald-500"
            />
            <span>仅展示可溯源文献（隐藏已拦截撤稿与假引文）</span>
          </label>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-900/70 text-[11px] font-semibold text-slate-400">
                <th className="px-3 py-2.5">状态</th>
                <th className="px-3 py-2.5">年份</th>
                <th className="px-3 py-2.5">论文与第一作者</th>
                <th className="px-3 py-2.5">期刊 / 领域</th>
                <th className="px-3 py-2.5">核心方法与证据要点</th>
                <th className="px-3 py-2.5">官方 DOI 溯源</th>
                <th className="px-3 py-2.5 text-right">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {visibleRows.map((item) => {
                const rec = item.matchedRecord;
                return (
                  <tr
                    key={item.citation.id}
                    className="transition-colors hover:bg-slate-800/40"
                  >
                    <td className="px-3 py-2.5 align-top whitespace-nowrap">
                      <span
                        className={`inline-block rounded-md border px-2 py-0.5 text-[10.5px] font-bold ${statusPill(item.status)}`}
                      >
                        {statusText(item.status)}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 align-top font-mono font-semibold text-slate-200 whitespace-nowrap">
                      {rec?.year ?? item.citation.year ?? '-'}
                    </td>
                    <td className="max-w-[240px] px-3 py-2.5 align-top">
                      <div className="font-semibold leading-snug text-slate-100">
                        {rec?.title ?? item.citation.title}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        {rec?.authors[0] ?? item.citation.authors[0] ?? '未知作者'}
                        {(rec?.authors.length ?? item.citation.authors.length) > 1
                          ? ' 等'
                          : ''}
                      </div>
                    </td>
                    <td className="max-w-[165px] px-3 py-2.5 align-top">
                      <div className="text-slate-200">
                        {rec?.journal || item.citation.journal || '-'}
                      </div>
                      {rec?.domain && (
                        <span className="mt-1 inline-block rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-cyan-300">
                          {rec.domain}
                        </span>
                      )}
                    </td>
                    <td className="max-w-[260px] px-3 py-2.5 align-top leading-relaxed text-slate-300">
                      {rec?.keyContribution ?? item.plainSummary}
                    </td>
                    <td className="px-3 py-2.5 align-top whitespace-nowrap">
                      {rec?.doi ? (
                        <a
                          href={`https://doi.org/${rec.doi}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-mono text-[11px] text-cyan-300 hover:underline"
                        >
                          <span>{rec.doi}</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : (
                        <span className="font-mono text-[11px] text-rose-400">
                          {item.citation.doi ? `${item.citation.doi} (无效)` : '缺失'}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 align-top text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {item.status === 'MISMATCH' && rec && !rec.isRetracted && (
                          <button
                            type="button"
                            onClick={() => onApplyFix(item.citation.id)}
                            className="inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/15 px-2 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/25 cursor-pointer"
                          >
                            <Wrench className="h-3 w-3" />
                            修正
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onSelectInspect(item.citation.id)}
                          className="rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-300 hover:border-cyan-500/50 hover:text-cyan-200 cursor-pointer"
                        >
                          详情
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* One-Click Clean Export Studio */}
      <div className="rounded-xl border border-slate-800 bg-[#111C2E]/90 p-4 shadow-xl shadow-slate-950/40">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'bib', label: '干净 .bib (Overleaf 直用)', icon: FileCode2 },
                { id: 'markdown', label: 'Markdown 自查报告', icon: FileText },
                { id: 'meeting', label: '导师组会摘要', icon: FileText },
                { id: 'json', label: 'JSON 校验数据', icon: FileCode2 },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setExportTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                    exportTab === tab.id
                      ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200'
                      : 'border-slate-700 bg-slate-900/70 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {exportTab === 'bib' && (
              <label className="mr-1 flex cursor-pointer items-center gap-1.5 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={autoRepairMismatch}
                  onChange={(e) => setAutoRepairMismatch(e.target.checked)}
                  className="h-3.5 w-3.5 rounded accent-emerald-500"
                />
                <span>自动按官方档案修复错配条目</span>
              </label>
            )}

            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:border-cyan-500/50 hover:text-white cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  <span className="text-emerald-300">已复制到剪贴板</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>一键复制</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition-all hover:bg-emerald-400 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>下载 {exportOutput.filename}</span>
            </button>
          </div>
        </div>

        <pre className="mt-3 max-h-[260px] overflow-auto rounded-lg border border-slate-800 bg-[#070D19] p-3.5 font-mono text-[11.5px] leading-relaxed text-slate-200">
          {exportOutput.content}
        </pre>
      </div>
    </div>
  );
}
