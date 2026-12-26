/* 圖片：這張卡不用 AI 生圖。之後改用作者準備好的圖（依人名、物品名對照），先留空殼，畫面用剪影 */
window.WG = window.WG || {};
WG.IMGS = {};   /* 名稱 → 圖片網址，之後填 */
WG.img = { src: function (c) { return typeof c === 'string' ? (WG.IMGS[c] || '') : ''; }, sync: function () {}, retryFailed: function () {}, pending: function () { return 0; }, onDone: function () {} };
