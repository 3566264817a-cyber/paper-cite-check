import {
  Cpu,
  Download,
  Globe,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import type { PresetCase, VerificationMode } from '../core/types.ts';

interface HeaderBarProps {
  presets: PresetCase[];
  activePresetId: string | null;
  mode: VerificationMode;
  isScanning: boolean;
  onSelectPreset: (preset: PresetCase) => void;
  onModeChange: (mode: VerificationMode) => void;
  onQuickExportBib: () => void;
  verifiedCount: number;
}

export function HeaderBar({
  presets,
  activePresetId,
  mode,
  isScanning,
  onSelectPreset,
  onModeChange,
  onQuickExportBib,
  verifiedCount,
}: HeaderBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-[#0B1120]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 lg:px-6">
        {/* Brand Identity */}
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-500/40 bg-emerald-500/15 shadow-lg shadow-emerald-950/50">
            <ShieldCheck className="h-5 w-5 text-emerald-400" />
          </div>
          <div className="leading-tight">
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold tracking-tight text-white">
                PaperCiteCheck
              </h1>
              <span className="rounded-md border border-cyan-500/30 bg-cyan-500/10 px-1.5 py-0.5 text-[11px] font-medium text-cyan-300">
                论文假引文与撤稿照妖镜
              </span>
            </div>
            <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-400">
              <Lock className="h-3 w-3 text-emerald-400" />
              <span>100% 开放元数据合规 · 仅对接 Crossref / OpenAlex 官方接口</span>
            </p>
          </div>
        </div>

        {/* Preset Quick Switcher */}
        <div className="flex flex-wrap items-center gap-1.5">
          {presets.map((preset) => {
            const active = activePresetId === preset.id;
            const dotColor =
              preset.badgeTone === 'danger'
                ? 'bg-rose-400'
                : preset.badgeTone === 'warning'
                  ? 'bg-amber-400'
                  : 'bg-emerald-400';
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onSelectPreset(preset)}
                disabled={isScanning}
                className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                  active
                    ? 'border-cyan-400/60 bg-cyan-500/15 text-white shadow-sm shadow-cyan-950/40'
                    : 'border-slate-700/80 bg-slate-900/70 text-slate-300 hover:border-slate-600 hover:bg-slate-800/80 hover:text-white'
                }`}
                title={preset.description}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${dotColor}`} />
                <span>{preset.shortLabel}</span>
              </button>
            );
          })}
        </div>

        {/* Right Controls: Verification Mode Toggle + Quick Export */}
        <div className="flex items-center gap-2">
          <div
            className="flex items-center rounded-lg border border-slate-700/80 bg-slate-900/90 p-0.5"
            role="group"
            aria-label="核验模式切换"
          >
            <button
              type="button"
              onClick={() => onModeChange('offline')}
              disabled={isScanning}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-all cursor-pointer ${
                mode === 'offline'
                  ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
              title="使用内置开放元数据基准库，零延迟离线秒检"
            >
              <Cpu className="h-3.5 w-3.5" />
              <span>离线基准</span>
            </button>
            <button
              type="button"
              onClick={() => onModeChange('online')}
              disabled={isScanning}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-all cursor-pointer ${
                mode === 'online'
                  ? 'bg-cyan-500/20 text-cyan-300 ring-1 ring-cyan-500/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
              title="实时调用 Crossref 与 OpenAlex 官方开放 API 核验任意 DOI 与标题"
            >
              <Globe className="h-3.5 w-3.5" />
              <span>联网 API</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onQuickExportBib}
            disabled={verifiedCount === 0}
            className="flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 transition-all hover:bg-emerald-500/25 hover:text-white disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
            title="自动剔除撤稿与假引文，下载干净可用的 .bib 文件"
          >
            <Download className="h-3.5 w-3.5" />
            <span>导出干净 .bib</span>
          </button>
        </div>
      </div>
    </header>
  );
}
