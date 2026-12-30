/* 中年男的異世界網購生活：寫死的世界包、前職表、開局訊息（不再讓 AI 生成世界） */
window.WG = window.WG || {};
/* 硬幣面額（1 單位＝100 日圓）：銅幣≈1000 日圓、銀幣≈50000（50 銅）、金幣≈200000（4 銀）。
   原著還有小四方銀幣（c3）、小四方銅幣（c1）；實測 AI 常把名字相近的硬幣寫錯，2026-12-27 起併成三種，舊存檔與 AI 偶爾寫出的舊名稱由 engine 換成銅幣 */
WG.COINS = [
  { key: 'c5', name: '金幣', v: 2000 },
  { key: 'c4', name: '銀幣', v: 500 },
  { key: 'c2', name: '銅幣', v: 10 }
];
WG.PACK = {
  wg: 1,
  name: '中年男的異世界網購生活',
  art: 'gentle storybook anime illustration, soft painterly shading, warm natural light',
  calendar: { era: '', start: 1, dayMode: true },
  /* pt 單次上限 5000 萬；硬幣每次最多 9999 枚 */
  res: [{ key: 'pt', name: '點數', init: 0, cap: 50000000, pt: true }].concat(WG.COINS.slice().reverse().map(function (c) { return { key: c.key, name: c.name, init: 0, cap: 9999, coin: true }; })),
  stats: [{ key: 'fame', name: '風聲', kind: 'num', min: 0, max: 5, init: 0, cap: 1 }],
  hurt: ['無', '輕傷', '重傷', '瀕死'],
  itemCats: ['食品', '日用品', '工具', '建材', '素材', '貴重物', '雜物'],
  skillName: '特技',
  factions: [],
  npcStats: [{ key: 'favor', name: '好感', kind: 'num', min: -100, max: 100, init: 0, cap: 10 }],
  adultStats: [],
  rels: ['陌生', '相識', '友好', '信任', '戀人', '家人', '同伴', '對手']
};
/* 前職：不給數值，只決定 AI 描寫時的擅長與不擅長 */
WG.JOBS = [
  { name: '鄉下插畫家', good: '素描肖像、包裝美感、種菜、DIY', bad: '體力活、議價' },
  { name: '業務員', good: '議價、察言觀色、記人名、應酬', bad: '手工、野外' },
  { name: '廚師', good: '料理、食材判斷、刀工、大量備餐', bad: '機械、文書' },
  { name: '工程技師', good: '機械、電力、發電機、重機、修理', bad: '社交、料理' },
  { name: '農家', good: '耕作、土壤、農藥、牲畜、天氣', bad: '都市生意、文書' },
  { name: '退役自衛官', good: '野外求生、急救、防身、紀律', bad: '細膩的生意、藝術' },
  { name: '藥局職員', good: '藥品知識、急救、衛生、化學品', bad: '體力、戰鬥' }
];
/* 八項隱藏里程碑（只供引擎計數；名稱不會顯示給玩家，也不附給 AI） */
WG.RUMOR_NEED = 5;
WG.FAME = ['無名小卒', '小有名氣', '有人打聽', '被盯上', '貴族在找你', '必須做決定'];
/* 登記編號：每一局不同，寫在開局訊息裡，用來核對「這份存檔是不是這段對話的」（平台偶爾給錯對話編號） */
WG.newRid = function () { var A = 'ACDEFGHJKLMNPQRTUVWXY34679', s = ''; for (var i = 0; i < 5; i++) s += A.charAt(Math.floor(Math.random() * A.length)); return s; };
/* 【開局】訊息：開局表單的內容 */
WG.openMsg = function (S) {
  var p = S.player, j = WG.JOBS.filter(function (x) { return x.name === p.who; })[0];
  return ['【開局】' + (S.rid ? '登記編號 ' + S.rid : ''), '姓名：' + p.name, '性別：' + (p.gender === '女' ? '女' : '男'), '年齡：' + p.age, '外貌：' + (p.look || (p.gender === '女' ? '普通的中年女性' : '普通的中年大叔')),
    '前職：' + p.who + (j ? '（擅長' + j.good + '；不擅長' + j.bad + '）' : '（自訂，擅長與不擅長依常識判斷）'),
    '請從針葉林空地醒來寫起。身上只有轉生前的便服，餘額 0 pt，沒有硬幣。'].join('\n');
};

/* 原創角色的基本資料（和世界書 C52～C57 一致） */
WG.KNOWN = { '瑟琳妲': ['市集攤位管理員', '28', '女'], '奧芙蕾': ['馬洛商會批發倉務主任', '35', '女'], '托爾芙': ['貓人獵人', '26', '女'], '賽菲亞': ['藥草鋪藥師', '31', '女'], '葛露妮雅': ['工坊主', '29', '女'], '奧斯加': ['驛站的退役護衛長', '61', '男'] };
