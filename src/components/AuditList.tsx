import {
  AlertTriangle,
  CheckCircle2,
  Filter,
  ShieldAlert,
  Skull,
  Wrench,
} from 'lucide-react';
import type { VerificationResult, VerificationStatus } from '../core/types.ts';
import type { StatusFilter } from './KpiStrip.tsx';

interface AuditListProps {
  results: VerificationResult[];
  selectedId: string | null;
  filter: StatusFilter;
  searchQuery: string;
  onSelect: (id: string) => void;
  onFilterChange: (filter: StatusFilter) => void;
  onSearchChange: (q: string) => void;
}

const STATUS_STYLE: Record<
  VerificationStatus,
  {
    label: string;
    shortTag: string;
    border: string;
    pill: string;
    accentBar: string;
  }
> = {
  VERIFIED: {
    label: '真实已核验',
    shortTag: '✅ VERIFIED',
    border: 'border-emerald-500/25 hover:border-emerald-400/50',
    pill: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    accentBar: 'bg-emerald-400',
  },
  MISMATCH: {
    label: '元数据错配',
    shortTag: '⚠️ MISMATCH',
    border: 'border-amber-500/30 hover:border-amber-400/60',
    pill: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
    accentBar: 'bg-amber-400',
  },
  RETRACTED: {
    label: '已撤稿高危',
    shortTag: '☠️ RETRACTED',
    border: 'border-rose-500/45 hover:border-rose-400/80',
    pill: 'bg-rose-500/20 text-rose-200 border-rose-500/50',
    accentBar: 'bg-rose-500',
  },
  HALLUCINATED: {
    label: 'AI 疑似假引文',
    shortTag: '🚨 HALLUCINATED',
    border: 'border-rose-500/45 hover:border-rose-400/80',
    pill: 'bg-rose-500/20 text-rose-200 border-rose-500/50',
    accentBar: 'bg-rose-500',
  },
};

function StatusIcon({ status }: { status: VerificationStatus }) {
  switch (status) {
    case 'VERIFIED':
      return <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />;
    case 'MISMATCH':
      return <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />;
    case 'RETRACTED':
      return <Skull className="h-3.5 w-3.5 text-rose-400" />;
    case 'HALLUCINATED':
      return <ShieldAlert className="h-3.5 w-3.5 text-rose-400" />;
  }
}

export function AuditList({
  results,
  selectedId,
  filter,
  searchQuery,
  onSelect,
  onFilterChange,
  onSearchChange,
}: AuditListProps) {
  const filterTabs: Array<{ id: StatusFilter; label: string }> = [
    { id: 'ALL', label: '全部' },
    { id: 'DANGER', label: '高危拦截' },
    { id: 'MISMATCH', label: '错配待修' },
    { id: 'VERIFIED', label: '绿灯通过' },
  ];

  return (
    <div className="flex flex-col rounded-xl border border-slate-800 bg-[#111C2E]/85">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/90 px-3.5 py-2.5">
        <div className="flex items-center gap-1">
          <Filter className="mr-1 h-3.5 w-3.5 text-slate-400" />
          {filterTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onFilterChange(tab.id)}
              className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                filter === tab.id
                  ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-500/40'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <input
          type="search"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="搜索标题 / 作者 / DOI..."
          aria-label="筛选参考文献列表"
          className="w-44 rounded-md border border-slate-700/80 bg-[#080E1A] px-2.5 py-1 text-xs text-slate-200 placeholder-slate-500 focus:border-cyan-500/60 focus:outline-none"
        />
      </div>

      {/* Scrollable Citation Cards */}
      <div className="max-h-[495px] space-y-2 overflow-y-auto p-3">
        {results.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center text-xs text-slate-400">
            <p className="font-medium text-slate-300">当前筛选条件下暂无文献条目</p>
            <button
              type="button"
              onClick={() => {
                onFilterChange('ALL');
                onSearchChange('');
              }}
              className="mt-2 rounded-md border border-slate-700 bg-slate-800 px-3 py-1 text-xs text-cyan-300 hover:bg-slate-700 cursor-pointer"
            >
              显示全部文献
            </button>
          </div>
        ) : (
          results.map((item) => {
            const style = STATUS_STYLE[item.status];
            const active = selectedId === item.citation.id;
            const authorSummary =
              item.citation.authors.length > 0
                ? item.citation.authors.slice(0, 2).join(', ') +
                  (item.citation.authors.length > 2 ? ' et al.' : '')
                : '未解析作者';

            return (
              <button
                key={item.citation.id}
                type="button"
                onClick={() => onSelect(item.citation.id)}
                className={`group relative flex w-full flex-col gap-1.5 overflow-hidden rounded-lg border p-3 pl-4 text-left transition-all cursor-pointer ${
                  active
                    ? 'border-cyan-400/75 bg-slate-800/90 ring-1 ring-cyan-400/35 shadow-md shadow-cyan-950/30'
                    : `bg-[#0B1323]/90 ${style.border}`
                }`}
              >
                {/* Left Traffic-Light Indicator Bar */}
                <span
                  className={`absolute inset-y-0 left-0 w-1 ${style.accentBar}`}
                />

                {/* Top Meta Row */}
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[11px] font-bold text-slate-400">
                      [{item.citation.index}]
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10.5px] font-bold ${style.pill}`}
                    >
                      <StatusIcon status={item.status} />
                      <span>{style.label}</span>
                    </span>
                    {item.repairedFromMismatch && (
                      <span className="inline-flex items-center gap-1 rounded border border-cyan-500/35 bg-cyan-500/15 px-1.5 py-0.5 text-[10px] font-medium text-cyan-200">
                        <Wrench className="h-2.5 w-2.5" />
                        已修正
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="rounded bg-slate-800/90 px-1.5 py-0.5 text-[10px] font-medium text-slate-400">
                      {item.citation.format}
                    </span>
                    {item.citation.year && (
                      <span className="font-mono text-[11px] font-semibold text-slate-300">
                        {item.citation.year}
                      </span>
                    )}
                  </div>
                </div>

                {/* Title */}
                <h3 className="line-clamp-2 text-xs font-semibold leading-snug text-slate-100 group-hover:text-white">
                  {item.citation.title}
                </h3>

                {/* Author + DOI + Plain Hint */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                  <span className="truncate max-w-[210px]">{authorSummary}</span>
                  <span className="truncate font-mono text-[10.5px] text-slate-500">
                    {item.citation.doi ? `DOI: ${item.citation.doi}` : '缺失 DOI'}
                  </span>
                </div>

                {item.status !== 'VERIFIED' && (
                  <p
                    className={`mt-0.5 line-clamp-1 text-[11px] font-medium ${
                      item.status === 'MISMATCH'
                        ? 'text-amber-300/95'
                        : 'text-rose-300/95'
                    }`}
                  >
                    {item.plainSummary}
                  </p>
                )}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
