# TABATA 計時器

可以自訂套餐的間歇計時器，附動作解說。加到手機主畫面後，離線也能用。

- 每個動作有自己的運動和休息秒數，新加的動作照抄上一個；套餐可設定循環輪數、輪間休息、準備時間
- 內建 59 個動作（徒手 25、壺鈴 6、單啞鈴 6、雙啞鈴 8、伸展 14），有火柴人示範、要領和常見錯誤；也能新增自己的動作
- 倒數嗶聲、中文語音報動作名稱、計時中螢幕保持亮著
- 套餐只存在使用者的裝置上，不會上傳

## 發佈到 GitHub Pages

不用編譯。在 repo 的 Settings → Pages，把 Source 設為 Deploy from a branch，選分支和 `/ (root)`。

## 開發

```bash
npm start
```

改完檔案後重新產生 `sw.js`，不然使用者拿不到新版：

```bash
npm run build
```

```bash
npm test
```

| 檔案 | 內容 |
|---|---|
| `js/engine.js` | 計時核心，不碰畫面 |
| `js/exercises.js` | 內建動作的說明和姿勢 |
| `js/figure.js` | 把姿勢畫成火柴人動畫 |
| `js/store.js` | 套餐存取 |
| `js/cues.js` | 嗶聲、語音、螢幕保持亮著 |
| `js/view-*.js` | 各個畫面 |

數字字型是 Saira Extra Condensed，授權見 `fonts/OFL.txt`。
