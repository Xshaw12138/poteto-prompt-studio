# Changelog

All notable changes to Poteto Prompt Studio are documented in this file.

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
