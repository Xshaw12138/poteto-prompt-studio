<p align="center">
  <a href="README.md">English</a> ·
  <a href="README.zh-CN.md">简体中文</a> ·
  <strong>繁體中文</strong> ·
  <a href="README.ja.md">日本語</a>
</p>

# Poteto Prompt Studio

把模糊、保守、囉嗦的原始提示詞，快速升級為**更精準、更深入、可實證驗證且無 AI 味**的專業提示詞。支援零 Key 純離線執行，也可按需接入大型語言模型深度改寫。

[![License](https://img.shields.io/github/license/Xshaw12138/poteto-prompt-studio)](LICENSE)
[![Release](https://img.shields.io/github/v/release/Xshaw12138/poteto-prompt-studio)](https://github.com/Xshaw12138/poteto-prompt-studio/releases/latest)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-c85221)](https://xshaw12138.github.io/poteto-prompt-studio/)
[![CI](https://github.com/Xshaw12138/poteto-prompt-studio/actions/workflows/ci.yml/badge.svg)](https://github.com/Xshaw12138/poteto-prompt-studio/actions/workflows/ci.yml)
[![Node](https://img.shields.io/badge/node-%3E%3D20-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux%20%7C%20Web-0078D6)](https://github.com/Xshaw12138/poteto-prompt-studio/releases/latest)
[![Stars](https://img.shields.io/github/stars/Xshaw12138/poteto-prompt-studio?style=social)](https://github.com/Xshaw12138/poteto-prompt-studio)

> **[開啟線上體驗版（Live Demo）→](https://xshaw12138.github.io/poteto-prompt-studio/)**（純瀏覽器離線執行，無需下載安裝或 API Key）

## 介面預覽

<table>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/workbench-light.png" alt="轉換工作台亮色主題" width="100%" />
      <p align="center"><sub>轉換工作台（亮色主題）</sub></p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/workbench-dark.png" alt="轉換工作台暗色主題" width="100%" />
      <p align="center"><sub>轉換工作台（暗色主題）</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/linter-light.png" alt="去 AI 味質檢與歷史亮色主題" width="100%" />
      <p align="center"><sub>去 AI 味質檢與歷史（亮色主題）</sub></p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/linter-dark.png" alt="去 AI 味質檢與歷史暗色主題" width="100%" />
      <p align="center"><sub>去 AI 味質檢與歷史（暗色主題）</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/clipboard-banner.png" alt="剪貼簿智慧擷取橫幅" width="100%" />
      <p align="center"><sub>剪貼簿智慧擷取橫幅</sub></p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/settings-backup-dark.png" alt="設定與全量快照備份" width="100%" />
      <p align="center"><sub>引擎設定與全量快照備份（暗色主題）</sub></p>
    </td>
  </tr>
</table>

## 專案簡介

Poteto Prompt Studio 是一款本機優先的提示詞工程工作台，同時提供 Windows 桌面可攜版與零相依性 Web 版。其知識庫整理自 Lauren Tan（`@poteto`）公開的提示詞工程方法論：自動診斷草稿中的表達短板，套用對應的轉換算子與領域術語，去除 AI 味套話，並從 5 個維度量化前後差異。

> **免責聲明：** 本專案為非官方獨立開源專案，與 Lauren Tan、Cursor、SpaceX SI、xAI 無任何隸屬、背書或贊助關係。上游信源、提交 SHA 與授權條款請見 [NOTICE.md](NOTICE.md)。

## 核心優點

- **零 Key 離線規則引擎：** 無需 API Key 也不依賴外網，毫秒級於本機完成診斷與升級。內建 16 類症狀診斷、14 個轉換算子、29 個中英雙語模式、24 條 `pstack` 原則、8 條工程規則、54 個領域術語，以及 25 個英文 + 19 個中文去 AI 味禁詞與 11 條正則規則。
- **結構化知識庫熱重載：** 直接讀取 `knowledge-base/structured/*.json`，修改存檔後自動熱載入，不必重啟。Windows 桌面版支援於 `.exe` 同級目錄放置 `knowledge-base/structured/` 資料夾，免重新打包覆蓋詞庫與規則。
- **可選 LLM 深度改寫：** 支援 OpenAI 相容介面（DeepSeek、OpenAI、OpenRouter、本機 Ollama 與中轉閘道）、Anthropic Claude 及 Google Gemini。支援真 SSE 串流輸出、推理過程檢視、token 與延遲統計、多設定檔管理、頂欄快速切換、結果卡一鍵重跑對比、上下文視窗 / 最大輸出 / 推理強度設定、閘道回退與模型清單探索。
- **可解釋診斷與同模型 A/B 實測（Arena）：** 顯示症狀標籤、套用算子、5 維前後評分、逐行 Diff（支援對比原稿與上一版）及關鍵取捨反問，並可將原稿與升級版並行送入同一模型，左右串流比較真實回覆、耗時、Token 與潔淨度差值。
- **提示詞類型、`{{變數}}` 範本與版本鏈精修：** 支援切換 **User Prompt**、**System Prompt** 與 **AGENTS.md 規則文件**；自動保留 `{{variable}}` 佔位符並提供填表複製列；透過快捷按鈕或自訂指令進行增量精修，產生可回溯的 `v1 → v2 → v3` 版本鏈。
- **內建去 AI 味質檢與歷史紀錄：** 中英文 AI 味套話醒目標記與一鍵自動清理，於本機保存轉換歷史方便回溯複用。
- **自訂知識庫、擴充包與安全區網共享：** 可新增自訂術語、範本與禁詞（離線自動比對），並內建 3 套精選擴充包（`docs/presets/`：前端 UI、後端效能、技術寫作去味）一鍵匯入。區網共享預設啟用知識庫唯讀保護。
- **隱私優先的快照備份：** API Key 僅存於本機瀏覽器或桌面端的 `localStorage`，本機伺服器僅轉發以繞過 CORS，不寫入磁碟。匯出 JSON 快照會自動遮蔽 API Key。
- **中英雙語介面與線上體驗版：** 頂欄一鍵切換簡體中文 / English（免重整），並提供託管於 GitHub Pages 的瀏覽器離線 Live Demo。
- **CLI 與零相依 MCP Server：** 終端機可執行 `poteto-prompt upgrade / lint / serve`，也能將 `poteto-prompt mcp` 接入 Cursor、Claude Code 或 Antigravity。
- **桌面端、手動檢查更新與流暢體驗：** 單檔綠色可攜 `.exe`（推送 `v*` tag 自動建置 Windows / macOS / Linux 發行包），內建手動**檢查更新**與 GitHub 選單、全域快捷鍵 `Alt+Shift+P`、剪貼簿橫幅、系統匣與 WCAG AA 亮/暗毛玻璃主題。

## 真實改寫範例（離線引擎實測）

以下結果直接由**離線規則引擎（零 API Key）**產生，未經人工修改。

**原始提示詞：**
```text
让这个仪表盘首页更有高级感、更丝滑，也别太乱。
```

**偵測症狀：** `default_slop_design`（防平庸預設設計）+ `cant_name_it`（詞窮表達）  
**評分變化：** `44 -> 73` *(同輸入英文輸出模式評分：`44 -> 61`)*

**升級後提示詞（離線引擎實測原文輸出，簡體中文模式）：**
```text
设计目标：让这个仪表盘首页更有高级感、更丝滑，也别太乱。

先列出大家做这件事最常见的 10 种默认套路，然后把它们全部扔掉。快速做出 5 个粗糙但可扔掉的原型，离默认做法越远越好、彼此差异越大越好，放进统一切换器并附截图，让我先挑方向再精修。

术语与重框：
优先参考这些精确概念对齐目标：progressive disclosure（渐进式披露）、information scent（信息气味）、silhouette readability（剪影可读性）、sightlines（视线引导）。
若存在更贴切的专业词，先用大白话列 8 到 12 个（附核实案例），再用新词重写需求。

四维深化（做深不做大）：先明确顶级专家会做但我没问到的动作、最原始的一手输入材料、具体专业方法与工具，以及除主观感觉外的外部客观证据；能靠小原型或实验定夺的选项直接试完推荐，产品品味留给我拍板。
```

## 安裝與部署教學

### 方式一：Windows 綠色可攜桌面版（推薦，零相依性）

目標電腦無須安裝 Node.js 或任何建置工具。

1. 前往 [Releases 最新版本](https://github.com/Xshaw12138/poteto-prompt-studio/releases/latest) 下載 `Poteto-Prompt-Studio-1.1.0-portable.exe`。
2. *(可選)* 使用附件的 `SHA256SUMS.txt` 驗證檔案雜湊：
   ```powershell
   Get-FileHash .\Poteto-Prompt-Studio-1.1.0-portable.exe -Algorithm SHA256
   ```
3. 雙擊即可啟動。
   - **SmartScreen 提醒：** 開源可攜版未購買商業程式碼簽章，首次開啟可能出現 Windows SmartScreen 警示。核對 SHA256 與 Release 頁面一致後，點選「其他資訊」再點「仍要執行」。
4. **外置知識庫覆蓋：** 在 `.exe` 同級目錄放置 `knowledge-base/structured/` 資料夾並重啟軟體，即可免重新打包覆蓋算子、模式、術語與禁詞規則。

### 方式二：從原始碼啟動 Web 版（Windows / macOS / Linux）

需要 **Node.js >= 20**，`app/` 目錄**零 npm 相依套件**。

```bash
git clone https://github.com/Xshaw12138/poteto-prompt-studio.git
cd poteto-prompt-studio/app
npm start
```

啟動後於瀏覽器開啟 `http://127.0.0.1:3456`。

**Windows 根目錄快捷腳本：**
- 雙擊 `启动提示词工具.bat`：自動檢查 Node.js、啟動 `app/server.mjs` 並開啟 `http://127.0.0.1:3456`。
- 若區網同事連線逾時：對 `开放内网端口3456(右键管理员运行).bat` 按右鍵選擇「以系統管理員身分執行」一次，放行連入 TCP `3456`。

**常用環境變數：**
- `HOST`：監聽位址（預設 `0.0.0.0` 開啟區網共享；設為 `127.0.0.1` 僅限本機存取）。
- `PORT`：監聽連接埠（預設 `3456`）。
- `POTETO_LAN_READONLY_KB=1`：禁止區網用戶端修改主機自訂知識庫（設為 `1` 或 `true` 啟用唯讀保護）。
- `ACCESS_PASSWORD`：可選存取密碼，啟用後保護 Web 介面與所有 `/api/*` 介面（支援登入 Cookie 與 `Authorization: Bearer <password>`）。未設定則維持免密直連。

### 方式三：Docker 部署（支援可選 `ACCESS_PASSWORD`）

```bash
docker compose up -d --build

# 啟用密碼保護：
ACCESS_PASSWORD=your-strong-password docker compose up -d --build
```

### 方式四：Chrome / Edge 瀏覽器擴充功能（MV3）

1. 下載並解壓縮 `Poteto-Prompt-Studio-1.1.0-chrome-edge-extension.zip`（或直接使用倉庫內的 `extension/` 目錄）。
2. 開啟 `chrome://extensions` 或 `edge://extensions`，啟用「開發人員模式」，點擊「載入未封裝項目」選擇該資料夾。
3. 於 ChatGPT、Claude、Gemini、AI Studio、DeepSeek、Kimi、Qwen 輸入框旁點擊 `✦ Poteto`（或按 `Alt+Shift+U`），離線升級並支援復原，亦可橋接本機服務。

### 方式五：Agent Skill 技能包（`SKILL.md`）

將 `skills/poteto-prompt-studio/` 複製到 Cursor、Claude Code、Windsurf、Codex 或 Antigravity 的 skills 目錄即可直接套用完整方法論。

### 方式六：從原始碼建置桌面版

```bash
cd desktop
npm install
npm run dev

# 首次完整建置（產生圖示、打包 app、產出 portable 與 zip）
npm run build

# 後續快速增量建置
npm run build:fast
npm run build:release
```

## 使用教學

1. **轉換工作台（`Ctrl+1`）**
   - 貼上原始提示詞（或點選上方快捷範例），依需求選擇領域、任務成熟度（TRM）、輸出語言與風格，按 `Ctrl+Enter` 立即升級。
   - 在右側查看症狀標籤、5 維前後評分、逐行 Diff 對比、套用算子與產品取捨反問。
   - 點選結果卡的**重跑切換選單**，可用離線引擎或其他已儲存的模型設定檔快速重跑比較。
2. **可選 LLM 深度改寫與多設定檔管理**
   - 點選右上角引擎狀態膠囊開啟**設定**。
   - 切換至「大模型 API 深度改寫」，建立多個命名設定檔，一鍵帶入 DeepSeek、OpenAI、OpenRouter、Anthropic Claude、Google Gemini 或本機 Ollama 預設（僅本機 Ollama 允許留空 API Key）。
   - 支援拉取模型清單、調整溫度 / 上下文視窗 / 最大輸出 / 推理強度、測試連線，並可在頂欄下拉選單快速切換。
   - 改寫時支援真 SSE 串流輸出，即時顯示推理過程、token 用量與延遲。
3. **模式庫（`Ctrl+2`）與詞庫原則（`Ctrl+3`）**
   - 瀏覽 29 個雙語 Before/After 模式、54 個領域術語、24 條 `pstack` 原則與 8 條工程規則。
   - 可新增自訂術語、範本與禁詞，離線引擎即時生效，並支援 JSON 匯入與匯出。
4. **去 AI 味質檢與歷史（`Ctrl+4`）**
   - 貼上文章、郵件、PR 說明或提示詞，醒目標示中英文 AI 味套話與正則命中項目。
   - 支援一鍵自動清理，並可於歷史紀錄回溯或還原過去的轉換結果。
5. **桌面端效率功能**
   - **`Alt+Shift+P`**：全域快捷鍵，隨時顯示或隱藏視窗。
   - **剪貼簿擷取橫幅**：複製疑似提示詞的文字後切回視窗，頂部橫幅提供一鍵匯入。
   - **系統匣與區網共享**：關閉視窗可縮至系統匣，支援靜默開機自啟、區網共享開關與一鍵複製區網網址。
   - **全量快照備份**：一鍵匯出/還原模型設定檔、自訂知識庫與歷史紀錄為單一 JSON 檔案（匯出時自動遮蔽 API Key）。

## 專案結構

```text
poteto-prompt-studio/
├── app/                         # 零相依性 Node.js Web 應用與核心引擎
│   ├── server.mjs               # 本機 HTTP/SSE 服務與 API 轉發
│   ├── engine/
│   │   ├── offline-engine.mjs   # 16 類症狀離線規則引擎與 5 維評分
│   │   ├── llm-engine.mjs       # OpenAI 相容 / Anthropic / Gemini 轉接器
│   │   ├── anti-slop-linter.mjs # 中英文去 AI 味偵測與自動清理
│   │   └── knowledge-loader.mjs # 知識庫熱載入與自訂庫持久化
│   ├── public/
│   │   ├── index.html
│   │   ├── styles.css           # Token 化亮/暗毛玻璃設計系統
│   │   └── js/                  # app.js、workbench.js、library.js、linter-history.js
│   └── test/                    # 34 項自動化單元與介面測試
├── desktop/                     # Electron Windows 桌面端封裝
│   ├── main.mjs                 # 視窗、系統匣、快捷鍵、剪貼簿、區網控制
│   ├── preload.cjs              # 安全 IPC 橋接
│   ├── assets/                  # 應用圖示（.ico / .png）
│   └── scripts/                 # prepare-bundle.mjs、build-fast.mjs
├── knowledge-base/              # 蒸餾後的方法論文件與結構化 JSON
│   ├── README.md
│   └── structured/              # operators、patterns、principles、vocabulary、anti_slop_rules
├── sources/
│   └── manifest.json            # 上游倉庫網址、提交 SHA 與授權清單
├── docs/
│   ├── screenshots/             # 介面截圖
│   └── sponsor/                 # 贊賞二維碼
├── LICENSE
├── NOTICE.md
├── CHANGELOG.md
├── CONTRIBUTING.md
└── SECURITY.md
```

## CLI 與 MCP Server 模式

`app/` 內建零相依命令列工具（`app/cli.mjs`）與 stdio JSON-RPC MCP 服務（`app/mcp-server.mjs`）：

```bash
node app/cli.mjs upgrade --lang en "Make this export endpoint a bit faster"
node app/cli.mjs lint --clean "Great question! Let us delve into this crucial tool."
node app/cli.mjs serve --port 3456 --lan-readonly
```

MCP 設定範例（工具：`upgrade_prompt`、`diagnose_prompt`、`lint_anti_slop`、`search_knowledge_base`）：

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

### 執行測試

```bash
cd app
npm test
npm run audit:css
```

包含 45 項自動化測試（離線引擎、提示詞類型與 `{{變數}}`、定向精修、去 AI 味、LLM 串流、並行 A/B Arena SSE、HTTP API、更新檢查、擴充包、CLI、MCP 與 GitHub Pages 建置）及 CSS 令牌稽核。

<a id="sponsor"></a>
## 贊助支持

Poteto Prompt Studio 採用 MIT 授權免費開源。如果這個工具對你有幫助，歡迎點個 Star，或透過微信贊賞請作者喝杯咖啡。

<p align="center">
  <img src="docs/sponsor/wechat-reward.jpg" alt="微信贊賞碼 (X_Shaw)" width="260" />
</p>

<p align="center"><sub>X_Shaw · WeChat Reward / 微信赞赏</sub></p>

## 致謝與授權

- **開源授權：** [MIT License](LICENSE)（Copyright 2026 X_Shaw）
- **上游歸屬說明：** [NOTICE.md](NOTICE.md) 與 [knowledge-base/README.md](knowledge-base/README.md)
- **更新紀錄：** [CHANGELOG.md](CHANGELOG.md)
- **參與貢獻：** [CONTRIBUTING.md](CONTRIBUTING.md)
- **安全性說明：** [SECURITY.md](SECURITY.md)
