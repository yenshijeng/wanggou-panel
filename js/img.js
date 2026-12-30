/* 圖片：不用 AI 即時生圖，全部是預先畫好的（img/av 頭像一人一檔；img/items.webp 是物品圖合成的大圖，每格 160px、一列 14 格，順序＝下面 IT 再接 CAT；提示詞在 tools/art_list.json，重畫用 tools/draw.py）。
   頭像：六位原創角色與玩家有專屬圖；其他人物依「名字對照 → 身分職業 → 種族 → 性別年齡」挑通用頭像，挑不到就用剪影。
   物品：名稱比對關鍵字，名稱結尾的詞優先，再來字數多的，都沒中就用分類圖。 */
window.WG = window.WG || {};
(function () {
  var V = '2';
  var PLAYER = [['player_a', 32], ['player_d', 36], ['player_b', 40], ['player_e', 45], ['player_c', 50], ['player_f', 55]];
  var PLAYER_F = [['player_g', 32], ['player_h', 36], ['player_i', 41], ['player_j', 45], ['player_k', 50], ['player_l', 55]];
  /* 專屬頭像（原創角色） */
  var OWN = { '瑟琳妲': 'selinda', '哈維斯': 'selinda', '奧芙蕾': 'aufrey', '諾瓦索': 'aufrey', '托爾芙': 'tolf', '賽菲亞': 'sephia', '朵恩': 'sephia', '葛露妮雅': 'grunia', '奧斯加': 'oskar', '格雷夫': 'oskar' };
  /* 世界書其他人物：對到通用頭像 */
  var GEN = {
    '芙優': 'merch_m', '阿扎蕾亞': 'hf_young', '阿瑪娜': 'hf_mid', '老爺子': 'mage_old', '老爺爺': 'mage_old', '馬洛': 'merch_m', '普莉姆拉': 'merch_f', '米亞雷': 'cat_f', '尼凱羅': 'tiger_m',
    '諾斯波爾': 'knight_m', '阿納莫絲': 'hf_young', '安娜莫絲': 'hf_young', '阿麗莎': 'adv_f', '沙加': 'bandit', '尼亞梅娜': 'tiger_f', '克羅頓': 'hm_mid', '賽涅利亞': 'hf_young', '瑪麗': 'hf_child', '老婆婆': 'hf_old',
    '卡南': 'noble_f', '尤帕特里': 'noble_m', '加拉姆': 'noble_m', '索加拉姆': 'merch_m', '博裡吉': 'hm_mid', '莉莉絲': 'noble_f', '阿瑪蘭薩斯': 'noble_f', '阿瑪拉': 'noble_f', '拉南': 'noble_m', '米萊特': 'knight_f',
    '桑巴克': 'cook', '卡爾頓': 'mage_m', '梅麗莎': 'mage_f', '尤福比亞': 'noble_m', '索巴納公爵': 'noble_m', '屠龍者': 'adv_m', '雷蘭': 'mage_f', '尤利烏斯': 'noble_m', '多坎': 'dwarf_m', '納斯塔奇姆侯爵': 'noble_m',
    '米克子': 'cat_f', '黑皮子': 'cat_f', '塞特拉': 'elf_f', '阿斯克勒庇俄斯': 'noble_m', '艾麗卡': 'hf_child', '尼亞尼亞斯': 'cat_m', '修洛': 'merch_m', '瑪格麗特': 'merch_f', '緋扇': 'dwarf_m', '正樹': 'hm_mid', '阿爾斯特羅梅利亞': 'noble_f'
  };
  var AV = 'player_a player_b player_c player_d player_e player_f player_g player_h player_i player_j player_k player_l selinda aufrey tolf sephia grunia oskar hm_child hf_child hm_young hf_young hm_mid hf_mid hm_old hf_old merch_m merch_f noble_m noble_f knight_m knight_f guard maid mage_m mage_f mage_old smith cook adv_m adv_f bandit clerk cat_m cat_f tiger_m tiger_f dog_m dog_f dwarf_m dwarf_f elf_m elf_f bigcat wolf horse'.split(' ');
  var IT = {
    water: '礦泉水 飲用水 瓶裝水 純水 水', cupnoodle: '杯麵 泡麵 拉麵 速食麵 即食麵 烏龍麵 麵', canned: '罐頭 罐詰 鮪魚罐 肉罐', rice: '白米 大米 飯糰 米飯 米', bread: '麵包 吐司 餅乾 麥片 燕麥 麵粉 小麥', curry: '咖哩 咖哩塊 咖哩粉', sweets: '糖果 巧克力 點心 零食 甜點 軟糖 口香糖', cake: '蛋糕', pudding: '布丁 果凍', coffee: '咖啡 即溶咖啡', tea: '茶葉 茶包 紅茶 綠茶 茶', beer: '啤酒', liquor: '威士忌 白蘭地 燒酒 烈酒 伏特加 蒸餾酒', wine: '葡萄酒 紅酒 麥酒 酒',
    spice: '胡椒 香料 辣椒粉 肉桂 花椒', sugar: '砂糖 白糖 黑糖 糖', salt: '食鹽 精鹽 岩鹽 鹽巴 鹽', sauce: '醬油 番茄醬 美乃滋 蛋黃醬 味噌 醬料 食用油 沙拉油 橄欖油 醋', meat: '豬肉 牛肉 雞肉 狼肉 鹿肉 兔肉 香腸 火腿 培根 肉乾 肉塊 肉', fish: '鱒魚 虹鱒 鮮魚 魚乾 魚', smoked: '煙燻三文魚 煙燻鮭魚 燻魚 三文魚 鮭魚', veg: '蔬菜 高麗菜 洋蔥 胡蘿蔔 馬鈴薯 番茄 青菜', fruit: '水果 林卡 林約 林茲 蘋果 香蕉 橘子 果實 果乾', egg: '雞蛋 水煮蛋 蛋', milk: '牛奶 起司 奶油 奶粉 乳酪', soup: '濃湯 湯 燉菜 火鍋',
    soap: '肥皂 香皂 洗衣粉 洗衣精 洗潔精 清潔劑', shampoo: '洗髮精 洗髮乳 潤髮乳 沐浴乳 乳液 保養品 化妝品', towel: '毛巾 浴巾 抹布', tissue: '衛生紙 面紙 廚房紙巾 濕紙巾 紙巾 衛生棉', toothbrush: '牙刷 牙膏 漱口水 刮鬍刀', mirror: '鏡子 手鏡 鏡', comb: '梳子 髮梳 髮飾 髮夾 髮圈', plate: '盤子 瓷盤 碗盤 陶盤 餐盤 瓷器 餐具組 碗 盤', glass: '玻璃杯 杯子 馬克杯 酒杯 杯', pot: '鍋具 平底鍋 湯鍋 飯盒 炊具 鍋子 鍋', knife: '菜刀 水果刀 廚刀 美工刀 剪刀 磨刀石', cutlery: '湯匙 叉子 筷子 餐具 刀叉', kettle: '水壺 熱水壺 茶壺 保溫瓶', clothespin: '晾衣夾 曬衣夾 衣夾', bucket: '水桶 桶子 臉盆 浴缸 桶', broom: '掃把 掃帚 畚箕 拖把 刷子', umbrella: '雨傘 傘',
    cloth: '布料 棉布 布匹 針線 縫紉 毛線 線材 布', clothes: '襯衫 上衣 褲子 睡衣 衣服 衣物 洋裝 裙子 圍裙 內衣 T恤 工作服 運動服', underwear: '襪子 內褲', shoes: '靴子 長靴 皮鞋 雨鞋 登山鞋 靴', sneakers: '運動鞋 布鞋 拖鞋 涼鞋 鞋子 鞋', coat: '外套 大衣 雨衣 斗篷 羽絨衣 披風', gloves: '手套', hat: '帽子 草帽 頭巾 帽', bag: '背包 袋子 行李箱 手提袋 包包 皮包', blanket: '毛毯 毯子', futon: '羽絨被 棉被 枕頭 床墊 被子', mat: '草蓆 地墊 地毯 野餐墊 睡墊 榻榻米', bed: '床架 床', chair: '椅子 桌子 折疊桌 折疊椅 桌椅 櫃子 書架 架子 家具', candle: '蠟燭 蠟',
    stove: '卡式爐 瓦斯爐 野營爐 爐具 爐子 焚火台', gas: '瓦斯罐 卡式瓦斯 瓦斯', charcoal: '木炭 烤肉架 炭', lighter: '打火機 火柴 打火石 點火器 噴槍', lantern: '露營燈 提燈 LED燈 油燈 魔石燈 檯燈 燈泡 投光燈 集魚燈 燈', flashlight: '手電筒 頭燈', tent: '帳篷 天幕', sleepingbag: '睡袋', generator: '發電機', battery: '電池 蓄電池 行動電源 充電器 延長線 電線', solar: '太陽能板 太陽能', fuel: '汽油 柴油 生物柴油 燃料 煤油 機油 油桶', heater: '暖爐 暖風機 電暖器 暖暖包', fridge: '冰箱 冷凍庫 保冷箱 冰塊', fan: '電風扇 風扇 扇子 冷氣', phone: '手機 智慧型手機 平板 電腦 筆電', camera: '相機 攝影機 無人機 照片', printer: '印表機 影印機 碳粉 墨水匣', radio: '對講機 收音機 無線電', binoculars: '雙筒望遠鏡 望遠鏡 放大鏡', watch: '手錶 時鐘 鬧鐘 懷錶 指南針', calculator: '計算機 算盤',
    bicycle: '自行車 腳踏車', cart: '手推車 拖車 馬車 推車 板車', motorcycle: '機車 摩托車 越野車', truck: '卡車 貨車 汽車 廂型車 車', excavator: '挖土機 重機 推土機 堆高機 鏟斗', boat: '釣船 小船 充氣船 船外機 木筏 船', container: '集裝箱房屋 貨櫃屋 集裝箱 貨櫃 組合屋 小屋',
    hammer: '鐵鎚 鎚子 槌子 釘子 錘子', saw: '鋸子 手鋸 圓鋸 鋸', axe: '斧頭 手斧 斧', machete: '開山刀 柴刀 砍刀', shovel: '鏟子 鐵鍬 十字鎬 鏟 鎬', screwdriver: '螺絲起子 扳手 鉗子 工具組 工具箱 工具', drill: '電鑽 電動工具 砂輪機 鑽頭', chainsaw: '鏈鋸 電鋸', weldor: '焊接機 電焊機 等離子切割機 焊槍', pump: '手壓井泵 抽水機 幫浦 水泵 高壓清洗機', rope: '繩子 尼龍繩 麻繩 登山繩 鐵鍊 鋼索 繩索 繩', tape: '膠帶 封箱膠帶 束帶 黏著劑 接著劑 膠水 白膠', hoe: '鋤頭 鐮刀 耙子 農具 耕耘機', seeds: '種子 菜苗 種薯 樹苗', fertilizer: '肥料 培養土 石灰 堆肥', net: '釣竿 漁網 魚網 釣具 網子 魚鉤 魚餌 網', trap: '陷阱 捕獸夾 捕獸籠 籠子', lifevest: '救生衣 浮標 救生圈', helmet: '安全帽 頭盔 護目鏡', tarp: '防水布 帆布 塑膠布', pesticide: '殺蟲劑 蚊香 驅蟲劑 防蚊液 驅熊噴霧 噴霧 農藥',
    wood: '木板 木材 合板 角材 柱子', log: '原木 樹幹 圓木 大樹', brick: '磚塊 紅磚 瓦片 磁磚 磚', cement: '水泥 混凝土 灰泥 砂漿', pipe: '水管 鐵管 塑膠管 鋼管 管', ironplate: '鐵板 鋼板 鋼材 鐵材 鐵塊 鋼筋 鐵條 不鏽鋼板', glasspane: '玻璃板 窗戶 玻璃 門', paint: '油漆 塗料 染料 顏料', screw: '螺絲 螺帽 鉸鏈 五金 零件', aluminum: '鋁板 鋁罐 鋁箔 鋁材 鋁合金 鋁',
    medkit: '急救箱 醫藥箱 急救包', pills: '止痛藥 感冒藥 退燒藥 胃藥 抗生素 藥片 維他命 藥丸 成藥 藥', bandage: '繃帶 紗布 OK繃 創可貼', ointment: '軟膏 藥膏 藥草膏', disinfect: '消毒水 酒精 優碘 碘酒 雙氧水 生理食鹽水', mask: '口罩', thermometer: '體溫計 溫度計',
    book: '書籍 書本 字典 百科 小說 雜誌 書', picturebook: '繪本 圖鑑 漫畫', paper: '影印紙 筆記本 紙張 羊皮紙 便條紙 畫紙 紙', pen: '原子筆 鉛筆 橡皮擦 墨水 毛筆 羽毛筆 蠟筆 筆', map: '地圖', letter: '信件 書信 介紹信 推薦信 信', cert: '公會證明 商業公會證明 冒險者證 證明 徽章 許可證 身分證 名牌 證', contract: '契約 合約 收據 帳本 地契 字據 委託書', toy: '玩具 玩偶 布偶 積木 氣球 煙火', cards: '撲克牌 骰子 將棋 黑白棋 棋盤 紙牌', instrument: '吉他 樂器 笛子 口琴',
    sword: '長劍 鐵劍 鋼劍 佩劍 刀劍 劍', rustsword: '生鏽的劍 生鏽的長劍 鏽劍 生鏽', greatsword: '巨劍 大劍 精金劍', dagger: '匕首 短刀 小刀 獵刀 短劍 刀子 刀', spear: '長槍 長矛 標槍 槍 矛', bow: '長弓 短弓 弓箭 箭矢 弓 箭', crossbow: '十字弓 弩 彈弓', shield: '盾牌 盾', armor: '皮甲 鎧甲 鎖子甲 盔甲 輕甲 鐵甲 甲', staff: '魔杖 法杖 手杖 杖', grimoire: '魔導書 魔法書 爆裂魔法書', magicstone: '魔石 驅蟲魔石 魔晶石 核心', wand: '魔道具 魔導具 魔導器', potion: '魔藥 藥水 回復藥 毒藥', scroll: '卷軸 魔法陣',
    orange_gem: '薔薇輝石 紅紋石 橙色寶石', gem: '寶石 紅寶石 藍寶石 水晶 鑽石 切割玻璃', pearl: '珍珠 珍珠項鍊', ring: '戒指 金戒指 銀戒指', necklace: '項鍊 銀項鍊 墜子 吊墜', brooch: '胸針 浮雕胸針 浮雕飾品', earring: '耳環 珍珠耳環', silver: '銀飾 銀塊 銀錠 銀器 銀', goldbar: '金塊 金條 金飾 黃金', vase: '花瓶 陶器 壺 壺罐 陶壺', statue: '雕像 擺飾 藝術品 畫作 古董',
    wolfpelt: '黑狼皮 狼皮 黑狼毛皮 黑狼的毛皮', pelt: '毛皮 獸皮 兔皮 鹿皮 熊皮', leather: '皮革 皮帶 皮料', fang: '獠牙 牙齒 爪子 利爪 狼牙 牙 爪', horn: '獸角 鹿角 角', scale: '鱗片 龍鱗 甲殼 殼', bone: '骨頭 骸骨 骨 頭骨', feather: '羽毛', silk: '蜘蛛絲 蟲絲 絲線 絲綢', egg_big: '蜘蛛卵 魔物蛋 卵', slime: '史萊姆', carcass: '野豬 屍體 獵物 黑狼 鹿 兔子 蜘蛛', herb: '藥草 香草 草藥', redherb: '赤露草 紅露草', blueherb: '青露草 露草', mushroom: '蘑菇 香菇 菇', flower: '花束 花朵 花 毒花', ore: '鐵礦 礦石 銅礦', stone: '石頭 石材 石塊 砂石 石板 砂', coal: '煤炭 煤', honey: '蜂蜜 果醬', bottle: '空瓶 玻璃瓶 瓶子 寶特瓶 瓶', box: '紙箱 箱子 盒子 收納箱 塑膠箱 箱 盒', chest: '寶箱 木箱 首飾盒 珠寶盒', coinbag: '錢袋 錢包 舊硬幣 古幣', junk: '廢鐵 垃圾 破爛 碎片 殘骸 雜物', weed: '雜草 野草 草 樹葉', firewood: '柴薪 木柴 樹枝 柴火 柴'
  };
  var CAT = { '食品': 'cat_food', '日用品': 'cat_daily', '工具': 'cat_tool', '建材': 'cat_mat', '素材': 'cat_raw', '貴重物': 'cat_val', '雜物': 'cat_misc' };
  var KW = []; Object.keys(IT).forEach(function (c) { IT[c].split(' ').forEach(function (w) { KW.push([w, c]); }); });
  function url(d, c) { return c ? 'img/' + d + '/' + c + '.webp?v=' + V : ''; }
  var ORDER = Object.keys(IT).concat(Object.keys(CAT).map(function (k) { return CAT[k]; })), COLS = 14, ROWS = Math.ceil(ORDER.length / COLS);
  function sprite(c) { var n = Math.max(0, ORDER.indexOf(c)); return "background-image:url('img/items.webp?v=" + V + "');background-size:" + COLS * 100 + '% ' + ROWS * 100 + '%;background-position:' + (n % COLS / (COLS - 1) * 100).toFixed(3) + '% ' + (Math.floor(n / COLS) / (ROWS - 1) * 100).toFixed(3) + '%'; }
  function itemCode(it) {
    var full = String((it && it.name) || '').replace(/\s/g, ''), nm = full.replace(/[（(【\[].*?[）)】\]]/g, '') || full, best = '', bl = 0, bp = -1;
    KW.forEach(function (k) { var p = nm.lastIndexOf(k[0]); if (p < 0) return; var l = k[0].length, e = p + l; if (l === 1 && e !== nm.length) return; if (l > 1 && e === nm.length) l += 10;   /* 結尾就是這個詞：那才是東西本身（羊皮紙地圖＝地圖） */ if (l > bl || (l === bl && e > bp)) { best = k[1]; bl = l; bp = e; } });
    if (/^(sword|dagger|greatsword)$/.test(best) && /鏽/.test(nm)) best = 'rustsword';
    return best || CAT[it && it.cat] || 'cat_misc';
  }
  function hit(map, n) { if (map[n]) return map[n]; var b = '', l = 0; Object.keys(map).forEach(function (k) { if (k.length > l && n.indexOf(k) >= 0) { b = map[k]; l = k.length; } }); return b; }
  function ageOf(v, t) {
    var a = parseInt(v.age, 10); if (a) return a;
    if (/小男孩|小女孩|孩童|小孩|幼童|孩子$/.test(t)) return 8;
    if (/老人|老翁|老婦|老婆婆|老爺|老頭|婆婆|爺爺|奶奶|年邁|白髮/.test(t)) return 68;
    if (/大嬸|大叔|中年|大媽/.test(t)) return 45;
    return 0;
  }
  function npcCode(name, v) {
    v = v || {}; name = String(name || '');
    var aka = [name].concat(v.aka || []), i, c;
    for (i = 0; i < aka.length; i++) if ((c = hit(OWN, aka[i]))) return c;
    /* 名字裡還帶著別的稱呼（馬洛商會的伙計、普莉姆拉的護衛）就不套名字對照，改看身分 */
    for (i = 0; i < aka.length; i++) if (!/的|手下|護衛|伙計|女僕|隨從/.test(aka[i]) && (c = hit(GEN, aka[i]))) return c;
    var t = name + ' ' + (v.who || ''), all = t + ' ' + (v.desc || ''), age = ageOf(v, t), sex = v.sex || (/女|婦|嬸|婆|姐|妹|娘|媽|奶奶|夫人|小姐/.test(t) ? '女' : /男|叔|伯|爺|哥|弟|翁/.test(t) ? '男' : ''), f = sex === '女', two = function (k) { return k + (f ? '_f' : '_m'); };
    var folk = /獸人|貓人|犬人|虎人|狼人|獸耳|貓族|犬族/.test(all);
    if (!folk) { if (/森林貓|大黑貓|黑貓/.test(t)) return 'bigcat'; if (/黑狼|魔狼|^狼/.test(t)) return 'wolf'; if (/^(馬|黑馬|馬匹|駿馬)$/.test(name)) return 'horse'; }
    if (age && age < 14 && !folk) return f ? 'hf_child' : 'hm_child';
    if (folk) return two(/虎|魁梧|高大|壯/.test(all) ? 'tiger' : /犬|狗|狼/.test(all) ? 'dog' : 'cat');
    if (/矮人/.test(all)) return two('dwarf');
    if (/精靈/.test(t)) return two('elf');
    if (/家屬|家眷|妻子|女兒|兒子|小姐$/.test(v.who || '')) t = name;   /* 騎士家屬不是騎士 */
    if (/盜|匪|混混|無賴|流氓|打手/.test(t)) return 'bandit';
    if (/櫃檯|櫃台|接待|公會職員|受理/.test(t) && sex !== '男') return 'clerk';
    if (/騎士/.test(t)) return two('knight');
    if (/衛兵|守衛|門衛|護衛|士兵|警衛/.test(t)) return f ? 'knight_f' : 'guard';
    if (/魔導師|魔法師|法師|術士/.test(t)) return age >= 60 && !f ? 'mage_old' : two('mage');
    if (/冒險者|傭兵|獵人|劍士/.test(t)) return two('adv');
    if (/女僕|侍女|傭人/.test(t) && sex !== '男') return 'maid';
    if (/廚師|廚子|掌廚|主廚/.test(t) && !f) return 'cook';
    if (/鐵匠|工匠|石匠|木匠/.test(t) && !f) return 'smith';
    if (/伯爵|子爵|男爵|公爵|侯爵|貴族|王族|公主|王子|國王|王妃|領主|夫人/.test(t)) return two('noble');
    if (/商人|行商|商會|攤販|店主|老闆|掌櫃/.test(t)) return two('merch');
    if (!sex) return '';
    return (f ? 'hf_' : 'hm_') + (age >= 60 ? 'old' : age >= 38 ? 'mid' : 'young');
  }
  function playerCode(p) {
    if (p && p.pic && AV.indexOf(p.pic) >= 0) return p.pic;
    var a = (p && +p.age) || 38, L = p && p.gender === '女' ? PLAYER_F : PLAYER, b = L[0]; L.forEach(function (x) { if (Math.abs(x[1] - a) < Math.abs(b[1] - a)) b = x; }); return b[0];
  }
  var DUR = 'generator lantern flashlight stove tent phone camera printer radio binoculars watch calculator bicycle cart motorcycle truck excavator boat container hammer saw axe machete shovel screwdriver drill chainsaw weldor pump pot kettle knife mirror chair bed heater fridge fan solar sword rustsword greatsword dagger spear bow crossbow shield armor staff grimoire wand helmet lifevest sleepingbag bag hoe net trap instrument cert'.split(' ');
  WG.img = {
    durable: function (it) { return DUR.indexOf(itemCode(it)) >= 0; },
    players: function (g) { return (g === '女' ? PLAYER_F : PLAYER).map(function (x) { return x[0]; }); }, AV: AV, IT: ORDER,
    av: function (c) { return url('av', c); }, npc: function (n, v) { return url('av', npcCode(n, v)); }, player: function (p) { return url('av', playerCode(p)); }, item: function (it) { return sprite(itemCode(it)); },
    npcCode: npcCode, playerCode: playerCode, itemCode: itemCode,
    sync: function () {}, retryFailed: function () {}, pending: function () { return 0; }, onDone: function () {}
  };
})();
