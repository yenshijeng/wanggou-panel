/* 通用數值引擎：讀世界包，套用 wg/v1 事件 */
window.WG = window.WG || {};
WG.engine = (function () {
  var P = function () { return WG.pack; };
  /* AI 有時把文字欄寫成物件（例如 {"name":"機體裝備","desc":…}），直接轉字串會變成「[object Object]」：先取裡面的名稱 */
  function txt(v) { return v && typeof v === 'object' ? (v.name != null ? v.name : v.label != null ? v.label : v.title != null ? v.title : v.text != null ? v.text : v.value != null ? v.value : '') : v; }
  /* 物件內建的名稱（__proto__、constructor、toString…）不能當人物或物品的名字，否則會寫壞共用的原型 */
  function str(v, n) { v = txt(v); v = String(v == null ? '' : v).replace(/\u200b/g, '').trim(); if (v === '__proto__' || Object.prototype.hasOwnProperty.call(Object.prototype, v)) return ''; v = v.slice(0, n || 60); return v === '__proto__' || Object.prototype.hasOwnProperty.call(Object.prototype, v) ? '' : v; }
  function num(v, d) { v = Number(v); return isFinite(v) ? v : (d || 0); }
  function clamp(v, lo, hi) { v = num(v); return Math.max(lo, Math.min(hi, v)); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }

  /* ---------- 時間 ---------- */
  function timeLabel(s) {
    var t = s.time, era = s.pack.calendar.era;
    if (s.pack.calendar.dayMode) return '異世界第' + dayNo(s) + '天｜' + period(t.hh);
    return (era ? era : '') + t.y + '年' + t.m + '月' + t.d + '日 ' + pad(t.hh) + ':' + pad(t.mm);
  }
  function absMin(t) { return (((t.y * 12 + t.m) * 31 + t.d) * 24 + t.hh) * 60 + t.mm; }
  /* 天數用真正的日曆天算（absMin 每月當 31 天，跨月會跳號） */
  function ord(t) { var n = t.y * 365 + t.d; for (var i = 0; i < t.m - 1; i++) n += DIM[i]; return n; }
  function dayNo(s) { return ord(s.time) - (s.t0 != null ? s.t0 : ord(s.time)) + 1; }
  var PERIOD = [['清晨', 5, 7], ['上午', 8, 10], ['正午', 11, 12], ['午後', 13, 16], ['傍晚', 17, 18], ['夜晚', 19, 22], ['深夜', 23, 4]];
  function period(h) { for (var i = 0; i < 6; i++) if (h >= PERIOD[i][1] && h <= PERIOD[i][2]) return PERIOD[i][0]; return '深夜'; }
  /* 時空列「異世界第N天｜時段｜地點｜天氣」：時間只往前校正（AI 常把時空列寫成場景開頭，不能把 time 事件走過的時間拉回來），
     最多 90 天，差太多當作 AI 寫錯。keepPlace：這回合有 go 事件，地點以事件為準 */
  function syncSt(s, line, keepPlace) {
    var a = String(line || '').replace(/\u200b/g, '').split(/[｜|]/).map(function (x) { return x.trim(); }), ch = false;
    var pn = PERIOD.map(function (p) { return p[0]; }), m = /第\s*(\d{1,5})\s*[天日][^第]*$/.exec(a[0] || ''), pi = -1, i;
    for (i = 1; i < a.length && pi < 0; i++) if (pn.indexOf(a[i]) >= 0) pi = i;
    /* 「午後～傍晚」這種跨時段的寫法：取最後一個 */
    for (i = 1; i < a.length && pi < 0; i++) { var ps = a[i].split(/\s*[～~至到→－—-]+\s*/); if (ps.length > 1 && ps.every(function (x) { return pn.indexOf(x) >= 0; })) { pi = i; a[i] = ps[ps.length - 1]; } }
    var df = m ? +m[1] - dayNo(s) : 0;
    if (df > 0 && df <= 90) { advance(s, df * 1440); s.time.hh = pi > 0 ? 0 : s.time.hh; ch = true; }
    if (pi > 0 && df >= 0 && df <= 90 && a[pi] !== period(s.time.hh)) {
      var h = PERIOD[pn.indexOf(a[pi])][1];
      /* 事件的「經過時間」走過頭（下午＋3 小時已到夜晚，時空列寫傍晚）：照時空列；時空列還停在這回合開始的時段（寫的是場景開頭）就不拉回 */
      var nowA = absMin(s.time), dayA = Math.floor(nowA / 1440) * 1440, back = s.turnT != null && dayA + h * 60 >= s.turnT && (dayA > s.turnT || a[pi] !== period(Math.floor(s.turnT % 1440 / 60)));
      if (h > s.time.hh || df > 0 || back) { s.time.hh = h; s.time.mm = 0; ch = true; }
    }
    var base = pi > 0 ? pi + 1 : 1, pl = (a[base] || '').slice(0, 30), w = (a[base + 1] || '').replace(/^天氣\s*[：:]\s*/, '').slice(0, 12);
    if (pl && !keepPlace && pl !== s.place) { s.place = pl; ch = true; }
    if (w && w !== s.weather) { s.weather = w; ch = true; }
    return ch;
  }
  /* 一回合的 AI 回覆：先套用事件、再用時空列校正。時空列已經先校正過的話，退回校正前的時間再來，免得同一段時間算兩次 */
  function turn(s, events) {
    var early = s.preT && s.preN === (s.turns | 0), go = (events || []).some(function (e) { return e && e.type === 'go' && e.place; });
    if (early) s.time = s.preT; delete s.preT;
    if (!early) s.r0 = { p: s.place, d: dayNo(s) };
    s.turnT = absMin(s.time); var r = apply(s, events); s.turns = (s.turns | 0) + 1; s.goN = go && !early ? s.turns : 0;   /* 這回合的時空列還沒來：來的時候地點以 go 為準 */
    s.tDone = early ? 0 : 1;   /* 事件先到：接下來的時空列屬於同一回合 */
    if (early && s.lastSt) syncSt(s, s.lastSt, go);
    var ev = events || [];
    /* 給 app.js 檢查「撿了、賣了卻沒登記」用：只留相關事件的種類、名稱、理由 */
    if (s.pack.wg) s.evs = ev.filter(function (e) { return e && /^(item|buy|sell|use|trash|earn|pay)$/.test(e.type); }).slice(0, 20).map(function (e) { return { type: e.type, name: str(e.name, 24), why: str(e.why, 30) }; });
    s.tN = ev.some(function (e) { return e && e.type === 'scene'; }) ? null : ev.filter(function (e) { return e && e.name && /^(npc|rel|nstat)$/.test(e.type); }).map(function (e) { return realName(s, String(e.name).replace(/[【】「」\s]/g, '')); });
    if (early) leave(s); heal(s);
    return r;
  }
  /* 換了地點或過了一天、AI 又沒更新在場名單：這回合沒提到的人視為離開；同行的人留著 */
  function leave(s) {
    if (!s.pack.wg || !s.r0 || !s.tN) return;
    if (dayNo(s) === s.r0.d && nearPlace({ place: s.place }, s.r0.p)) return;
    s.scene = s.scene.filter(function (n) { return /同伴|家人|戀人/.test((s.npcs[n] || {}).rel) || s.tN.indexOf(n) >= 0; });
  }
  /* AI 常忘記寫「傷好了」：輕傷 10 天、重傷 30 天沒再受傷就自然好轉一級 */
  function heal(s) {
    if (!s.pack.wg || s.dead) return;
    var i = s.pack.hurt.indexOf(s.hurt), d = dayNo(s);
    if (!s.hurtS || s.hurtS.lv !== s.hurt) { s.hurtS = { lv: s.hurt, d: s.r0 && s.r0.d || d }; if (s.hurtS.d > d) s.hurtS.d = d; }
    if (/^輕傷$/.test(s.hurt) && d - s.hurtS.d >= 10 || /^重傷$/.test(s.hurt) && d - s.hurtS.d >= 30) { var to = s.pack.hurt[s.pack.hurt.indexOf(s.hurt) + (s.pack.hurt[0] === '無' ? -1 : 1)]; if (to) { log(s, s.hurt + '養好了，現在：' + to + '。'); s.hurt = to; s.hurtS = { lv: to, d: d }; } }
  }
  function header(s, line) {
    if (!line || line === s.lastSt) return false;
    s.lastSt = line; if (s.tDone) { s.tDone = 0; delete s.preT; } else { s.preT = JSON.parse(JSON.stringify(s.time)); s.preN = s.turns | 0; }
    var late = !s.preT; if (!late) s.r0 = { p: s.place, d: dayNo(s) };
    syncSt(s, line, s.goN && s.goN === (s.turns | 0)); s.goN = 0;
    if (late) leave(s);
    /* 新人物的位置和時空列換過的地點相同：補進在場 */
    (s.nW || []).forEach(function (x) { if (s.scene.length < 4 && s.npcs[x[0]] && s.scene.indexOf(x[0]) < 0 && nearPlace(s, x[1])) s.scene.push(x[0]); }); delete s.nW;
    return true;
  }
  function stamp(s) { var t = s.time; if (s.pack.calendar.dayMode) return '第' + dayNo(s) + '天'; return (s.pack.calendar.era || '') + t.y + '年' + t.m + '月' + t.d + '日'; }
  function log(s, text) { s.log.push({ t: stamp(s), s: text }); if (s.log.length > 200) s.log = s.log.slice(-200); }
  var DIM = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  function norm(t) {
    while (t.mm >= 60) { t.mm -= 60; t.hh++; }
    while (t.hh >= 24) { t.hh -= 24; t.d++; }
    while (t.d > DIM[(t.m - 1) % 12]) { t.d -= DIM[(t.m - 1) % 12]; t.m++; if (t.m > 12) { t.m = 1; t.y++; } }
    while (t.m > 12) { t.m -= 12; t.y++; }
  }
  /* 「2時」「30分」「3日」「1週」「2月」「1年」；單次最多一年 */
  function parseTime(str) {
    var m = String(str || '').match(/(\d+(?:\.\d+)?)\s*(個)?\s*(小時|時辰|時|分鐘|分|日|天|週|星期|周|月|年)/);
    if (!m) return null;
    var n = Math.max(0, parseFloat(m[1])), u = m[3];
    if (u === '分鐘' || u === '分') return Math.min(n, 1440);
    if (u === '時辰') return Math.min(n * 120, 60 * 24 * 7);
    if (u === '小時' || u === '時') return Math.min(n * 60, 60 * 24 * 30);
    if (u === '日' || u === '天') return Math.min(n, 365) * 1440;
    if (u === '週' || u === '星期' || u === '周') return Math.min(n * 7, 365) * 1440;
    if (u === '月') return Math.min(n, 12) * 30 * 1440;
    return 365 * 1440;
  }
  function advance(s, minutes) {
    var t = s.time, y0 = t.y, m0 = t.m;
    var days = Math.floor(minutes / 1440), rest = minutes - days * 1440;
    t.mm += Math.round(rest); norm(t);
    for (var i = 0; i < days; i++) { t.d++; norm(t); }
    /* 跨年（按出生月日不追蹤，簡化成跨過一月一日就加一歲） */
    var yrs = t.y - y0; if (yrs > 0 && s.player.age) s.player.age += yrs;
    return t.y !== y0 || t.m !== m0;
  }

  /* ---------- 屬性 ---------- */
  /* key 對不上時，用整理過的 key 或中文名稱再找一次（AI 常寫成名稱） */
  function sk(k) { return String(k || '').toLowerCase().replace(/[^a-z0-9_]/g, ''); }
  function find(list, key) { var k = sk(key); return list.filter(function (x) { return x.key === key; })[0] || list.filter(function (x) { return k && x.key === k; })[0] || list.filter(function (x) { return x.name === key; })[0]; }
  function statDef(s, key) { return find(s.pack.stats, key); }
  function statLabel(s, d) {
    var v = s.stats[d.key];
    if (d.kind === 'ladder') return d.steps[Math.max(0, Math.min(d.steps.length - 1, v | 0))] || '';
    return String(v);
  }
  function resDef(s, key) { return find(s.pack.res, key); }
  function hurtIdx(s) { return s.pack.hurt.indexOf(s.hurt); }

  /* ---------- 建立 ---------- */
  function create(form, conv, mode) {
    var adult = mode === 'adult'; /* R18 卡一律成人向；全年齡卡一律不開 */
    var pack = P().fallback(form, adult);
    var s = {
      ver: 1, mode: mode || 'all', adult: adult, phase: 'setup', conv: conv || '', created: Date.now(),
      form: form, pack: pack, hook: '',
      player: { name: form.name, gender: form.gender, age: num(form.age, 0) || 0, who: form.who || '', look: form.look || '', outfit: '', look_en: '', skills: [] },
      res: {}, stats: {}, hurt: pack.hurt[0], time: { y: pack.calendar.start || 1, m: 1, d: 1, hh: 8, mm: 0 },
      place: '', rep: {}, items: [], npcs: {}, scene: [], quests: [], lore: [], log: [], pending: [],
      opt: { art: true }, dead: false, seq: 0
    };
    resetValues(s);
    return s;
  }
  function resetValues(s) {
    var p = s.pack; s.res = {}; s.stats = {}; s.rep = {};
    p.res.forEach(function (r) { s.res[r.key] = r.init; });
    p.stats.forEach(function (d) { s.stats[d.key] = d.init; });
    p.factions.forEach(function (f) { s.rep[f.key] = f.init; });
    s.hurt = p.hurt[0];
  }

  /* world 事件：只在建立世界階段。回傳 { warns, npcs } 給確認畫面 */
  function applyWorld(s, e) {
    /* 有些模型把 me、npcs、hook 寫進 pack 裡面，拉出來 */
    var pk = e.pack && typeof e.pack === 'object' ? e.pack : {};
    ['me', 'npcs', 'hook'].forEach(function (k) { if (e[k] == null && pk[k] != null) { e[k] = pk[k]; delete pk[k]; } });
    var r = P().normalize(pk, s.adult);
    s.pack = r.pack; resetValues(s);
    s.draft = { me: e.me || {}, npcs: Array.isArray(e.npcs) ? e.npcs.slice(0, 8) : [], hook: str(e.hook, 200), warns: r.warns };
    return s.draft;
  }
  /* 確認畫面按「開始」：把草稿寫進存檔 */
  function commitDraft(s) {
    var d = s.draft || { me: {}, npcs: [] }, me = d.me || {}, p = s.player;
    if (me.age) p.age = Math.round(num(me.age, p.age));
    if (me.who) p.who = str(me.who, 40);
    if (me.look) p.look = str(me.look, 80);
    if (me.look_en) p.look_en = str(me.look_en, 240);
    p.skills = (Array.isArray(me.skills) ? me.skills : []).slice(0, 6).map(function (k) { return { name: str(k.name, 16), desc: str(k.desc, 80) }; }).filter(function (k) { return k.name; });
    var rs = me.res || {}; s.pack.res.forEach(function (r) { if (rs[r.key] != null) s.res[r.key] = Math.max(0, Math.round(num(rs[r.key]))); });
    var ss = me.stats || {}; s.pack.stats.forEach(function (dd) {
      if (ss[dd.key] == null) return;
      if (dd.kind === 'ladder') { var i = dd.steps.indexOf(String(ss[dd.key])); s.stats[dd.key] = i >= 0 ? i : clamp(Math.round(num(ss[dd.key])), 0, dd.steps.length - 1); }
      else s.stats[dd.key] = clamp(num(ss[dd.key]), dd.min, dd.max);
    });
    (Array.isArray(me.items) ? me.items : []).slice(0, 10).forEach(function (it) { addItem(s, { name: it.name, cat: it.cat, n: it.n, desc: it.desc, from: '開局', look: it.look }, true); });
    if (me.place) s.place = str(me.place, 30);
    var t = me.time || {};
    s.time = { y: Math.round(num(t.y, s.pack.calendar.start || 1)), m: clamp(Math.round(num(t.m, 1)), 1, 12), d: clamp(Math.round(num(t.d, 1)), 1, 31), hh: clamp(Math.round(num(t.hh, 8)), 0, 23), mm: clamp(Math.round(num(t.mm, 0)), 0, 59) };
    (d.npcs || []).forEach(function (n) { applyNpc(s, n, true); });
    /* 在場：明寫 here 為準；沒寫就比對位置（開局地點最後一段和人物位置有共同的兩字詞） */
    var near = function (w) { return nearPlace(s, w); };
    var cand = (d.npcs || []).filter(function (n) { return n && n.name; });
    s.scene = cand.filter(function (n) { return n.here === true || (n.here !== false && near(n.where)); })
      .map(function (n) { return str(n.name, 12); }).slice(0, 4);
    if (!s.scene.length && cand.length && cand[0].here !== false) s.scene = [str(cand[0].name, 12)];
    s.hook = d.hook || '';
    s.phase = 'play'; s.turns = 0;   /* 套用過的回合數，app.js 每套用一次 AI 事件 +1 */
    delete s.draft;
    log(s, '踏入「' + s.pack.name + '」。');
    return s;
  }

  /* 位置比對：地點分段（多段時去掉第一段大地名）與人物位置有共同的兩字詞 */
  function segs(t) { return String(t || '').split(/[·・，,、\s()（）\/｜|\-—–]+/).filter(Boolean); }
  function bigr(t) { var o = {}; for (var i = 0; i + 1 < t.length; i++) o[t.substr(i, 2)] = 1; return o; }
  function nearPlace(s, w) {
    if (!w || !s.place) return true;
    var ps = segs(s.place), pb = bigr(ps.length > 1 ? ps.slice(1).join('') : (ps[0] || ''));
    return segs(w).some(function (x) { return Object.keys(bigr(x)).some(function (b) { return pb[b]; }); });
  }
  /* 關係名稱不在清單裡就補進去（上限 10 個） */
  function relOk(s, r) {
    r = str(r, 10); if (!r) return '';
    if (s.pack.rels.indexOf(r) < 0) { if (s.pack.rels.length >= 10) return ''; s.pack.rels.push(r); }
    return r;
  }

  /* ---------- 死亡 ---------- */
  function die(s, why) {
    if (s.dead) return;
    s.dead = { why: why, at: timeLabel(s), age: s.player.age };
    s.hurt = '死亡';
    log(s, '死亡：' + why);
  }

  /* ---------- 物品、人物 ---------- */
  function addItem(s, e, quiet) {
    var name = str(e.name, 24); if (!name) return null;
    var cat = s.pack.itemCats.indexOf(e.cat) >= 0 ? e.cat : '雜物';
    var n = Math.max(1, Math.min(9999, parseInt(e.n, 10) || 1));
    var it = s.items.filter(function (x) { return x.name === name; })[0];
    if (it) { it.n += n; if (e.desc && !it.desc) it.desc = str(e.desc, 80); }
    else s.items.push({ name: name, cat: cat, n: n, desc: str(e.desc, 80), from: str(e.from, 20), look: e.look ? str(e.look, 200) : '' });
    if (!quiet) log(s, '得到' + name + (n > 1 ? '×' + n : '') + (e.from ? '（' + e.from + '）' : '') + '。');
    return name;
  }
  function addSkill(s, e) {
    var name = str(e.name, 16); if (!name || s.player.skills.some(function (k) { return k.name === name; })) return null;
    s.player.skills.push({ name: name, desc: str(e.desc, 80) });
    log(s, '獲得' + s.pack.skillName + '「' + name + '」。');
    return name;
  }
  function npc(s, name, quiet) {
    name = str(String(name || '').replace(/[【】「」\s]/g, ''), 12); if (!name || name === s.player.name) return null;
    if (!s.npcs[name]) name = akaOf(s, name) || name;   /* 用舊名提到改過名的人物：對到新名字 */
    if (!s.npcs[name]) {
      var st = {}; P().allNpcStats(s.pack).forEach(function (d) { st[d.key] = d.init; });
      s.npcs[name] = { who: '', age: '', sex: '', where: '', next: '', desc: '', look: '', rel: '陌生', st: st, met: stamp(s) };
      var kn = s.pack.wg && window.WG && WG.KNOWN && WG.KNOWN[Object.keys(WG.KNOWN).filter(function (k) { return name.indexOf(k) === 0; })[0]];   /* 原創角色：AI 漏寫資料時用內建的 */
      if (kn) { s.npcs[name].who = kn[0]; s.npcs[name].age = kn[1]; s.npcs[name].sex = kn[2]; }
      if (!quiet) log(s, '結識' + name + '。');
    }
    return s.npcs[name];
  }
  /* 曾用名：改名後舊名記在 aka，之後事件用舊名也對得到 */
  function akaOf(s, name) {
    var ks = Object.keys(s.npcs || {});
    for (var i = 0; i < ks.length; i++) if ((s.npcs[ks[i]].aka || []).indexOf(name) >= 0) return ks[i];
    return '';
  }
  function realName(s, name) { name = str(name, 12); return s.npcs[name] ? name : (akaOf(s, name) || name); }
  function blank(v) { return v === undefined || v === null || v === '' || v === '待補'; }
  /* 人物改名／合併：舊名那筆移到新名；新名已經有一筆就合併成一筆（好感取高；其他人物數值以新那筆為準，新那筆還是初始值就沿用舊的；
     文字欄位新那筆優先、缺的用舊那筆補；關係是陌生就沿用舊的）。回傳 'rename'、'merge' 或 '' */
  function renameNpc(s, from, to) {
    from = str(from, 12); to = String(to || '').replace(/[\s【】「」]/g, '').slice(0, 12);
    if (!from || !to || from === to || to === s.player.name) return '';
    var a = s.npcs[from]; if (!a) return '';
    var b = s.npcs[to], how = b ? 'merge' : 'rename';
    if (!b) s.npcs[to] = a;
    else {
      Object.keys(a).forEach(function (k) { if (k !== 'aka' && k !== 'st' && blank(b[k]) && !blank(a[k])) b[k] = a[k]; });
      b.st = b.st || {};
      P().allNpcStats(s.pack).forEach(function (d) {
        var av = a.st && a.st[d.key], bv = b.st[d.key];
        if (av == null) return;
        if (d.key === 'favor') b.st[d.key] = Math.max(av | 0, bv | 0);
        else if (bv == null || bv === d.init) b.st[d.key] = av;
      });
      if ((!b.rel || b.rel === '陌生') && a.rel) b.rel = a.rel;
      if (a.met) b.met = a.met;   /* 結識時間用早的那筆 */
      b.upd = Math.max(a.upd || 0, b.upd || 0);
      if (b.gone && !a.gone) delete b.gone;
    }
    var p = s.npcs[to], aka = (p.aka || []).concat(b ? (a.aka || []) : [], [from]);
    p.aka = aka.filter(function (x, i) { return x && x !== to && aka.indexOf(x) === i; }).slice(-6);
    delete s.npcs[from];
    var si = s.scene.indexOf(from);
    if (si >= 0) { if (s.scene.indexOf(to) >= 0) s.scene.splice(si, 1); else s.scene[si] = to; }
    (s.items || []).forEach(function (it) { if (it.from === from) it.from = to; });
    log(s, how === 'merge' ? '「' + from + '」就是' + to + '，兩筆人物資料已合併。' : from + '改稱' + to + '。');
    return how;
  }
  function applyNpc(s, e, quiet) {
    var p = npc(s, e.name, quiet); if (!p) return null;
    ['who', 'where', 'desc', 'age'].forEach(function (k) { if (/^([？?\s]+|未知|不明|不詳)$/.test(e[k])) e[k] = ''; });
    ['who', 'where', 'desc'].forEach(function (k) { if (e[k]) p[k] = str(e[k], 60); });
    if (e.next || e.plan) {
      p.next = str(e.next || e.plan, 80);
      /* 計畫開頭寫了時刻（16:05）就記下到期時間；比現在早就算隔天 */
      var mt = /^\s*(\d{1,2})[:：](\d{2})/.exec(p.next), now = s.time ? absMin(s.time) : 0;
      if (mt && s.time) { var due = now - s.time.hh * 60 - s.time.mm + (+mt[1]) * 60 + (+mt[2]); if (due < now - 5) due += 1440; p.due = due; }
      else delete p.due;
    }
    if (e.age) p.age = str(e.age, 8);
    if (e.sex === '男' || e.sex === '女') p.sex = e.sex;
    if (e.look) p.look = str(e.look, 240);
    if (e.gone) p.gone = str(e.gone, 20);
    if (e.rel) { var rr = relOk(s, e.rel); if (rr) p.rel = rr; }
    if (e.st && typeof e.st === 'object') P().allNpcStats(s.pack).forEach(function (d) { if (e.st[d.key] != null) p.st[d.key] = clamp(num(e.st[d.key]), d.min, d.max); });
    s.seq = (s.seq || 0) + 1; p.upd = s.seq;
    return p;
  }

  /* ---------- 事件套用 ---------- */
  function apply(s, events) {
    var place0 = s.place, day0 = s.pack.wg ? dayNo(s) : 0;
    /* AI 把「賣掉」寫在「撿到」前面：同名的入手移到前面先處理 */
    if (s.pack.wg && Array.isArray(events)) {
      events = events.slice();
      for (var q0 = 0; q0 < events.length; q0++) {
        var e0 = events[q0]; if (!e0 || !/^(sell|use)$/.test(e0.type) || !e0.name || findItem(s, e0.name)) continue;
        if (events.slice(0, q0).some(function (x) { return x && /^(item|buy)$/.test(x.type) && x.name === e0.name; })) continue;
        for (var q1 = q0 + 1; q1 < events.length; q1++) if (events[q1] && events[q1].type === 'item' && events[q1].name === e0.name) { events.splice(q0, 0, events.splice(q1, 1)[0]); q0++; break; }
      }
    }
    var notes = [], skipped = 0, fameN = 0;
    if (s.phase !== 'play') return { msg: '', skipped: 0 };
    /* 本國硬幣互換：匯率固定，AI 換錯就照付出的金額更正 */
    var swapNote = s.pack.wg ? fixSwap(events) : '';
    /* 付了銀幣或金幣卻沒報找零：記下來，正文若寫到找錢就提醒（見 app.js fmtCheck） */
    if (s.pack.wg) {
      if (swapNote) { notes.push(swapNote); log(s, swapNote + '。'); s.fix = (s.fix ? s.fix + '；' : '') + swapNote + '，之後照這個金額寫'; }
      delete s.chg;
      var big = (events || []).filter(function (e) { if (!e || e.type !== 'pay') return false; var c = coinsOf(e); return c.c4 || c.c5; });
      if (big.length && !(events || []).some(function (e) { return e && e.type === 'earn' && /找|換|兌/.test(e.why || ''); })) s.chg = big.map(function (e) { return coinText(coinsOf(e)); }).join('、');
    }
    /* 同一回合 buy 之後 AI 又用 item 寫一次「入手」：buy 已經入帳（或沒成交），這筆不重複加，只補說明 */
    if (s.pack.wg) {
      /* 用硬幣跟當地人買，AI 誤寫成 buy（香格里拉）又沒寫點數價：當成入手，錢由 pay 扣 */
      if ((events || []).some(function (e) { return e && e.type === 'pay'; })) events = events.map(function (e) {
        if (!e || e.type !== 'buy' || !e.name || yen(e.price)) return e;
        var c = {}; for (var k in e) c[k] = e[k]; c.type = 'item'; c._cv = 1; return c;
      }).filter(function (e, i, a) { return !e || !e._cv || !a.some(function (x) { return x && x !== e && x.type === 'item' && !x._cv && str(x.name, 24) === str(e.name, 24); }); });   /* AI 同時寫了 buy 和 item：只留它自己寫的那筆 */
      var bought = (events || []).filter(function (e) { return e && e.type === 'buy' && e.name; });
      events = (events || []).filter(function (e) {
        if (!e || e.type !== 'item') return true;
        var b = bought.filter(function (x) { return str(x.name, 24) === str(e.name, 24); })[0]; if (!b) return true;
        if (e.desc && !b.desc) b.desc = e.desc; return false;
      });
    }
    (events || []).forEach(function (e) {
      if (!e || !e.type || s.dead) return;
      var t = String(e.type);
      /* 常見別名 */
      if (t === 'favor') { t = 'nstat'; e.key = 'favor'; }
      if ((t === 'stones' || t === 'money' || t === 'gold') && !s.pack.wg) { t = 'res'; if (!e.key) e.key = s.pack.res[0].key; }
      if (t === 'art') t = 'skill';
      switch (t) {
        case 'go':
          if (e.place) { s.place = str(e.place, 30); notes.push('📍' + s.place); }
          break;
        case 'time':
          var mins = parseTime(e.add); if (mins) advance(s, mins);
          break;
        case 'res':
          if (s.pack.wg && num(e.n) > 0) { skipped++; break; }   /* 這張卡加點數、加硬幣只走 sell、earn；res 只留扣款 */
          var rd = resDef(s, e.key) || (s.pack.res.length === 1 ? s.pack.res[0] : null); if (!rd) { skipped++; break; }
          var n = Math.round(clamp(e.n, -rd.cap, rd.cap));
          if (n < 0 && s.res[rd.key] + n < 0) {
            if (rd.pt) { fail(s, notes, '點數不足：需要 ' + (-n) + ' pt，餘額 ' + s.res.pt + ' pt，未扣款'); break; }
            if (rd.coin) { var cc = {}; cc[rd.name] = -n; coinPay(s, { coins: cc, why: e.why }, notes); break; }
            n = -s.res[rd.key];
          }
          s.res[rd.key] += n;
          if (n) { notes.push(rd.name + (n > 0 ? '+' : '') + n); log(s, rd.name + (n > 0 ? '+' : '') + n + (e.why ? '（' + e.why + '）' : '')); }
          break;
        case 'stat':
          var sd = statDef(s, e.key); if (!sd) { skipped++; break; }
          if (s.pack.wg && sd.key === 'fame') { if (fameN++) break; }   /* 風聲一回合最多變一次 */
          var before = statLabel(s, sd);
          if (sd.kind === 'ladder') {
            var step = e.to != null ? sd.steps.indexOf(String(e.to)) : -1;
            var nv = step >= 0 ? step : (s.stats[sd.key] | 0) + Math.round(clamp(e.n, -1, 1));
            s.stats[sd.key] = Math.max(0, Math.min(sd.steps.length - 1, nv));
          } else {
            var dn = clamp(e.n, -sd.cap, sd.cap);
            s.stats[sd.key] = clamp(Math.round((s.stats[sd.key] + dn) * 10) / 10, sd.min, sd.max);
          }
          var after = statLabel(s, sd);
          if (after !== before) { notes.push(sd.name + '：' + after); log(s, sd.name + '：' + before + ' → ' + after + (e.why ? '（' + e.why + '）' : '')); }
          break;
        case 'hurt':
          var lv = String(e.lv || ''), H = s.pack.hurt, worst = H.length - 1, li = H.indexOf(lv);
          if (lv === '死亡' || (hurtIdx(s) === worst && li >= worst - 1)) die(s, e.why || '傷重不治');
          else if (li >= 0) { s.hurt = lv; notes.push('狀態：' + lv); log(s, '狀態：' + lv + (e.why ? '（' + e.why + '）' : '')); }
          break;
        case 'item':
          if (s.pack.wg && (coinByName(e.name) || oldCoin(e.name))) { var ic = {}; ic[str(e.name)] = parseInt(e.n, 10) || 1; coinEarn(s, { coins: ic, why: e.from }, notes); break; }
          /* 同一回合用掉一部分，又把「剩下的」寫成入手：數量剛好等於剩餘就略過 */
          var lf = s.pack.wg && findItem(s, e.name);
          if (lf && lf.n === (parseInt(e.n, 10) || 1) && events.some(function (u) { return u && u.type === 'use' && u._u === lf.name; })) break;
          var nm = addItem(s, e); if (nm) notes.push('得到' + nm);
          break;
        case 'use':
          var it = findItem(s, e.name);
          if (!it) { log(s, '（帳上沒有' + e.name + '，略過）'); break; }
          var u = Math.max(1, parseInt(e.n, 10) || 1);
          /* 發電機、手電筒這種用完還在的東西：AI 常寫成用掉。沒寫賣掉、送人、損壞的理由，就先不扣，讓玩家確認 */
          if (s.pack.wg && window.WG && WG.img && WG.img.durable && WG.img.durable(it) && !/賣|送|贈|換|交|給|壞|毀|碎|丟|失|沒收|偷|搶|借/.test(e.why || '') && !events.some(function (x) { return x && x.type === 'earn' && /賣|擺攤|成交|批發|售/.test(x.why || ''); })) {
            if (!s.pending.some(function (p) { return p.kind === 'use' && p.e.name === it.name; })) s.pending.push({ kind: 'use', e: { name: it.name, n: Math.min(u, it.n) } });
            break;
          }
          it.n -= u; e._u = it.name;
          if (it.n <= 0) s.items.splice(s.items.indexOf(it), 1);
          notes.push('用掉' + it.name); log(s, '用掉' + it.name + (u > 1 ? '×' + u : '') + '。');
          break;
        case 'skill':
          if (e.name && !s.player.skills.some(function (k) { return k.name === e.name; })) s.pending.push({ kind: 'skill', e: e });
          break;
        case 'npc':
          if (e.was && e.name && str(e.was, 12) !== str(e.name, 12)) {
            var rw = renameNpc(s, e.was, e.name); if (rw) notes.push(str(e.was, 12) + '→' + str(e.name, 12));
          }
          if (e.name) e.name = realName(s, e.name);
          e._new = !s.npcs[str(e.name, 12)];
          applyNpc(s, e);
          break;
        case 'nstat':
          var q = npc(s, e.name); if (!q) break;
          var nd = find(P().allNpcStats(s.pack), e.key);
          if (!nd) { skipped++; break; }
          var f = Math.round(clamp(e.n, -nd.cap, nd.cap));
          q.st[nd.key] = clamp((q.st[nd.key] || 0) + f, nd.min, nd.max);
          if (f) notes.push(e.name + nd.name + (f > 0 ? '+' : '') + f);
          break;
        case 'scene':
          var names = (Array.isArray(e.names) ? e.names : []).map(function (x) { return realName(s, x); }).filter(function (x) { return x && x !== s.player.name; });
          names.forEach(function (x) { npc(s, x); });
          s.scene = names.slice(0, 4);
          break;
        case 'rel':
          var r2 = npc(s, e.name); if (!r2) break; e.rel = relOk(s, e.rel); if (!e.rel) break;
          if (r2.rel !== e.rel) { if (e.rel === '戀人') r2.rel0 = r2.rel; r2.rel = e.rel; notes.push(e.name + '：' + e.rel); log(s, '與' + e.name + '的關係變為「' + e.rel + '」。'); }
          break;
        case 'rep':
          var fd = find(s.pack.factions, e.key) || find(s.pack.factions, e.name);
          if (!fd) { skipped++; break; }
          var rv = Math.round(clamp(e.n, -10, 10)); s.rep[fd.key] = (s.rep[fd.key] || 0) + rv;
          if (rv) notes.push(fd.name + '聲望' + (rv > 0 ? '+' : '') + rv);
          break;
        case 'quest':
          if (!e.name) break;
          var qq = s.quests.filter(function (x) { return x.name === e.name; })[0];
          /* 名稱寫得不完全一樣：只有一件互相包含的進行中任務時，當成同一件 */
          if (!qq) { var ql = s.quests.filter(function (x) { return !x.done && x.name.length > 1 && String(e.name).length > 1 && (x.name.indexOf(e.name) >= 0 || String(e.name).indexOf(x.name) >= 0); }); if (ql.length === 1) qq = ql[0]; }
          if (!qq) { qq = { name: str(e.name, 30), stage: '', note: '', done: false }; s.quests.push(qq); log(s, '新任務：' + qq.name); }
          qq.at = (s.turns | 0) + 1; delete qq.ask;   /* turns 在套用後才 +1 */
          if (e.stage) qq.stage = str(e.stage, 30);
          if (e.note) qq.note = str(e.note, 120);
          if (e.done && !qq.done) { qq.done = true; log(s, '完成任務：' + qq.name); notes.push('完成：' + qq.name); }
          break;
        case 'lore':
          if (!e.name) break;
          var lo = s.lore.filter(function (x) { return x.name === e.name; })[0];
          if (lo) lo.text = str(e.text, 200) || lo.text; else s.lore.push({ name: str(e.name, 30), text: str(e.text, 200) });
          break;
        case 'me':
          if (e.look) s.player.look_en = str(e.look, 240);
          break;
        case 'buy': buy(s, e, notes); break;
        case 'sell': sell(s, e, notes); break;
        case 'pay': coinPay(s, e, notes); break;
        case 'earn': coinEarn(s, e, notes); break;
        case 'trash': trashItem(s, e, notes); break;
        case 'untrash': var ti = (s.trash || []).map(function (x) { return x.name; }).indexOf(str(e.name, 24)); if (ti >= 0) { trashRecover(s, ti); notes.push('撿回' + str(e.name, 24)); } break;
        case 'rumor': rumorMark(s, e); break;
        case 'letter': if (s.rumorFired && !s.letterDone) { s.letterDone = true; s.letterNew = 1; } break;
        case 'world':
          break; /* 遊戲中途出現就略過 */
        default: skipped++; log(s, '（不認識的事件 ' + t + '，略過）');
      }
    });
    /* 沒有 scene 事件時，用人物事件推算在場：here 明寫為準；位置寫到別處就離場 */
    if (!(events || []).some(function (e) { return e && e.type === 'scene'; })) {
      (events || []).forEach(function (e) {
        if (!e || e.type !== 'npc' || !e.name) return;
        var nm = str(e.name, 12), i = s.scene.indexOf(nm), p = s.npcs[nm];
        if (!p) return;
        var on = p.gone ? false : e.here === true ? true : e.here === false ? false : e.where ? (nearPlace(s, e.where) || !!(s.pack.wg && e._new && /^.{0,8}(?:王座|側|身旁|身後|身邊|面前|前方|門口|中央|旁邊?|陰影處|附近|對面|角落|人群中|攤位前)(?:上|處)?$/.test(String(e.where)))) : (e._new ? true : null);
        if (on === false && i >= 0) s.scene.splice(i, 1);
        else if (on === true && i < 0 && (e.here === true || e._new) && s.scene.length < 4) s.scene.push(nm);
        if (s.pack.wg && e._new && on === false && !p.gone && e.where) (s.nW = s.nW || []).push([nm, str(e.where, 24)]);
        delete e._new;
      });
    }
    if (s.pack.wg) { rumorGuess(s, events || []); letterGuess(s, events || [], notes); }
    var msg = notes.slice(0, 4).join('、');
    if (s.pending.length) msg += (msg ? '；' : '') + '有 ' + s.pending.length + ' 樣待確認';
    if (s.dead) msg = '角色死亡';
    lockRel(s);
    return { msg: msg, skipped: skipped };
  }

  function fixAdd(s, t) { s.fix = (s.fix ? s.fix + '；' : '') + t; }
  function resolvePending(s, idx, accept) {
    var p = s.pending[idx]; if (!p) return;
    s.pending.splice(idx, 1);
    if (p.kind === 'use') {   /* accept＝真的沒了 */
      if (accept) { var iu = findItem(s, p.e.name); if (iu) { iu.n -= p.e.n; if (iu.n <= 0) s.items.splice(s.items.indexOf(iu), 1); } log(s, p.e.name + (p.e.n > 1 ? '×' + p.e.n : '') + '已經不在身上。'); }
      return;
    }
    if (p.kind === 'sell') {   /* 已經先入帳；不接受＝取消這筆，東西還給玩家 */
      if (!accept) {
        s.res.pt = Math.max(0, s.res.pt - p.e.price); addItem(s, { name: p.e.name, n: p.e.n, cat: p.e.cat, from: '取消儲值' }, true);
        log(s, '取消儲值 ' + p.e.name + '，-' + fmt(p.e.price) + ' pt。'); fixAdd(s, '「' + p.e.name + '」沒有賣給系統，還在玩家的物品箱，點數已退回');
      }
      return;
    }
    if (!accept) { log(s, '沒有收下' + (p.e.name || '') + '。'); return; }
    if (p.kind === 'item') addItem(s, p.e); else addSkill(s, p.e);
  }


  /* 家人、庇護者、孩童與未滿 18 歲的人物，關係不會變成戀人（AI 寫錯也擋下來） */
  var NOLOVE = /阿納莫絲|安娜莫絲|阿娜莫絲|莉莉絲|莉莉斯|公主殿下|瑪麗|艾麗卡|塞特拉|奧斯加/;
  /* 年齡欄 → 'minor'（未滿 18 或孩童）、'adult'、''（看不出來）。AI 會寫 28、28歲、20多、四十上下、十幾、中年… */
  function ageKind(v) {
    v = str(v, 12); if (!v) return '';
    if (/未成年|孩|童|幼|少年|少女|嬰/.test(v)) return 'minor';
    var m = /\d+/.exec(v); if (m) return +m[0] < 18 ? 'minor' : 'adult';
    if (/^約?十[一二三四五六七幾多來餘]?/.test(v) && !/^約?十[八九]/.test(v)) return 'minor';
    if (/[二兩三四五六七八九百]十|十[八九]|成年|青年|壯年|中年|老|數百|幾百|百歲/.test(v)) return 'adult';
    return '';
  }
  function lockRel(s) {
    if (!s.pack.wg) return;
    Object.keys(s.npcs).forEach(function (n) {
      var v = s.npcs[n]; if (v.rel !== '戀人') { delete v.rel0; return; }
      var k = ageKind(v.age), no = [n].concat(v.aka || []).some(function (x) { return NOLOVE.test(x); }) || /公主(殿下)?$/.test(v.who || '');
      if (!no && k === 'adult') return;
      v.rel = v.rel0 && v.rel0 !== '戀人' ? v.rel0 : (no ? '家人' : '相識'); delete v.rel0;   /* 退回原本的關係 */
      log(s, n + '的關係沒有改成戀人（' + (no ? '這位角色不是戀愛對象' : k === 'minor' ? '未成年' : '年齡還沒登記') + '）。');
      if (!no && !k) fixAdd(s, '「' + n + '」的年齡還沒登記，關係沒有改成戀人；確定是成年人的話，這回合先送 npc 事件補 age（寫數字），再送一次 rel');
    });
  }

  /* ---------- 異世界網購：點數、硬幣、買賣、垃圾桶、隱藏傳聞 ---------- */
  function coinList() { return (window.WG && WG.COINS) || []; }
  function coinByName(n) { n = str(n, 24).replace(/^王國/, ''); return coinList().filter(function (c) { return c.name === n || c.key === n; })[0]; }
  /* 併掉的舊硬幣：小四方銀幣＝5 銅幣、小四方銅幣＝1/10 銅幣（合計後不足 1 枚進位） */
  function oldCoin(n) { var m = /^(?:王國)?小(?:四方|方形|方)(銀|銅)幣$/.exec(str(n, 24)); return m ? (m[1] === '銀' ? 5 : 0.1) : 0; }
  function coinWealth(s) { return coinList().reduce(function (a, c) { return a + (s.res[c.key] | 0) * c.v; }, 0); }
  /* 失敗原因留到下一則玩家訊息送出後才清（見 app.js onConsumed），中途重新整理狀態不會弄丟 */
  function fail(s, notes, msg) { log(s, '（' + msg + '）'); notes.push('⚠ ' + msg); s.lastFail = (s.lastFail ? s.lastFail + '；' : '') + msg; return false; }
  /* 物品對名稱：完全相同優先；沒有的話，只有一件互相包含時才算同一件（AI 常把「生鏽的劍」寫成「生鏽的長劍」以外的簡稱） */
  function findItem(s, name) {
    name = str(name, 24); if (!name) return null;
    var ex = s.items.filter(function (i) { return i.name === name; })[0]; if (ex) return ex;
    if (name.length < 2) return null;
    var like = s.items.filter(function (i) { return i.name.length >= 2 && (i.name.indexOf(name) >= 0 || name.indexOf(i.name) >= 0); });
    return like.length === 1 ? like[0] : null;
  }
  function qty(v) { return Math.max(1, Math.min(9999, parseInt(v, 10) || 1)); }
  function yen(v) { return Math.round(clamp(typeof v === 'string' ? v.replace(/[,，\s]|pt/gi, '') : v, 0, 50000000)); }
  function fmt(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  /* 買：餘額不足就整筆失敗，物品不入帳。price 是這一項的總價（不是單價） */
  function buy(s, e, notes) {
    if (!s.res || s.res.pt == null) return;
    var name = str(e.name, 24), n = qty(e.n), price = yen(e.price);
    if (!name) return;
    if (!price) return fail(s, notes, '購買' + name + '沒有寫價格，未成交');
    if (s.res.pt < price) return fail(s, notes, '點數不足：' + name + '需要 ' + fmt(price) + ' pt，餘額 ' + fmt(s.res.pt) + ' pt，未成交');
    s.res.pt -= price;
    addItem(s, { name: name, cat: e.cat, n: n, desc: e.desc, from: '香格里拉' }, true);
    log(s, '香格里拉購買 ' + name + (n > 1 ? '×' + n : '') + '，-' + fmt(price) + ' pt。'); notes.push('購買' + name + ' -' + fmt(price) + 'pt');
  }
  /* 儲值（賣給系統）：只收實物；硬幣一律拒收；物品箱沒有也不成交 */
  function sell(s, e, notes) {
    var name = str(e.name, 24), n = qty(e.n), price = yen(e.price);
    if (!name) return;
    if (/(硬|銅|銀|金)幣$/.test(name)) return fail(s, notes, '系統拒收硬幣（' + name + '），未成交');
    var it = findItem(s, name);
    /* 完全沒登記過的東西：AI 常在同一回合撿了又賣、漏寫入手。先照劇情入帳（不然後面的購買會全部買不成），再讓玩家可以取消、把東西拿回來 */
    if (!it && price) {
      s.res.pt += price; s.pending.push({ kind: 'sell', e: { name: name, n: n, price: price, cat: e.cat } });
      log(s, '儲值 ' + name + (n > 1 ? '×' + n : '') + '，+' + fmt(price) + ' pt（沒有入手紀錄，可取消）。'); notes.push('儲值' + name + ' +' + fmt(price) + 'pt'); return;
    }
    if (!it || it.n < n) return fail(s, notes, '物品箱沒有足夠的' + name + '（帳上 ' + (it ? it.n : 0) + '），儲值未成交');
    if (!price) return fail(s, notes, '儲值' + it.name + '沒有寫收購價，未成交');
    it.n -= n; if (it.n <= 0) s.items.splice(s.items.indexOf(it), 1);
    s.res.pt += price;
    log(s, '儲值 ' + it.name + (n > 1 ? '×' + n : '') + '，+' + fmt(price) + ' pt。'); notes.push('儲值' + it.name + ' +' + fmt(price) + 'pt');
  }
  /* 讀硬幣：{coins:{銅幣:3}}、{coins:"銅幣×3、銀幣×1"}、{coins:[{name,n}]}、或直接寫在事件裡 {銅幣:3} 都認 */
  function coinsOf(e) {
    var c = e.coins, out = {}, old = 0;
    function add(k, n) { var d = coinByName(k); n = Math.round(clamp(n, 0, 99999)); if (d && n) out[d.key] = (out[d.key] || 0) + n; else if (n) old += n * oldCoin(k); }
    if (typeof c === 'string') c.replace(/([^\s、,，×xX*＊\d]+)\s*[×xX*＊]?\s*(\d+)/g, function (m, k, n) { add(k, n); });
    else if (Array.isArray(c)) c.forEach(function (x) { if (x) add(x.name || x.key, x.n); });
    else { var o = c && typeof c === 'object' ? c : e; Object.keys(o).forEach(function (k) { add(k, o[k]); }); if (o === e && e.name) add(e.name, e.n); }
    if (old) out.c2 = (out.c2 || 0) + Math.ceil(old - 1e-9);
    return out;
  }
  /* 找出「付硬幣換硬幣」的那一對；外國錢、手續費、找零不算。回傳更正說明，沒動就回空字串 */
  function fixSwap(events) {
    var SW = /兌換|兌成|換成|換錢|換零|換開|換銅|換銀|換金|兌/, NO = /外國|外幣|帝國|異國|手續費|找零|找錢|魔石|鑑定/;
    function sum(m) { return coinList().reduce(function (a, d) { return a + (m[d.key] || 0) * d.v; }, 0); }
    var a = (events || []).filter(function (e) { return e && (e.type === 'pay' || e.type === 'earn') && !NO.test(e.why || '') && sum(coinsOf(e)); });
    var pays = a.filter(function (e) { return e.type === 'pay'; }), earns = a.filter(function (e) { return e.type === 'earn'; });
    var ps = pays.filter(function (e) { return SW.test(e.why || ''); }), es = earns.filter(function (e) { return SW.test(e.why || ''); });
    /* 只寫了一邊：付銀幣「換成銅幣」卻沒寫收到，或收到銅幣「銀幣換銅幣」卻沒寫付出 → 補另一邊 */
    if (ps.length === 1 && !es.length) {
      var w = String(ps[0].why), m = /(?:換|兌)[^，。；]{0,6}?(銅幣|銀幣|金幣|零錢|硬幣)/.exec(w);
      if (m || /^(?:[金銀]幣)?(?:兌換|換錢|兌錢)$/.test(w.trim())) {
        var pd = coinsOf(ps[0]), t = coinByName(m && m[1]) || coinByName('銅幣'), pv = sum(pd); if (pd[t.key]) t = coinByName('銅幣');
        if (!pd[t.key] && pv >= t.v) { var g = {}; g[t.name] = Math.floor(pv / t.v); var l = pv - g[t.name] * t.v; if (l) g['銅幣'] = Math.round(l / coinByName('銅幣').v); events.splice(events.indexOf(ps[0]) + 1, 0, { type: 'earn', coins: g, why: '兌換' }); }
      }
      return '';
    }
    if (es.length === 1 && !ps.length) {
      var f = /(銅幣|銀幣|金幣)[^，。；]{0,3}(?:換|兌)/.exec(String(es[0].why)), fd = f && coinByName(f[1]), gv = sum(coinsOf(es[0]));
      if (fd && !coinsOf(es[0])[fd.key]) { var q = {}; q[fd.name] = Math.max(1, Math.ceil(gv / fd.v)); events.splice(events.indexOf(es[0]), 0, { type: 'pay', coins: q, why: '兌換' }); if (q[fd.name] * fd.v !== gv) return fixSwap(events); }
      return '';
    }
    var p = ps.length === 1 ? ps[0] : pays.length === 1 ? pays[0] : null, r = es.length === 1 ? es[0] : earns.length === 1 ? earns[0] : null;
    if (!p || !r || !(ps.length || es.length)) return '';
    var v = sum(coinsOf(p)), had = coinsOf(r); if (v === sum(had)) return '';
    var ds = coinList().filter(function (d) { return had[d.key]; }), out = {}, rem = v;   /* coinList 由大到小：換成 AI 給的那幾種，零頭用銅幣 */
    var d0 = ds[ds.length - 1]; out[d0.name] = Math.floor(rem / d0.v); rem -= out[d0.name] * d0.v;
    if (rem) { var c = coinList()[coinList().length - 1]; out[c.name] = (out[c.name] || 0) + Math.round(rem / c.v); }
    var was = coinText(had); Object.keys(out).forEach(function (k) { if (!out[k]) delete out[k]; });
    r.coins = out; return '硬幣兌換照固定幣值：' + coinText(coinsOf(p)) + ' 換 ' + coinText(coinsOf(r)) + '（AI 寫成 ' + was + '，已更正）';
  }
  function coinText(m) { return coinList().filter(function (d) { return m[d.key]; }).map(function (d) { return d.name + '×' + m[d.key]; }).join('、'); }
  function coinEarn(s, e, notes) {
    var m = coinsOf(e), t = coinText(m); if (!t) return;
    Object.keys(m).forEach(function (k) { s.res[k] = Math.min(999999, (s.res[k] | 0) + m[k]); });
    log(s, '收入 ' + t + (e.why ? '（' + str(e.why, 40) + '）' : '') + '。'); notes.push('收入' + t);
  }
  /* 硬幣支出：指定的硬幣手上剛好有就照付；沒有就按面額湊，用大的付、找零拿小的；總財產不夠整筆失敗 */
  function coinPay(s, e, notes) {
    var m = coinsOf(e), t = coinText(m), list = coinList(); if (!t) return;
    var v = list.reduce(function (a, d) { return a + (m[d.key] || 0) * d.v; }, 0);
    if (coinWealth(s) < v) return fail(s, notes, '硬幣不夠，付不出 ' + t + '，未成交');
    if (list.every(function (d) { return (s.res[d.key] | 0) >= (m[d.key] || 0); })) list.forEach(function (d) { s.res[d.key] = (s.res[d.key] | 0) - (m[d.key] || 0); });
    else {
      var rem = v, left = {};
      list.forEach(function (d) { var k = Math.min(Math.floor(rem / d.v), s.res[d.key] | 0); left[d.key] = (s.res[d.key] | 0) - k; rem -= k * d.v; });
      if (rem > 0) {   /* 零頭：補一枚夠付的最小硬幣，多的找零 */
        var up = list.slice().reverse().filter(function (d) { return left[d.key] > 0 && d.v >= rem; })[0];
        left[up.key]--; rem -= up.v;
        list.forEach(function (d) { var k = Math.floor(-rem / d.v); left[d.key] += k; rem += k * d.v; });
      }
      list.forEach(function (d) { s.res[d.key] = left[d.key]; });
    }
    log(s, '支出 ' + t + (e.why ? '（' + str(e.why, 40) + '）' : '') + '。'); notes.push('支出' + t);
  }
  /* 垃圾桶：丟掉的東西清空前撿得回來 */
  function trashItem(s, e, notes) {
    var n = qty(e.n), it = findItem(s, e.name); if (!it) return;
    var name = it.name;
    n = Math.min(n, it.n); it.n -= n; if (it.n <= 0) s.items.splice(s.items.indexOf(it), 1);
    s.trash = s.trash || [];
    var t = s.trash.filter(function (i) { return i.name === name; })[0];
    if (t) t.n += n; else s.trash.push({ name: name, cat: it.cat, n: n, desc: it.desc });
    log(s, '把' + name + (n > 1 ? '×' + n : '') + '丟進垃圾桶。');
  }
  function trashRecover(s, idx) {
    var t = (s.trash || [])[idx]; if (!t) return; s.trash.splice(idx, 1);
    addItem(s, { name: t.name, cat: t.cat, n: t.n, desc: t.desc, from: '垃圾桶' }, true);
  }
  function trashEmpty(s) { s.trash = []; }
  /* 隱藏的王都傳聞：AI 只回報「某一項達成了」，面板計數；玩家看不到、也不附給 AI */
  /* AI 忘了送 rumor 時的後備：從這回合的風聲上升、收入、任務完成的原因推斷 */
  var RUMOR_RX = [[1, /(討伐|剿滅|擊敗|打倒|抓到|活捉).*(盜賊|野盜|盜匪|沙加|懸賞犯)/], [2, /(水渠|橋|道路|堤|工程).*(完工|竣工|完成|落成)/], [3, /救(下|出|了|回).*(村|眾人|大量|數十|上百|多人)/], [4, /(討伐|擊退|消滅|打倒|驅逐).*(狼|魔物|蜘蛛|龍|克拉肯|史萊姆|首領)/], [5, /(普及|風靡|家家戶戶|全城.*(使用|流行))/], [7, /扳倒/], [8, /大魔法/]];
  /* 信送到了：AI 忘了寫 letter 時從事件文字判斷；沒登記信就補進物品箱（信是通行證，不能弄丟） */
  function letterGuess(s, events, notes) {
    if (!s.rumorFired || (s.letterDone && !s.letterNew)) return;
    var t = events.map(function (e) { return e ? [e.name, e.why, e.text, e.stage].join(' ') : ''; }).join('｜');
    if (!s.letterDone && /(遞交|遞給|遞上|送達|送來|送到|交給|交到|收到|接到|接下|拆開).{0,8}(王命|國王的信|王家.{0,3}信|敕令|召見令|召見信)|(王命|國王的信|王家.{0,3}信|敕令|召見令|召見信).{0,6}(遞交|送達|送到|交到|期限)/.test(t)) s.letterDone = true, s.letterNew = 1;
    if (!s.letterDone && events.some(function (e) { return e && e.type === 'item' && /國王.{0,3}信|王命|王家.{0,3}信|敕令|召見/.test(e.name || ''); })) s.letterDone = true, s.letterNew = 1;
    if (!s.letterNew) return;
    delete s.letterNew;
    if (!s.items.some(function (i) { return /國王.{0,3}信|王命|王家.{0,3}信|敕令|召見/.test(i.name); })) { addItem(s, { name: '國王的信', cat: '雜物', desc: '蓋著王家蠟印，要你前往王都；也是沿途關卡的通行證' }); notes.push('得到國王的信'); }
  }
  function rumorGuess(s, events) {
    if (events.some(function (e) { return e && e.type === 'rumor'; })) return;
    var t = events.map(function (e) { return !e ? '' : e.type === 'stat' && e.key === 'fame' && parseInt(e.n, 10) > 0 || e.type === 'earn' ? str(e.why, 60) : e.type === 'quest' && (e.done === true || e.done === 'true') ? str(e.name, 30) + '完成' : ''; });
    if (!events.some(function (e) { return e && (e.type === 'stat' && parseInt(e.n, 10) > 0 || e.type === 'quest' && (e.done === true || e.done === 'true')); })) return;
    RUMOR_RX.forEach(function (x) { if (t.some(function (w) { return x[1].test(w); })) rumorMark(s, { id: x[0] }); });
  }
  function rumorMark(s, e) {
    var id = Math.round(num(e.id, 0)); if (id < 1 || id > 8) return;
    s.rumor = (s.rumor | 0) | (1 << (id - 1));
    if (!s.rumorFired && rumorCount(s) >= ((window.WG && WG.RUMOR_NEED) || 5)) s.rumorFired = absMin(s.time);
  }
  function rumorCount(s) { var v = s.rumor | 0, n = 0; while (v) { n += v & 1; v >>= 1; } return n; }

  /* 異世界網購卡：用寫死的世界包直接建檔、直接進入遊玩階段（沒有「建立世界」那一步） */
  function createWG(form, conv, mode) {
    var s = create(form, conv, mode || 'all');
    s.pack = JSON.parse(JSON.stringify(WG.PACK)); resetValues(s);
    s.player.who = form.who || ''; s.player.age = num(form.age, 40) || 40; s.player.look = form.look || '';
    s.time = { y: 1, m: 4, d: 1, hh: 9, mm: 0 }; s.t0 = ord(s.time); s.weather = '';
    s.place = '針葉林空地'; s.hook = ''; s.trash = []; s.rumor = 0; s.rumorFired = 0; s.letterDone = false; s.letterN = 0;
    s.phase = 'play'; s.turns = 0; delete s.draft;
    log(s, '在針葉林裡醒來。');
    return s;
  }

  /* ---------- 送給 AI ---------- */
  function npcLine(s, n) {
    var v = s.npcs[n]; if (!v) return n;
    var st = P().allNpcStats(s.pack).map(function (d) { return d.name + (v.st[d.key] | 0); }).join('、');
    return n + (v.aka && v.aka.length ? '（曾用名' + v.aka.join('、') + '）' : '') + '：' + [v.who, /\d$/.test(v.age) ? v.age + '歲' : '', v.rel, st, v.desc].filter(Boolean).join('，');
  }
  function compact(s) {
    if (s.pack.wg) return compactWG(s);
    var p = s.player;
    var o = {
      '世界': s.pack.name,
      '我': [p.name, p.gender, p.age ? p.age + '歲' : '', p.who].filter(Boolean).join('/'),
      '屬性': s.pack.stats.map(function (d) { return d.name + ' ' + statLabel(s, d); }).join('、'),
      '狀態': s.hurt, '地點': s.place || '未定', '時間': timeLabel(s)
    };
    s.pack.res.forEach(function (r) { o[r.name] = s.res[r.key]; });
    if (s.pack.factions.length) o['聲望'] = s.pack.factions.map(function (f) { return f.name + (s.rep[f.key] | 0); }).join('、');
    /* 在場人物：一回合最多 4 位，附完整資料 */
    var here = s.scene.filter(function (n) { return s.npcs[n] && !s.npcs[n].gone; }).slice(0, 4);
    if (here.length) o['在場'] = here.map(function (n) { return npcLine(s, n); });
    /* 不在場：最近更新的 8 位，只附位置與下一步 */
    var rec = Object.keys(s.npcs).filter(function (n) { return !s.npcs[n].gone && here.indexOf(n) < 0; })
      .sort(function (a, b) { return (s.npcs[b].upd || 0) - (s.npcs[a].upd || 0); }).slice(0, 8)
      .map(function (n) { var v = s.npcs[n]; return n + '＠' + (v.where || '不明') + (v.next ? '；' + v.next : '') + (v.due && absMin(s.time) > v.due ? '（時間已過，這回合交代結果並更新）' : ''); });
    if (rec.length) o['人物動向'] = rec;
    if (s.adult) { o['成人向'] = '開'; if (s.form && s.form.prefer) o['對象偏好'] = s.form.prefer; }
    if (s.dead) o['狀態'] = '已死亡';
    if (s.fix) o['上回合更正'] = s.fix;
    return o;
  }
  /* 附給 AI 的文字也會觸發世界書：硬幣、不在場的人、任務名稱每回合都附，中間插零寬空格，免得每回合都叫出一堆條目。
     地點與在場人物不插，讓它們的條目自然觸發。AI 若照抄零寬空格，讀事件時會拿掉 */
  function zw(t) { return Array.from(String(t)).join('\u200b'); }
  /* 任務多久沒更新要問一次；問過就重新起算，不會每回合都問 */
  var STALE = 8;
  function stale(s, q) { return !q.done && q.at != null && (s.turns | 0) - q.at >= STALE; }
  function compactWG(s) {
    var p = s.player, o = {
      '我': [p.name, p.gender === '女' ? '女' : '男', p.age + '歲', p.who].filter(Boolean).join('／'),
      '時間': timeLabel(s), '地點': s.place || '未定',
      '餘額': s.res.pt + ' pt',
      '錢包': coinList().filter(function (d) { return s.res[d.key]; }).map(function (d) { return zw(d.name) + ' ' + s.res[d.key]; }).join('、') || '沒有硬幣',
      '幣值': zw('1金幣=4銀幣，1銀幣=50銅幣') + '，本國硬幣互換固定，不抽成；換硬幣時 pay 和 earn 都要寫',
      '風聲': (s.stats.fame | 0) + '／5'
    };
    /* 物品箱：讓 AI 知道有什麼能賣、能用（最多 40 種） */
    if (s.items.length) o['物品箱'] = s.items.slice(-40).map(function (i) { return zw(i.name) + (i.n > 1 ? '×' + i.n : ''); }).join('、') + (s.items.length > 40 ? '…等 ' + s.items.length + ' 種' : '');
    if (p.look) o['外貌'] = p.look;
    if (s.hurt !== s.pack.hurt[0]) o['傷勢'] = s.hurt;
    if (s.dead) o['傷勢'] = '已死亡';
    var here = s.scene.filter(function (n) { return s.npcs[n] && !s.npcs[n].gone; }).slice(0, 4);
    if (here.length) o['在場'] = here.map(function (n) { return npcLine(s, n); });
    var rec = Object.keys(s.npcs).filter(function (n) { return !s.npcs[n].gone && here.indexOf(n) < 0; })
      .sort(function (a, b) { return (s.npcs[b].upd || 0) - (s.npcs[a].upd || 0); }).slice(0, 6)
      .map(function (n) { var v = s.npcs[n]; return zw(n + '＠' + (v.where || '不明') + (v.next ? '；' + v.next : '')) + (v.due && absMin(s.time) > v.due ? '（時間已過，這回合交代結果並更新）' : ''); });
    if (rec.length) o['人物動向'] = rec;
    var qs = s.quests.filter(function (q) { return !q.done; }).slice(-4);
    if (qs.length) o['進行中'] = qs.map(function (q) { return zw(q.name + (q.stage ? '：' + q.stage : '')) + (stale(s, q) ? '（' + STALE + ' 回合沒更新：已完成就送 quest done:true；還在進行就更新 stage，劇情可以順勢提一下，不要硬推）' : ''); });
    /* 王命：AI 忘了回報 letter 時，附 6 回合就停，免得信一直送來 */
    if (s.rumorFired && !s.letterDone && (s.letterN | 0) < 6) o['王命'] = '國王已下令召見玩家。未來幾天內，由玩家所在地的領主派人送來蓋王家蠟印的信，要玩家前往王都，不能無視。挑自然的時機安排，正文要寫出「國王的信」；信交到玩家手上的那回合，在 wg 區塊加 {"type":"letter"}';
    else if (!s.rumorFired && rumorCount(s) >= 2) o['風傳'] = '玩家的事蹟漸漸傳開，偶爾可由吟遊詩人、外地商人或旅人口中自然提到，不要每回合寫';
    if (s.lastFail) o['上回合未成交'] = s.lastFail + '。正文要承認沒有成交，不要當作已經拿到';
    if (s.fix) o['上回合更正'] = s.fix;
    return o;
  }
  /* 這則訊息送出後：一次性的提示清掉。回傳有沒有變動 */
  function consumed(s) {
    var ch = false;
    if (s.fix) { delete s.fix; ch = true; }
    if (s.lastFail) { delete s.lastFail; ch = true; }
    if (s.pack.wg) s.quests.filter(function (q) { return !q.done; }).slice(-4).forEach(function (q) { if (stale(s, q)) { q.at = s.turns | 0; q.ask = (q.ask | 0) + 1; ch = true; } });
    if (s.rumorFired && !s.letterDone) { s.letterN = (s.letterN | 0) + 1; ch = true; }
    return ch;
  }
  /* 被提到才附：不在場的人物、物品、能力 */
  function pool(s) {
    var out = [], here = s.scene || [];
    Object.keys(s.npcs).forEach(function (n) {
      if (here.indexOf(n) >= 0) return;
      out.push({ a: [n].concat(s.npcs[n].aka || []), c: '相關人物', k: 'npc:' + n, l: npcLine(s, n) });
    });
    s.items.forEach(function (it) {
      out.push({ a: [it.name], c: '相關物品', k: 'item:' + it.name, l: it.name + '×' + it.n + '（' + it.cat + '）' + (it.desc ? '：' + it.desc : '') });
    });
    (s.trash || []).forEach(function (it) { out.push({ a: [it.name], c: '垃圾桶裡', k: 'trash:' + it.name, l: it.name + '×' + it.n + '（清空前撿得回來）' }); });
    s.player.skills.forEach(function (k) {
      out.push({ a: [k.name], c: '相關' + s.pack.skillName, k: 'skill:' + k.name, l: k.name + (k.desc ? '：' + k.desc : '') });
    });
    return out;
  }
  /* 原生聊天精簡狀態卡用 */
  function brief(s) {
    if (!s || s.phase !== 'play') return null;
    return {
      name: s.player.name, time: timeLabel(s), place: s.place || '未定', hurt: s.hurt,
      res: s.pack.wg ? ['餘額 ' + fmt(s.res.pt) + ' pt', '錢包約 ' + fmt(coinWealth(s) * 100) + ' 日圓'] : s.pack.res.map(function (r) { return r.name + ' ' + s.res[r.key]; }),
      stats: s.pack.stats.map(function (d) { return d.name + ' ' + statLabel(s, d); }),
      scene: (s.scene || []).slice(0, 4).map(function (n) { var v = s.npcs[n] || {}; return n + (v.rel ? '（' + v.rel + ' ' + ((v.st && v.st.favor) | 0) + '）' : ''); }),
      quests: s.quests.filter(function (q) { return !q.done; }).slice(0, 3).map(function (q) { return q.name; })
    };
  }

  /* 12-17 以前：AI 把物品分類、狀態等級寫成物件時，存檔裡留下「[objec」。原名救不回來，換回預設值 */
  function fixObj(s) {
    var p = s.pack, D = WG.DEFAULT_PACK, bad = function (x) { return /^\[obje/.test(String(x)); };
    if (!p) return;
    if ((p.itemCats || []).some(bad)) {
      var keep = p.itemCats.filter(function (x) { return !bad(x); });
      D.itemCats.forEach(function (c) { if (keep.indexOf(c) < 0 && keep.length < 6) keep.push(c); });
      if (keep.indexOf('雜物') < 0) keep.push('雜物');
      p.itemCats = keep;
      (s.items || []).forEach(function (it) { if (keep.indexOf(it.cat) < 0) it.cat = '雜物'; });
    }
    if ((p.hurt || []).some(bad)) {
      var i = Math.max(0, p.hurt.indexOf(s.hurt));
      p.hurt = D.hurt.slice(); s.hurt = p.hurt[Math.min(i, p.hurt.length - 1)];
    }
    (p.stats || []).forEach(function (d) { if (d.kind === 'ladder' && (d.steps || []).some(bad)) d.steps = d.steps.map(function (x, j) { return bad(x) ? '第' + (j + 1) + '級' : x; }); });
    (s.items || []).forEach(function (it) { if (bad(it.name)) it.name = '不明物品'; });
  }
  function migrate(s) {
    if (!s.pending) s.pending = [];
    if (!s.scene) s.scene = [];
    if (!s.opt) s.opt = { art: true };
    if (s.dead === undefined) s.dead = false;
    fixObj(s);
    /* 世界包寫死在程式裡：改版後舊存檔直接用新的 */
    if (s.pack && s.pack.wg && window.WG.PACK) { s.pack = JSON.parse(JSON.stringify(WG.PACK)); s.pack.res.forEach(function (x) { if (s.res[x.key] == null) s.res[x.key] = x.init; });
      var oc = (s.res.c3 | 0) * 5 + (s.res.c1 | 0) / 10; if (oc) s.res.c2 = (s.res.c2 | 0) + Math.ceil(oc - 1e-9); delete s.res.c3; delete s.res.c1; }
    if (!s.trash) s.trash = [];
    (s.quests || []).forEach(function (q) { if (q.at == null) q.at = s.turns | 0; });
    return s;
  }

  return {
    timeLabel: timeLabel, statLabel: statLabel, statDef: statDef, hurtIdx: hurtIdx, parseTime: parseTime, advance: advance,
    create: create, applyWorld: applyWorld, commitDraft: commitDraft, resetValues: resetValues,
    apply: apply, resolvePending: resolvePending, addItem: addItem, npc: npc, log: log, renameNpc: renameNpc, safeName: function (v) { return str(v, 12); }, lockRel: lockRel, ageKind: ageKind,
    createWG: createWG, consumed: consumed, syncSt: syncSt, turn: turn, header: header, dayNo: dayNo, period: period, fmt: fmt, trashItem: trashItem, coinPay: coinPay, trashRecover: trashRecover, trashEmpty: trashEmpty, rumorCount: rumorCount, coinWealth: coinWealth,
    compact: compact, pool: pool, brief: brief, migrate: migrate, npcLine: npcLine, die: die
  };
})();
