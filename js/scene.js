/* 場景圖：依時空列的地點（必要時看時段）挑預先畫好的圖。圖在 img/sc，提示詞在 tools/scene_list.json。
   由上往下比對，先中先用：專有地名與建築在前，泛稱在後。 */
(function () {
  window.WG = window.WG || {};
  var V = '1';
  var R = [
    ['mansion', /(?:王宮|王城|城堡).*(?:客房|寢室|會客)/], ['capital', /王都.*(?:城門|城外|城牆)/], ['road', /城門外.*(?:大路|道路)|城外.*大路/], ['street', /旅館街/], ['dungeon', /牢房|牢獄|監獄/],
    ['throne', /謁見|王座|王宮大廳|宮廷大廳/], ['royal_library', /書庫|藏書/], ['castle_yard', /王城|城堡|王宮|護城河/],
    ['ruins', /(?:野盜|盜賊|山賊|強盜).*(?:據點|老巢|巢)/], ['magicshop', /道具店|雜貨店|工具店|老婆婆的店|魔導書店/], ['exchange', /兌換商|兌換所/], ['adv_guild', /冒險者公會/], ['merch_guild', /商業公會|商會公會|工會|公會/],
    ['stall', /攤位|攤子|攤上|擺攤|市集邊緣|市集邊/], ['inn_room', /客房|旅館.*(房|二樓|樓上|床)|房間|臥室/], ['inn_hall', /食堂|旅館.*(一樓|大廳|餐)|酒館|餐廳|酒場/], ['inn', /旅館|旅店|客棧|驛站|本陣/],
    ['smithy', /鐵匠|鍛造|工匠|工作間|工坊|鋪子/], ['apothecary', /藥草鋪|藥鋪|藥店|藥師|藥坊|診所|醫/], ['myshop', /自己的店|我的店|店面|店鋪|店內|商店/],
    ['warehouse', /倉庫|倉儲|分號|馬洛商會|商會/], ['mansion', /宅邸|府邸|宅第|會客室|客廳|莊園|公館/],
    ['dungeon', /迷宮|地下通道|地下室|地牢|下水道|魔法陣|地下/], ['dwarf_cave', /矮人|釀酒|蒸餾|高爐/], ['crystal_cave', /洞穴|洞窟|水晶|礦坑/],
    ['elf_village', /精靈/], ['new_village', /櫻村|「櫻」|^櫻|・櫻|鋸木廠|領地.*(村|廣場)|碼頭/], ['fishing_village', /桑塔卡|三坦卡|漁村/], ['white_port', /奧達馬基|港/], ['poor_village', /共和國|貧村|村莊|村子|農村/],
    ['border_town', /索巴納|國境|帝國|頓克雷斯|邊境城/], ['canyon', /峽谷|山道|地獄街道|山口|懸崖邊的路/], ['cliff', /至高之壁|懸崖|崖/], ['plateau', /臺地|台地|高地|失落的世界/],
    ['waterfall', /瀑布/], ['wetland', /溼地|濕地|沼澤|毒花|花田/], ['canal', /水渠|工地|工程/], ['alley', /貧民窟|小巷|巷|暗處|老巢/],
    ['market', /市集|市場|廣場/], ['dalia_gate', /達利亞.*(城門|城外|門口|東門|西門|南門|北門)|城門|城牆/],
    ['ruins', /遺蹟|遺跡|廢墟|沙加|據點.*野盜|(?:野盜|盜賊|山賊|強盜).*(?:據點|老巢|巢)|古城/], ['wasteland', /荒野|荒地|草原/], ['cabin', /小屋|木屋|據點|自己的家|我家|家中/], ['camp', /營地|露營|營火|帳篷|紮營/],
    ['lake', /湖/], ['river', /河|橋|溪/], ['wagon', /馬車|車上|車內|車廂|途中的車/], ['farmland', /麥田|農田|田地|田野|阿基梅/],
    ['forest_city', /阿斯特[蘭拉]提亞/], ['big_city', /伊貝里斯/], ['capital', /王都/],
    ['road', /大路|街道上|道路|公路|路上|路旁|路邊|沿路|旅途/], ['forest_path', /獵徑|小徑|小路|林道/], ['forest', /針葉林|起始|骸骨|倒木|空地/], ['forest_path', /森林|樹林|林/], ['street', /達利亞|街|城/]
  ];
  var IN = 'throne royal_library magicshop exchange adv_guild merch_guild inn_room inn_hall smithy apothecary myshop warehouse mansion dungeon dwarf_cave crystal_cave camp forest_city'.split(' ');
  WG.scene = {
    ALL: R.map(function (r) { return r[0]; }).filter(function (c, i, a) { return a.indexOf(c) === i; }),
    code: function (place) { place = String(place || ''); for (var i = 0; i < R.length; i++) if (R[i][1].test(place)) return R[i][0]; return ''; },
    /* 時空列整行 → { c, url, tone, place }；tone：n 夜、d 黃昏、m 清晨；室內與本來就畫成夜景的不調色 */
    of: function (line) {
      var a = String(line || '').split(/\s*[｜|]\s*/), t = a.slice(0, 2).join('');
      var pl = a.length > 2 ? a.slice(1, 3).filter(function (x) { return !/^(清晨|早晨|上午|正午|中午|午後|下午|傍晚|黃昏|入夜|夜晚|晚上|深夜|凌晨|半夜)([至到～~\-—].*)?$/.test(x); })[0] : a[a.length - 1];
      var c = '', seg = String(pl || '').split(/→|➝|->/); while (seg.length && !c) c = this.code(seg.pop());   /* 移動中寫成「甲→乙」：以到達的地方為準 */
      if (!c) return null;
      return { c: c, url: 'img/sc/' + c + '.webp?v=' + V, tone: IN.indexOf(c) >= 0 ? '' : /夜|凌晨|晚上/.test(t) ? 'n' : /傍晚|黃昏/.test(t) ? 'd' : '' };
    }
  };
})();
