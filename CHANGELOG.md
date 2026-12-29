# Changelog

All notable changes to Poteto Prompt Studio are documented in this file.

## v1.1.0 - 2026-12-29

### Added

- **Chrome / Edge Manifest V3 browser extension (`extension/`):** zero-build, offline-first extension powered by the same pure-ESM `offline-engine.mjs`, `anti-slop-linter.mjs`, and bundled KB (`scripts/build-extension.mjs`). Adds an isolated Shadow DOM quick-upgrade button and `Alt+Shift+U` shortcut on ChatGPT, Claude, Gemini, AI Studio, DeepSeek, Kimi, and Qwen with one-click Undo, plus a bilingual popup workbench and optional local server bridge (with `ACCESS_PASSWORD` Bearer token support).
- **Official Agent Skill package (`skills/poteto-prompt-studio/`):** drop-in `SKILL.md` and `references/quick-matrix.md` for Cursor, Claude Code, Windsurf, Codex, and Antigravity covering the 16-symptom matrix, 14 operators, mandatory guardrails, Anti-Slop rules, CLI recipes, and MCP setup.
- **Docker deployment & optional `ACCESS_PASSWORD` protection:** minimal non-root `Dockerfile` (`node:22-alpine`, zero `npm install`), `.dockerignore`, and `docker-compose.yml` with healthcheck and persistent KB volume. Setting `ACCESS_PASSWORD` enables timing-safe HttpOnly session cookie login (plus Bearer token auth for scripts/extensions) and a clean tokenized login modal in the Web UI.
- **Cross-platform icon & Release packaging polish:** upgraded `desktop/assets/icon.png` to `512x512` for macOS/Linux `electron-builder` compatibility, extended `.github/workflows/release.yml` to attach `Poteto-Prompt-Studio-<ver>-chrome-edge-extension.zip`, and extracted release notes directly from `CHANGELOG.md`.
- **GitHub Pages Live Demo:** static zero-install browser build (`scripts/build-pages.mjs`, `.github/workflows/pages.yml`) running the real offline engine, anti-slop linter, and `localStorage`-backed custom KB directly in the browser.
- **ZH / EN bilingual UI:** top-bar one-click language toggle (`app/public/js/i18n.js`) translating all tabs, controls, settings, quick examples, diagnostics, linter, history, and menus without reloading.
- **Starter custom KB preset packs:** 3 curated one-click importable JSON packs under `docs/presets/` (Frontend UI & Interaction Craft, Backend Perf & Reliability, Technical Writing & Unslop), exposed via `GET /api/presets` and importable from both Custom KB and Settings.
- **CLI & zero-dependency stdio MCP server:** `app/cli.mjs` (`upgrade`, `lint`, `serve`, `mcp`) and `app/mcp-server.mjs` exposing `upgrade_prompt`, `diagnose_prompt`, `lint_anti_slop`, and `search_knowledge_base` to Cursor, Claude Code, and Antigravity.
- **Manual in-app update check & open-source menu:** unified top-right menu for Web, Demo, and Desktop with manual GitHub Releases check (`GET /api/check-update` & `app/engine/update-checker.mjs`), repository, issues, and download links; also added to the Electron tray menu.
- **Automated multi-platform Release CI & CSS token audit gate:** `.github/workflows/release.yml` builds Windows, macOS, Linux, and Chrome/Edge extension artifacts with `SHA256SUMS.txt` on `v*` tags; `npm run audit:css` runs inside CI on Node 20, 22, and 24 (Ubuntu & Windows).
- **Social preview card & package metadata:** added `docs/social-preview.png` (`1280x640`) and complete license/repository/homepage/bin metadata in `app/package.json` and `desktop/package.json`.
- **Same-model A/B Live Arena:** run raw and upgraded prompts side by side in parallel against the same configured LLM profile via `POST /api/arena` and `/api/arena-stream`, streaming both replies with latency, token counts, and live Anti-Slop score deltas.
- **Incremental targeted refinement & version chain (`v1 -> v2 -> v3`):** quick refine chips (`Shorter -30%`, `+ Guardrails`, `To English`/`To Chinese`, `Unslop`, `As System`/`As Rules`) plus custom instructions via `POST /api/refine` and `/api/refine-stream`, with clickable version pills and `vs Raw` / `vs Prev` diff baselines.
- **Prompt types & `{{variable}}` reusable templates:** switch between User Prompt, System Prompt, and Agent Rules (`AGENTS.md` / `SKILL.md`) across offline engine, LLM engine, CLI (`--type`), and MCP (`promptType`). Automatically preserves `{{variable}}` placeholders and renders a fill-in & **Copy Filled** bar.
- **Expanded automated tests:** 50 passing tests covering update checker, preset packs, CLI, MCP server, static Pages build, prompt types, `{{variable}}` templates, incremental refinement, parallel A/B Arena SSE, `ACCESS_PASSWORD` auth lifecycle, extension integrity, Agent Skill package, Docker files, and icon dimensions.

## v1.0.0 - 2026-12-29

### Initial Public Release

- **Offline rule engine (zero API key):** millisecond local diagnosis and rewriting powered by the distilled `@poteto` knowledge base, covering 16 symptom types, 14 transformation operators, 29 bilingual prompt patterns, 24 `pstack` principles, 8 `lauren-poteto-rules` rules, 54 domain terms, and 25 EN + 19 ZH anti-slop banned words with 11 regex rules.
- **Grounded knowledge base with hot reload:** reads `knowledge-base/structured/*.json` directly; editing JSON files reloads without restarting. The desktop build also supports overriding the knowledge base from an external `knowledge-base/structured/` folder placed next to the executable.
- **Optional LLM deep rewrite:** supports OpenAI-compatible providers (DeepSeek, OpenAI, OpenRouter, Ollama, relay gateways), Anthropic Claude, and Google Gemini. Includes true SSE streaming, visible reasoning output, token and latency metrics, multiple named profiles, one-click quick switcher, rerun popover for comparing engines or profiles, context window / max output / reasoning effort controls, gateway fallbacks, and model discovery.
- **Explainable transformation output:** symptom badges, 5-dimension before/after scores, line-level diff comparison, operator trace, and optional product tradeoff question.
- **Anti-slop linter and history:** detects AI-slop patterns in both English and Chinese with inline highlights, supports one-click automated cleanup, and stores local transformation history.
- **Custom knowledge base and LAN sharing:** manage custom terms, prompt templates, and banned words with JSON import/export and offline auto-matching. Local network access defaults to read-only knowledge-base edits to protect shared files.
- **Workspace snapshot backup:** export and import profiles, custom knowledge base, and history as a single JSON file with API key redaction on export.
- **Windows desktop app (Electron):** portable single-file executable and unpacked build, integrated custom title bar, system tray with LAN address copy, `Alt+Shift+P` global shortcut, clipboard prompt detection banner, optional silent autostart, minimizable to tray, and native app menu.
- **Polished glassmorphism UI:** responsive light and dark themes, sliding tab indicator, tokenized CSS design system, WCAG AA verified contrast, keyboard shortcuts (`Ctrl+Enter`, `Ctrl+1` to `Ctrl+4`), and reduced-motion support.
- **Tested baseline:** 34 automated tests covering offline engine, anti-slop linter, LLM adapters, and HTTP server routes, plus static CSS audit and Playwright UI verification.
