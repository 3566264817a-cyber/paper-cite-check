import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ExternalLink,
  GitBranch,
  ShieldAlert,
  ShieldCheck,
  Skull,
} from 'lucide-react';
import {
  DOMAIN_COLORS,
  DOMAIN_ORDER,
  LINEAGE_EDGES,
  normalizeDoiKey,
} from '../core/benchmarkDb.ts';
import type { PaperDomain, VerificationResult } from '../core/types.ts';

interface EvolutionTimeline2DProps {
  results: VerificationResult[];
  selectedId: string | null;
  onSelectPaper: (id: string) => void;
  onInspectDetail: (id: string) => void;
}

interface PositionedNode {
  result: VerificationResult;
  doiKey: string;
  year: number;
  domain: PaperDomain;
  x: number;
  y: number;
  shortAuthor: string;
  shortTitle: string;
  labelAbove: boolean;
}

export function EvolutionTimeline2D({
  results,
  selectedId,
  onSelectPaper,
  onInspectDetail,
}: EvolutionTimeline2DProps) {
  const [domainFilter, setDomainFilter] = useState<'ALL' | PaperDomain>('ALL');
  const [hoveredEdge, setHoveredEdge] = useState<string | null>(null);

  // Split legitimate scientific lineage papers from quarantined threats
  const { timelineItems, quarantinedItems, activeDomains } = useMemo(() => {
    const clean: VerificationResult[] = [];
    const quarantined: VerificationResult[] = [];
    const domainsSet = new Set<PaperDomain>();

    for (const r of results) {
      if (r.status === 'RETRACTED' || r.status === 'HALLUCINATED') {
        quarantined.push(r);
      } else {
        const domain = r.matchedRecord?.domain ?? '通用/跨学科';
        domainsSet.add(domain);
        if (domainFilter === 'ALL' || domainFilter === domain) {
          clean.push(r);
        }
      }
    }

    const orderedDomains = DOMAIN_ORDER.filter((d) => domainsSet.has(d));
    return {
      timelineItems: clean,
      quarantinedItems: quarantined,
      activeDomains: orderedDomains,
    };
  }, [results, domainFilter]);

  // Compute crisp non-overlapping 2D layout coordinates
  const layout = useMemo(() => {
    const svgWidth = 980;
    const leftMargin = 128;
    const rightMargin = 58;
    const topPadding = 58;
    const laneHeight = 112;

    const lanes = DOMAIN_ORDER.filter((d) =>
      timelineItems.some((item) => (item.matchedRecord?.domain ?? '通用/跨学科') === d),
    );
    const effectiveLanes: PaperDomain[] = lanes.length > 0 ? lanes : ['通用/跨学科'];
    const svgHeight = Math.max(250, topPadding + effectiveLanes.length * laneHeight + 46);

    // Sort chronologically and assign evenly-spaced rank X coordinates blended with true year progression
    // so papers from 1942..2024 never overlap visually while strictly preserving chronological order!
    const sorted = [...timelineItems].sort((a, b) => {
      const ya = a.matchedRecord?.year ?? a.citation.year ?? 2000;
      const yb = b.matchedRecord?.year ?? b.citation.year ?? 2000;
      if (ya !== yb) return ya - yb;
      return a.citation.index - b.citation.index;
    });

    const uniqueYears = Array.from(
      new Set(sorted.map((item) => item.matchedRecord?.year ?? item.citation.year ?? 2000)),
    ).sort((a, b) => a - b);

    const usableW = svgWidth - leftMargin - rightMargin;
    const yearToX = new Map<number, number>();
    if (uniqueYears.length === 1) {
      yearToX.set(uniqueYears[0], leftMargin + usableW * 0.45);
    } else {
      const minY = uniqueYears[0];
      const maxY = uniqueYears[uniqueYears.length - 1];
      const span = Math.max(1, maxY - minY);
      uniqueYears.forEach((yr, idx) => {
        const rankRatio = idx / (uniqueYears.length - 1);
        const linearRatio = (yr - minY) / span;
        // 72% rank spacing + 28% proportional chronological spacing = crisp readability + true era rhythm
        const blended = 0.72 * rankRatio + 0.28 * linearRatio;
        yearToX.set(yr, Math.round(leftMargin + blended * usableW));
      });
    }

    // Track per-lane count to alternate label vertical placement if close
    const lanePerYearCount = new Map<string, number>();
    const laneNodeCounter = new Map<PaperDomain, number>();

    const nodes: PositionedNode[] = sorted.map((item) => {
      const rec = item.matchedRecord;
      const year = rec?.year ?? item.citation.year ?? 2000;
      const domain: PaperDomain = rec?.domain ?? '通用/跨学科';
      const laneIdx = Math.max(0, effectiveLanes.indexOf(domain));
      const baseY = topPadding + laneIdx * laneHeight + laneHeight * 0.5;

      const key = `${domain}-${year}`;
      const sameYearIdx = lanePerYearCount.get(key) ?? 0;
      lanePerYearCount.set(key, sameYearIdx + 1);

      const laneOrderIdx = laneNodeCounter.get(domain) ?? 0;
      laneNodeCounter.set(domain, laneOrderIdx + 1);

      // Slight horizontal/vertical offset if two papers share identical year in same lane
      const x = Math.min(svgWidth - rightMargin, (yearToX.get(year) ?? leftMargin) + sameYearIdx * 28);
      const y = baseY + (sameYearIdx % 2 === 0 ? 0 : -16);

      const firstAuthorRaw = rec?.authors[0] ?? item.citation.authors[0] ?? 'Unknown';
      const shortAuthor = firstAuthorRaw.includes(',')
        ? firstAuthorRaw.split(',')[0].trim()
        : firstAuthorRaw.split(/\s+/).slice(-1)[0] || firstAuthorRaw;

      const fullTitle = rec?.title ?? item.citation.title;
      const shortTitle =
        fullTitle.length > 26 ? `${fullTitle.slice(0, 24)}…` : fullTitle;

      return {
        result: item,
        doiKey: normalizeDoiKey(rec?.doi ?? item.citation.doi),
        year,
        domain,
        x,
        y,
        shortAuthor,
        shortTitle,
        labelAbove: laneOrderIdx % 2 === 1,
      };
    });

    const nodeByDoi = new Map<string, PositionedNode>();
    for (const node of nodes) {
      if (node.doiKey) nodeByDoi.set(node.doiKey, node);
    }

    // Build curated lineage edges between present verified/matched nodes
    const edges: Array<{
      id: string;
      from: PositionedNode;
      to: PositionedNode;
      relation: string;
      curated: boolean;
    }> = [];
    const connectedPairs = new Set<string>();

    for (const edge of LINEAGE_EDGES) {
      const from = nodeByDoi.get(normalizeDoiKey(edge.fromDoi));
      const to = nodeByDoi.get(normalizeDoiKey(edge.toDoi));
      if (from && to && from.result.citation.id !== to.result.citation.id) {
        const pairKey = `${from.result.citation.id}->${to.result.citation.id}`;
        connectedPairs.add(pairKey);
        edges.push({
          id: pairKey,
          from,
          to,
          relation: edge.relation,
          curated: true,
        });
      }
    }

    // Add gentle sequential backbone connections within each domain lane when not already linked
    for (const lane of effectiveLanes) {
      const laneNodes = nodes.filter((n) => n.domain === lane);
      for (let i = 0; i < laneNodes.length - 1; i++) {
        const a = laneNodes[i];
        const b = laneNodes[i + 1];
        const pairKey = `${a.result.citation.id}->${b.result.citation.id}`;
        if (!connectedPairs.has(pairKey)) {
          edges.push({
            id: pairKey,
            from: a,
            to: b,
            relation: `${a.year} → ${b.year} 同领域演进`,
            curated: false,
          });
        }
      }
    }

    const yearTicks = uniqueYears.map((yr) => ({
      year: yr,
      x: yearToX.get(yr) ?? leftMargin,
    }));

    return {
      svgWidth,
      svgHeight,
      leftMargin,
      topPadding,
      laneHeight,
      effectiveLanes,
      nodes,
      edges,
      yearTicks,
    };
  }, [timelineItems]);

  const activeSelected =
    results.find((r) => r.citation.id === selectedId) ??
    timelineItems[timelineItems.length - 1] ??
    quarantinedItems[0] ??
    null;

  return (
    <div className="space-y-3.5">
      {/* Top Timeline Header & Domain Filter */}
      <div className="rounded-xl border border-slate-800 bg-[#111C2E]/90 p-4 shadow-xl shadow-slate-950/40">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <GitBranch className="h-4 w-4 text-cyan-400" />
              <h2 className="text-sm font-bold text-white">
                2D 学术脉络演进时间轴（仅纳入真实核验文献）
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              按年份与学科泳道清晰呈现真实理论演进路径；已撤稿与 AI 捏造假引文被自动红盾剥离至下方隔离栏，绝不污染综述脉络。
            </p>
          </div>

          {/* Domain Swimlane Filter */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setDomainFilter('ALL')}
              className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                domainFilter === 'ALL'
                  ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200'
                  : 'border-slate-700 bg-slate-900/70 text-slate-400 hover:text-slate-200'
              }`}
            >
              全部领域 ({results.length - quarantinedItems.length})
            </button>
            {activeDomains.map((dom) => (
              <button
                key={dom}
                type="button"
                onClick={() => setDomainFilter(domainFilter === dom ? 'ALL' : dom)}
                className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                  domainFilter === dom
                    ? 'border-cyan-400/60 bg-cyan-500/15 text-white'
                    : 'border-slate-700 bg-slate-900/70 text-slate-300 hover:border-slate-600'
                }`}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: DOMAIN_COLORS[dom].dot }}
                />
                <span>{dom}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Crisp 2D SVG Timeline Canvas */}
        <div className="mt-3 overflow-x-auto rounded-lg border border-slate-800/90 bg-[#080F1D] p-2">
          {layout.nodes.length === 0 ? (
            <div className="flex h-48 items-center justify-center text-xs text-slate-400">
              当前暂无通过核验的文献节点可绘制演进脉络
            </div>
          ) : (
            <svg
              viewBox={`0 0 ${layout.svgWidth} ${layout.svgHeight}`}
              className="h-auto w-full min-w-[740px] select-none"
              role="img"
              aria-label="2D 学术脉络演进时间轴"
            >
              <defs>
                <marker
                  id="arrow-curated"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#38bdf8" />
                </marker>
                <marker
                  id="arrow-soft"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="5"
                  markerHeight="5"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 2 L 8 5 L 0 8 z" fill="#475569" />
                </marker>
                <filter id="node-glow" x="-40%" y="-40%" width="180%" height="180%">
                  <feGaussianBlur stdDeviation="3.5" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {/* Top Year Axis Bar */}
              <line
                x1={layout.leftMargin - 14}
                y1={32}
                x2={layout.svgWidth - 28}
                y2={32}
                stroke="#1e293b"
                strokeWidth="1.5"
              />
              {layout.yearTicks.map((tick) => (
                <g key={tick.year}>
                  <line
                    x1={tick.x}
                    y1={32}
                    x2={tick.x}
                    y2={layout.svgHeight - 16}
                    stroke="#1e293b"
                    strokeDasharray="3 4"
                    strokeWidth="1"
                  />
                  <rect
                    x={tick.x - 22}
                    y={10}
                    width={44}
                    height={18}
                    rx={4}
                    fill="#0f172a"
                    stroke="#334155"
                    strokeWidth="1"
                  />
                  <text
                    x={tick.x}
                    y={23}
                    textAnchor="middle"
                    fill="#cbd5e1"
                    fontSize="10.5"
                    fontWeight="700"
                    fontFamily="ui-monospace, SFMono-Regular, monospace"
                  >
                    {tick.year}
                  </text>
                </g>
              ))}

              {/* Domain Swimlanes */}
              {layout.effectiveLanes.map((lane, idx) => {
                const laneTop = layout.topPadding + idx * layout.laneHeight;
                const centerY = laneTop + layout.laneHeight * 0.5;
                const color = DOMAIN_COLORS[lane].dot;
                return (
                  <g key={lane}>
                    <rect
                      x={12}
                      y={laneTop + 6}
                      width={layout.svgWidth - 24}
                      height={layout.laneHeight - 12}
                      rx={10}
                      fill={idx % 2 === 0 ? 'rgba(15, 23, 42, 0.55)' : 'rgba(15, 23, 42, 0.3)'}
                      stroke="rgba(51, 65, 85, 0.45)"
                      strokeWidth="1"
                    />
                    <circle cx={28} cy={centerY} r={4.5} fill={color} />
                    <text
                      x={39}
                      y={centerY + 4}
                      fill="#e2e8f0"
                      fontSize="11.5"
                      fontWeight="700"
                    >
                      {lane}
                    </text>
                  </g>
                );
              })}

              {/* Smooth Cubic Bezier Evolution Edges */}
              {layout.edges.map((edge) => {
                const dx = Math.max(40, (edge.to.x - edge.from.x) * 0.48);
                const startX = edge.from.x + 12;
                const endX = edge.to.x - 14;
                const pathD = `M ${startX} ${edge.from.y} C ${startX + dx} ${edge.from.y}, ${endX - dx} ${edge.to.y}, ${endX} ${edge.to.y}`;
                const isHovered = hoveredEdge === edge.id;
                const midX = (startX + endX) / 2;
                const midY = (edge.from.y + edge.to.y) / 2 - 8;

                return (
                  <g
                    key={edge.id}
                    onMouseEnter={() => setHoveredEdge(edge.id)}
                    onMouseLeave={() => setHoveredEdge(null)}
                    className="cursor-pointer"
                  >
                    <path
                      d={pathD}
                      fill="none"
                      stroke={
                        isHovered
                          ? '#22d3ee'
                          : edge.curated
                            ? DOMAIN_COLORS[edge.to.domain].stroke
                            : '#475569'
                      }
                      strokeWidth={isHovered ? 2.6 : edge.curated ? 2 : 1.3}
                      strokeOpacity={isHovered ? 1 : edge.curated ? 0.72 : 0.45}
                      strokeDasharray={edge.curated ? undefined : '5 4'}
                      markerEnd={edge.curated ? 'url(#arrow-curated)' : 'url(#arrow-soft)'}
                    />
                    {isHovered && (
                      <g>
                        <rect
                          x={midX - 66}
                          y={midY - 13}
                          width={132}
                          height={20}
                          rx={5}
                          fill="#0f172a"
                          stroke="#22d3ee"
                          strokeWidth="1"
                        />
                        <text
                          x={midX}
                          y={midY + 1}
                          textAnchor="middle"
                          fill="#a5f3fc"
                          fontSize="10"
                          fontWeight="600"
                        >
                          {edge.relation}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}

              {/* Interactive Verified / Mismatch Paper Nodes */}
              {layout.nodes.map((node) => {
                const isSelected = activeSelected?.citation.id === node.result.citation.id;
                const isMismatch = node.result.status === 'MISMATCH';
                const domainStroke = isMismatch
                  ? '#f59e0b'
                  : DOMAIN_COLORS[node.domain].stroke;
                const labelY = node.labelAbove ? node.y - 24 : node.y + 27;
                const subY = node.labelAbove ? node.y - 12 : node.y + 39;

                return (
                  <g
                    key={node.result.citation.id}
                    onClick={() => onSelectPaper(node.result.citation.id)}
                    className="cursor-pointer"
                  >
                    {/* Outer Focus Halo */}
                    {isSelected && (
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={17}
                        fill="rgba(56, 189, 248, 0.16)"
                        stroke="#38bdf8"
                        strokeWidth="1.5"
                      />
                    )}

                    {/* Node Circle */}
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={10.5}
                      fill="#0b1120"
                      stroke={domainStroke}
                      strokeWidth={isSelected ? 3 : 2.3}
                      strokeDasharray={isMismatch ? '3 2' : undefined}
                      filter={isSelected ? 'url(#node-glow)' : undefined}
                    />
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={4}
                      fill={isMismatch ? '#fbbf24' : '#34d399'}
                    />

                    {/* Index badge inside/above */}
                    <text
                      x={node.x}
                      y={labelY}
                      textAnchor="middle"
                      fill={isSelected ? '#ffffff' : '#e2e8f0'}
                      fontSize="11"
                      fontWeight="700"
                    >
                      {node.shortAuthor} ({node.year})
                    </text>
                    <text
                      x={node.x}
                      y={subY}
                      textAnchor="middle"
                      fill={isMismatch ? '#fcd34d' : '#94a3b8'}
                      fontSize="9.5"
                    >
                      {isMismatch ? '⚠ 错配待修 · ' : ''}
                      {node.shortTitle}
                    </text>
                  </g>
                );
              })}
            </svg>
          )}
        </div>

        {/* Selected Node Quick Evidence Card */}
        {activeSelected && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-700/80 bg-[#0A1324] px-3.5 py-2.5">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                {activeSelected.status === 'VERIFIED' ? (
                  <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[11px] font-bold text-emerald-300">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    已核验里程碑
                  </span>
                ) : activeSelected.status === 'MISMATCH' ? (
                  <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-[11px] font-bold text-amber-300">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    元数据错配（可一键修复）
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded bg-rose-500/20 px-1.5 py-0.5 text-[11px] font-bold text-rose-200">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    已红盾隔离雷区
                  </span>
                )}
                <span className="truncate text-xs font-bold text-white">
                  {activeSelected.matchedRecord?.title ?? activeSelected.citation.title}
                </span>
              </div>
              <p className="mt-1 line-clamp-1 text-xs text-slate-400">
                {activeSelected.matchedRecord?.evidenceSummary ?? activeSelected.plainSummary}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {activeSelected.matchedRecord?.doi && (
                <a
                  href={`https://doi.org/${activeSelected.matchedRecord.doi}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 font-mono text-[11px] text-cyan-300 hover:border-cyan-500/50"
                >
                  <span>{activeSelected.matchedRecord.doi}</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
              <button
                type="button"
                onClick={() => onInspectDetail(activeSelected.citation.id)}
                className="inline-flex items-center gap-1 rounded-md border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25 cursor-pointer"
              >
                <span>法医详情</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Dedicated Red-Shield Quarantine Rail for Retracted & Hallucinated Papers */}
      <div
        className={`rounded-xl border p-4 ${
          quarantinedItems.length > 0
            ? 'border-rose-500/45 bg-rose-950/20'
            : 'border-emerald-500/30 bg-emerald-950/15'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {quarantinedItems.length > 0 ? (
              <ShieldAlert className="h-4 w-4 text-rose-400" />
            ) : (
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
            )}
            <h3
              className={`text-xs font-bold ${
                quarantinedItems.length > 0 ? 'text-rose-200' : 'text-emerald-200'
              }`}
            >
              {quarantinedItems.length > 0
                ? `🛡️ 红盾隔离雷区（已拦截 ${quarantinedItems.length} 篇撤稿/假引文，严禁混入上方学术脉络）`
                : '🛡️ 红盾隔离雷区：0 篇高危拦截，当前参考文献学术脉络纯净合规！'}
            </h3>
          </div>
          <span className="text-[11px] text-slate-400">
            点击任意红盾卡片可查看详细撤稿通告或假引文破绽
          </span>
        </div>

        {quarantinedItems.length > 0 && (
          <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-3">
            {quarantinedItems.map((item) => (
              <button
                key={item.citation.id}
                type="button"
                onClick={() => onInspectDetail(item.citation.id)}
                className="flex flex-col gap-1.5 rounded-lg border border-rose-500/45 bg-[#190D16]/90 p-3 text-left transition-all hover:border-rose-400 hover:bg-[#23101D] cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 rounded bg-rose-500/25 px-1.5 py-0.5 text-[10.5px] font-bold text-rose-200">
                    {item.status === 'RETRACTED' ? (
                      <>
                        <Skull className="h-3 w-3" />
                        ☠️ 已撤稿高危隔离
                      </>
                    ) : (
                      <>
                        <ShieldAlert className="h-3 w-3" />
                        🚨 AI 假引文隔离
                      </>
                    )}
                  </span>
                  <span className="font-mono text-[10.5px] text-rose-300/80">
                    [{item.citation.index}] {item.citation.year ?? '未知'}
                  </span>
                </div>
                <p className="line-clamp-2 text-xs font-semibold text-rose-50">
                  {item.citation.title}
                </p>
                <p className="line-clamp-1 font-mono text-[10.5px] text-rose-300/80">
                  {item.citation.doi ? `DOI: ${item.citation.doi}` : '无有效 DOI'}
                </p>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
