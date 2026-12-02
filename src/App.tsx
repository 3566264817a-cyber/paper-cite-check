import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  GitBranch,
  ListChecks,
  Table2,
  Wrench,
} from 'lucide-react';
import { AuditList } from './components/AuditList.tsx';
import { EvidenceMatrixView } from './components/EvidenceMatrixView.tsx';
import { EvolutionTimeline2D } from './components/EvolutionTimeline2D.tsx';
import { ForensicDetailPanel } from './components/ForensicDetailPanel.tsx';
import { HeaderBar } from './components/HeaderBar.tsx';
import { InputSidebar } from './components/InputSidebar.tsx';
import { KpiStrip } from './components/KpiStrip.tsx';
import type { StatusFilter } from './components/KpiStrip.tsx';
import { exportCleanBibtex } from './core/exporter.ts';
import { parseCitations } from './core/parser.ts';
import type {
  PresetCase,
  VerificationMode,
  VerificationResult,
} from './core/types.ts';
import {
  applyOfficialFix,
  computeAuditSummary,
  verifyCitationOffline,
  verifyCitations,
} from './core/verifier.ts';
import { PRESET_CASES } from './data/presets.ts';

type WorkspaceTab = 'audit' | 'timeline' | 'matrix';

function pickInitialSelectedId(results: VerificationResult[]): string | null {
  const retracted = results.find((r) => r.status === 'RETRACTED');
  if (retracted) return retracted.citation.id;
  const hallucinated = results.find((r) => r.status === 'HALLUCINATED');
  if (hallucinated) return hallucinated.citation.id;
  const mismatch = results.find((r) => r.status === 'MISMATCH');
  if (mismatch) return mismatch.citation.id;
  return results[0]?.citation.id ?? null;
}

function buildInitialState() {
  const defaultPreset = PRESET_CASES[0];
  const parsed = parseCitations(defaultPreset.content);
  const verified = parsed.map((c) => verifyCitationOffline(c));
  return {
    preset: defaultPreset,
    results: verified,
    selectedId: pickInitialSelectedId(verified),
  };
}

export default function App() {
  const initial = useMemo(() => buildInitialState(), []);

  const [activePresetId, setActivePresetId] = useState<string | null>(initial.preset.id);
  const [caseTitle, setCaseTitle] = useState<string>(initial.preset.name);
  const [rawInput, setRawInput] = useState<string>(initial.preset.content);
  const [mode, setMode] = useState<VerificationMode>('offline');
  const [results, setResults] = useState<VerificationResult[]>(initial.results);
  const [selectedId, setSelectedId] = useState<string | null>(initial.selectedId);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('audit');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [scanProgress, setScanProgress] = useState<{
    completed: number;
    total: number;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  // Live lightweight format detection on textarea input
  const liveParsed = useMemo(() => parseCitations(rawInput), [rawInput]);
  const detectedFormats = useMemo(
    () => Array.from(new Set(liveParsed.map((c) => c.format))),
    [liveParsed],
  );

  const summary = useMemo(() => computeAuditSummary(results), [results]);

  const filteredResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return results.filter((r) => {
      if (statusFilter === 'DANGER') {
        if (r.status !== 'RETRACTED' && r.status !== 'HALLUCINATED') return false;
      } else if (statusFilter !== 'ALL' && r.status !== statusFilter) {
        return false;
      }

      if (!q) return true;
      const haystack = [
        r.citation.title,
        r.citation.authors.join(' '),
        r.citation.doi ?? '',
        r.citation.journal,
        r.matchedRecord?.title ?? '',
        r.matchedRecord?.doi ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [results, statusFilter, searchQuery]);

  const selectedResult = useMemo(
    () => results.find((r) => r.citation.id === selectedId) ?? filteredResults[0] ?? null,
    [results, selectedId, filteredResults],
  );

  const runVerification = useCallback(
    async (text: string, verifyMode: VerificationMode) => {
      const parsed = parseCitations(text);
      if (parsed.length === 0) {
        setResults([]);
        setSelectedId(null);
        showToast('未识别出有效参考文献条目，请粘贴 BibTeX、GB/T 7714、IEEE 或 APA 列表');
        return;
      }

      setIsScanning(true);
      setScanProgress({ completed: 0, total: parsed.length });

      try {
        const verified = await verifyCitations(parsed, {
          mode: verifyMode,
          timeoutMs: 8000,
          onProgress: (completed, total) => {
            setScanProgress({ completed, total });
          },
        });
        setResults(verified);
        setSelectedId(pickInitialSelectedId(verified));
        const nextSummary = computeAuditSummary(verified);
        const danger = nextSummary.retracted + nextSummary.hallucinated;
        showToast(
          verifyMode === 'offline'
            ? `离线秒检完成：共 ${verified.length} 条，拦截 ${danger} 条高危雷区`
            : `Crossref + OpenAlex 联网实测完成：共 ${verified.length} 条，健康分 ${nextSummary.healthScore}/100`,
        );
      } finally {
        setIsScanning(false);
        setScanProgress(null);
      }
    },
    [showToast],
  );

  const handleSelectPreset = (preset: PresetCase) => {
    setActivePresetId(preset.id);
    setCaseTitle(preset.name);
    setRawInput(preset.content);
    setStatusFilter('ALL');
    setSearchQuery('');
    void runVerification(preset.content, mode);
  };

  const handleModeChange = (nextMode: VerificationMode) => {
    if (nextMode === mode) return;
    setMode(nextMode);
    if (rawInput.trim()) {
      void runVerification(rawInput, nextMode);
    }
  };

  const handleLoadFileContent = (content: string, filename: string) => {
    setActivePresetId(null);
    setCaseTitle(filename);
    setRawInput(content);
    setStatusFilter('ALL');
    setSearchQuery('');
    void runVerification(content, mode);
  };

  const handleApplyFix = (citationId: string) => {
    setResults((prev) =>
      prev.map((r) => (r.citation.id === citationId ? applyOfficialFix(r) : r)),
    );
    showToast('✨ 已按官方开放元数据档案自动修正该条引文！');
  };

  const handleApplyAllFixes = () => {
    let fixedCount = 0;
    setResults((prev) =>
      prev.map((r) => {
        if (r.status === 'MISMATCH' && r.matchedRecord && !r.matchedRecord.isRetracted) {
          fixedCount++;
          return applyOfficialFix(r);
        }
        return r;
      }),
    );
    if (fixedCount > 0) {
      showToast(`✨ 已批量按官方档案修正 ${fixedCount} 条错配引文！`);
    }
  };

  const handleToggleExclude = (citationId: string) => {
    setResults((prev) =>
      prev.map((r) =>
        r.citation.id === citationId
          ? { ...r, excludedFromExport: !r.excludedFromExport }
          : r,
      ),
    );
  };

  const handleQuickExportBib = () => {
    const bib = exportCleanBibtex(results, { autoRepairMismatch: true });
    const blob = new Blob([bib], { type: 'application/x-bibtex;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'papercitecheck-clean.bib';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);

    const blocked = summary.retracted + summary.hallucinated;
    showToast(
      `📦 已下载干净 papercitecheck-clean.bib（自动拦截剔除 ${blocked} 篇高危雷区）`,
    );
  };

  const handleFilterChange = (nextFilter: StatusFilter) => {
    setStatusFilter(nextFilter);
    if (activeTab !== 'audit') {
      setActiveTab('audit');
    }
  };

  const handleInspectFromOtherTab = (citationId: string) => {
    setSelectedId(citationId);
    setStatusFilter('ALL');
    setActiveTab('audit');
  };

  const exportableCount = results.filter(
    (r) => !r.excludedFromExport && r.status !== 'RETRACTED' && r.status !== 'HALLUCINATED',
  ).length;

  return (
    <div className="bg-radar-grid flex min-h-screen flex-col text-slate-100">
      <HeaderBar
        presets={PRESET_CASES}
        activePresetId={activePresetId}
        mode={mode}
        isScanning={isScanning}
        onSelectPreset={handleSelectPreset}
        onModeChange={handleModeChange}
        onQuickExportBib={handleQuickExportBib}
        verifiedCount={exportableCount}
      />

      {/* Floating Toast Notification */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl border border-emerald-500/45 bg-[#0F1D32]/95 px-4 py-2.5 text-xs font-semibold text-emerald-200 shadow-2xl shadow-slate-950/70 backdrop-blur-md"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}

      {/* Main Container */}
      <main className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col gap-3.5 px-4 py-3.5 lg:px-6">
        {/* Top Traffic-Light KPI Strip */}
        <KpiStrip
          summary={summary}
          activeFilter={statusFilter}
          onFilterChange={handleFilterChange}
        />

        {/* Workspace 12-Col Grid */}
        <div className="grid flex-1 grid-cols-1 gap-3.5 lg:grid-cols-12">
          {/* Left Input Sidebar (3 cols at desktop) */}
          <div className="lg:col-span-3">
            <InputSidebar
              rawInput={rawInput}
              detectedFormats={detectedFormats}
              parsedCount={liveParsed.length}
              mode={mode}
              isScanning={isScanning}
              scanProgress={scanProgress}
              onChangeInput={(val) => {
                setActivePresetId(null);
                setRawInput(val);
              }}
              onRunScan={() => void runVerification(rawInput, mode)}
              onLoadFileContent={handleLoadFileContent}
            />
          </div>

          {/* Right Analytical Workbench (9 cols at desktop) */}
          <section className="flex flex-col gap-3 lg:col-span-9">
            {/* Workspace View Switcher Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#111C2E]/90 px-3 py-2">
              <div className="flex flex-wrap items-center gap-1.5" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'audit'}
                  onClick={() => setActiveTab('audit')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                    activeTab === 'audit'
                      ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-400/45'
                      : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                  }`}
                >
                  <ListChecks className="h-3.5 w-3.5" />
                  <span>红绿灯体检清单 & 法医详情</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'timeline'}
                  onClick={() => setActiveTab('timeline')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                    activeTab === 'timeline'
                      ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-400/45'
                      : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                  }`}
                >
                  <GitBranch className="h-3.5 w-3.5" />
                  <span>2D 学术脉络时间轴</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'matrix'}
                  onClick={() => setActiveTab('matrix')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                    activeTab === 'matrix'
                      ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-400/45'
                      : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                  }`}
                >
                  <Table2 className="h-3.5 w-3.5" />
                  <span>综述证据矩阵 & 一键导出</span>
                </button>
              </div>

              {summary.mismatch > 0 && (
                <button
                  type="button"
                  onClick={handleApplyAllFixes}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/45 bg-amber-500/15 px-2.5 py-1.5 text-xs font-semibold text-amber-200 transition-colors hover:bg-amber-500/25 cursor-pointer"
                >
                  <Wrench className="h-3.5 w-3.5" />
                  <span>一键批量修正 {summary.mismatch} 条错配</span>
                </button>
              )}
            </div>

            {/* Active Tab Body */}
            {activeTab === 'audit' && (
              <div className="grid grid-cols-1 gap-3.5 xl:grid-cols-12">
                <div className="xl:col-span-5">
                  <AuditList
                    results={filteredResults}
                    selectedId={selectedResult?.citation.id ?? null}
                    filter={statusFilter}
                    searchQuery={searchQuery}
                    onSelect={(id) => setSelectedId(id)}
                    onFilterChange={setStatusFilter}
                    onSearchChange={setSearchQuery}
                  />
                </div>
                <div className="xl:col-span-7">
                  <ForensicDetailPanel
                    result={selectedResult}
                    onApplyFix={handleApplyFix}
                    onToggleExclude={handleToggleExclude}
                    onJumpToTimeline={() => setActiveTab('timeline')}
                  />
                </div>
              </div>
            )}

            {activeTab === 'timeline' && (
              <EvolutionTimeline2D
                results={results}
                selectedId={selectedResult?.citation.id ?? null}
                onSelectPaper={(id) => setSelectedId(id)}
                onInspectDetail={handleInspectFromOtherTab}
              />
            )}

            {activeTab === 'matrix' && (
              <EvidenceMatrixView
                results={results}
                summary={summary}
                caseTitle={caseTitle}
                onSelectInspect={handleInspectFromOtherTab}
                onApplyFix={handleApplyFix}
              />
            )}
          </section>
        </div>
      </main>

      {/* Clean Compliance Footer */}
      <footer className="border-t border-slate-800/80 bg-[#080E1A]/90 px-4 py-2.5 text-[11px] text-slate-400 lg:px-6">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2">
          <span>
            🛡️ PaperCiteCheck · 开源论文假引文与撤稿防火墙 — 100% 仅使用 Crossref / OpenAlex 官方开放元数据，严禁付费墙绕过与盗版 PDF 灰产
          </span>
          <a
            href="https://github.com/3566264817a-cyber/paper-cite-check"
            target="_blank"
            rel="noreferrer"
            className="font-mono text-cyan-400 hover:underline"
          >
            github.com/3566264817a-cyber/paper-cite-check
          </a>
        </div>
      </footer>
    </div>
  );
}
