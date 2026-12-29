# Contributing / 参与贡献

Thanks for considering a contribution to Poteto Prompt Studio! / 欢迎参与 Poteto Prompt Studio 的改进与贡献。

## Development Setup / 开发环境

- Requires **Node.js >= 20**.
- The web app (`app/`) has **zero npm dependencies** for runtime and tests.

```bash
# Run the local web server
cd app
npm start

# Run automated tests and CSS token audit
npm test
npm run audit:css

# Build static GitHub Pages demo bundle into dist-pages/
npm run build:pages
```

Desktop app development (`desktop/`):

```bash
cd desktop
npm install
npm run dev

# First full release build
npm run build

# Faster incremental rebuilds afterward
npm run build:fast
npm run build:release
```

## Pull Request Guidelines / 提交规范

1. **Keep tests green:** run `cd app && npm test` before opening a PR.
2. **Respect the CSS token system:** define colors, spacing, radii, and shadows as CSS custom properties in `app/public/styles.css` (`:root` and `[data-theme="dark"]`). Avoid hardcoded colors, magic spacing values, inline styles, or arbitrary `z-index` literals.
3. **Keep keys local:** do not commit `.env` files, API keys, personal snapshots, or `app/data/` runtime files.
4. **Update docs when behavior changes:** note user-facing changes in `CHANGELOG.md` and keep multilingual READMEs aligned when adding major features.
5. **UI changes:** include a light and dark screenshot in your PR description and verify keyboard accessibility.

## Reporting Issues / 反馈问题

Use the GitHub issue templates for bug reports and feature requests. Please include steps to reproduce, expected vs. actual behavior, and your OS / Node version.
