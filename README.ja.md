<p align="center">
  <a href="README.md">English</a> ·
  <a href="README.zh-CN.md">简体中文</a> ·
  <a href="README.zh-TW.md">繁體中文</a> ·
  <strong>日本語</strong>
</p>

# Poteto Prompt Studio

曖昧で保守的なプロンプトを、**より的確で深く、検証可能で AI 臭さのない**プロンプトへ変換するローカルファーストのワークベンチです。API キー不要のオフライン規則エンジンと、任意の LLM による深い書き換えの両方に対応しています。

[![License](https://img.shields.io/github/license/Xshaw12138/poteto-prompt-studio)](LICENSE)
[![Release](https://img.shields.io/github/v/release/Xshaw12138/poteto-prompt-studio)](https://github.com/Xshaw12138/poteto-prompt-studio/releases/latest)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-c85221)](https://xshaw12138.github.io/poteto-prompt-studio/)
[![CI](https://github.com/Xshaw12138/poteto-prompt-studio/actions/workflows/ci.yml/badge.svg)](https://github.com/Xshaw12138/poteto-prompt-studio/actions/workflows/ci.yml)
[![Node](https://img.shields.io/badge/node-%3E%3D20-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux%20%7C%20Web-0078D6)](https://github.com/Xshaw12138/poteto-prompt-studio/releases/latest)
[![Stars](https://img.shields.io/github/stars/Xshaw12138/poteto-prompt-studio?style=social)](https://github.com/Xshaw12138/poteto-prompt-studio)

> **[オンラインデモを試す（Live Demo）→](https://xshaw12138.github.io/poteto-prompt-studio/)**（ブラウザ内で完全オフライン動作・インストール / API キー不要）

## スクリーンショット

<table>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/workbench-light.png" alt="ワークベンチ ライトテーマ" width="100%" />
      <p align="center"><sub>ワークベンチ（ライトテーマ）</sub></p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/workbench-dark.png" alt="ワークベンチ ダークテーマ" width="100%" />
      <p align="center"><sub>ワークベンチ（ダークテーマ）</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/linter-light.png" alt="AI 臭さリンターと履歴 ライトテーマ" width="100%" />
      <p align="center"><sub>AI 臭さリンター・履歴（ライトテーマ）</sub></p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/linter-dark.png" alt="AI 臭さリンターと履歴 ダークテーマ" width="100%" />
      <p align="center"><sub>AI 臭さリンター・履歴（ダークテーマ）</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/clipboard-banner.png" alt="クリップボード検出バナー" width="100%" />
      <p align="center"><sub>クリップボード検出バナー</sub></p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/settings-backup-dark.png" alt="設定とスナップショットバックアップ" width="100%" />
      <p align="center"><sub>設定・スナップショットバックアップ（ダークテーマ）</sub></p>
    </td>
  </tr>
</table>

## 概要

Poteto Prompt Studio は、Windows デスクトップ版と依存ゼロの Web 版を提供するローカルファーストのプロンプト変換ツールです。Lauren Tan（`@poteto`）が公開しているプロンプト手法を整理したナレッジベースに基づき、下書きの弱点を診断し、変換オペレーターと専門用語を補い、AI らしい定型表現を削り、5 つの評価軸でビフォー・アフターを数値化します。

> **免責事項:** 本プロジェクトは非公式のコミュニティプロジェクトであり、Lauren Tan、Cursor、SpaceX SI、xAI との提携・承認・後援関係はありません。参照元リポジトリ・コミット SHA・ライセンスの詳細は [NOTICE.md](NOTICE.md) をご覧ください。

## 主な特長

- **API キー不要のオフライン規則エンジン:** 外部通信も API キーもなしで数ミリ秒でローカル実行。16 種類の症状診断、14 個の変換オペレーター、29 個の英中バイリンガルパターン、24 個の `pstack` 原則、8 個のエンジニアリング規則、54 個の専門用語、英語 25 語・中国語 19 語の禁止ワードと 11 本の正規表現ルールを搭載しています。
- **ホットリロード対応ナレッジベース:** `knowledge-base/structured/*.json` を直接読み込み、編集後に再起動せず自動反映されます。Windows デスクトップ版は `.exe` と同じフォルダに `knowledge-base/structured/` を置くだけで、再ビルドなしにルールを上書きできます。
- **任意の LLM による深い書き換え:** OpenAI 互換 API（DeepSeek、OpenAI、OpenRouter、ローカル Ollama、各種中継ゲートウェイ）、Anthropic Claude、Google Gemini に対応。SSE ストリーミング、思考過程の表示、トークン数とレイテンシ表示、複数プロファイル管理、ワンクリック切り替え、結果カードからの再実行比較、コンテキストウィンドウ / 最大出力 / 推論強度の調整、ゲートウェイフォールバック、モデル一覧取得を備えています。
- **根拠が見える出力と同モデル A/B 実測（Arena）：** 症状バッジ、適用オペレーター、5 軸スコア、行単位 Diff（元プロンプト / 直前バージョン比較）、トレードオフ質問を表示。さらに「**A/B 実測**」タブで元プロンプトと変換後を同一モデルへ並列送信し、実際の応答・レイテンシ・トークン数・AI 臭さスコアを横並びで比較できます。
- **プロンプト種別・`{{変数}}` テンプレート・バージョン管理:** **User** / **System** / **AGENTS.md** の 3 形式を切り替え可能。`{{variable}}` プレースホルダーを自動保護し入力フォームから即座に展開コピーでき、クイック指示チップや自由入力による差分リファインで `v1 → v2 → v3` の履歴を行き来できます。
- **AI 臭さリンターと履歴:** 英語・中国語の定型表現をハイライト検出し、ワンクリックで自動クリーンアップできます。変換履歴もローカルに保存されます。
- **カスタムナレッジベース・プリセットパック・安全な LAN 共有:** 独自の用語・テンプレート・禁止ワードを追加できるほか、3 種のプリセットパック（`docs/presets/`：フロントエンド UI・バックエンド性能・技術文書）をワンクリックで取り込めます。LAN 共有時は既定で読み取り専用保護が有効です。
- **プライバシー重視のバックアップ:** API キーはローカルの `localStorage` のみに保存され、サーバーは中継のみでディスクに書き出しません。JSON スナップショット出力時に自動伏せ字化されます。
- **中英バイリンガル UI とブラウザデモ:** 上部ボタンで中国語 / 英語をリロードなしで切り替え可能。GitHub Pages 上でそのまま試せる Live Demo も用意しています。
- **CLI と依存ゼロ MCP Server:** ターミナルから `poteto-prompt upgrade / lint / serve` を実行できるほか、`poteto-prompt mcp` で Cursor・Claude Code・Antigravity と連携できます。
- **デスクトップ版・手動更新確認:** 単一ファイルのポータブル `.exe`（`v*` タグで Windows / macOS / Linux を自動ビルド）、手動の**更新確認**と GitHub リンク、`Alt+Shift+P`、クリップボードバナー、WCAG AA ライト/ダークテーマを備えています。

## 実際の変換例（オフラインエンジン出力）

以下は **オフライン規則エンジン（API キーなし）** による実出力です。中国語のプロンプトを入力し、出力言語に英語を選択しました。

**入力プロンプト:**
```text
让这个仪表盘首页更有高级感、更丝滑，也别太乱。
```

**検出された症状:** `default_slop_design`（凡庸な既定デザイン回避）+ `cant_name_it`（語彙不足）  
**スコア変化:** `44 -> 61` *（同じ入力で中国語出力を選んだ場合：`44 -> 73`）*

**変換後プロンプト（オフラインエンジン実出力・英語モード）:**
```text
Goal: 让这个仪表盘首页更有高级感、更丝滑，也别太乱。. List the 10 most common default ways people do this and throw all of them away. Build 5 rough throwaway prototypes as far from those defaults and from each other as possible behind one switcher, with screenshots, so I can pick one direction to refine.

Key domain terms to anchor this task: progressive disclosure, information scent, silhouette readability, sightlines. If better terms apply, list 8 to 12 ranked terms with plain meanings and verified examples first, then rewrite the ask.

Go deeper, not bigger: name what a top expert would do that I missed, start from the rawest primary materials, use concrete methods/tools, and define external objective proof. Prototype choices an experiment can settle; leave preference calls to me.
```

## インストールとセットアップ

### 方法 1: Windows ポータブル版（推奨・依存ゼロ）

Node.js やビルドツールのインストールは不要です。

1. [Releases 最新版](https://github.com/Xshaw12138/poteto-prompt-studio/releases/latest) から `Poteto-Prompt-Studio-1.1.0-portable.exe` をダウンロードします。
2. *（任意）* 同梱の `SHA256SUMS.txt` でハッシュ値を確認します:
   ```powershell
   Get-FileHash .\Poteto-Prompt-Studio-1.1.0-portable.exe -Algorithm SHA256
   ```
3. `.exe` をダブルクリックして起動します。
   - **SmartScreen について:** 未署名のオープンソース実行ファイルのため、初回起動時に Windows SmartScreen の警告が出ることがあります。SHA256 がリリースページと一致することを確認し、「詳細情報」→「実行」を選択してください。
4. **外部ナレッジベースの上書き:** `.exe` と同じフォルダに `knowledge-base/structured/` フォルダを置いて再起動すると、再ビルドなしでオペレーター・パターン・語彙・禁止ワードを上書きできます。

### 方法 2: ソースから Web 版を起動（Windows / macOS / Linux）

**Node.js >= 20** が必要です。`app/` は **npm 依存ゼロ** です。

```bash
git clone https://github.com/Xshaw12138/poteto-prompt-studio.git
cd poteto-prompt-studio/app
npm start
```

ブラウザで `http://127.0.0.1:3456` を開きます。

**Windows 用ショートカットスクリプト（リポジトリルート）:**
- `启动提示词工具.bat` をダブルクリックすると、Node.js を確認して `app/server.mjs` を起動し、`http://127.0.0.1:3456` を開きます。
- LAN 内の別端末から接続できない場合は、`开放内网端口3456(右键管理员运行).bat` を右クリックして「管理者として実行」を 1 回だけ行うと TCP `3456` の受信が許可されます。

**環境変数:**
- `HOST`: バインドアドレス（既定 `0.0.0.0` で LAN 共有有効。`HOST=127.0.0.1` でローカル限定）。
- `PORT`: ポート番号（既定 `3456`）。
- `POTETO_LAN_READONLY_KB=1`: リモート端末からのカスタムナレッジベース編集を禁止（`1` または `true`）。
- `ACCESS_PASSWORD`: 任意のアクセスパスワード。設定すると Web UI と全 `/api/*` を保護します（Cookie / `Authorization: Bearer` 対応）。未設定時は認証なし。

### 方法 3: Docker デプロイ（任意の `ACCESS_PASSWORD` 対応）

```bash
docker compose up -d --build

# パスワード保護を有効にする場合:
ACCESS_PASSWORD=your-strong-password docker compose up -d --build
```

### 方法 4: Chrome / Edge 拡張機能（MV3）

1. [Releases 最新版](https://github.com/Xshaw12138/poteto-prompt-studio/releases/latest) から `Poteto-Prompt-Studio-1.1.0-chrome-edge-extension.zip` を展開（またはリポジトリ内の `extension/` を直接使用）。
2. `chrome://extensions` または `edge://extensions` で「デベロッパー モード」を有効にし、「パッケージ化されていない拡張機能を読み込む」で選択します。
3. ChatGPT / Claude / Gemini / AI Studio / DeepSeek / Kimi / Qwen の入力欄付近の `✦ Poteto` ボタン（または `Alt+Shift+U`）で完全オフライン変換でき、ワンクリックで元に戻せます。

### 方法 5: Agent Skill（`SKILL.md`）

`skills/poteto-prompt-studio/` を Cursor / Claude Code / Windsurf / Codex / Antigravity の skills フォルダに配置すると、診断・変換・去 AI 味チェックをそのまま組み込めます。

### 方法 6: ソースからデスクトップ版をビルド

```bash
cd desktop
npm install
npm run dev

# 初回のフルビルド（アイコン生成・バンドル・portable/zip 出力）
npm run build

# 2 回目以降の高速インクリメンタルビルド
npm run build:fast
npm run build:release
```

## 使い方ガイド

1. **変換ワークベンチ（`Ctrl+1`）**
   - 元のプロンプトを貼り付けるか上部サンプルをクリックし、必要に応じて領域・成熟度（TRM）・出力言語・スタイルを選び、`Ctrl+Enter` で実行します。
   - 右側で症状バッジ、5 軸の前後スコア、行単位 Diff、適用オペレーター、トレードオフ質問を確認します。
   - 結果カードの**再実行メニュー**から、オフラインモードや別プロファイルで同じ入力を再実行して比較できます。
2. **任意の LLM 書き換え・複数プロファイル**
   - 右上のエンジンピルから**設定**を開きます。
   - LLM API モードに切り替え、DeepSeek / OpenAI / OpenRouter / Anthropic Claude / Google Gemini / ローカル Ollama のプリセットから名前付きプロファイルを作成できます（ローカル Ollama のみ API キー空欄可）。
   - モデル一覧取得、温度・コンテキストウィンドウ・最大出力・推論強度の調整、接続テストに対応し、上部ドロップダウンで素早く切り替えられます。
   - SSE ストリーミングにより思考過程・トークン数・レイテンシをリアルタイム表示します。
3. **パターン集（`Ctrl+2`）と語彙・原則（`Ctrl+3`）**
   - 29 個のバイリンガルパターン、54 個の専門用語、24 個の `pstack` 原則、8 個の規則を閲覧できます。
   - カスタムの用語・テンプレート・禁止ワードを追加するとオフラインエンジンへ即時反映され、JSON 形式で入出力可能です。
4. **AI 臭さリンター・履歴（`Ctrl+4`）**
   - 記事・メール・PR 説明・プロンプトを貼り付け、英中の定型表現と正規表現ヒット箇所をハイライト表示します。
   - ワンクリック自動クリーンアップと、ローカル履歴からの復元に対応しています。
5. **デスクトップ版の便利機能**
   - **`Alt+Shift+P`**: グローバルホットキーでウィンドウをいつでも表示・非表示。
   - **クリップボード検出バナー**: プロンプトらしいテキストをコピーしてウィンドウに戻ると、ワンクリック取り込みバナーが表示されます。
   - **システムトレイと LAN 共有**: トレイ常駐、サイレント自動起動、LAN 共有切替、LAN URL コピーに対応。
   - **スナップショットバックアップ**: プロファイル・カスタムナレッジベース・履歴を単一 JSON で書き出し・復元できます（API キーは自動伏せ字化）。

## プロジェクト構成

```text
poteto-prompt-studio/
├── app/                         # 依存ゼロの Node.js Web アプリとエンジン
│   ├── server.mjs               # ローカル HTTP/SSE サーバーと API 中継
│   ├── engine/
│   │   ├── offline-engine.mjs   # 16 症状オフライン規則エンジン・5 軸スコア
│   │   ├── llm-engine.mjs       # OpenAI 互換 / Anthropic / Gemini アダプター
│   │   ├── anti-slop-linter.mjs # 英中 AI 臭さ検出・自動クリーン
│   │   └── knowledge-loader.mjs # ホットリロード・カスタム KB 永続化
│   ├── public/
│   │   ├── index.html
│   │   ├── styles.css           # トークン化ライト/ダーク設計システム
│   │   └── js/                  # app.js, workbench.js, library.js, linter-history.js
│   └── test/                    # 自動テスト 34 件
├── desktop/                     # Electron Windows デスクトップラッパー
│   ├── main.mjs                 # ウィンドウ・トレイ・ホットキー・LAN 制御
│   ├── preload.cjs              # 安全な IPC ブリッジ
│   ├── assets/                  # アプリアイコン（.ico / .png）
│   └── scripts/                 # prepare-bundle.mjs, build-fast.mjs
├── knowledge-base/              # 整理済みドキュメントと構造化 JSON
│   ├── README.md
│   └── structured/              # operators, patterns, principles, vocabulary, anti_slop_rules
├── sources/
│   └── manifest.json            # 参照元リポジトリ URL・SHA・ライセンス一覧
├── docs/
│   ├── screenshots/             # UI スクリーンショット
│   └── sponsor/                 # スポンサー QR コード
├── LICENSE
├── NOTICE.md
├── CHANGELOG.md
├── CONTRIBUTING.md
└── SECURITY.md
```

## CLI・MCP Server モード

`app/` には依存ゼロの CLI（`app/cli.mjs`）と stdio JSON-RPC MCP サーバー（`app/mcp-server.mjs`）を同梱しています。

```bash
node app/cli.mjs upgrade --lang en "Make this export endpoint a bit faster"
node app/cli.mjs lint --clean "Great question! Let us delve into this crucial tool."
node app/cli.mjs serve --port 3456 --lan-readonly
```

MCP 設定例（ツール：`upgrade_prompt` / `diagnose_prompt` / `lint_anti_slop` / `search_knowledge_base`）:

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

### テスト実行

```bash
cd app
npm test
npm run audit:css
```

オフライン規則エンジン、プロンプト種別・`{{変数}}`、差分リファイン、AI 臭さリンター、LLM 処理、並列 A/B Arena SSE、HTTP API、更新確認、プリセット、CLI、MCP、GitHub Pages ビルドを検証する 45 件の自動テストと CSS トークン監査を実行します。

<a id="sponsor"></a>
## スポンサー / 応援

Poteto Prompt Studio は MIT ライセンスで無料公開しています。役に立ったと感じたら、ぜひ Star を押したり、WeChat Reward で応援してもらえると励みになります。

<p align="center">
  <img src="docs/sponsor/wechat-reward.jpg" alt="WeChat Reward QR Code (X_Shaw)" width="260" />
</p>

<p align="center"><sub>X_Shaw · WeChat Reward / 微信赞赏</sub></p>

## クレジット・ライセンス

- **ライセンス:** [MIT License](LICENSE)（Copyright 2026 X_Shaw）
- **参照元の明記:** [NOTICE.md](NOTICE.md)・[knowledge-base/README.md](knowledge-base/README.md)
- **変更履歴:** [CHANGELOG.md](CHANGELOG.md)
- **コントリビューション:** [CONTRIBUTING.md](CONTRIBUTING.md)
- **セキュリティ:** [SECURITY.md](SECURITY.md)
