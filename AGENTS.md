# AGENTS.md

## 指令

- `npm run dev`：開發伺服器
- `npm test`：`node --test` 跑 `src/**/*.test.js`
- `npm run build`：正式建置

## 結構

- `src/rules/`：純邏輯，不 import Phaser；所有函式回傳新 state、不改動輸入。數值集中在 `tuning.js`，亂數用帶種子的 `random.js`（mulberry32，狀態存在 state.rng 裡）。
  - `sim.js` 的 `tick` 是一天：計時器（日期加一）→ 成長（`growth.js`）→ 火災（`fire.js`）→ 疫病（`illness.js`）→ 治安（`crime.js`）→ 收支 → 里程碑。悠閒模式（`relaxed`）不發生新災害。
  - 災害：`hazards.js` 的 `HAZARDS` 是火災、治安、疫病的單一描述（目標、涵蓋、人口門檻、顧問建議的工具），數值在 `tuning.js` 的 `FIRE`／`CRIME`／`ILLNESS`。火災與疫病是逐格計時、會蔓延、涵蓋內即解除的災害（`burn`、`sick` 兩層），共用 `spread.js` 的 `stepSpreading`；治安只扣資金，不留逐格狀態。
  - `advisor.js` 的 `advise(state)` 是純函式，依優先序回傳最多 3 筆 `{ code, tool }` 建議（取代舊的新手引導），文字在 `ui/messages.js` 的 `adviceText`。
  - `economy.js` 的 `deriveStats` 一次算出人口、職缺、地價、需求、收支，同一份 state 只算一次（WeakMap 快取）。
  - `landvalue.js` 的 `serviceMask(state, kind)` 取得某種設施的涵蓋遮罩（半徑與地價加成在 `tuning.js` 的 `SERVICE`）；水電容量判斷在 `utilities.js`（1 級建築不耗水電），成長、格子資訊與顧問共用。
  - `fixtures.js` 是測試專用的空白地圖與擺放工具。
- `src/scenes/`：Phaser 場景（2.5D 等角，格子是 2:1 菱形）。`TownScene.js` 串起迴圈、輸入與介面；`iso.js` 是等角座標換算（格子 ↔ 世界座標）與 `LAYER`／`DEPTH_ON_TOP` 的深度排序，純函式、有測試；`tileKeys.js` 把 state 對應成貼圖名稱（純函式、有測試）；`keys.js` 的 `keyAction` 把按鍵翻成動作（純函式、有測試）。
  - `textures/index.js` 列出 BootScene 預載的 `public/tiles/` PNG（寬 64，原點 (0.5, 1) 對齊菱形最下頂點）。換圖時查 `art/manifest.json` 的來源和尺寸。地表、道路、空分區與災害圖示用 `node art/ground/draw.mjs` 重建（需 librsvg），用 `python3 art/ground/verify.py` 檢查接縫與定位（需 Pillow）。游標、涵蓋高亮、粒子和人車由 `textures/fx.js` 繪製。
- `src/ui/`：疊在 canvas 上的 DOM 介面（繁體中文）。玩家看到的文字與可測的顯示邏輯都在 `messages.js`（含顧問清單 `adviceEntries`、格子提示 `hoverLines`），規則層只回傳代碼。
  - `toolGroups.js`：工具列分類（依 `tool.group`）、Q／E 切換、「新」標記的解鎖追蹤，純邏輯、有測試。`toolbar.js` 管理建設工具與顧問入口。
  - `hud.js` 顯示資金、人口、市政詳情與時間控制。`advisorPanel.js` 顯示顧問建議。`ui/index.js` 管理面板切換，`insets()` 和 `overviewInsets()` 將介面遮擋範圍交給鏡頭。
  - `selectionScreen.js` 與 `TownScene.js` 共用 `rules/district.js` 的 `prepareOpening`，確保預覽和開局一致。
- `src/storage.js`：localStorage 存取，鍵名固定（`tuning.SAVE_KEY`），版本寫在存檔內容的 `v`；版本不符時拒絕並提示；讀寫失敗要顯示給玩家，不能吞掉。

## 規則

- 先寫會失敗的測試再實作；測試斷言具體數值與可觀察結果。
- 改手感或平衡只動 `tuning.js`，改完跑 `npm test`。
- 每個檔案 400 行以內，依功能拆檔。註解只寫「為什麼」，用繁體中文；不留 `console.log`。
- 開發模式（`import.meta.env.DEV`）會把唯讀的取得函式掛在 `window.__town`（`getState`、`getTool`、`getSpeed`、`cellToScreen`），給冒煙測試用；正式建置不含。
- 存檔格式改變時遞增 `SAVE_VERSION`（逐格層見 `state.js` 的 `LAYERS`），舊存檔會被拒絕並提示，不做相容轉換。
