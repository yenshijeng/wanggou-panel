/* 圖片對照：node test/img.test.js */
global.window = global; var fs = require('fs'), path = require('path'), A = require('assert'); require('../js/img.js'); require('../js/scene.js'); var I = WG.img, n = 0;
function t(m, f) { f(); n++; console.log('✓ ' + m); }
t('物品名稱對到合理的圖', function () {
  var M = { '礦泉水': 'water', '500ml 礦泉水（12入）': 'water', '海鮮杯麵': 'cupnoodle', '生鏽的劍': 'rustsword', '生鏽的騎士長劍': 'rustsword', '戒指': 'ring', '帶鞘小刀': 'dagger', '黑狼毛皮': 'wolfpelt', '兔肉': 'meat', '狼皮手套': 'gloves', '素色白盤': 'plate', '卡式爐': 'stove', '卡式瓦斯罐': 'gas', '商業公會證明': 'cert', '赤露草': 'redherb', '薔薇輝石原石': 'orange_gem', '煙燻三文魚': 'smoked', '晾衣夾': 'clothespin', '銀飾項鍊': 'necklace', '開山刀': 'machete', '不鏽鋼湯鍋': 'pot', '鋁罐': 'aluminum', 'LED露營燈': 'lantern', '羽絨被': 'futon', '黑胡椒': 'spice', '蜘蛛卵': 'egg_big', '急救箱': 'medkit', '止痛藥': 'pills', '木炭': 'charcoal', '爆裂魔法書': 'grimoire', '運動鞋': 'sneakers', '羊皮紙地圖': 'map' };
  Object.keys(M).forEach(function (k) { A.strictEqual(I.itemCode({ name: k }), M[k], k + '→' + I.itemCode({ name: k })); });
  A.strictEqual(I.itemCode({ name: '不明之物', cat: '貴重物' }), 'cat_val');
});
t('人物對到合理的頭像', function () {
  [['瑟琳妲・哈維斯', {}, 'selinda'], ['托爾芙', { who: '貓人獵人' }, 'tolf'], ['芙優', {}, 'merch_m'], ['馬洛商會的伙計', { sex: '男', age: 20 }, 'merch_m'], ['門衛', { who: '達利亞城門守衛', sex: '男' }, 'guard'], ['灰袍男子', {}, 'hm_young'], ['賣菜的大嬸', { sex: '女' }, 'hf_mid'], ['米莎', { who: '街上的孩子', sex: '女', age: 9 }, 'hf_child'],
    ['加魯', { who: '犬人冒險者', sex: '男' }, 'dog_m'], ['黑狼', {}, 'wolf'], ['多坎', {}, 'dwarf_m'], ['安娜', { who: '冒險者公會櫃檯', sex: '女' }, 'clerk'], ['老木匠', { sex: '男', who: '木匠' }, 'smith'], ['某人', {}, '']]
    .forEach(function (x) { A.strictEqual(I.npcCode(x[0], x[1]), x[2], x[0] + '→' + I.npcCode(x[0], x[1])); });
  A.strictEqual(I.playerCode({ age: 55 }), 'player_f'); A.strictEqual(I.playerCode({ age: 55, pic: 'player_a' }), 'player_a');
});
t('地點對到合理的場景圖', function () {
  [['異世界第1天｜上午｜針葉林空地｜晴', 'forest', ''], ['異世界第3天｜傍晚｜達利亞・市集邊緣｜晴', 'stall', 'd'], ['異世界第3天｜夜晚｜達利亞・旅館食堂', 'inn_hall', ''], ['異世界第3天｜深夜｜達利亞・巷子', 'alley', 'n'], ['異世界第9天｜上午｜達利亞・國立兌換商', 'exchange', ''], ['異世界第9天｜上午｜達利亞・商業公會', 'merch_guild', ''], ['異世界第9天｜上午｜達利亞・市集→商業公會｜晴', 'merch_guild', ''],
    ['異世界第9天｜上午至午後｜達利亞市集邊緣', 'stall', ''], ['異世界第92天｜午後｜王都・王宮謁見廳', 'throne', ''], ['異世界第92天｜午後｜王都・外城門前', 'capital', ''], ['異世界第9天｜清晨｜達利亞・城門外大路', 'road', ''], ['異世界第60天｜夜晚｜湖畔', 'lake', 'n'], ['異世界第9天｜上午｜旅館二樓客房', 'inn_room', ''], ['異世界第20天｜午後｜荒野・野盜據點', 'ruins', ''], ['異世界第20天｜午後｜盜賊的老巢', 'ruins', ''], ['異世界第20天｜午後｜森林據點', 'cabin', ''], ['異世界第5天｜午後｜達利亞・雜貨店', 'magicshop', '']]
    .forEach(function (x) { var r = WG.scene.of(x[0]); A.ok(r, x[0]); A.strictEqual(r.c + '/' + r.tone, x[1] + '/' + x[2], x[0]); });
  A.strictEqual(WG.scene.of('異世界第9天｜上午｜某處'), null); A.strictEqual(WG.scene.ALL.length, 49);
});
if (process.argv[2] !== '--nofile') t('對照表用到的圖檔都在', function () {
  var miss = I.AV.map(function (c) { return 'av/' + c; }).concat('items', WG.scene.ALL.map(function (c) { return 'sc/' + c; })).filter(function (c) { return !fs.existsSync(path.join(__dirname, '..', 'img', c + '.webp')); });
  A.deepStrictEqual(miss, []); A.deepStrictEqual(I.IT, Object.keys(JSON.parse(fs.readFileSync(path.join(__dirname, '../tools/art_list.json'), 'utf8')).it));
});
console.log('全部通過：' + n + ' 項');
