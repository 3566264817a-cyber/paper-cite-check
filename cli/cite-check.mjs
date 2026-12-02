#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { parseCitations } from '../src/core/parser.ts';
import { computeAuditSummary, verifyCitations } from '../src/core/verifier.ts';
import {
  exportCleanBibtex,
  exportJsonReport,
  exportMarkdownReport,
} from '../src/core/exporter.ts';

function printHelp() {
  console.log(`
PaperCiteCheck CLI — 论文假引文与撤稿照妖镜（100% 开放元数据合规）

用法 (Usage):
  node cli/cite-check.mjs check <file> [options]

支持输入格式:
  .bib (BibTeX), .txt / .md (GB/T 7714 国标 / IEEE / APA / Markdown 混排)

选项 (Options):
  --offline             使用内置开放元数据基准库进行零延迟离线核验（默认）
  --online              调用 Crossref + OpenAlex 官方开放 API 实时联网核验
  --allow-mismatch      仅对撤稿/假引文返回非 0 退出码，放行年份/作者小错配
  --json                以 JSON 格式输出体检结果（适合 CI/CD 集成）
  --out-bib <path>      自动清理撤稿与假引文，导出干净的 .bib 文件
  --out-md <path>       导出 Markdown 自查体检报告
  -h, --help            显示帮助信息

退出码说明 (Exit Codes):
  0  全部参考文献核验通过（0 撤稿、0 假引文、0 错配）
  1  存在年份/作者/DOI 元数据错配（或命令/文件错误）
  2  检出高危雷区：已撤稿论文 (RETRACTED) 或 AI 疑似捏造假引文 (HALLUCINATED)

示例 (Examples):
  node cli/cite-check.mjs check examples/thesis-draft-risky.txt --offline
  node cli/cite-check.mjs check examples/clean-refs.bib --offline
  node cli/cite-check.mjs check examples/bearing-review.bib --offline --out-bib clean.bib
`);
}

function formatStatusBadge(status) {
  switch (status) {
    case 'VERIFIED':
      return '[PASS ✅ VERIFIED]    ';
    case 'MISMATCH':
      return '[WARN ⚠️ MISMATCH]    ';
    case 'RETRACTED':
      return '[CRIT ☠️ RETRACTED]   ';
    case 'HALLUCINATED':
      return '[CRIT 🚨 HALLUCINATED]';
    default:
      return `[${status}]`;
  }
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 0 || args.includes('-h') || args.includes('--help')) {
    printHelp();
    process.exit(0);
  }

  const command = args[0];
  if (command !== 'check') {
    console.error(`未知命令 "${command}"。请使用: node cli/cite-check.mjs check <file> [--offline|--online]`);
    process.exit(1);
  }

  let filePath = '';
  let mode = 'offline';
  let allowMismatch = false;
  let outputJson = false;
  let outBibPath = '';
  let outMdPath = '';

  for (let i = 1; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--offline') {
      mode = 'offline';
    } else if (arg === '--online') {
      mode = 'online';
    } else if (arg === '--allow-mismatch') {
      allowMismatch = true;
    } else if (arg === '--json') {
      outputJson = true;
    } else if (arg === '--out-bib' && args[i + 1]) {
      outBibPath = args[++i];
    } else if (arg === '--out-md' && args[i + 1]) {
      outMdPath = args[++i];
    } else if (!arg.startsWith('-') && !filePath) {
      filePath = arg;
    }
  }

  if (!filePath) {
    console.error('错误：请指定要检查的参考文献文件路径，例如 examples/thesis-draft-risky.txt');
    process.exit(1);
  }

  const resolvedPath = path.resolve(process.cwd(), filePath);
  if (!fs.existsSync(resolvedPath)) {
    console.error(`错误：找不到文件 ${resolvedPath}`);
    process.exit(1);
  }

  const rawText = fs.readFileSync(resolvedPath, 'utf8');
  const parsed = parseCitations(rawText);
  if (parsed.length === 0) {
    console.error(`错误：未能从 ${filePath} 中解析出任何参考文献条目，请确认文件格式。`);
    process.exit(1);
  }

  const results = await verifyCitations(parsed, { mode });
  const summary = computeAuditSummary(results);

  if (outBibPath) {
    const bibContent = exportCleanBibtex(results, { autoRepairMismatch: true });
    fs.writeFileSync(path.resolve(process.cwd(), outBibPath), bibContent, 'utf8');
  }

  if (outMdPath) {
    const mdContent = exportMarkdownReport(
      results,
      summary,
      `${path.basename(filePath)} 自查体检报告`,
    );
    fs.writeFileSync(path.resolve(process.cwd(), outMdPath), mdContent, 'utf8');
  }

  if (outputJson) {
    console.log(exportJsonReport(results, summary));
  } else {
    console.log('');
    console.log('========================================================================');
    console.log(`🛡️  PaperCiteCheck 论文假引文与撤稿照妖镜 (${mode === 'offline' ? '离线基准模式' : '联网 Crossref+OpenAlex 实测'})`);
    console.log(`📄  检查文件: ${filePath} (共解析 ${parsed.length} 条引文)`);
    console.log('========================================================================');

    for (const r of results) {
      const badge = formatStatusBadge(r.status);
      const shortTitle =
        r.citation.title.length > 68
          ? `${r.citation.title.slice(0, 65)}...`
          : r.citation.title;
      console.log(`#${String(r.citation.index).padStart(2, '0')} ${badge} [${r.citation.format}] ${shortTitle}`);
      if (r.status !== 'VERIFIED') {
        console.log(`    ↳ ${r.plainSummary}`);
        for (const issue of r.issues) {
          console.log(`      • ${issue.label}: "${issue.citedValue}" → 官方: "${issue.officialValue}"`);
        }
      } else if (r.matchedRecord) {
        console.log(`    ↳ DOI: https://doi.org/${r.matchedRecord.doi} | ${r.matchedRecord.year} | ${r.matchedRecord.journal}`);
      }
    }

    console.log('------------------------------------------------------------------------');
    console.log(
      `汇总: 健康分 ${summary.healthScore}/100 | ✅ 核验 ${summary.verified} | ⚠️ 错配 ${summary.mismatch} | ☠️ 撤稿 ${summary.retracted} | 🚨 假引文 ${summary.hallucinated}`,
    );
    console.log(`结论: ${summary.verdictHeadline}`);
    if (outBibPath) console.log(`📦 已导出清理后 BibTeX: ${outBibPath}`);
    if (outMdPath) console.log(`📝 已导出 Markdown 自查报告: ${outMdPath}`);
    console.log('========================================================================');
    console.log('');
  }

  if (summary.retracted > 0 || summary.hallucinated > 0) {
    process.exit(2);
  }
  if (summary.mismatch > 0 && !allowMismatch) {
    process.exit(1);
  }
  process.exit(0);
}

main().catch((err) => {
  console.error('PaperCiteCheck 运行异常:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
