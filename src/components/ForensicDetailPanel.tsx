import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  GitBranch,
  RotateCcw,
  ShieldAlert,
  ShieldOff,
  Skull,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { formatSingleBibtex } from '../core/exporter.ts';
import type { VerificationResult } from '../core/types.ts';

interface ForensicDetailPanelProps {
  result: VerificationResult | null;
  onApplyFix: (citationId: string) => void;
  onToggleExclude: (citationId: string) => void;
  onJumpToTimeline: () => void;
}

export function ForensicDetailPanel({
  result,
  onApplyFix,
  onToggleExclude,
  onJumpToTimeline,
}: ForensicDetailPanelProps) {
  const [copiedBib, setCopiedBib] = useState(false);

  if (!result) {
    return (
      <div className="flex h-full min-h-[420px] flex-col items-center justify-center rounded-xl border border-slate-800 bg-[#111C2E]/85 p-8 text-center">
        <ShieldAlert className="h-10 w-10 text-slate-600" />
        <p className="mt-3 text-sm font-semibold text-slate-300">
          点击左侧任意参考文献，查看照妖镜深度法医详情
        </p>
        <p className="mt-1 text-xs text-slate-500">
          支持逐字段对比官方档案、撤稿声明溯源、假引文特征拆解与一键规范修正
        </p>
      </div>
    );
  }

  const { citation, matchedRecord, status, signals, issues } = result;

  const bannerConfig = {
    VERIFIED: {
      wrap: 'border-emerald-500/40 bg-emerald-500/12',
      title: 'text-emerald-300',
      badge: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40',
      label: '✅ 真实已核验 (VERIFIED)',
      icon: <CheckCircle2 className="h-5 w-5 text-emerald-400" />,
    },
    MISMATCH: {
      wrap: 'border-amber-500/45 bg-amber-500/12',
      title: 'text-amber-300',
      badge: 'bg-amber-500/20 text-amber-200 border-amber-400/40',
      label: '⚠️ 年份/作者/DOI 错配 (MISMATCH)',
      icon: <AlertTriangle className="h-5 w-5 text-amber-400" />,
    },
    RETRACTED: {
      wrap: 'border-rose-500/55 bg-rose-950/50',
      title: 'text-rose-300',
      badge: 'bg-rose-500/25 text-rose-100 border-rose-400/50',
      label: '☠️ 已撤稿高危论文 (RETRACTED)',
      icon: <Skull className="h-5 w-5 text-rose-400" />,
    },
    HALLUCINATED: {
      wrap: 'border-rose-500/55 bg-rose-950/50',
      title: 'text-rose-300',
      badge: 'bg-rose-500/25 text-rose-100 border-rose-400/50',
      label: '🚨 AI 疑似捏造假引文 (HALLUCINATED)',
      icon: <ShieldAlert className="h-5 w-5 text-rose-400" />,
    },
  }[status];

  const handleCopyBib = async () => {
    const bib = formatSingleBibtex(result, true);
    try {
      await navigator.clipboard.writeText(bib);
      setCopiedBib(true);
      setTimeout(() => setCopiedBib(false), 1800);
    } catch {
      setCopiedBib(false);
    }
  };

  const diffRows = [
    {
      label: '论文标题',
      cited: citation.title,
      official: matchedRecord?.title ?? '官方开放库查无此标题',
      ok:
        Boolean(matchedRecord) &&
        signals.titleSimilarity >= 0.7 &&
        !issues.some((i) => i.field === 'title' || i.field === 'doi'),
    },
    {
      label: '作者名单',
      cited:
        citation.authors.length > 0
          ? citation.authors.slice(0, 4).join(', ')
          : '(未写作者)',
      official: matchedRecord
        ? matchedRecord.authors.slice(0, 4).join(', ') +
          (matchedRecord.authors.length > 4 ? ' et al.' : '')
        : '查无匹配作者档案',
      ok:
        Boolean(matchedRecord) &&
        !issues.some((i) => i.field === 'authors'),
    },
    {
      label: '发表年份',
      cited: citation.year ? `${citation.year}` : '(未标注)',
      official: matchedRecord ? `${matchedRecord.year}` : '无记录',
      ok:
        Boolean(matchedRecord) &&
        !issues.some((i) => i.field === 'year'),
    },
    {
      label: '期刊 / 会议',
      cited: citation.journal || '(未标注)',
      official: matchedRecord?.journal || '无记录',
      ok: Boolean(matchedRecord),
    },
    {
      label: 'DOI 标识',
      cited: citation.doi || '(缺失 DOI)',
      official: matchedRecord?.doi || '官方库不存在该 DOI',
      ok:
        Boolean(matchedRecord) &&
        signals.doiStatus === 'exact_match',
    },
  ];

  return (
    <div className="flex flex-col rounded-xl border border-slate-800 bg-[#111C2E]/95 shadow-xl shadow-slate-950/40">
      {/* Top Status Forensic Banner */}
      <div className={`rounded-t-xl border-b p-4 ${bannerConfig.wrap}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {bannerConfig.icon}
            <span className={`text-sm font-extrabold tracking-tight ${bannerConfig.title}`}>
              {bannerConfig.label}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-[11px]">
            <span className={`rounded-md border px-2 py-0.5 font-semibold ${bannerConfig.badge}`}>
              判定置信度 {result.confidence}%
            </span>
            <span className="rounded-md bg-slate-900/80 px-2 py-0.5 text-slate-300">
              [{citation.index}] {citation.format}
            </span>
          </div>
        </div>

        <h3 className="mt-2.5 text-sm font-bold leading-snug text-white">
          {citation.title}
        </h3>
        <p className="mt-1 text-xs text-slate-300">
          核验数据源：<span className="font-medium text-cyan-200">{result.sourceLabel}</span>
        </p>
      </div>

      {/* Scrollable Forensic Body */}
      <div className="max-h-[420px] space-y-3.5 overflow-y-auto p-4">
        {/* Plain-Chinese Verdict & Actionable Fix Box */}
        <div className="rounded-lg border border-slate-700/80 bg-[#0A1221] p-3">
          <div className="flex items-center gap-1.5 text-xs font-bold text-cyan-300">
            <Sparkles className="h-3.5 w-3.5" />
            <span>照妖镜大白话诊断与修改建议</span>
          </div>
          <p className="mt-1.5 text-xs font-semibold leading-relaxed text-slate-100">
            {result.plainSummary}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-slate-300">
            {result.actionAdvice}
          </p>
        </div>

        {/* RETRACTED Official Notice Callout */}
        {status === 'RETRACTED' && matchedRecord && (
          <div className="rounded-lg border border-rose-500/50 bg-rose-950/35 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-bold text-rose-200">
                <Skull className="h-4 w-4 text-rose-400" />
                官方撤稿通告档案（Retraction Record）
              </span>
              {matchedRecord.retractionDate && (
                <span className="rounded bg-rose-500/25 px-2 py-0.5 font-mono text-[11px] font-semibold text-rose-200">
                  撤稿日期：{matchedRecord.retractionDate}
                </span>
              )}
            </div>
            <p className="mt-2 text-xs leading-relaxed text-rose-100/90">
              {matchedRecord.retractionReason}
            </p>
            {matchedRecord.retractionNoticeDoi && (
              <a
                href={`https://doi.org/${matchedRecord.retractionNoticeDoi}`}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-rose-400/40 bg-rose-500/15 px-2.5 py-1 font-mono text-[11px] text-rose-200 transition-colors hover:bg-rose-500/30"
              >
                <span>查看出版商撤稿声明 DOI: {matchedRecord.retractionNoticeDoi}</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        )}

        {/* HALLUCINATED Forensic Signal Breakdown */}
        {status === 'HALLUCINATED' && (
          <div className="rounded-lg border border-rose-500/45 bg-rose-950/30 p-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-bold text-rose-200">
                <ShieldAlert className="h-4 w-4 text-rose-400" />
                AI 捏造假引文 · 法医异常特征
              </span>
              <span className="font-mono text-[11px] text-rose-300">
                最高标题相似度：{Math.round(signals.titleSimilarity * 100)}%
              </span>
            </div>
            <ul className="mt-2 space-y-1.5">
              {signals.hallucinationFlags.map((flag, i) => (
                <li
                  key={i}
                  className="flex items-start gap-2 text-xs leading-relaxed text-rose-100/90"
                >
                  <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-400" />
                  <span>{flag}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Side-by-Side Field Diff Table */}
        <div className="overflow-hidden rounded-lg border border-slate-800 bg-[#0A1221]">
          <div className="border-b border-slate-800 bg-slate-900/70 px-3 py-2 text-[11px] font-bold text-slate-300">
            逐字段比对：你的原引文 vs 官方开放元数据档案
          </div>
          <div className="divide-y divide-slate-800/80">
            {diffRows.map((row) => (
              <div
                key={row.label}
                className="grid grid-cols-12 items-start gap-2 px-3 py-2 text-[11.5px]"
              >
                <div className="col-span-2 font-semibold text-slate-400">
                  {row.label}
                </div>
                <div className="col-span-5 break-words text-slate-200">
                  {row.cited}
                </div>
                <div
                  className={`col-span-5 break-words font-medium ${
                    row.ok
                      ? 'text-emerald-300'
                      : status === 'MISMATCH'
                        ? 'text-amber-300'
                        : 'text-rose-300'
                  }`}
                >
                  {row.label === 'DOI 标识' && matchedRecord?.doi ? (
                    <a
                      href={`https://doi.org/${matchedRecord.doi}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-mono underline decoration-dotted underline-offset-2 hover:text-cyan-300"
                    >
                      <span>{matchedRecord.doi}</span>
                      <ExternalLink className="h-3 w-3 shrink-0" />
                    </a>
                  ) : (
                    row.official
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Verified Academic Contribution Summary */}
        {matchedRecord && !matchedRecord.isRetracted && (
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/20 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-emerald-300">
                📚 学术定位与核心贡献（{matchedRecord.domain}）
              </span>
              <span className="font-mono text-[11px] text-emerald-200/90">
                公开统计被引 {matchedRecord.citedByCount.toLocaleString()} 次
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-200">
              {matchedRecord.evidenceSummary}
            </p>
          </div>
        )}
      </div>

      {/* Action Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 bg-slate-900/60 px-4 py-3 rounded-b-xl">
        <div className="flex flex-wrap items-center gap-2">
          {status === 'MISMATCH' && matchedRecord && !matchedRecord.isRetracted && (
            <button
              type="button"
              onClick={() => onApplyFix(citation.id)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-bold text-slate-950 shadow transition-all hover:bg-amber-300 cursor-pointer"
            >
              <Wrench className="h-3.5 w-3.5" />
              <span>一键按官方档案修正</span>
            </button>
          )}

          {(status === 'RETRACTED' || status === 'HALLUCINATED') && (
            <>
              <button
                type="button"
                onClick={onJumpToTimeline}
                className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/45 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-200 transition-colors hover:bg-cyan-500/25 cursor-pointer"
              >
                <GitBranch className="h-3.5 w-3.5" />
                <span>去 2D 脉络挑选真文献替代</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <span className="inline-flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-[11px] font-semibold text-rose-200">
                <ShieldOff className="h-3.5 w-3.5" />
                导出干净 .bib 时自动剔除
              </span>
            </>
          )}

          {status === 'VERIFIED' && (
            <button
              type="button"
              onClick={() => onToggleExclude(citation.id)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:border-slate-600 hover:text-white cursor-pointer"
            >
              {result.excludedFromExport ? (
                <>
                  <RotateCcw className="h-3.5 w-3.5 text-emerald-400" />
                  <span>恢复导出</span>
                </>
              ) : (
                <>
                  <ShieldOff className="h-3.5 w-3.5 text-slate-400" />
                  <span>暂不导出</span>
                </>
              )}
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {matchedRecord?.doi && (
            <a
              href={`https://doi.org/${matchedRecord.doi}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/90 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-500/50 hover:text-cyan-200"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>官方 DOI</span>
            </a>
          )}
          <button
            type="button"
            onClick={handleCopyBib}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/90 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-emerald-500/50 hover:text-emerald-200 cursor-pointer"
          >
            {copiedBib ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                <span className="text-emerald-300">已复制 BibTeX</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>复制规范 BibTeX</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
