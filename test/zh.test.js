/* 繁簡轉換：node test/zh.test.js */
global.window = global; var fs = require('fs'), P = require('path'), A = require('assert'), n = 0;
['s2t', 'zh', 'json', 'pack', 'wgpack'].forEach(function (f) { require('../js/' + f + '.js'); });
function eq(a, b, m) { A.strictEqual(a, b, m); n++; }
eq(WG.t2s('著名的商人看著你，乾坤、餅乾、關係、皇后之後，頭髮、一隻、裡面'), '著名的商人看着你，乾坤、饼干、关系、皇后之后，头发、一只、里面');
WG.zhNames(['乾糧', '杯麵', '後膛零件', '里約咖啡', '塑膠袋']);
[['我去达利亚市场卖面包和干粮', '我去達利亞市場賣麵包和乾糧'], ['吃碗泡面，面对那个人，上面的饼干', '吃碗泡麵，面對那個人，上面的餅乾'], ['皇后之后，三只猫，几个人', '皇后之後，三隻貓，幾個人'], ['我们干什么？干活', '我們幹什麼？幹活'],
['关系、联系、准备制作、复杂、回复', '關係、聯繫、準備製作、複雜、回復'], ['走了三里，心里想，房子里面', '走了三里，心裡想，房子裡面'], ['我打开香格里拉，搜索「杯面」', '我打開香格里拉，搜索「杯麵」'], ['把塑料袋和后膛零件放进收购窗口', '把塑膠袋和後膛零件放進收購窗口'],
['听说这里的虫子很咸', '聽說這裡的蟲子很鹹'], ['头发、发生、理发店', '頭髮、發生、理髮店'], ['把生锈的剑卖给系统', '把生鏽的劍賣給系統'], ['我把手电筒卖掉，云端、价格、什么、万一', '我把手電筒賣掉，雲端、價格、什麼、萬一']].forEach(function (x) { eq(WG.toHant(x[0]), x[1]); if (x[0].indexOf('三里') < 0) eq(WG.isHans(x[0]), true, x[0]); });
/* 繁體原文不能被當成簡體、也不能被改 */
['我去達利亞市集賣麵包和乾糧', '你把二手板甲放進收購窗口，系統報價五萬', '好', '嗯。', '台北的岩石、皇后、公里、茶几、表面', 'OK'].forEach(function (x) { eq(WG.isHans(x), false, x); eq(WG.fixZh(x), x); });
/* AI 整段用簡體回覆：物品名、硬幣要對得上 */
var b = WG.parseBlock('{"protocol":"wg/v1","events":[{"type":"use","name":"杯面","n":1,"why":"吃掉"},{"type":"earn","coins":{"铜币":8},"why":"摆摊"},{"type":"npc","name":"阿尔斯特罗梅利亚","who":"领主"}]}'), ev = (b && (b.events || b)) || [];
eq(JSON.stringify(ev).indexOf('杯麵') > 0 && JSON.stringify(ev).indexOf('銅幣') > 0 && JSON.stringify(ev).indexOf('阿爾斯特羅梅利亞') > 0, true, JSON.stringify(ev));
/* 專名來回不變 */
var gl = /var GL = '([^']*)'/.exec(fs.readFileSync(P.join(__dirname, '../js/zh.js'), 'utf8'))[1].split('|'); gl.forEach(function (x) { eq(WG.toHant(WG.t2s(x)), x); });
console.log('通過 ' + n + ' 項');
