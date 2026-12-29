<p align="center">
  <strong>English</strong> ·
  <a href="README.zh-CN.md">简体中文</a> ·
  <a href="README.zh-TW.md">繁體中文</a> ·
  <a href="README.ja.md">日本語</a>
</p>

# Poteto Prompt Studio

Turn rough, vague, or timid prompts into sharper, deeper, verifiable, slop-free prompts, locally and offline or with optional LLM deep rewrites.

[![License](https://img.shields.io/github/license/Xshaw12138/poteto-prompt-studio)](LICENSE)
[![Release](https://img.shields.io/github/v/release/Xshaw12138/poteto-prompt-studio)](https://github.com/Xshaw12138/poteto-prompt-studio/releases/latest)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-c85221)](https://xshaw12138.github.io/poteto-prompt-studio/)
[![CI](https://github.com/Xshaw12138/poteto-prompt-studio/actions/workflows/ci.yml/badge.svg)](https://github.com/Xshaw12138/poteto-prompt-studio/actions/workflows/ci.yml)
[![Node](https://img.shields.io/badge/node-%3E%3D20-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux%20%7C%20Web-0078D6)](https://github.com/Xshaw12138/poteto-prompt-studio/releases/latest)
[![Stars](https://img.shields.io/github/stars/Xshaw12138/poteto-prompt-studio?style=social)](https://github.com/Xshaw12138/poteto-prompt-studio)

> **[Try the Online Live Demo →](https://xshaw12138.github.io/poteto-prompt-studio/)** (runs 100% in your browser with the offline rule engine, no install or API key needed)

## Screenshots

<table>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/workbench-light.png" alt="Workbench Light Theme" width="100%" />
      <p align="center"><sub>Workbench (Light Theme)</sub></p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/workbench-dark.png" alt="Workbench Dark Theme" width="100%" />
      <p align="center"><sub>Workbench (Dark Theme)</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/linter-light.png" alt="Anti-Slop Linter and History Light Theme" width="100%" />
      <p align="center"><sub>Anti-Slop Linter &amp; History (Light Theme)</sub></p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/linter-dark.png" alt="Anti-Slop Linter and History Dark Theme" width="100%" />
      <p align="center"><sub>Anti-Slop Linter &amp; History (Dark Theme)</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/clipboard-banner.png" alt="Clipboard Quick-Capture Banner" width="100%" />
      <p align="center"><sub>Clipboard Quick-Capture Banner</sub></p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/settings-backup-dark.png" alt="Settings and Workspace Backup" width="100%" />
      <p align="center"><sub>Settings &amp; Workspace Backup (Dark Theme)</sub></p>
    </td>
  </tr>
</table>

## Overview

Poteto Prompt Studio is a local-first prompt engineering workbench (Windows desktop app and zero-dependency Web app) built on a structured knowledge base distilled from Lauren Tan (`@poteto`)'s public prompt-engineering methodology. It diagnoses why a draft prompt falls short, applies targeted transformation operators and domain vocabulary, strips AI-slop phrasing, and scores the upgrade across five concrete dimensions.

> **Disclaimer:** This is an independent, unofficial community project and is not affiliated with, endorsed by, or sponsored by Lauren Tan, Cursor, SpaceX SI, or xAI. See [NOTICE.md](NOTICE.md) for upstream sources, commit SHAs, and licenses.

## Key Advantages

- **Zero-Key Offline Rule Engine:** Runs locally in milliseconds without any API key or network call. Backed by 16 symptom diagnostics, 14 transformation operators, 29 bilingual patterns, 24 `pstack` principles, 8 engineering rules, 54 domain terms, and 25 English + 19 Chinese anti-slop banned words with 11 regex checks.
- **Grounded & Hot-Reloadable Knowledge Base:** Reads `knowledge-base/structured/*.json` directly and reloads on edit with no restart. On the Windows desktop build, placing a `knowledge-base/structured/` folder next to the `.exe` overrides the bundled knowledge base without rebuilding.
- **Optional LLM Deep Rewrite:** Connects to OpenAI-compatible endpoints (DeepSeek, OpenAI, OpenRouter, local Ollama, relay gateways), Anthropic Claude, and Google Gemini. Supports true SSE streaming, visible reasoning output, token and latency metrics, multiple named profiles, quick profile switching, a rerun comparison popover, context window / max output / reasoning effort controls, gateway fallbacks, and model discovery.
- **Explainable Diagnostics & Live A/B Arena:** Shows detected symptom badges, applied operators, 5-dimension before/after scores (Intent, Depth, Verification, Anti-Slop, Autonomy Balance), line-level diff comparison (`vs Raw` or `vs Prev`), an optional single product-tradeoff question, and a parallel **Same-Model A/B Live Arena** that runs raw vs upgraded prompts side by side with real Anti-Slop cleanliness scores, latency, and token metrics.
- **Prompt Types, `{{variable}}` Templates & Targeted Refinement:** Switch between **User Prompt**, **System Prompt**, and **Agent Rules (`AGENTS.md` / `SKILL.md`)**. Placeholders like `{{module}}` are preserved automatically with an instant fill-in and copy bar. Use quick refine chips (`Shorter -30%`, `+ Guardrails`, `To English`, `Unslop`, `As System`) or custom tweaks to build an interactive version chain (`v1 -> v2 -> v3`).
- **Built-In Anti-Slop Linter & History:** Detects AI-slop phrasing in English and Chinese with inline highlights, provides one-click automated cleanup, and records local transformation history.
- **Custom Knowledge Base, Preset Packs & Safe LAN Sharing:** Add custom terms, prompt patterns, and banned words that auto-match in offline mode. Import 3 curated starter preset packs (`docs/presets/`: Frontend UI, Backend Perf, Technical Writing) with one click. One-click LAN sharing defaults to read-only knowledge-base edits for remote clients.
- **Privacy-First Backup:** API keys stay only in local browser/app `localStorage`. The local Node.js server relays API calls solely to bypass browser CORS and never writes keys to disk. Full workspace JSON snapshot export/import automatically redacts API keys.
- **Bilingual UI (ZH / EN) & Live Browser Demo:** Switch between Simplified Chinese and English inside the app in one click (no reload), or try the offline engine immediately on GitHub Pages with zero installation.
- **CLI & Zero-Dependency MCP Server:** Run `poteto-prompt upgrade`, `lint`, or `serve` from the terminal, or attach `poteto-prompt mcp` directly to Cursor, Claude Code, or Antigravity as a stdio MCP tool server.
- **Desktop App, Manual Update Check & Polished UX:** Portable single-file `.exe` (plus automated CI builds for Windows, macOS, and Linux on `v*` tags), integrated custom title bar, system tray with LAN address copy, global hotkey `Alt+Shift+P`, clipboard quick-capture banner, optional silent autostart, manual in-app **Check for updates** and GitHub menu links, light/dark glassmorphism themes, sliding tab navigation, WCAG AA contrast, and keyboard shortcuts (`Ctrl+Enter`, `Ctrl+1` to `Ctrl+4`).

## Real Before / After Example

The output below was generated directly by the **offline rule engine** with no API key (input in Chinese, output language set to English).

**Raw prompt:**
```text
让这个仪表盘首页更有高级感、更丝滑，也别太乱。
```

**Detected symptoms:** `default_slop_design` (Default Slop Design) + `cant_name_it` (Missing Vocabulary)  
**Score:** `44 -> 61` *(Chinese output score on the same input: `44 -> 73`)*

**Upgraded prompt (actual offline engine output):**
```text
Goal: 让这个仪表盘首页更有高级感、更丝滑，也别太乱。. List the 10 most common default ways people do this and throw all of them away. Build 5 rough throwaway prototypes as far from those defaults and from each other as possible behind one switcher, with screenshots, so I can pick one direction to refine.

Key domain terms to anchor this task: progressive disclosure, information scent, silhouette readability, sightlines. If better terms apply, list 8 to 12 ranked terms with plain meanings and verified examples first, then rewrite the ask.

Go deeper, not bigger: name what a top expert would do that I missed, start from the rawest primary materials, use concrete methods/tools, and define external objective proof. Prototype choices an experiment can settle; leave preference calls to me.
```

## Installation & Setup

### Option 1: Windows Portable Desktop App (Recommended)

No Node.js or build tools required.

1. Download `Poteto-Prompt-Studio-1.1.0-portable.exe` from the [Latest Release](https://github.com/Xshaw12138/poteto-prompt-studio/releases/latest).
2. *(Optional)* Verify the download against `SHA256SUMS.txt` attached to the release:
   ```powershell
   Get-FileHash .\Poteto-Prompt-Studio-1.1.0-portable.exe -Algorithm SHA256
   ```
3. Double-click the `.exe` to launch.
   - **Windows SmartScreen note:** Because this is an unsigned open-source binary, Windows may display a SmartScreen warning on first launch. Click **More info** then **Run anyway** if the SHA256 checksum matches the release page.
4. **External knowledge base override:** Place a `knowledge-base/structured/` folder in the same directory as the `.exe` and restart the app to customize operators, patterns, vocabulary, or anti-slop rules without rebuilding.

### Option 2: Web Mode from Source (Windows / macOS / Linux)

Requires **Node.js >= 20**. The `app/` package has **zero npm dependencies**.

```bash
git clone https://github.com/Xshaw12138/poteto-prompt-studio.git
cd poteto-prompt-studio/app
npm start
```

Open `http://127.0.0.1:3456` in your browser.

**Windows convenience scripts (in the repo root):**
- Double-click `启动提示词工具.bat` to verify Node.js, launch `app/server.mjs`, and open `http://127.0.0.1:3456` automatically.
- If teammates on your LAN cannot reach port 3456, right-click `开放内网端口3456(右键管理员运行).bat` and choose **Run as administrator** once to add the Windows Firewall rule for inbound TCP `3456`.

**Environment variables:**
- `HOST`: bind address (default `0.0.0.0` for LAN sharing; set `HOST=127.0.0.1` for localhost-only).
- `PORT`: server port (default `3456`).
- `POTETO_LAN_READONLY_KB=1`: block remote LAN clients from modifying your custom knowledge base (`1` or `true` enables read-only mode for non-local clients).
- `ACCESS_PASSWORD`: optional shared password protecting the Web UI and all `/api/*` routes (supports session cookies and `Authorization: Bearer <password>`). Leave unset for zero-auth local use.

### Option 3: Docker Deployment (Optional `ACCESS_PASSWORD`)

```bash
docker compose up -d --build

# Or with password protection enabled:
ACCESS_PASSWORD=your-strong-password docker compose up -d --build
```

### Option 4: Chrome / Edge Browser Extension (MV3)

1. Download and unzip `Poteto-Prompt-Studio-1.1.0-chrome-edge-extension.zip` from the [Latest Release](https://github.com/Xshaw12138/poteto-prompt-studio/releases/latest) (or use the `extension/` folder in this repo directly).
2. Open `chrome://extensions` or `edge://extensions`, enable **Developer mode**, click **Load unpacked**, and select the folder.
3. Click the floating `✦ Poteto` pill (or press `Alt+Shift+U`) on ChatGPT, Claude, Gemini, AI Studio, DeepSeek, Kimi, or Qwen. Runs 100% offline with one-click Undo, and optionally bridges to your local server.

### Option 5: Agent Skill (`SKILL.md`)

Copy `skills/poteto-prompt-studio/` into your project or global skills directory for Cursor, Claude Code, Windsurf, Codex, or Antigravity to apply the 16-symptom diagnosis, 14 operators, mandatory guardrails, and Anti-Slop rules directly in agent workflows.

### Option 6: Build the Desktop App from Source

```bash
cd desktop
npm install
npm run dev

# First full Windows build (generates icon, bundles app, builds portable & zip)
npm run build

# Faster incremental rebuilds afterward
npm run build:fast
npm run build:release
```

## Usage Guide

1. **Workbench (`Ctrl+1`)**
   - Paste a draft prompt (or click a quick example chip), optionally set domain, TRM level, output language, and style, then press `Ctrl+Enter`.
   - Review detected symptom badges, 5-dimension before/after scores, line-level diff, applied operators, and an optional tradeoff question.
   - Click the **rerun popover** on the result card to re-run the same prompt using offline mode or another saved LLM profile for side-by-side comparison.
2. **Optional LLM Deep Rewrite & Multi-Profile Setup**
   - Click the engine pill in the top-right corner to open **Settings**.
   - Switch to **LLM API** mode, create named profiles, and choose presets for DeepSeek, OpenAI, OpenRouter, Anthropic Claude, Google Gemini, or local Ollama (API key may stay blank for localhost Ollama).
   - Fetch available models, tune temperature, context window, max output, and reasoning effort, test connectivity, and switch profiles anytime from the top-bar dropdown.
   - Responses stream via SSE with visible reasoning, token usage, and latency.
3. **Pattern Library (`Ctrl+2`) & Lexicon / Principles (`Ctrl+3`)**
   - Browse the 29 bilingual before/after patterns, 54 domain terms, 24 `pstack` principles, and 8 engineering rules.
   - Add your own custom terms, templates, and banned words. They merge immediately into the local offline engine and can be imported or exported as JSON.
4. **Anti-Slop Linter & History (`Ctrl+4`)**
   - Paste drafts (emails, docs, PR descriptions, prompts) to highlight EN/ZH AI-slop words and regex patterns.
   - Run one-click automated cleanup and inspect or restore previous transformations from local history.
5. **Desktop Power Features**
   - **`Alt+Shift+P`**: global hotkey to show or hide the window from anywhere.
   - **Clipboard quick-capture banner**: when you focus the app with a prompt-like snippet copied, a non-intrusive banner offers one-click import.
   - **System tray & LAN sharing**: minimize to tray, enable optional silent autostart on login, toggle LAN sharing, and copy the LAN URL with one click.
   - **Workspace snapshot backup**: export or restore all profiles, custom knowledge base entries, and history in one JSON file (API keys are automatically redacted on export).

## Project Structure

```text
poteto-prompt-studio/
├── app/                         # Zero-dependency Node.js web app & engines
│   ├── server.mjs               # Local HTTP/SSE server & API relay
│   ├── engine/
│   │   ├── offline-engine.mjs   # 16-symptom rule engine & 5-dimension scorer
│   │   ├── llm-engine.mjs       # OpenAI-compatible / Anthropic / Gemini adapters
│   │   ├── anti-slop-linter.mjs # EN/ZH slop detector & auto-cleaner
│   │   └── knowledge-loader.mjs # Hot-reloadable KB + user-kb persistence
│   ├── public/
│   │   ├── index.html
│   │   ├── styles.css           # Tokenized light/dark glassmorphism system
│   │   └── js/                  # app.js, workbench.js, library.js, linter-history.js
│   └── test/                    # 34 automated unit & HTTP server tests
├── desktop/                     # Electron Windows desktop wrapper
│   ├── main.mjs                 # Window, tray, shortcut, clipboard, LAN controls
│   ├── preload.cjs              # Safe IPC bridge
│   ├── assets/                  # App icon (.ico / .png)
│   └── scripts/                 # prepare-bundle.mjs, build-fast.mjs
├── knowledge-base/              # Distilled methodology docs & structured JSON
│   ├── README.md
│   └── structured/              # operators, patterns, principles, vocabulary, anti_slop_rules
├── sources/
│   └── manifest.json            # Upstream repo URLs, commit SHAs & licenses
├── docs/
│   ├── screenshots/             # UI screenshots
│   └── sponsor/                 # Sponsor QR code
├── LICENSE
├── NOTICE.md
├── CHANGELOG.md
├── CONTRIBUTING.md
└── SECURITY.md
```

## CLI & MCP Server Mode

`app/` includes a zero-dependency CLI (`app/cli.mjs`) and stdio JSON-RPC MCP server (`app/mcp-server.mjs`).

```bash
# Upgrade a prompt from arguments or piped stdin
node app/cli.mjs upgrade --lang en "Make this export endpoint a bit faster"
echo "Fix this slow query with minimal changes" | node app/cli.mjs upgrade --json

# Lint or auto-clean AI-slop text (exit 1 on errors in CI with --fail-on-error)
node app/cli.mjs upgrade --lang en --type system "Audit {{service}} latency"
node app/cli.mjs lint --clean "Great question! Let us delve into this crucial tool."
node app/cli.mjs lint --fail-on-error "We must leverage synergy — amazing!"

# Start the local web server
node app/cli.mjs serve --port 3456 --lan-readonly
```

Add Poteto Prompt Studio as an MCP server in Cursor, Claude Code, or Antigravity (tools: `upgrade_prompt`, `diagnose_prompt`, `lint_anti_slop`, `search_knowledge_base`):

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

### Running Tests

```bash
cd app
npm test
npm run audit:css
```

Runs 45 automated tests covering the offline rule engine, prompt types & `{{variable}}` templates, incremental refinement, anti-slop linter, LLM response/streaming adapters, parallel A/B Arena SSE, HTTP server endpoints, update checker, starter preset packs, CLI, MCP stdio server, and static GitHub Pages builder, plus a strict CSS token & inline-style audit.

<a id="sponsor"></a>
## Sponsor

Poteto Prompt Studio is free and open-source under the MIT License. If it saves you time or helps sharpen your prompts, consider giving the repo a Star or buying me a coffee via WeChat Reward.

<p align="center">
  <img src="docs/sponsor/wechat-reward.jpg" alt="WeChat Reward QR Code (X_Shaw)" width="260" />
</p>

<p align="center"><sub>X_Shaw · WeChat Reward / 微信赞赏</sub></p>

## Credits & License

- **License:** [MIT License](LICENSE) (Copyright 2026 X_Shaw)
- **Upstream Attribution:** [NOTICE.md](NOTICE.md) and [knowledge-base/README.md](knowledge-base/README.md)
- **Changelog:** [CHANGELOG.md](CHANGELOG.md)
- **Contributing:** [CONTRIBUTING.md](CONTRIBUTING.md)
- **Security:** [SECURITY.md](SECURITY.md)
