/* node test/wg.test.js — 中年男的異世界網購生活：買賣、硬幣、垃圾桶、隱藏傳聞 */
global.window = global;
require('../js/json.js'); require('../js/pack.js'); require('../js/wgpack.js'); require('../js/engine.js');
var E = WG.engine, assert = require('assert'), n = 0;
function t(name, f) { f(); n++; console.log('✓', name); }
function fresh() { return E.createWG({ name: '佐藤', age: 40, who: '鄉下插畫家', look: '' }, 'c1', 'adult'); }
function ev(s, list) { return E.apply(s, list); }

t('建檔：直接進入遊玩、硬幣與點數為 0、風聲 0', function () {
  var s = fresh(); assert.strictEqual(s.phase, 'play'); assert.strictEqual(s.res.pt, 0); assert.strictEqual(s.res.c1, 0); assert.strictEqual(s.stats.fame, 0);
  assert.strictEqual(E.timeLabel(s), '異世界第1天｜上午');
});
t('儲值：賣物品得點數，物品扣除', function () {
  var s = fresh(); ev(s, [{ type: 'item', name: '蘑菇', n: 3, cat: '食品' }]);
  ev(s, [{ type: 'sell', name: '蘑菇', n: 2, price: 600 }]);
  assert.strictEqual(s.res.pt, 600); assert.strictEqual(s.items.filter(function (i) { return i.name === '蘑菇'; })[0].n, 1);
});
t('儲值：沒有的東西不成交；硬幣拒收', function () {
  var s = fresh(); ev(s, [{ type: 'sell', name: '鐵礦', n: 1, price: 999 }]); assert.strictEqual(s.res.pt, 0);
  ev(s, [{ type: 'earn', coins: { 銀幣: 2 } }]); ev(s, [{ type: 'sell', name: '銀幣', n: 1, price: 500 }]);
  assert.strictEqual(s.res.pt, 0); assert.strictEqual(s.res.c4, 2);
});
t('購買：餘額夠就扣點、物品入帳', function () {
  var s = fresh(); s.res.pt = 1000; ev(s, [{ type: 'buy', name: '礦泉水', n: 2, price: 300, cat: '食品' }]);
  assert.strictEqual(s.res.pt, 700); assert.strictEqual(s.items.filter(function (i) { return i.name === '礦泉水'; })[0].n, 2);
});
t('購買：餘額不足整筆失敗，物品不入帳，下回合提示一次', function () {
  var s = fresh(); s.res.pt = 100; ev(s, [{ type: 'buy', name: '發電機', n: 1, price: 50000 }]);
  assert.strictEqual(s.res.pt, 100); assert.strictEqual(s.items.length, 0);
  var c = E.compact(s); assert.ok(JSON.stringify(c).indexOf('未成交') >= 0);
  assert.ok(JSON.stringify(E.compact(s)).indexOf('未成交') >= 0, '送出前重算狀態不能弄丟');
  E.consumed(s); assert.ok(JSON.stringify(E.compact(s)).indexOf('未成交') < 0, '送出後清掉');
});
t('硬幣收入／支出：優先用剛好的面額', function () {
  var s = fresh(); ev(s, [{ type: 'earn', coins: { 銅幣: 3, 小四方銅幣: 5 } }]);
  assert.strictEqual(s.res.c2, 3); assert.strictEqual(s.res.c1, 5);
  ev(s, [{ type: 'pay', coins: { 銅幣: 1 } }]); assert.strictEqual(s.res.c2, 2);
});
t('硬幣支出：不夠付就整筆失敗', function () {
  var s = fresh(); ev(s, [{ type: 'earn', coins: { 銅幣: 1 } }]); ev(s, [{ type: 'pay', coins: { 銀幣: 1 } }]);
  assert.strictEqual(s.res.c2, 1); assert.strictEqual(s.res.c4, 0);
});
t('硬幣支出：拆大幣找零', function () {
  var s = fresh(); ev(s, [{ type: 'earn', coins: { 銀幣: 1 } }]); ev(s, [{ type: 'pay', coins: { 銅幣: 2 } }]);
  assert.strictEqual(E.coinWealth(s), 500 - 20);
});
t('風聲：每次最多 ±1，範圍 0–5', function () {
  var s = fresh(); ev(s, [{ type: 'stat', key: 'fame', n: 3 }]); assert.strictEqual(s.stats.fame, 1);
  for (var i = 0; i < 9; i++) ev(s, [{ type: 'stat', key: 'fame', n: 1 }]); assert.strictEqual(s.stats.fame, 5);
  ev(s, [{ type: 'stat', key: 'fame', n: -1 }]); assert.strictEqual(s.stats.fame, 4);
});
t('垃圾桶：丟掉可撿回，清空後沒了', function () {
  var s = fresh(); ev(s, [{ type: 'item', name: '破布', n: 2, cat: '雜物' }]); ev(s, [{ type: 'trash', name: '破布', n: 2 }]);
  assert.strictEqual(s.items.length, 0); assert.strictEqual(s.trash[0].n, 2);
  E.trashRecover(s, 0); assert.strictEqual(s.items[0].name, '破布'); assert.strictEqual(s.trash.length, 0);
  ev(s, [{ type: 'trash', name: '破布', n: 2 }]); E.trashEmpty(s); assert.strictEqual(s.trash.length, 0);
});
t('傳聞：同一項重複回報不重複計數；未達 5 項不觸發、不附給 AI', function () {
  var s = fresh(); [1, 1, 2, 3, 9, 0].forEach(function (i) { ev(s, [{ type: 'rumor', id: i }]); });
  assert.strictEqual(E.rumorCount(s), 3); assert.ok(!s.rumorFired);
  var j = JSON.stringify(E.compact(s)); assert.ok(j.indexOf('王命') < 0 && j.indexOf('王都') < 0 && j.indexOf('門檻') < 0);
});
t('傳聞：滿 5 項觸發國王的信，信送到後不再提示', function () {
  var s = fresh(); [1, 2, 3, 4, 5].forEach(function (i) { ev(s, [{ type: 'rumor', id: i }]); });
  assert.ok(s.rumorFired); assert.ok(JSON.stringify(E.compact(s)).indexOf('王命') >= 0);
  ev(s, [{ type: 'letter' }]); assert.ok(JSON.stringify(E.compact(s)).indexOf('王命') < 0);
});
t('存檔來回：JSON 序列化後傳聞與垃圾桶仍在', function () {
  var s = fresh(); [1, 2].forEach(function (i) { ev(s, [{ type: 'rumor', id: i }]); }); ev(s, [{ type: 'item', name: 'a', n: 1 }]); ev(s, [{ type: 'trash', name: 'a', n: 1 }]);
  var r = E.migrate(JSON.parse(JSON.stringify(s))); assert.strictEqual(E.rumorCount(r), 2); assert.strictEqual(r.trash.length, 1);
});
t('天數跨月不跳號、睡一晚加一天', function () {
  var s = fresh(); for (var i = 2; i <= 400; i++) { ev(s, [{ type: 'time', add: '1日' }]); assert.strictEqual(E.dayNo(s), i); }
});
t('時空列校正：天數、時段、地點、天氣；差太多不採用', function () {
  var s = fresh(); assert.ok(E.syncSt(s, '異世界第3天｜傍晚｜達利亞・市集邊緣｜小雨'));
  assert.strictEqual(E.timeLabel(s), '異世界第3天｜傍晚'); assert.strictEqual(s.place, '達利亞・市集邊緣'); assert.strictEqual(s.weather, '小雨');
  E.syncSt(s, '異世界第2天｜深夜｜旅館｜晴'); assert.strictEqual(E.dayNo(s), 2);
  E.syncSt(s, '異世界第900天｜上午｜旅館｜晴'); assert.strictEqual(E.dayNo(s), 2); assert.strictEqual(E.period(s.time.hh), '深夜');
  assert.strictEqual(E.syncSt(s, '異世界第2天｜深夜｜旅館｜晴'), false, '沒變就不存檔');
});
t('每月一號往回一天', function () { var s = fresh(); E.syncSt(s, '異世界第31天｜上午｜林｜晴'); E.syncSt(s, '異世界第30天｜深夜｜林｜晴'); assert.strictEqual(E.dayNo(s), 30); });
t('一次買一百件以上', function () { var s = fresh(); s.res.pt = 99999; ev(s, [{ type: 'buy', name: '白盤子', n: 300, price: 30000 }]); assert.strictEqual(s.items[0].n, 300); });
t('價格寫成字串也認；沒寫價格不成交', function () {
  var s = fresh(); s.res.pt = 5000; ev(s, [{ type: 'buy', name: '鍋', price: '3,000 pt' }]); assert.strictEqual(s.res.pt, 2000);
  ev(s, [{ type: 'buy', name: '碗' }]); assert.strictEqual(s.items.length, 1); assert.ok(s.lastFail);
});
t('儲值用簡稱也對得到；有兩件像的就不猜', function () {
  var s = fresh(); ev(s, [{ type: 'item', name: '生鏽的長劍' }, { type: 'sell', name: '長劍', price: 100000 }]); assert.strictEqual(s.res.pt, 100000); assert.strictEqual(s.items.length, 0);
  ev(s, [{ type: 'item', name: '黑狼毛皮' }, { type: 'item', name: '黑狼獠牙' }, { type: 'sell', name: '黑狼', price: 500 }]); assert.strictEqual(s.items.length, 2);
});
t('硬幣各種寫法、入手硬幣自動進錢包、外國銀幣算物品', function () {
  var s = fresh(); ev(s, [{ type: 'earn', coins: '銅幣×3、小四方銀幣×1' }, { type: 'earn', 銅幣: 2 }, { type: 'earn', coins: [{ name: '銀幣', n: 1 }] }, { type: 'item', name: '金幣', n: 2 }, { type: 'item', name: '外國銀幣', n: 4 }]);
  assert.deepStrictEqual([s.res.c2, s.res.c3, s.res.c4, s.res.c5, s.items.length], [5, 1, 1, 2, 1]);
});
t('支出：指定的硬幣剛好有就照付', function () { var s = fresh(); s.res.c2 = 10; s.res.c3 = 2; ev(s, [{ type: 'pay', coins: { 銅幣: 5 } }]); assert.strictEqual(s.res.c2, 5); assert.strictEqual(s.res.c3, 2); });
t('支出隨機 20000 次：總額分毫不差、不會變負數', function () {
  var keys = WG.COINS.map(function (c) { return c.key; }), R = function (n) { return Math.floor(Math.random() * n); };
  for (var i = 0; i < 20000; i++) {
    var s = { res: {}, log: [], time: { y: 1, m: 1, d: 1, hh: 1, mm: 1 }, pack: WG.PACK }, c = {}, v = 0;
    keys.forEach(function (k) { s.res[k] = R(4) ? R(6) : 0; }); WG.COINS.forEach(function (d) { if (!R(2)) { c[d.name] = R(12); v += c[d.name] * d.v; } });
    var w = E.coinWealth(s); E.coinPay(s, { coins: c }, []);
    assert.strictEqual(E.coinWealth(s), v <= w ? w - v : w); keys.forEach(function (k) { assert.ok(s.res[k] >= 0); });
  }
});
t('res 事件扣點數或硬幣不夠也是整筆失敗', function () { var s = fresh(); s.res.pt = 500; ev(s, [{ type: 'res', key: 'pt', n: -1000 }, { type: 'res', key: '銅幣', n: -1 }]); assert.strictEqual(s.res.pt, 500); assert.strictEqual(s.res.c2, 0); assert.ok(/點數不足.*硬幣不夠/.test(s.lastFail)); });
t('附給 AI 的狀態：硬幣名、不在場人物不會觸發世界書；在場人物會；AI 照抄零寬空格也讀得懂', function () {
  var s = fresh(); ev(s, [{ type: 'earn', coins: { 銅幣: 3 } }, { type: 'npc', name: '瑟琳妲', where: '市集' }, { type: 'npc', name: '托爾芙', where: '森林' }, { type: 'scene', names: ['托爾芙'] }]);
  var j = JSON.stringify(E.compact(s)); assert.ok(j.indexOf('銅幣') < 0 && j.indexOf('瑟琳妲') < 0 && j.indexOf('托爾芙') >= 0);
  var b = WG.parseBlock('{"events":[{"type":"earn","coins":{"銅\u200b幣":2}}]}'); ev(s, b.events); assert.strictEqual(s.res.c2, 5);
});
t('王命：AI 忘了回報也最多附 6 回合', function () {
  var s = fresh(); [1, 2, 3, 4, 5].forEach(function (i) { ev(s, [{ type: 'rumor', id: i }]); }); for (var i = 0; i < 6; i++) { assert.ok(E.compact(s)['王命']); E.consumed(s); } assert.ok(!E.compact(s)['王命']);
});
console.log('\n全部通過：' + n + ' 項');
