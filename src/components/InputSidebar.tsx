import { useRef, useState } from 'react';
import type { DragEvent } from 'react';
import {
  FileText,
  Loader2,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type { CitationFormat, VerificationMode } from '../core/types.ts';

interface InputSidebarProps {
  rawInput: string;
  detectedFormats: CitationFormat[];
  parsedCount: number;
  mode: VerificationMode;
  isScanning: boolean;
  scanProgress: { completed: number; total: number } | null;
  onChangeInput: (text: string) => void;
  onRunScan: () => void;
  onLoadFileContent: (text: string, filename: string) => void;
}

export function InputSidebar({
  rawInput,
  detectedFormats,
  parsedCount,
  mode,
  isScanning,
  scanProgress,
  onChangeInput,
  onRunScan,
  onLoadFileContent,
}: InputSidebarProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [loadedFilename, setLoadedFilename] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFiles = (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      if (content.trim()) {
        setLoadedFilename(file.name);
        onLoadFileContent(content, file.name);
      }
    };
    reader.readAsText(file);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    handleFiles(e.dataTransfer.files);
  };

  return (
    <aside className="flex flex-col rounded-xl border border-slate-800 bg-[#111C2E]/90 p-3.5 shadow-xl shadow-slate-950/40">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-cyan-400" />
          <h2 className="text-sm font-bold text-white">参考文献投喂区</h2>
        </div>
        <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-300 tabular-nums">
          已识别 {parsedCount} 条
        </span>
      </div>

      {/* Drag & Drop File Upload Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
        }}
        className={`mt-2.5 flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-dashed px-3 py-2 text-xs transition-all ${
          isDragging
            ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
            : 'border-slate-700 bg-slate-900/60 text-slate-300 hover:border-cyan-500/50 hover:bg-slate-900'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Upload className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
          <span className="truncate">
            {loadedFilename
              ? `已载入：${loadedFilename}`
              : '拖入或点击上传 .bib / .txt / .md'}
          </span>
        </div>
        <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
          本地解析
        </span>
        <input
          ref={fileInputRef}
          type="file"
          accept=".bib,.txt,.md,.tex,.ris"
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
        />
      </div>

      {/* Format Auto-Detection Chips */}
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] text-slate-400">检出格式：</span>
        {detectedFormats.length > 0 ? (
          detectedFormats.map((fmt) => (
            <span
              key={fmt}
              className="rounded border border-cyan-500/30 bg-cyan-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-300"
            >
              {fmt}
            </span>
          ))
        ) : (
          <span className="text-[11px] text-slate-500">支持 BibTeX / GB/T 7714 / IEEE / APA</span>
        )}
      </div>

      {/* Dirty Citation Textarea */}
      <div className="relative mt-2.5 flex-1">
        <textarea
          value={rawInput}
          onChange={(e) => {
            setLoadedFilename(null);
            onChangeInput(e.target.value);
          }}
          spellCheck={false}
          aria-label="粘贴参考文献文本"
          placeholder="直接粘贴你的 BibTeX、GB/T 7714 中文国标、IEEE/APA 参考文献或 Markdown 草稿..."
          className="h-[340px] w-full resize-none rounded-lg border border-slate-700/80 bg-[#080E1A] p-3 font-mono text-[11.5px] leading-relaxed text-slate-200 placeholder-slate-500 focus:border-cyan-500/70 focus:outline-none focus:ring-1 focus:ring-cyan-500/30 lg:h-[405px]"
        />
      </div>

      {/* Action Footer */}
      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          onClick={onRunScan}
          disabled={isScanning || !rawInput.trim()}
          className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-emerald-500 to-cyan-500 px-3.5 py-2.5 text-xs font-bold text-slate-950 shadow-lg shadow-emerald-950/40 transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
        >
          {isScanning ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>
                {scanProgress
                  ? `核验中 (${scanProgress.completed}/${scanProgress.total})...`
                  : '照妖核验中...'}
              </span>
            </>
          ) : (
            <>
              <Search className="h-4 w-4" />
              <span>
                {mode === 'offline'
                  ? '5 秒离线照妖体检'
                  : '联网 Crossref + OpenAlex 实测'}
              </span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            setLoadedFilename(null);
            onChangeInput('');
          }}
          disabled={isScanning || !rawInput}
          title="清空输入框"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-700/80 bg-slate-900 text-slate-400 transition-colors hover:border-rose-500/50 hover:text-rose-300 disabled:opacity-40 cursor-pointer"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>

      {/* Helper tip */}
      <p className="mt-2.5 flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-400">
        <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
        <span>
          粘贴杂乱草稿无需手调格式，引擎自动抽取作者、年份与 DOI；离线模式秒出结果，切换「联网 API」可实查全球任意论文！
        </span>
      </p>
    </aside>
  );
}
