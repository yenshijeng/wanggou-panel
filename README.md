# wanggou-panel
LunaTalk 卡《中年男的異世界網購生活：從零開始的香格里拉》的全畫面面板。分支自 sim-panel（萬界），存檔代號 `wg`，與萬界不共用。

- 直接開網址＝展示模式：https://yenshijeng.github.io/wanggou-panel/
- 版面規則：`node tools/build-rules.js` → `loader/rules.json`（寫進卡片的版面規則，mountTrigger 填 `[[WG_PANEL]]`、mountLayer 填 under；開場白要保留「你的轉生登記還沒有填」這句，載入器靠它認開場白）
- 改版：改 `index.html` 裡的 `?v=`，push 後約 10 分鐘內生效

| 檔案 | 內容 |
|---|---|
| js/wgpack.js | 世界包、硬幣、前職、風聲名稱、開局訊息 |
| js/engine.js | 數值與事件、附給 AI 的狀態 |
| js/app.js | 畫面、開局表單、物品箱、存檔、雲端 |
| js/img.js | 圖片對照：人名／身分 → 頭像、物品名 → 物品圖；加關鍵字改這裡 |
| img/av、img/items.webp | 頭像 50 張；物品圖 197 張合成一張 |
| js/scene.js、img/sc | 場景圖 49 張（1152×512 畫、存 960×427）：時空列的地點 → 圖；加關鍵字改 scene.js，提示詞在 tools/scene_list.json。同一地點不重複顯示，傍晚與夜晚用 CSS 調色 |
| js/miss.js | 檢查撿到、賣掉、買下卻沒登記 |
| tools/draw.py、art_list.json | 用本機 ComfyUI 重畫圖片（用法見檔頭）。換圖後把 img.js 的 `V` 加 1 |
| loader/ | 載入器與版面規則 |

## AI 事件（```wg 區塊，protocol wg/v1）
buy、sell（name, n, price＝這一項總價）、earn、pay（coins:{"銅幣":3}, why）、item、use、trash、untrash（name, n）、time（add）、go（place）、stat（key:"fame", n:±1, why）、npc、scene、rel、nstat、quest、lore、hurt、rumor（id 1–8，玩家看不到）、letter

## 測試
node test/engine.test.js ; node test/wg.test.js ; node test/img.test.js ; python3 -I test/host.py <repo 路徑>
