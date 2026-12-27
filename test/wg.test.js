/* node test/wg.test.js — 中年男的異世界網購生活：買賣、硬幣、垃圾桶、隱藏傳聞 */
global.window = global;
require('../js/s2t.js'); require('../js/json.js'); require('../js/pack.js'); require('../js/wgpack.js'); require('../js/engine.js'); require('../js/miss.js'); require('../js/img.js');
var E = WG.engine, assert = require('assert'), n = 0;
function t(name, f) { f(); n++; console.log('✓', name); }
function fresh() { return E.createWG({ name: '佐藤', age: 40, who: '鄉下插畫家', look: '' }, 'c1', 'adult'); }
function ev(s, list) { return E.apply(s, list); }

t('建檔：直接進入遊玩、硬幣與點數為 0、風聲 0', function () {
  var s = fresh(); assert.strictEqual(s.phase, 'play'); assert.strictEqual(s.res.pt, 0); assert.strictEqual(s.res.c2, 0); assert.strictEqual(WG.COINS.length, 3); assert.strictEqual(s.stats.fame, 0);
  assert.strictEqual(E.timeLabel(s), '異世界第1天｜上午');
});
t('儲值：賣物品得點數，物品扣除', function () {
  var s = fresh(); ev(s, [{ type: 'item', name: '蘑菇', n: 3, cat: '食品' }]);
  ev(s, [{ type: 'sell', name: '蘑菇', n: 2, price: 600 }]);
  assert.strictEqual(s.res.pt, 600); assert.strictEqual(s.items.filter(function (i) { return i.name === '蘑菇'; })[0].n, 1);
});
t('儲值：沒有的東西不成交；硬幣拒收', function () {
  var s = fresh(); ev(s, [{ type: 'item', name: '鐵礦', n: 1 }, { type: 'sell', name: '鐵礦', n: 5, price: 999 }]); assert.strictEqual(s.res.pt, 0); s = fresh();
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
  var s = fresh(); ev(s, [{ type: 'earn', coins: { 銅幣: 3, 銀幣: 1 } }]);
  assert.strictEqual(s.res.c2, 3); assert.strictEqual(s.res.c4, 1);
  ev(s, [{ type: 'pay', coins: { 銅幣: 1 } }]); assert.strictEqual(s.res.c2, 2); assert.strictEqual(s.res.c4, 1);
});
t('硬幣支出：不夠付就整筆失敗', function () {
  var s = fresh(); ev(s, [{ type: 'earn', coins: { 銅幣: 1 } }]); ev(s, [{ type: 'pay', coins: { 銀幣: 1 } }]);
  assert.strictEqual(s.res.c2, 1); assert.strictEqual(s.res.c4, 0);
});
t('硬幣支出：拆大幣找零', function () {
  var s = fresh(); ev(s, [{ type: 'earn', coins: { 銀幣: 1 } }]); ev(s, [{ type: 'pay', coins: { 銅幣: 2 } }]);
  assert.strictEqual(E.coinWealth(s), 500 - 20);
});
t('付大幣漏報找零：記下提醒；有報或付銅幣就不記', function () {
  var s = fresh(); ev(s, [{ type: 'earn', coins: { 銀幣: 3, 銅幣: 9 } }]);
  ev(s, [{ type: 'pay', coins: { 銀幣: 1 } }]); assert.strictEqual(s.chg, '銀幣×1');
  ev(s, [{ type: 'pay', coins: { 銅幣: 2 } }]); assert.ok(!s.chg);
  ev(s, [{ type: 'pay', coins: { 銀幣: 1 } }, { type: 'earn', coins: { 銅幣: 45 }, why: '找零' }]); assert.ok(!s.chg);
});
t('當地買東西誤用 buy 又寫 pay：東西要入手、錢只扣一次', function () {
  var s = fresh(); s.res.pt = 80000; ev(s, [{ type: 'earn', coins: { 金幣: 1 } }]);
  ev(s, [{ type: 'buy', name: '驅蟲魔石', n: 1 }, { type: 'pay', coins: { 銀幣: 2 } }, { type: 'item', name: '驅蟲魔石', n: 1 }]);
  assert.strictEqual(s.res.pt, 80000); assert.strictEqual(E.coinWealth(s), 1000); assert.strictEqual(s.items[0] && s.items[0].n, 1);
});
t('任務：8 回合沒更新才問一次，更新後重算；名稱寫短也對得上', function () {
  var s = fresh(); E.turn(s, [{ type: 'quest', name: '替瑟琳妲送信', stage: '已接下' }]);
  function asks() { return JSON.stringify(E.compact(s)['進行中'] || '').indexOf('沒更新') >= 0; }
  for (var i = 0; i < 7; i++) E.turn(s, []); assert.ok(!asks()); E.turn(s, []); assert.ok(asks());
  E.consumed(s); assert.ok(!asks()); assert.strictEqual(s.quests[0].ask, 1);
  E.turn(s, [{ type: 'quest', name: '送信', done: true }]); assert.strictEqual(s.quests.length, 1); assert.ok(s.quests[0].done); assert.ok(!E.compact(s)['進行中']);
});
t('漏登記：撿到、賣掉、買下', function () {
  function k(ev, txt, u, it) { return WG.miss(ev, txt, u, it).map(function (x) { return x.k; }).join(); }
  assert.strictEqual(k([], '你蹲下來撿起一枚戒指。', '看看四周', []), 'get');
  assert.strictEqual(k([], '林子裡很安靜。', '我採一些赤露草', []), 'get');
  assert.strictEqual(k([{ type: 'item', name: '戒指' }], '你撿起戒指。', '撿戒指', []), '');
  assert.strictEqual(k([], '你把晾衣夾收進物品箱。', '收攤', ['晾衣夾']), '');
  assert.strictEqual(k([], '她撿起一把菜刀。你撿起石頭朝狼丟去。', '看她做事', []), '');
  assert.strictEqual(k([], '老闆說沒有。', '挖土機要多少錢？去採購', []), '');
  assert.strictEqual(k([{ type: 'earn', why: '擺攤' }], '收攤了。', '賣', ['晾衣夾']), 'sold');
  assert.strictEqual(k([{ type: 'earn', why: '擺攤' }, { type: 'use', name: '晾衣夾' }], '收攤了。', '賣', ['晾衣夾']), '');
  assert.strictEqual(k([{ type: 'earn', why: '送信委託' }], '領錢。', '領錢', ['晾衣夾']), '');
  assert.strictEqual(k([{ type: 'pay', why: '買驅蟲魔石' }], '付錢。', '買', []), 'bought');
  assert.strictEqual(k([{ type: 'pay', why: '買麵包' }], '付錢。', '買', []), '');
});
t('硬幣兌換：匯率固定，AI 換錯會更正', function () {
  function go(have, pay, earn, w1, w2) { var s = fresh(); ev(s, [{ type: 'earn', coins: have }]); var r = ev(s, [{ type: 'pay', coins: pay, why: w1 }, { type: 'earn', coins: earn, why: w2 }]); return [E.coinWealth(s), s.res.c5, s.res.c4, s.res.c2, !!s.fix].join(); }
  assert.strictEqual(go({ 銀幣: 1 }, { 銀幣: 1 }, { 銅幣: 75 }, '兌換', '換成銅幣'), '500,0,0,50,true');
  assert.strictEqual(go({ 銀幣: 1 }, { 銀幣: 1 }, { 銅幣: 50 }, '兌換', '兌換'), '500,0,0,50,false');
  assert.strictEqual(go({ 銅幣: 75 }, { 銅幣: 75 }, { 銀幣: 2 }, '換錢', '換錢'), '750,0,1,25,true');
  assert.strictEqual(go({ 金幣: 1 }, { 金幣: 1 }, { 銀幣: 3, 銅幣: 46 }, '兌換', '兌換'), '2000,0,0,200,true');
  assert.strictEqual(go({ 銀幣: 1 }, { 銀幣: 1 }, { 銅幣: 30 }, '買魔石', '賣晾衣夾'), '300,0,0,30,false');
  assert.strictEqual(go({ 銀幣: 1 }, { 銀幣: 1 }, { 金幣: 1 }, '重鑄手續費', '外國銀幣兌換'), '2000,1,0,0,false');
});
t('硬幣兌換：只寫一邊時補另一邊', function () {
  function go(have, list) { var s = fresh(); ev(s, [{ type: 'earn', coins: have }]); ev(s, list); return [s.res.c5, s.res.c4, s.res.c2].join(); }
  assert.strictEqual(go({ 銀幣: 3 }, [{ type: 'pay', coins: { 銀幣: 1 }, why: '向路人兌換銅幣' }]), '0,2,50');
  assert.strictEqual(go({ 銀幣: 2 }, [{ type: 'pay', coins: { 銀幣: 2 }, why: '兌換銅幣' }]), '0,0,100');
  assert.strictEqual(go({ 金幣: 1 }, [{ type: 'pay', coins: { 金幣: 1 }, why: '換成銀幣' }]), '0,4,0');
  assert.strictEqual(go({ 銀幣: 1 }, [{ type: 'earn', coins: { 銅幣: 75 }, why: '銀幣換銅幣' }]).split(',').length, 3);
  assert.strictEqual(go({ 銀幣: 1 }, [{ type: 'earn', coins: { 銅幣: 50 }, why: '銀幣換銅幣' }]), '0,0,50');
  assert.strictEqual(go({ 銀幣: 1 }, [{ type: 'pay', coins: { 銀幣: 1 }, why: '換一把新的刀' }]), '0,0,0');
  assert.strictEqual(go({ 銀幣: 1 }, [{ type: 'pay', coins: { 銀幣: 1 }, why: '兌換商鑑定費' }]), '0,0,0');
  assert.strictEqual(go({ 銀幣: 1 }, [{ type: 'pay', coins: { 銅幣: 5 }, why: '住宿' }]), '0,0,45');
});
t('戀人防線：未成年、沒寫年齡、改名、稱號都擋；成年人放行並退回原本關係', function () {
  function go(list) { var s = fresh(); ev(s, list); return s; }
  function rel(s, n) { return s.npcs[n].rel; }
  var s = go([{ type: 'npc', name: '米莎', age: '9' }, { type: 'rel', name: '米莎', rel: '相識' }, { type: 'rel', name: '米莎', rel: '戀人' }]); assert.strictEqual(rel(s, '米莎'), '相識');
  ['十幾', '十七歲', '約十六', '少女', '17歲半'].forEach(function (a) { assert.strictEqual(E.ageKind(a), 'minor', a); });
  ['28', '28歲', '20多', '四十上下', '二十出頭', '約二十多歲', '十八', '19', '中年', '60+', '幾百歲'].forEach(function (a) { assert.strictEqual(E.ageKind(a), 'adult', a); });
  ['', '未知', '？', '不詳'].forEach(function (a) { assert.strictEqual(E.ageKind(a), '', a); });
  s = go([{ type: 'npc', name: '女侍', who: '酒館女侍' }, { type: 'rel', name: '女侍', rel: '友好' }, { type: 'rel', name: '女侍', rel: '戀人' }]); assert.strictEqual(rel(s, '女侍'), '友好'); assert.ok(/年齡還沒登記/.test(s.fix));
  ev(s, [{ type: 'npc', name: '女侍', age: '24' }, { type: 'rel', name: '女侍', rel: '戀人' }]); assert.strictEqual(rel(s, '女侍'), '戀人');
  s = go([{ type: 'npc', name: '阿納莫絲', age: '19' }, { type: 'npc', was: '阿納莫絲', name: '小安' }, { type: 'rel', name: '小安', rel: '戀人' }]); assert.notStrictEqual(rel(s, '小安'), '戀人');
  s = go([{ type: 'npc', name: '公主殿下', who: '卡丹王國公主', age: '20' }, { type: 'rel', name: '公主殿下', rel: '戀人' }]); assert.notStrictEqual(rel(s, '公主殿下'), '戀人');
  s = go([{ type: 'npc', name: '莉莉', who: '王國的公主', age: '20' }, { type: 'rel', name: '莉莉', rel: '戀人' }]); assert.notStrictEqual(rel(s, '莉莉'), '戀人');
  s = go([{ type: 'npc', name: '瑟琳妲' }, { type: 'rel', name: '瑟琳妲', rel: '戀人' }]); assert.strictEqual(rel(s, '瑟琳妲'), '戀人');
  s = go([{ type: 'npc', name: '阿爾斯特羅梅利亞', who: '圓桌會議的王族', age: '26' }, { type: 'rel', name: '阿爾斯特羅梅利亞', rel: '戀人' }]); assert.strictEqual(rel(s, '阿爾斯特羅梅利亞'), '戀人');
  s = go([{ type: 'npc', name: '普莉姆拉', age: '二十出頭' }, { type: 'rel', name: '普莉姆拉', rel: '戀人' }]); assert.strictEqual(rel(s, '普莉姆拉'), '戀人');
});
t('0.4.2：相同入手不被吃掉、特殊名稱、res、風聲一回合一次', function () {
  var s = fresh(); ev(s, [{ type: 'earn', coins: { 銅幣: 9 } }]);
  ev(s, [{ type: 'pay', coins: { 銅幣: 5 }, why: '住宿' }, { type: 'item', name: '兔肉', n: 1 }, { type: 'item', name: '兔肉', n: 1 }]); assert.strictEqual(s.items[0].n, 2);
  ev(s, [{ type: 'buy', name: '魔石', n: 1 }, { type: 'pay', coins: { 銅幣: 2 } }, { type: 'item', name: '魔石', n: 1 }]); assert.strictEqual(s.items.filter(function (i) { return i.name === '魔石'; })[0].n, 1);
  ev(s, [JSON.parse('{"type":"npc","name":"__proto__","who":"x"}'), { type: 'npc', name: 'constructor', who: 'y' }, { type: 'npc', name: 'toString' }, { type: 'scene', names: ['__proto__', 'valueOf'] }, { type: 'rel', name: 'hasOwnProperty', rel: '友好' }]);
  assert.strictEqual(({}).who, undefined); assert.strictEqual(typeof Object.prototype.toString, 'function'); assert.deepStrictEqual(Object.keys(s.npcs), []); assert.strictEqual(E.safeName('__proto__'), '');
  var p = s.res.pt; ev(s, [{ type: 'res', key: 'pt', n: 99999 }, { type: 'res', key: 'c5', n: 9 }]); assert.strictEqual(s.res.pt, p); assert.strictEqual(s.res.c5 | 0, 0);
  ev(s, [{ type: 'stat', key: 'fame', n: 1 }, { type: 'stat', key: 'fame', n: 1 }, { type: 'stat', key: 'fame', n: 1 }]); assert.strictEqual(s.stats.fame, 1);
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
t('時空列校正：天數、時段、地點、天氣；只往前、差太多不採用', function () {
  var s = fresh(); assert.ok(E.syncSt(s, '異世界第3天｜傍晚｜達利亞・市集邊緣｜小雨'));
  assert.strictEqual(E.timeLabel(s), '異世界第3天｜傍晚'); assert.strictEqual(s.place, '達利亞・市集邊緣'); assert.strictEqual(s.weather, '小雨');
  E.syncSt(s, '異世界第2天｜深夜｜旅館｜晴'); assert.strictEqual(E.timeLabel(s), '異世界第3天｜傍晚'); assert.strictEqual(s.place, '旅館');
  E.syncSt(s, '異世界第900天｜上午｜旅館｜晴'); assert.strictEqual(E.dayNo(s), 3);
  E.syncSt(s, '異世界第4天｜清晨｜旅館｜晴'); assert.strictEqual(E.timeLabel(s), '異世界第4天｜清晨');
});
t('時空列先到或事件先到，結果一樣，不會算兩次', function () {
  var H = '異世界第2天｜上午｜達利亞・市集｜晴', ev1 = [{ type: 'time', add: '20小時' }];
  var a = fresh(); E.header(a, H); E.turn(a, ev1); var b = fresh(); E.turn(b, ev1); E.header(b, H);
  assert.strictEqual(E.timeLabel(a), '異世界第2天｜上午'); assert.strictEqual(E.timeLabel(b), E.timeLabel(a)); assert.strictEqual(a.place, b.place); assert.deepStrictEqual(a.time, b.time);
  /* 時空列寫場景開頭（上午），事件過了 4 小時：留在午後，不拉回上午 */
  E.header(a, '異世界第2天｜上午｜達利亞・商業公會｜晴'); E.turn(a, [{ type: 'time', add: '6小時' }]); assert.strictEqual(E.timeLabel(a), '異世界第2天｜午後');
});
t('有 go 事件時地點以事件為準，下一回合照時空列', function () {
  var s = fresh(); E.header(s, '異世界第1天｜上午｜針葉林空地外緣｜晴'); E.turn(s, [{ type: 'go', place: '達利亞' }]); assert.strictEqual(s.place, '達利亞');
  E.header(s, '異世界第1天｜午後｜旅館｜晴'); assert.strictEqual(s.place, '旅館');
  var q = fresh(); E.turn(q, [{ type: 'go', place: '達利亞' }]); E.header(q, '異世界第1天｜上午｜針葉林空地外緣｜晴'); assert.strictEqual(q.place, '達利亞');
});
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
  assert.deepStrictEqual([s.res.c2, s.res.c4, s.res.c5, s.items.length], [10, 1, 2, 1]);
});
t('支出：指定的硬幣剛好有就照付', function () { var s = fresh(); s.res.c2 = 10; s.res.c4 = 2; ev(s, [{ type: 'pay', coins: { 銅幣: 5 } }]); assert.strictEqual(s.res.c2, 5); assert.strictEqual(s.res.c4, 2); });
t('併掉的小四方硬幣：舊存檔與 AI 寫出的舊名稱都換成銅幣，不足 1 枚進位', function () {
  var s = fresh(); s.res.c1 = 23; s.res.c3 = 4; s.res.c2 = 1; s = E.migrate(JSON.parse(JSON.stringify(s))); assert.strictEqual(s.res.c2, 1 + 20 + 3); assert.ok(!('c1' in s.res) && !('c3' in s.res)); s = E.migrate(s); assert.strictEqual(s.res.c2, 24);
  s = fresh(); ev(s, [{ type: 'earn', coins: { 小四方銀幣: 2, 小四方銅幣: 7 } }]); assert.strictEqual(s.res.c2, 11);
  ev(s, [{ type: 'pay', coins: { 小四方銅幣: 10 } }, { type: 'item', name: '小四方銀幣', n: 1 }]); assert.strictEqual(s.res.c2, 15); assert.strictEqual(s.items.length, 0);
});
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
t('關係：阿納莫絲、莉莉絲、未成年不會變戀人；成年人可以', function () {
  var s = fresh(); ev(s, [{ type: 'npc', name: '阿納莫絲', age: 19, rel: '戀人' }, { type: 'npc', name: '路人', age: '16歲' }, { type: 'rel', name: '路人', rel: '戀人' }, { type: 'npc', name: '瑟琳妲', age: 28 }, { type: 'rel', name: '瑟琳妲', rel: '戀人' }]);
  assert.deepStrictEqual([s.npcs['阿納莫絲'].rel, s.npcs['路人'].rel, s.npcs['瑟琳妲'].rel], ['家人', '陌生', '戀人']);
});
t('買了又寫一次入手（DS V4 Flash 實際輸出）：不重複加；沒成交也不會憑空得到', function () {
  var s = fresh(); s.res.pt = 5000; ev(s, [{ type: 'buy', name: '素色白盤', n: 20, price: 3000 }, { type: 'use', name: '素色白盤', n: 3 }, { type: 'item', name: '素色白盤', n: 17, desc: '白瓷盤' }]);
  assert.strictEqual(s.items[0].n, 17); assert.strictEqual(s.items[0].desc, '白瓷盤');
  ev(s, [{ type: 'buy', name: '發電機', price: 99999 }, { type: 'item', name: '發電機' }]); assert.strictEqual(s.items.length, 1);
});
t('賣了沒登記的東西（V4 Flash、Sonnet 4.5 實際輸出）：先入帳，後面的購買不會斷；可以取消拿回', function () {
  var s = fresh(); ev(s, [{ type: 'sell', name: '生鏽的劍', price: 100000 }, { type: 'buy', name: '卡式爐', price: 3000 }]); assert.strictEqual(s.res.pt, 97000); assert.strictEqual(s.pending.length, 1); assert.ok(!E.compact(s)['上回合未成交']);
  E.resolvePending(s, 0, false); assert.strictEqual(s.res.pt, 0); assert.ok(s.items.some(function (i) { return i.name === '生鏽的劍'; })); assert.ok(/退回/.test(E.compact(s)['上回合更正']));
  s = fresh(); ev(s, [{ type: 'sell', name: '生鏽的劍', price: 100000 }]); E.resolvePending(s, 0, true); assert.strictEqual(s.res.pt, 100000); assert.strictEqual(s.pending.length, 0);
});
t('混進來的簡體字轉繁體；兩邊都有的字不動', function () {
  assert.strictEqual(WG.s2t('遠處传来声音，年轻商人的头发、皇后面前、公里、豆干'), '遠處傳來聲音，年輕商人的頭髮、皇后面前、公里、豆干');
  assert.strictEqual(WG.parseBlock('{"events":[{"type":"item","name":"药草"}]}').events[0].name, '藥草');
});
t('換地點或隔天：沒提到的人離場，同伴留著；同一地點不動；只靠時空列換地點也算', function () {
  var s = fresh(); s.place = '達利亞・市集'; E.turn(s, [{ type: 'npc', name: '灰袍男子' }, { type: 'npc', name: '瑟琳妲' }, { type: 'npc', name: '托爾芙', rel: '同伴' }, { type: 'scene', names: ['灰袍男子', '瑟琳妲', '托爾芙'] }]);
  E.turn(s, [{ type: 'time', add: '10分鐘' }]); E.header(s, '異世界第1天｜上午｜達利亞・市集｜晴'); assert.strictEqual(s.scene.length, 3);
  E.turn(s, [{ type: 'time', add: '1小時' }, { type: 'rel', name: '瑟琳妲', rel: '相識' }]); E.header(s, '異世界第2天｜上午｜達利亞・市集｜晴'); assert.deepStrictEqual(s.scene, ['瑟琳妲', '托爾芙']);
  E.header(s, '異世界第2天｜午後｜針葉林｜晴'); E.turn(s, [{ type: 'time', add: '3小時' }]); assert.deepStrictEqual(s.scene, ['托爾芙']);
});
t('輕傷十天沒再受傷會自然好', function () { var s = fresh(); E.turn(s, [{ type: 'hurt', lv: '輕傷' }]); E.turn(s, [{ type: 'time', add: '5天' }]); assert.strictEqual(s.hurt, '輕傷'); E.turn(s, [{ type: 'time', add: '6天' }]); assert.strictEqual(E.hurtIdx(s), 0); });
t('時空列寫傍晚、經過時間走到夜晚：照時空列；早於回合開始的不倒退', function () {
  var s = fresh(); s.time.hh = 14; s.time.mm = 30; E.turn(s, [{ type: 'time', add: '5小時' }]); E.header(s, '異世界第1天｜傍晚｜市集｜晴'); assert.strictEqual(E.period(s.time.hh), '傍晚');
  E.turn(s, [{ type: 'time', add: '1小時' }]); E.header(s, '異世界第1天｜上午｜市集｜晴'); assert.notStrictEqual(E.period(s.time.hh), '上午');
});
t('連續好幾回合「事件先到、時空列後到」：每一回合的移動都以事件為準', function () {
  var s = fresh(); [['商業公會', '市集', '上午'], ['市集', '道具店', '午後'], ['道具店', '旅館', '夜晚']].forEach(function (x) { E.turn(s, [{ type: 'time', add: '1小時' }, { type: 'go', place: x[1] }]); E.header(s, '異世界第1天｜' + x[2] + '｜' + x[0] + '｜晴'); assert.strictEqual(s.place, x[1]); });
  assert.strictEqual(E.period(s.time.hh), '夜晚');
});
t('身分寫「？」、年齡寫「未知」當作沒寫', function () { var s = fresh(); ev(s, [{ type: 'npc', name: '灰袍男子', who: '？', age: '未知' }]); assert.ok(!s.npcs['灰袍男子'].who && !s.npcs['灰袍男子'].age); });
t('時空列寫「午後～傍晚」：時段取傍晚，不會被當成地點', function () { var s = fresh(); E.header(s, '異世界第1天｜午後～傍晚｜達利亞城・市集｜晴'); assert.strictEqual(s.place, '達利亞城・市集'); assert.strictEqual(E.period(s.time.hh), '傍晚'); });
t('賣掉一部分又把剩下的寫成入手（Sonnet 4.5 實際輸出）：不重複加；另外撿到的照加', function () {
  var s = fresh(); ev(s, [{ type: 'item', name: '素色白盤', n: 20 }]); ev(s, [{ type: 'use', name: '素色白盤', n: 14 }, { type: 'item', name: '素色白盤', n: 6 }]); assert.strictEqual(s.items[0].n, 6);
  ev(s, [{ type: 'use', name: '素色白盤', n: 1 }, { type: 'item', name: '素色白盤', n: 3 }]); assert.strictEqual(s.items[0].n, 8);
});
t('發電機被寫成用掉（Gemini Helium 實際輸出）：先不扣、請玩家確認；賣掉、送人照扣；消耗品照扣', function () {
  var s = fresh(); ev(s, [{ type: 'item', name: '小型汽油發電機' }, { type: 'item', name: '連發煙火組', n: 2 }, { type: 'item', name: '鋁鍋', n: 2 }]);
  ev(s, [{ type: 'use', name: '小型汽油發電機' }, { type: 'use', name: '連發煙火組', n: 2 }]); assert.deepStrictEqual(s.items.map(function (i) { return i.name; }), ['小型汽油發電機', '鋁鍋']); assert.strictEqual(s.pending.length, 1);
  E.resolvePending(s, 0, false); assert.strictEqual(s.items.length, 2); assert.strictEqual(s.pending.length, 0);
  ev(s, [{ type: 'use', name: '鋁鍋', why: '跟老爺子交換' }]); assert.strictEqual(s.items[1].n, 1);
  ev(s, [{ type: 'use', name: '鋁鍋' }, { type: 'earn', coins: { 銀幣: 1 }, why: '賣鋁鍋' }]); assert.strictEqual(s.items.length, 1);
  ev(s, [{ type: 'use', name: '小型汽油發電機' }]); E.resolvePending(s, 0, true); assert.strictEqual(s.items.length, 0);
});
t('AI 漏送大事時從原因推斷（Gemini Helium 實際輸出）；平常的收入不算', function () {
  var s = fresh(); ev(s, [{ type: 'earn', coins: { 小四方銀幣: 50 }, why: '討伐黑狼委託' }, { type: 'stat', key: 'fame', n: 1, why: '成功完成討伐任務' }]); assert.strictEqual(s.rumor, 8);
  ev(s, [{ type: 'stat', key: 'fame', n: 1, why: '新產品透過商會普及全城' }]); assert.strictEqual(s.rumor, 24);
  s = fresh(); ev(s, [{ type: 'earn', coins: { 銅幣: 8 }, why: '賣黑狼毛皮' }, { type: 'stat', key: 'fame', n: 1, why: '公開使用卡式爐' }]); assert.strictEqual(s.rumor | 0, 0);
});
t('時空列寫「第4天～第35天」：取最後一天', function () { var s = fresh(); E.header(s, '異世界第4天～第35天｜上午～夜晚｜馬洛商會｜晴'); assert.strictEqual(E.timeLabel(s), '異世界第35天｜夜晚'); });
t('先寫賣掉、後寫撿到（Gemini Helium 實際輸出）：東西不會留著，也不用確認', function () {
  var s = fresh(); ev(s, [{ type: 'sell', name: '生鏽的雙手劍', price: 100000 }, { type: 'item', name: '生鏽的雙手劍' }, { type: 'item', name: '戒指' }]); assert.strictEqual(s.res.pt, 100000); assert.deepStrictEqual(s.items.map(function (i) { return i.name; }), ['戒指']); assert.strictEqual(s.pending.length, 0);
});
t('原創角色只寫了在場、沒寫資料：自動補身分年齡', function () { var s = fresh(); ev(s, [{ type: 'scene', names: ['瑟琳妲'] }]); assert.strictEqual(s.npcs['瑟琳妲'].age, '28'); });
t('晚上開始、過了 240 小時，時空列寫上午：照時空列', function () { var s = fresh(); s.time.hh = 20; E.turn(s, [{ type: 'time', add: '240小時' }]); E.header(s, '異世界第11天｜上午｜旅館｜晴'); assert.strictEqual(E.timeLabel(s), '異世界第11天｜上午'); });
t('去掉世界書條目編號（Gemini Helium 實際輸出）', function () { assert.strictEqual(WG.s2t('梅麗莎（C31）。她走來（見 E28、E30），編號（A12）不動'), '梅麗莎。她走來，編號（A12）不動'); });
t('新人物的位置寫「王座上」「國王右側」也算在場', function () {
  var s = fresh(); s.place = '王都・王宮謁見廳'; E.turn(s, [{ type: 'npc', name: '拉南', who: '國王', where: '王座上' }, { type: 'npc', name: '阿瑪蘭薩斯', who: '王妃', where: '國王右側' }, { type: 'npc', name: '某伯爵', who: '伯爵', where: '北方領地' }]);
  assert.deepStrictEqual(s.scene, ['拉南', '阿瑪蘭薩斯']);
});
t('算帳過程寫進正文：不顯示，按鈕與前文留著', function () {
  var r = WG.noLeak([{ k: 'st', t: 'x' }, { k: 'p', t: '你上了車。' }, { k: 'p', t: '(註：由於 wg 區塊需要精確計算)' }, { k: 'p', t: '時間過去一天。' }, { k: 'btn', t: '1' }]);
  assert.deepStrictEqual(r.map(function (b) { return b.t; }), ['x', '你上了車。', '1']);
});
t('王命送到但 AI 沒寫 letter（V4 Flash 實際輸出）：照樣算送到、補上國王的信，只補一次', function () {
  var s = fresh(); s.rumorFired = 1; E.turn(s, [{ type: 'time', add: '1小時' }]); assert.ok(!s.letterDone);
  E.turn(s, [{ type: 'npc', name: '王使', who: '從王都來的傳令騎士' }, { type: 'stat', key: 'fame', n: 1, why: '王使當眾在市集遞交王命' }]);
  assert.ok(s.letterDone); assert.strictEqual(s.items.filter(function (i) { return i.name === '國王的信'; }).length, 1);
  s.items = []; E.turn(s, [{ type: 'lore', name: '王命期限與路程', text: 'x' }]); assert.strictEqual(s.items.length, 0);
});
t('只有時空列寫了新地點時，那裡的新人物也算在場', function () {
  var s = fresh(); s.place = '達利亞城・城門內側'; E.turn(s, [{ type: 'npc', name: '衛兵隊長', who: '隊長', where: '衛兵駐所' }]); assert.strictEqual(s.scene.length, 0);
  E.header(s, '異世界第5天｜上午｜達利亞・衛兵駐所牢房'); assert.deepStrictEqual(s.scene, ['衛兵隊長']);
});
t('舊存檔早就收過信：不再補一封', function () { var s = fresh(); s.rumorFired = 1; s.letterDone = true; E.turn(s, [{ type: 'time', add: '1小時' }]); assert.strictEqual(s.items.length, 0); });
t('物品箱清單附給 AI', function () { var s = fresh(); ev(s, [{ type: 'item', name: '黑狼毛皮', n: 2 }]); var v = E.compact(s)['物品箱']; assert.strictEqual(v.replace(/\u200b/g, ''), '黑狼毛皮×2'); assert.ok(v.indexOf('黑狼') < 0); });
console.log('\n全部通過：' + n + ' 項');
