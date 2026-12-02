import {
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  Skull,
} from 'lucide-react';
import type { AuditSummary, VerificationStatus } from '../core/types.ts';

export type StatusFilter = 'ALL' | VerificationStatus | 'DANGER';

interface KpiStripProps {
  summary: AuditSummary;
  activeFilter: StatusFilter;
  onFilterChange: (filter: StatusFilter) => void;
}

export function KpiStrip({
  summary,
  activeFilter,
  onFilterChange,
}: KpiStripProps) {
  const scoreColor =
    summary.riskLevel === 'safe'
      ? 'text-emerald-400'
      : summary.riskLevel === 'caution'
        ? 'text-amber-400'
        : 'text-rose-400';

  const scoreRing =
    summary.riskLevel === 'safe'
      ? 'border-emerald-500/40 bg-emerald-500/10'
      : summary.riskLevel === 'caution'
        ? 'border-amber-500/40 bg-amber-500/10'
        : 'border-rose-500/40 bg-rose-500/10';

  const dangerTotal = summary.retracted + summary.hallucinated;

  return (
    <section
      aria-label="红绿灯体检总览"
      className="grid grid-cols-1 gap-3 md:grid-cols-12"
    >
      {/* Overall Health Score + Human Verdict */}
      <button
        type="button"
        onClick={() => onFilterChange('ALL')}
        className={`md:col-span-5 flex items-center gap-4 rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
          activeFilter === 'ALL'
            ? 'border-cyan-500/50 bg-[#111C2E] ring-1 ring-cyan-500/30'
            : 'border-slate-800 bg-[#111C2E]/85 hover:border-slate-700'
        }`}
      >
        <div
          className={`flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-xl border ${scoreRing}`}
        >
          <span className={`text-xl font-black leading-none tabular-nums ${scoreColor}`}>
            {summary.healthScore}
          </span>
          <span className="mt-0.5 text-[10px] font-medium text-slate-400">
            / 100 分
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate text-sm font-bold text-white">
              {summary.verdictHeadline}
            </span>
          </div>
          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-400">
            {summary.verdictSubtext}
          </p>
        </div>
      </button>

      {/* Green: Verified */}
      <button
        type="button"
        onClick={() =>
          onFilterChange(activeFilter === 'VERIFIED' ? 'ALL' : 'VERIFIED')
        }
        className={`md:col-span-2 flex flex-col justify-between rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
          activeFilter === 'VERIFIED'
            ? 'border-emerald-400/70 bg-emerald-500/15 ring-1 ring-emerald-400/30'
            : 'border-slate-800 bg-[#111C2E]/85 hover:border-emerald-500/40'
        }`}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-emerald-300">
            真实已核验
          </span>
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
        </div>
        <div className="mt-2 flex items-baseline justify-between">
          <span className="text-2xl font-extrabold tabular-nums text-white">
            {summary.verified}
          </span>
          <span className="text-[11px] text-slate-400">
            绿灯放行 · 可入 .bib
          </span>
        </div>
      </button>

      {/* Amber: Mismatch */}
      <button
        type="button"
        onClick={() =>
          onFilterChange(activeFilter === 'MISMATCH' ? 'ALL' : 'MISMATCH')
        }
        className={`md:col-span-2 flex flex-col justify-between rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
          activeFilter === 'MISMATCH'
            ? 'border-amber-400/70 bg-amber-500/15 ring-1 ring-amber-400/30'
            : 'border-slate-800 bg-[#111C2E]/85 hover:border-amber-500/40'
        }`}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-amber-300">
            年份/作者错配
          </span>
          <AlertTriangle className="h-4 w-4 text-amber-400" />
        </div>
        <div className="mt-2 flex items-baseline justify-between">
          <span className="text-2xl font-extrabold tabular-nums text-white">
            {summary.mismatch}
          </span>
          <span className="text-[11px] text-slate-400">
            黄灯预警 · 一键修正
          </span>
        </div>
      </button>

      {/* Crimson: Retracted + Hallucinated */}
      <button
        type="button"
        onClick={() =>
          onFilterChange(activeFilter === 'DANGER' ? 'ALL' : 'DANGER')
        }
        className={`md:col-span-3 flex flex-col justify-between rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
          activeFilter === 'DANGER' ||
          activeFilter === 'RETRACTED' ||
          activeFilter === 'HALLUCINATED'
            ? 'border-rose-400/70 bg-rose-500/15 ring-1 ring-rose-400/30'
            : dangerTotal > 0
              ? 'border-rose-500/40 bg-rose-950/25 hover:border-rose-400/60'
              : 'border-slate-800 bg-[#111C2E]/85 hover:border-slate-700'
        }`}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-rose-300">
            红灯高危拦截（撤稿 + 假引文）
          </span>
          <ShieldAlert className="h-4 w-4 text-rose-400" />
        </div>
        <div className="mt-2 flex items-baseline justify-between gap-2">
          <span className="text-2xl font-extrabold tabular-nums text-rose-300">
            {dangerTotal}
          </span>
          <div className="flex items-center gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1 rounded bg-rose-500/20 px-1.5 py-0.5 font-medium text-rose-200">
              <Skull className="h-3 w-3" />
              撤稿 {summary.retracted}
            </span>
            <span className="inline-flex items-center gap-1 rounded bg-rose-500/20 px-1.5 py-0.5 font-medium text-rose-200">
              假引文 {summary.hallucinated}
            </span>
          </div>
        </div>
      </button>
    </section>
  );
}
