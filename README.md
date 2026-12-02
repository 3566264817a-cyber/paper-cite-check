# 🛡️ PaperCiteCheck（论文假引文与撤稿照妖镜）

![PaperCiteCheck Cover](./docs/assets/cover.jpg)

> **帮所有写综述、毕设与科研论文的高校师生，5 秒揪出 AI 捏造的假参考文献、作者/年份/DOI 错配与已撤稿高危论文！**
>
> 🔗 在线演示 & 源码仓库：[https://github.com/3566264817a-cyber/paper-cite-check](https://github.com/3566264817a-cyber/paper-cite-check)

---

## 🎯 为什么做这个工具？（说人话版）

用 ChatGPT / Claude / DeepSeek 辅助写开题报告、毕业论文或文献综述时，最容易踩的 **三大致命雷区**：

1. **🚨 AI “一本正经胡说八道”捏造假引文**：标题听起来高大上、期刊是 *Nature* / *Macromolecules* / *MSSP*、甚至还附带了一串像模像样的 `10.1021/...` DOI，一查却根本查无此文！
2. **☠️ 引用了已被撤稿的“黑论文”**：论文确实发过顶刊，但因为数据造假或无法复现已被官方正式撤稿（例如 2023 年 Nature 近常压室温超导撤稿案），答辩或外审被揪出来直接社死。
3. **⚠️ 年份/作者/DOI 错配（嫁接引文）**：真实存在的 DOI 被 AI 嫁接到了错误的标题上，或者把 1996 年的经典论文写成了 2004 年、把第一作者张冠李戴。

**PaperCiteCheck** 是一款开箱即用、**100% 合法合规**的开源论文参考文献防火墙：粘贴或拖入你的参考文献草稿，5 秒给出红黄绿灯体检结果、大白话修改建议、清晰 **2D 学术脉络时间轴**，并一键导出可直接导入 Overleaf 的干净 `.bib`！

---

## ✨ 核心硬核功能

| 模块 | 解决什么痛点 | 实现亮点 |
|---|---|---|
| **多格式脏引文解析引擎** | 毕设草稿里 BibTeX、国标、IEEE、APA 混在一堆懒得手调 | 自动识别并解析 **BibTeX (`.bib`)、GB/T 7714 中文/英文国标、IEEE、APA、Markdown 列表**，精准抽取作者、标题、年份、期刊与 DOI |
| **双模式核验引擎** | 实验室断网/CI 要零延迟稳定，平时写论文要查全球最新文献 | **⚡ 离线开放基准模式**（零延迟秒出结果，覆盖高分子物理/材料科学/轴承故障诊断/AI 多智能体与真实公开撤稿档案）+ **🌐 联网开放 API 模式**（实时调用 Crossref + OpenAlex 双官方接口） |
| **红黄绿灯法医详情卡** | 只给个报错码看不懂，不知道具体错在哪、怎么改 | 自动判定 `✅ 真实已核验` / `⚠️ 元数据错配` / `☠️ 已撤稿高危` / `🚨 AI 疑似假引文`，逐字段比对「你的原引文 vs 官方开放档案」，**错配支持一键按官方档案自动修齐** |
| **2D 学术脉络演进时间轴** | 华而不实的 3D 毛线球根本没法放进综述或组会 PPT | 干净清晰的 **2D 学科泳道演进时间轴**，按年代串联真实奠基论文；**撤稿与假引文被红盾强制剥离至底部隔离栏**，绝不污染综述证据链 |
| **DOI 溯源证据矩阵 & 导出** | 查完还要手动删假文献、整理组会汇报 | 强 DOI 溯源对比表，一键导出 **干净 `.bib`（自动剔除雷区+修复错配）**、**Markdown 自查报告**、**导师组会摘要** 与 **JSON 校验数据** |
| **本地命令行门禁 CLI** | 写 LaTeX / 跑论文 CI / AI 写作 Agent 需要自动化质检 | 提供 `cli/cite-check.mjs`，全绿返回退出码 `0`、错配返回 `1`、揪出撤稿或假引文返回 `2`，支持自动输出清理后的 `.bib` 与 `.md` |

---

## 🔒 100% 合法合规声明

- 本项目**仅调用全球公认合法的开放学术元数据接口**：
  - [Crossref REST API](https://api.crossref.org)（开放文献元数据与官方 Retraction 撤稿更新标记）
  - [OpenAlex API](https://api.openalex.org)（开放学术知识图谱与原生 `is_retracted` 撤稿标识）
- 代码内置主机白名单护栏（`ALLOWED_OPEN_METADATA_HOSTS`），**严禁触碰任何付费墙绕过、影子图书馆或盗版 PDF 灰产**。
- 所有文本解析与离线核验均在本地浏览器或本机 Node 环境完成，不上传你的论文正文到任何第三方私有服务器。

---

## 🚀 快速上手

### 1. 启动网页工作台

```bash
git clone https://github.com/3566264817a-cyber/paper-cite-check.git
cd paper-cite-check
npm install
npm run dev
```

打开浏览器即可免费体验内置的 **3 套高校真实自查案例**：
1. **材料毕设雷区草稿**：GB/T 7714 + IEEE 混排，内含 2 篇 AI 捏造假引文 + 1 篇 Nature 撤稿雷 + 1 篇年份/作者错配；
2. **轴承故障诊断综述 BibTeX**：纯 `.bib` 文献库，含 1 条 CWRU 基准作者/年份错配 + 1 条 AI 编造假 MSSP 文献；
3. **高分子与 AI 多智能体交叉前沿（全绿合规）**：8 篇真实可溯源经典文献，体验 100/100 全绿通关。

### 2. 本地命令行门禁 CLI（`cli/cite-check.mjs`）

```bash
# 离线零延迟体检（含撤稿/假引文时返回退出码 2）
node cli/cite-check.mjs check examples/thesis-draft-risky.txt --offline

# 校验全绿合规列表（返回退出码 0）
node cli/cite-check.mjs check examples/clean-refs.bib --offline

# 自动剔除雷区并导出干净 .bib + Markdown 自查报告
node cli/cite-check.mjs check examples/bearing-review.bib --offline \
  --out-bib clean.bib \
  --out-md audit-report.md

# 实时联网调用 Crossref + OpenAlex 官方开放 API 核验任意新论文
node cli/cite-check.mjs check your-paper.bib --online
```

---

## 🧪 工程质量与自动化验证

```bash
npm run typecheck   # TypeScript 严格类型检查
npm test            # Vitest 单元测试（解析、撤稿/假引文判定、修复导出、合规白名单、CLI 端到端）
npm run build       # Vite 静态生产构建（可一键部署 GitHub Pages）
```

---

## 📂 项目目录结构

```text
paper-cite-check/
├── cli/
│   └── cite-check.mjs            # 可执行本地命令行工具（支持 --offline / --online / --json / --out-bib）
├── docs/assets/cover.jpg         # 项目视觉封面
├── examples/                     # 开箱即用的 CLI 测试样例（.txt / .bib）
├── src/
│   ├── core/
│   │   ├── types.ts              # 严格 TypeScript 数据契约
│   │   ├── parser.ts             # 多格式脏引文解析器（BibTeX / GB/T 7714 / IEEE / APA / MD）
│   │   ├── benchmarkDb.ts        # 开放元数据基准库 + 真实撤稿档案 + 2D 学术脉络边表
│   │   ├── liveApi.ts            # Crossref + OpenAlex 官方开放 API 客户端（含主机合规白名单）
│   │   ├── verifier.ts           # 确定性红黄绿灯核验引擎、假引文法医信号与一键修正器
│   │   └── exporter.ts           # 干净 .bib / Markdown 自查报告 / 组会摘要 / JSON 导出器
│   ├── data/presets.ts           # 3 套真实高校论文自查案例
│   └── components/               # React + Tailwind v4 交互组件（含 2D 学术脉络时间轴）
└── tests/core.test.ts            # Vitest 全覆盖单元测试
```

---

## 📄 开源协议

本项目基于 [MIT License](./LICENSE) 开源，欢迎高校师生、科研团队与开源开发者 Fork、Star 与提交 PR！

## 📸 界面预览

| 红绿灯引文体检 + 已撤稿法医详情 | 一键按官方档案修正（错配自动转绿） |
| :---: | :---: |
| ![红绿灯体检](./docs/assets/demo-triage-retracted.png) | ![一键官方修正](./docs/assets/demo-autofix.png) |

| 2D 学术脉络演进时间轴 + 底部红盾隔离雷区 |
| :---: |
| ![2D 学术脉络时间轴](./docs/assets/demo-timeline-2d.png) |
