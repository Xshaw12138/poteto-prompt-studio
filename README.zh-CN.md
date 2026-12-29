<p align="center">
  <a href="README.md">English</a> ·
  <strong>简体中文</strong> ·
  <a href="README.zh-TW.md">繁體中文</a> ·
  <a href="README.ja.md">日本語</a>
</p>

# Poteto Prompt Studio

把模糊、保守、啰嗦的原始提示词，快速升级为**更精准、更深入、可实证验证且无 AI 味**的专业提示词。支持零 Key 纯离线运行，也支持按需接入大模型深度改写。

[![License](https://img.shields.io/github/license/Xshaw12138/poteto-prompt-studio)](LICENSE)
[![Release](https://img.shields.io/github/v/release/Xshaw12138/poteto-prompt-studio)](https://github.com/Xshaw12138/poteto-prompt-studio/releases/latest)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-c85221)](https://xshaw12138.github.io/poteto-prompt-studio/)
[![CI](https://github.com/Xshaw12138/poteto-prompt-studio/actions/workflows/ci.yml/badge.svg)](https://github.com/Xshaw12138/poteto-prompt-studio/actions/workflows/ci.yml)
[![Node](https://img.shields.io/badge/node-%3E%3D20-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux%20%7C%20Web-0078D6)](https://github.com/Xshaw12138/poteto-prompt-studio/releases/latest)
[![Stars](https://img.shields.io/github/stars/Xshaw12138/poteto-prompt-studio?style=social)](https://github.com/Xshaw12138/poteto-prompt-studio)

> **[打开在线体验版（Live Demo）→](https://xshaw12138.github.io/poteto-prompt-studio/)**（纯浏览器离线运行，无需下载安装或 API Key）

## 界面预览

<table>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/workbench-light.png" alt="转化工作台亮色主题" width="100%" />
      <p align="center"><sub>转化工作台（亮色主题）</sub></p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/workbench-dark.png" alt="转化工作台暗色主题" width="100%" />
      <p align="center"><sub>转化工作台（暗色主题）</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/linter-light.png" alt="去 AI 味质检与历史亮色主题" width="100%" />
      <p align="center"><sub>去 AI 味质检与历史（亮色主题）</sub></p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/linter-dark.png" alt="去 AI 味质检与历史暗色主题" width="100%" />
      <p align="center"><sub>去 AI 味质检与历史（暗色主题）</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/clipboard-banner.png" alt="剪贴板智能捕获横幅" width="100%" />
      <p align="center"><sub>剪贴板智能捕获横幅</sub></p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/settings-backup-dark.png" alt="设置与全量快照备份" width="100%" />
      <p align="center"><sub>引擎设置与全量快照备份（暗色主题）</sub></p>
    </td>
  </tr>
</table>

## 项目简介

Poteto Prompt Studio 是一款本地优先的提示词工程工作台，同时提供 Windows 桌面便携版与零依赖 Web 版。它的知识库整理自 Lauren Tan（`@poteto`）公开的提示词工程方法论：自动诊断草稿中的表达短板，按需注入转化算子与领域术语，剔除 AI 味套话，并从 5 个维度量化前后变化。

> **免责声明：** 本项目为非官方独立开源项目，与 Lauren Tan、Cursor、SpaceX SI、xAI 无任何隶属、背书或赞助关系。上游信源、提交哈希与协议说明见 [NOTICE.md](NOTICE.md)。

## 核心优点

- **零 Key 离线规则引擎：** 不需要 API Key，也不依赖外网，毫秒级本地完成诊断与升级。内置 16 类症状诊断、14 个转化算子、29 个中英双语模式、24 条 `pstack` 原则、8 条工程规则、54 个领域术语，以及 25 个英文 + 19 个中文去 AI 味禁词和 11 条正则规则。
- **结构化知识库热重载：** 直接读取 `knowledge-base/structured/*.json`，修改保存后自动热加载，无需重启。Windows 桌面版还支持在 `.exe` 同级目录放置 `knowledge-base/structured/` 文件夹，免重新打包覆盖词库与规则。
- **可选大模型深度改写：** 支持 OpenAI 兼容接口（DeepSeek、OpenAI、OpenRouter、本地 Ollama 及各类中转网关）、Anthropic Claude 与 Google Gemini。支持真 SSE 流式输出、推理过程展示、token 与耗时统计、多档案管理、顶栏快捷切换、结果卡一键重跑对比、上下文窗口 / 最大输出 / 推理强度配置、网关回退与模型列表拉取。
- **可解释诊断与同模型 A/B 实测（Arena）：** 展示诊断症状标签、启用算子、5 维前后评分（意图、深度、验真、去 AI 味、自治平衡）、逐行 Diff 对比（支持`对比原稿` / `对比上一版`）及关键产品取舍反问；配置大模型档案后，可在「**A/B 实测**」标签页并行把原始提示词与升级版发给同一模型，左右分屏流式对比真实回复、耗时、Token 数与去 AI 味洁净度差值。
- **提示词类型、`{{变量}}` 模板与版本链定向精修：** 支持切换**用户任务（User）**、**系统指令（System）**与**规则文档（AGENTS.md）**三种输出形态；自动保护 `{{variable}}` 占位符并在结果下方提供填表与「复制已填充成品」栏；支持通过快捷芯片（`压缩 30%` / `加硬护栏` / `转成英文` / `深度去味` / `转 System`）或自定义一句话指令进行增量精修，自动生成可回溯切换的 `v1 → v2 → v3` 版本链。
- **内置去 AI 味质检与历史记录：** 中英文 AI 味套话高亮检测与一键自动清理，本地保存转化历史便于回溯复用。
- **自定义知识库、开箱扩展包与安全局域网共享：** 支持添加自定义术语、模板与禁词（离线自动匹配），并内置 3 套精选扩展包（`docs/presets/`：前端 UI、后端性能、技术写作去味），一键导入即用。局域网共享默认对远程访问开启知识库只读保护。
- **隐私优先的快照备份：** API Key 仅保存在本机浏览器或桌面端的 `localStorage`，本地服务只负责转发以绕过跨域，不记录、不落盘密钥。导出全量 JSON 工作区快照时会自动脱敏 API Key。
- **中英双语界面与在线体验版：** 顶栏一键切换简体中文 / English（免刷新），也提供托管于 GitHub Pages 的纯浏览器离线 Live Demo。
- **CLI 与零依赖 MCP Server：** 终端可直接调用 `poteto-prompt upgrade / lint / serve`，也可将 `poteto-prompt mcp` 接入 Cursor、Claude Code 或 Antigravity 作为本地 MCP 工具。
- **桌面端、手动检查更新与丝滑交互：** 绿色便携单文件 `.exe`（打 `v*` tag 自动通过 GitHub Actions 构建 Windows / macOS / Linux 发行包），配备自绘标题栏、托盘与局域网地址复制、`Alt+Shift+P` 全局快捷键、剪贴板捕获横幅、静默开机自启、菜单内手动**检查更新**与 GitHub 入口、亮/暗毛玻璃主题、滑动导航与 WCAG AA 对比度校验。

## 真实改写示例（离线引擎实测）

以下结果为**离线规则引擎（零 API Key）**真实输出，未经过人工修饰。

**原始提示词：**
```text
让这个仪表盘首页更有高级感、更丝滑，也别太乱。
```

**识别症状：** `default_slop_design`（防平庸默认设计）+ `cant_name_it`（词穷表达）  
**评分变化：** `44 -> 73` *(同输入英文输出模式评分：`44 -> 61`)*

**升级后提示词（离线引擎实测输出）：**
```text
设计目标：让这个仪表盘首页更有高级感、更丝滑，也别太乱。

先列出大家做这件事最常见的 10 种默认套路，然后把它们全部扔掉。快速做出 5 个粗糙但可扔掉的原型，离默认做法越远越好、彼此差异越大越好，放进统一切换器并附截图，让我先挑方向再精修。

术语与重框：
优先参考这些精确概念对齐目标：progressive disclosure（渐进式披露）、information scent（信息气味）、silhouette readability（剪影可读性）、sightlines（视线引导）。
若存在更贴切的专业词，先用大白话列 8 到 12 个（附核实案例），再用新词重写需求。

四维深化（做深不做大）：先明确顶级专家会做但我没问到的动作、最原始的一手输入材料、具体专业方法与工具，以及除主观感觉外的外部客观证据；能靠小原型或实验定夺的选项直接试完推荐，产品品味留给我拍板。
```

## 安装与部署教程

### 方式一：Windows 绿色便携桌面版（推荐，零依赖）

目标电脑不需要安装 Node.js 或任何构建环境。

1. 前往 [Releases 最新版本](https://github.com/Xshaw12138/poteto-prompt-studio/releases/latest) 下载 `Poteto-Prompt-Studio-1.1.0-portable.exe`。
2. *(可选)* 使用附件中的 `SHA256SUMS.txt` 校验文件完整性：
   ```powershell
   Get-FileHash .\Poteto-Prompt-Studio-1.1.0-portable.exe -Algorithm SHA256
   ```
3. 双击即可运行。
   - **SmartScreen 提示说明：** 开源便携版未购买商业代码签名，首次运行可能弹出 Windows SmartScreen 拦截框。确认 SHA256 与 Release 页面一致后，点击「更多信息」再点击「仍要运行」。
4. **外置知识库覆盖：** 在 `.exe` 同级目录放置 `knowledge-base/structured/` 文件夹并重启软件，即可免重新打包覆盖算子、模式、术语或禁词规则。

### 方式二：源码启动 Web 版（Windows / macOS / Linux）

需要 **Node.js >= 20**，`app/` 目录**零 npm 依赖**。

```bash
git clone https://github.com/Xshaw12138/poteto-prompt-studio.git
cd poteto-prompt-studio/app
npm start
```

启动后在浏览器访问 `http://127.0.0.1:3456`。

**Windows 根目录快捷脚本：**
- 双击 `启动提示词工具.bat`：自动检测 Node.js、启动 `app/server.mjs` 并打开 `http://127.0.0.1:3456`。
- 若局域网同事访问超时：右键 `开放内网端口3456(右键管理员运行).bat`，选择「以管理员身份运行」一次即可放行入站 TCP `3456`。

**常用环境变量：**
- `HOST`：监听地址（默认 `0.0.0.0` 开启局域网访问；设 `HOST=127.0.0.1` 仅限本机访问）。
- `PORT`：监听端口（默认 `3456`）。
- `POTETO_LAN_READONLY_KB=1`：禁止局域网访客修改主机自定义知识库（设为 `1` 或 `true` 启用只读保护）。
- `ACCESS_PASSWORD`：可选访问密码，启用后保护 Web 界面与所有 `/api/*` 接口（支持登录 Cookie 与 `Authorization: Bearer <password>`）；不设置则保持免密直连。

### 方式三：Docker 部署（支持可选 `ACCESS_PASSWORD`）

```bash
docker compose up -d --build

# 启用密码保护：
ACCESS_PASSWORD=your-strong-password docker compose up -d --build
```

### 方式四：Chrome / Edge 浏览器扩展（MV3）

1. 前往 [Releases 最新版本](https://github.com/Xshaw12138/poteto-prompt-studio/releases/latest) 下载并解压 `Poteto-Prompt-Studio-1.1.0-chrome-edge-extension.zip`（或直接使用仓库内的 `extension/` 目录）。
2. 打开 `chrome://extensions` 或 `edge://extensions`，开启「开发者模式」，点击「加载已解压的扩展程序」并选择该目录。
3. 在 ChatGPT、Claude、Gemini、AI Studio、DeepSeek、Kimi、Qwen 输入框旁点击 `✦ Poteto` 按钮（或按 `Alt+Shift+U`），纯离线一键升级并支持 10 秒内撤销，也可按需桥接本地服务。

### 方式五：Agent Skill 技能包（`SKILL.md`）

将 `skills/poteto-prompt-studio/` 复制到 Cursor、Claude Code、Windsurf、Codex 或 Antigravity 的 skills 目录即可直接复用 16 症状诊断、14 算子、三条护栏与去 AI 味规范。

### 方式六：从源码构建桌面版

```bash
cd desktop
npm install
npm run dev

# 首次完整构建（生成图标、打包 app、产出 portable 与 zip）
npm run build

# 后续快速增量构建
npm run build:fast
npm run build:release
```

## 使用教程

1. **转化工作台（`Ctrl+1`）**
   - 粘贴原始提示词（或点击顶部快捷示例），按需选择场景领域、任务成熟度（TRM）、输出语言和风格，按 `Ctrl+Enter` 立即升级。
   - 在右侧结果区查看诊断标签、5 维前后评分、逐行 Diff 对比、启用算子及产品取舍反问。
   - 点击结果卡上的**重跑切换菜单**，可使用离线引擎或其他已保存的模型档案快速重跑对比。
2. **可选大模型深度改写与多档案管理**
   - 点击右上角引擎状态胶囊打开**设置**。
   - 切换至「大模型 API 深度改写」，可创建多个命名档案，一键填充 DeepSeek、OpenAI、OpenRouter、Anthropic Claude、Google Gemini 或本地 Ollama 预设（仅本地 Ollama 允许留空 API Key）。
   - 支持拉取模型列表、调节温度 / 上下文窗口 / 最大输出 / 推理强度、测试连通性，并可在顶栏下拉菜单中随时快切。
   - 开启改写后支持真 SSE 流式输出，实时展示推理过程、token 消耗与耗时。
3. **模式库（`Ctrl+2`）与词库原则（`Ctrl+3`）**
   - 查阅 29 个双语 Before/After 模式、54 个高杠杆领域术语、24 条 `pstack` 原则与 8 条工程规则。
   - 支持新增自定义术语、模板与禁词，离线引擎即时生效，并支持 JSON 导入导出。
4. **去 AI 味质检与历史（`Ctrl+4`）**
   - 粘贴推文、邮件、PR 描述或提示词，高亮标记中英文 AI 味套话与正则命中项。
   - 支持一键自动清理，并在历史记录中随时查看或恢复过往转化结果。
5. **桌面端效率功能**
   - **`Alt+Shift+P`**：全局快捷键，随时呼出或隐藏窗口。
   - **剪贴板捕获横幅**：复制疑似提示词文本后切回窗口，顶部弹出横幅支持一键导入工作台。
   - **系统托盘与局域网共享**：关闭按钮可最小化到托盘，支持静默开机自启、局域网共享开关与一键复制内网地址。
   - **全量快照备份**：一键导出/还原模型档案、自定义知识库与历史记录为单个 JSON 文件（导出自动脱敏 API Key）。

## 项目结构

```text
poteto-prompt-studio/
├── app/                         # 零依赖 Node.js Web 应用与核心引擎
│   ├── server.mjs               # 本地 HTTP/SSE 服务与 API 转发
│   ├── engine/
│   │   ├── offline-engine.mjs   # 16 类症状离线规则引擎与 5 维评分
│   │   ├── llm-engine.mjs       # OpenAI 兼容 / Anthropic / Gemini 适配器
│   │   ├── anti-slop-linter.mjs # 中英文去 AI 味检测与自动清理
│   │   └── knowledge-loader.mjs # 知识库热加载与自定义库持久化
│   ├── public/
│   │   ├── index.html
│   │   ├── styles.css           # Token 化亮/暗毛玻璃设计系统
│   │   └── js/                  # app.js、workbench.js、library.js、linter-history.js
│   └── test/                    # 34 项自动化单元测试与接口测试
├── desktop/                     # Electron Windows 桌面端封装
│   ├── main.mjs                 # 窗口、托盘、快捷键、剪贴板、局域网控制
│   ├── preload.cjs              # 安全 IPC 桥接
│   ├── assets/                  # 应用图标（.ico / .png）
│   └── scripts/                 # prepare-bundle.mjs、build-fast.mjs
├── knowledge-base/              # 蒸馏后的方法论文档与结构化 JSON
│   ├── README.md
│   └── structured/              # operators、patterns、principles、vocabulary、anti_slop_rules
├── sources/
│   └── manifest.json            # 上游仓库地址、提交 SHA 与协议清单
├── docs/
│   ├── screenshots/             # 界面截图
│   └── sponsor/                 # 赞赏二维码
├── LICENSE
├── NOTICE.md
├── CHANGELOG.md
├── CONTRIBUTING.md
└── SECURITY.md
```

## CLI 与 MCP Server 模式

`app/` 内置零依赖命令行工具（`app/cli.mjs`）与 stdio JSON-RPC MCP 服务（`app/mcp-server.mjs`）。

```bash
# 从参数或管道输入直接升级提示词
node app/cli.mjs upgrade "帮我稍微优化一下这个导出接口，有点慢。"
echo "Fix this slow query with minimal changes" | node app/cli.mjs upgrade --lang en --json

# 检测或一键清理 AI 味（CI 中可用 --fail-on-error）
node app/cli.mjs upgrade --type system "优化 {{service}} 接口延迟并查根因"
node app/cli.mjs lint --clean "好问题！今天深度剖析如何赋能研发效能——底层逻辑的范式转移！"
node app/cli.mjs lint --fail-on-error "我们必须全面赋能抓手——太强了！"

# 启动本地 Web 服务
node app/cli.mjs serve --port 3456 --lan-readonly
```

在 Cursor、Claude Code 或 Antigravity 中接入 MCP 工具（提供 `upgrade_prompt`、`diagnose_prompt`、`lint_anti_slop`、`search_knowledge_base`）：

```json
{
  "mcpServers": {
    "poteto-prompt-studio": {
      "command": "node",
      "args": ["/path/to/poteto-prompt-studio/app/cli.mjs", "mcp"]
    }
  }
}
```

### 运行测试

```bash
cd app
npm test
npm run audit:css
```

包含 45 项自动化测试，覆盖离线规则引擎、提示词类型与 `{{变量}}` 模板、定向精修、去 AI 味检测、大模型响应与流式解析、并行 A/B Arena SSE、HTTP 服务接口、更新检查器、扩展包、CLI、MCP stdio 服务与 GitHub Pages 静态构建，并附带严格 CSS 令牌与行内样式审计。

<a id="sponsor"></a>
## 赞助支持

Poteto Prompt Studio 基于 MIT 协议免费开源。如果这个小工具帮到了你，欢迎点个 Star，也可以请作者喝杯咖啡。

<p align="center">
  <img src="docs/sponsor/wechat-reward.jpg" alt="微信赞赏码 (X_Shaw)" width="260" />
</p>

<p align="center"><sub>X_Shaw · WeChat Reward / 微信赞赏</sub></p>

## 致谢与协议

- **开源协议：** [MIT License](LICENSE)（Copyright 2026 X_Shaw）
- **上游归属说明：** [NOTICE.md](NOTICE.md) 与 [knowledge-base/README.md](knowledge-base/README.md)
- **更新日志：** [CHANGELOG.md](CHANGELOG.md)
- **参与贡献：** [CONTRIBUTING.md](CONTRIBUTING.md)
- **安全说明：** [SECURITY.md](SECURITY.md)
