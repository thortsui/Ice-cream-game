# 解鎖教學（分支 guide）

使用者說的：「所有的東西解鎖了，都需要新的全新的指引」。以下的步驟、短句和規則都是製作時的建議做法。

## 內容
- 新檔 `guide.js`：巧克力、草莓、霜淇淋機、配料、奶昔機、左邊貨架（一句介紹）、刨冰店，各自一套步驟。
- 沿用開場教學的箭頭和上方短句。每一格都由目前的狀態決定下一步，做錯、丟掉、砸掉都會回到正確的一步。
- 一次解鎖多樣時一個一個教，等解鎖動畫播完才開始。
- 手上這份剛好是客人要的，就先指向客人；手上有錢，就先指向收銀機；冰淇淋上黏了錢，就指向洗手台。
- 教學中黑道晚點來，每一項最多延後 90 秒。
- 學會的項目記在這台裝置的 `iceGuide`，和金額存檔 `iceSave` 分開。沒有紀錄的舊玩家，已經解鎖的都算學會。「重新開始」會全部重教。

## 共用檔的改動
- `game.js`：import；`bank()` 收錢後 `game.teach.banked()`；`start()` 裡 `game.teach.load()`；`lesson()` 第一行在開場教學結束後改回傳 `game.teach.now`；確認重新開始時 `game.teach.forget()`；`step()` 裡 `game.teach.update(dt)`；建立 `game.teach`；測試用的 `begin({ teach: true })` 和 `state()` 的 `teach`、`learned`。
- `rough.js`：`update()` 開頭一句，教學中讓黑道的倒數不低於 8 秒。
- `index.html`：只有版本參數。合併後重跑 `node tools/version.mjs`。
- 測試用 `begin()` 開局時，開局就已解鎖的當作學會；之後才解鎖的照常教。要連已解鎖的也教，就給 `teach: true`。

## 貨架完成後怎麼接
建立 `game.teach` 之後呼叫：
```js
game.teach.add({ id: 'shelf', lock: 'left', name: '貨架', instead: 'left', fresh: true, step(x, m) {
  // 回傳 x.at('步驟名', 位置, 往上幾公尺, '短句')；不用指就回傳 null；學會了回傳 DONE（從 guide.js import）
} });
```
`instead: 'left'` 取代現在的一句介紹；`fresh: true` 讓早就超過 $1000 的舊玩家也會看到。`m` 是這一項的暫存。
