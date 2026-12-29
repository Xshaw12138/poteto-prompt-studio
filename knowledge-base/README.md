# 知识库与信源说明（Knowledge Base & Sources）

本目录是 **Poteto Prompt Studio** 的一手信源梳理与结构化知识库基础。它整理了使用者输入的原始、模糊、保守或啰嗦提示词如何被自动转化为**更精准、更深入、带硬护栏、可实证验证且无 AI 味**的专业提示词。

> **归属与免责声明**：本库为非官方学习与工具研发资料整理，与 Lauren Tan 本人、SpaceX SI、xAI、Cursor 无隶属关系。所有核心思想、原版提示词、`pstack` 技能与原则均归原作者及对应开源仓库所有。
>
> 原始上游仓库镜像（`sources/github/`、`sources/poteto-fyi/`、`sources/x-and-web/`）不随本仓库再分发；上游地址、提交 SHA、协议与统计信息见 [`../sources/manifest.json`](../sources/manifest.json) 与 [`../NOTICE.md`](../NOTICE.md)。

应用安装与使用请见项目主页 [README.zh-CN.md](../README.zh-CN.md)。

---

## 一、核心采集规模（截至 `2026-12-28`）

- **10 个 GitHub 仓库/模块**（元数据记录于 [`../sources/manifest.json`](../sources/manifest.json)，完整归属与协议见 [`../NOTICE.md`](../NOTICE.md)）：
  - `cursor/plugins/pstack` v0.15.51（643 文件，截至 `2026-12-24`：60 技能 / 24 原则 / 22 剧本）
  - `unicodef1wn/lauren-poteto-rules`（5 文件，8 条规则 + 6 个正反例）
  - `DeaglePC/poteto-distilled`（12 文件，4 大模式 + N=250 X 语感指纹 + 12-06~12-16 新动态）
  - `poteto/how`（9 文件）· `poteto/brainmaxxing`（36 文件）· `poteto/verification-skill-example`（37 文件）· `poteto/noodle` 文档与技能子集（643 文件）
  - `songth1ef/awesome-100x-prompts`（43 文件，112 条提示词多语言索引）
  - `mrtransition/poteto-method`（10 文件，中文操作化再组织 P1–P15）
  - `DannyMac180/skills/be-delusional`（2 文件，4 步妄想型提示词改写技能）
- **`poteto.fyi` 一手镜像**（71 份干净 Markdown，0 失败）：
  - 39 条 X 提示词与教学帖 · 8 篇 X 长文 · 10 场访谈与演讲 · 14 页核心结构页面（`/fix/`、`/glossary/`、`/facts/`、`/high-output-management/` 等）
- **X 与外部补充**：
  - `x.com/poteto` 2026-12-28 公开主页直采（1 置顶 + 4 条最近帖，含当日关于「不妥协质量的长期加速度」新帖；已如实记录登录墙限制）
  - Syntax Podcast Ep. #1064（2026-12-16）与生态移植仓索引
- **结构化知识库（可直接喂给提示词引擎）**：
  - **14** 个提示词转化算子（[`operators.json`](./structured/operators.json)）
  - **29** 个中英双语提示词模式 + Before/After 对照（[`patterns.json`](./structured/patterns.json)）
  - **24** 条 `pstack` 原则 + **8** 条 `lauren-poteto-rules`（[`principles.json`](./structured/principles.json)）
  - **54** 个高杠杆领域术语（[`vocabulary.json`](./structured/vocabulary.json)）
  - Anti-Slop 规则集：25 个英文禁用词 + 19 个中文禁用词 + 11 条正则检测 + N=250 X 语感指纹（[`anti_slop_rules.json`](./structured/anti_slop_rules.json)）

---

## 二、目录导航

```text
<repo-root>/
├── README.md                                  # 项目主页（英文）
├── README.zh-CN.md                            # 简体中文说明
├── README.zh-TW.md                            # 繁體中文說明
├── README.ja.md                               # 日本語説明
├── NOTICE.md                                  # 上游归属与许可说明
├── app/                                       # 本地 Web 应用与提示词引擎
├── desktop/                                   # Windows 桌面版（Electron）
└── knowledge-base/                            # 本目录：蒸馏后的结构化知识库
    ├── README.md                              # 本文件
    ├── 00-methodology-overview.md             # 7层反金字塔、信任阶梯、格鲁夫管理学、工具设计准则
    ├── 01-prompt-transformation-operators.md  # 14 大提示词转化算子详述
    ├── 02-diagnostic-routing-matrix.md        # 16 类症状诊断 -> 算子管线 -> 增删清单 -> TRM 调挡
    ├── 03-prompt-patterns-catalog.md          # 29 个中英对照模式 + Before/After 实例
    ├── 04-domain-vocabulary-lexicon.md        # 54 个高杠杆跨领域术语词库
    ├── 05-engineering-principles-and-skills.md# pstack 24原则/60技能/22剧本 + 其余9仓全景
    ├── 06-talks-and-interviews-distilled.md   # 11 场讲座/访谈提炼 + 20 项硬数字口径台账
    ├── 07-anti-slop-and-writing-rules.md      # unslop + Diátaxis + /bro + X 语感规则
    └── structured/                            # 机读 JSON 数据集
        ├── operators.json
        ├── patterns.json
        ├── principles.json
        ├── vocabulary.json
        └── anti_slop_rules.json
```

上游原始档案清单与提交元数据记录在 [`../sources/manifest.json`](../sources/manifest.json)；原始镜像目录不在本仓库中再分发。

---

## 三、提示词转化工具架构蓝图

基于本库，工具的最小闭环管线非常清晰：

```text
用户输入 Raw Prompt (+ 可选场景/项目上下文)
  │
  ▼  1. 诊断层（参照 02-diagnostic-routing-matrix.md）
  │     识别 1–2 个主要症状 + 估测 TRM 挡位（低/中/高）
  ▼  2. 算子编排层（加载 structured/operators.json + vocabulary.json）
  │     按序执行 1–4 个算子（做深不做大；加硬护栏；删废话与微观 How）
  ▼  3. Anti-Slop 校验层（加载 structured/anti_slop_rules.json）
  │     自动正则扫描破折号、不仅…而且…、装腔词、装饰 emoji 并改写
  ▼  4. 输出层（紧凑 4 区块）
        ① 诊断标签 & 启用算子   ② 一键复制升级版 Prompt
        ③ 增删改动要点与新术语   ④（可选）仅保留 1 个产品取舍反问
```

实现与上手指南请见 [`../app/`](../app/) 与项目主页 [README.zh-CN.md](../README.zh-CN.md)。
