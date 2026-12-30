/* 畫面流程：三欄、劇情串流、開局表單、物品與垃圾桶、手動修改、與載入器通訊（分支自 sim-panel） */
(function () {
  var E = WG.engine, ST = WG.store, PK = WG.pack;
  var DEMO = window.parent === window || /[?&]demo=1/.test(location.search);
  var MODE = 'all';
  var TAIL = '\n（以上是面板狀態，以此為準；時空列的天數、時段、地點從這裡接續。這回合只要有買賣、收支、得失物品、時間經過、換地點、風聲變化、人物進出、任務進展或完成，就要在正文之後、按鈕之前寫進 wg 區塊；達成設定所列的大事要照規定回報。加減和找零都由面板算：pay 只寫價格，不寫遞出的硬幣，也不寫找零；正文不要自己報餘額。';   /* 結尾的「）」由 WG.lenTail 補上 */
  var S = null, conv = '', userCnt = 0, busy = false, hist = [], itemTab = '', turn = 0, recent = {}, curRun = ''; var curRv = 0;
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function num(v, d) { v = Number(v); return isFinite(v) ? v : (d || 0); }

  /* ---------- 通訊 ---------- */
  function post(m) { if (m.t === 'brief' && m.data) m.hz = JSON.parse(WG.t2s(JSON.stringify(m.data))); if (DEMO) return demoHandle(m); try { parent.postMessage(Object.assign({ lt: 1 }, m), '*'); } catch (e) {} }
  window.addEventListener('message', function (e) {
    var d = e.data; if (!d || d.lt !== 1) return;
    if (d.t === 'hist') { hist = d.items || []; histTag = { cv: d.cv, ft: d.ft }; hist.forEach(function (h) { if (h.r === 'a' && h.b) h.b = WG.noLeak(h.b); }); renderStream(); setBusy(!!d.busy); if (!d.busy) { stPlace(); clearTimeout(fmtT); fmtT = setTimeout(fmtCheck, 2500); } }
    else if (d.t === 'busy') setBusy(!!d.on);
    else if (d.t === 'loc') WG.zh.site(d.v);
    else if (typeof d.t === 'string' && d.t.indexOf('model:') === 0 && window.LTModelUI) { LTModelUI.handle(d); cfModelTxt(); }
    else if (d.t === 'conv') { curRv = d.rv | 0; curFt = d.ft || ''; onConv(d.id || '', d.u | 0, d.run || '', d.bak || '', d.role || '', d.cloud || ''); }
    else if (d.t === 'events') onEvents(d);
    else if (d.t === 'tl') { if (S && d.conv === rawConv) RW.timeline(d); }
    else if (d.t === 'consumed') onConsumed(d.lore || []);
    else if (d.t === 'fillres') { if (d.s && d.s.indexOf('已送出') < 0) toast(d.s); }
  });

  /* 頂欄與開局表單的「AI 模型」按鈕（共用模組 js/lt-model-ui.js，宿主端 loader/lt-model.js，正本在 xiuxian-panel） */
  if (window.LTModelUI) LTModelUI.init({ post: post, mount: document.querySelector('.t-tools'), before: document.querySelector('.t-tools [data-a="menu"]'), toast: function (t) { toast(t); }, busy: function () { return busy; }, recommend: [
    /* 字數與特色來自 2026-12-27 實測（5 個模型 × 短中長 × 5 回合），見「篇幅與模型實測」 */
    { family: 'DeepSeek V4 Flash', line: '凌波', note: '推薦：短中長都照設定寫，會停下來等你決定，無限卡可用' },
    { family: 'Gemini Helium', line: '極光', note: '寫得俐落，無限卡可用。建議短或中；選長可能替你買東西、擺攤，偶爾混簡體字（面板會轉）' },
    { family: 'GLM-5.3 Flash', note: '字數最準，配角很活。回覆有時要等比較久' },
    { family: 'Muse Ember 1.1', note: '描寫最細，不替你決定；字數偏多，選短約 780 字、選中就有約 1450 字，點數較高' },
    { family: 'Claude Sonnet 4.5', line: '凌波', note: '對話自然，無限卡可用。建議短；選中、長可能替你講話、付錢、買東西' },
    { family: 'DeepSeek V4 Pro', line: '凌波', note: '平價推薦（篇幅未測）' },
    { family: 'Gemini 3.8 Flash', line: '曙光', note: '點數較低的大模型（篇幅未測）' }
  ] });
  function cfModelTxt() { var b = document.getElementById('cfModel'); if (b && window.LTModelUI) b.textContent = '🤖 ' + (LTModelUI.current() || '選擇模型'); }

  /* 回溯／重說／改寫（共用模組 LTRewind，正本在 xiuxian-panel）：最近 10 回合的快照，平台刪掉或換掉訊息時把數值退回去 */
  var RW = window.LTRewind;
  RW.init({ get: function () { return S; }, set: function (s) {
      S = E.migrate(s); save(); render(); arm(); post({ t: 'brief', data: E.brief(S), conv: conv });
      closeModal(); checkEnd();
    }, store: ST, key: function () { return 'rw:' + (conv || 'none'); },
    keep: ['ver', 'rid', 'own', 'imp', 'conv', 'created', 'runSig', 'runV', 'uSeen', 'opt', 'seq', 'role', 'mode'], toast: function (m) { toast(m); }, max: 10 });

  /* ---------- 存檔 ---------- */
  /* 存檔不能跨卡讀取（2026-12-11 作者定案）：存檔碼、沿用最近的角色、LunaTalk 頁面備份都要是同一張卡的。
     有 role 就比 role；沒有 role 的舊存檔比 mode；連 mode 都沒有的更舊存檔，帶成人數值的不能進全年齡卡。回傳空字串＝可以用 */
  function otherCard(s) {
    if (!s) return '';
    if (s.role && curRole && s.role !== curRole) return 'role';
    if (s.mode && s.mode !== MODE) return 'mode';
    if (!s.mode && MODE === 'all' && s.adult) return 'mode';
    return '';
  }
  var OTHER_MSG = '這是另一張卡的存檔，不能匯入';
  function key() { return 'conv:' + (conv || 'none'); }
  function save() {
    if (!S) return;
    if (curRole && !S.role) S.role = curRole;
    if (!S.mode) S.mode = MODE;
    if (curRv && S.runSig === curRun) S.runV = curRv;
    S.savedAt = Date.now();   /* 最後存檔時間：雲端衝突時比較新舊用 */
    ST.set(key(), S); ST.set('last.' + MODE, { conv: conv, mode: MODE, role: curRole || S.role || '', name: S.player.name, world: S.pack.name, at: Date.now() });
    arm();
    post({ t: 'brief', data: E.brief(S), conv: conv });
    bak();
    if (WG.img) WG.img.sync(S);
    cloudSoon();
  }
  /* 備份到 LunaTalk 頁面（載入器那邊的 localStorage）：瀏覽器封鎖第三方儲存時，重新整理後還能讀回。圖片不備份，讀回後重畫 */
  var bakT = 0;
  function bak() {
    clearTimeout(bakT);
    bakT = setTimeout(function () { if (!S || !conv) return; try { post({ t: 'bak', conv: conv, code: ST.exportCode(S) }); } catch (e) {} }, 800);
  }
  var noStoreWarned = false;
  ST.probe().then(function (ok) {
    if (ok || noStoreWarned) return; noStoreWarned = true;
    setTimeout(function () { toast('瀏覽器封鎖了面板儲存，存檔改備份在 LunaTalk 頁面；重要進度請另外匯出存檔碼'); }, 1500);
  });
  /* 剪影：生圖還沒好或失敗時用 */
  function sil(sex) {
    var c = sex === '女' ? '#b07a8f' : sex === '男' ? '#6f8fb0' : '#8a8f98';
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#212930"/><circle cx="32" cy="24" r="12" fill="' + c + '"/><path d="M10 64c2-16 12-24 22-24s20 8 22 24z" fill="' + c + '"/></svg>';
    return 'data:image/svg+xml,' + encodeURIComponent(svg);
  }
  function pic(src, alt, cls) {
    return '<span class="' + cls + '">' + esc(String(alt || '？').slice(0, 1)) +
      (src ? '<img src="' + esc(src) + '" alt="" loading="lazy" onerror="this.remove()">' : '') + '</span>';
  }
  function arm() {
    if (!S || S.phase !== 'play') { post({ t: 'arm', off: true }); return; }
    var pool = E.pool(S).filter(function (p) { return !(recent[p.k] && turn - recent[p.k] < 3); });
    post({ t: 'arm', cv: rawConv, st: (S.uSeen | 0) > 0, rid: S.rid || '', obj: E.compact(S), tail: TAIL + WG.lenTail(lenSel()), pool: pool, lk: [], mx: 6 });
  }
  /* 一次性的提示（更正、未成交、王命次數）跟著這則訊息送出後就清掉 */
  function onConsumed(keys) { turn++; keys.forEach(function (k) { recent[k] = turn; }); if (S && E.consumed(S)) save(); else arm(); }

  /* run：同一個對話「重新開始」後，開場白前一則訊息的雜湊 */
  var rawConv = '', curRole = '', curFt = '', cfConv = null;
  /* ---- 存檔與對話內容核對（0.4.8）：只認對話編號會混檔，再比對開場白後的第一則玩家訊息 ----
     S.rid 登記編號；S.own 第一則玩家訊息的指紋（綁定後才有）；S.imp 匯入／沿用來的，第一次遇到就綁定 */
  function normT(t) { return WG.t2s(String(t || '')).replace(/[\s\u200b]+/g, ''); }
  function ownOf(t) { var s = normT(t), h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return s ? String(h) : ''; }
  function ridOf(t) { var m = /^【开局】登记编号([A-Z0-9]{5})/.exec(normT(t)); return m ? m[1] : ''; }
  function fits(s, ft) {
    var h = ownOf(ft), r = ridOf(ft), m;
    if (!h || s.own === h) return true;
    if (s.imp) return true;
    if (r) return s.rid === r;
    if (s.own || s.rid) return false;
    m = /^【开局】姓名[:：](.*?)(性别|年龄)[:：]/.exec(normT(ft));   /* 0.4.7 以前開的局：只能比姓名 */
    return !m || !s.player || m[1] === normT(s.player.name);
  }
  /* 載入器送來的內容是不是手上這份存檔的：換對話時畫面先換、存檔晚一兩秒才換，這段空檔不能寫入（0.4.9）。舊載入器沒有 cv，照舊 */
  function mineMsg(d) { return !!S && (d.cv === undefined || ((!d.cv || d.cv === rawConv) && (!d.ft || fits(S, d.ft)))); }
  function bindTo(s) { var r = ridOf(curFt); if (curFt) { s.own = ownOf(curFt); delete s.imp; if (s.rid !== r) s.rid = r || undefined; } else { delete s.own; delete s.rid; s.imp = 1; } }
  /* 登記編號相同的存檔（平台後來才給對編號、或複製出來的對話） */
  function findRid(r) {
    if (!r) return Promise.resolve(null);
    return ST.keys('conv:').then(function (ks) { return Promise.all(ks.map(function (k) { return ST.get(k); })); }).then(function (l) {
      return l.filter(function (s) { return s && s.player && s.pack && s.rid === r && !otherCard(s); }).sort(function (a, b) { return (b.savedAt || 0) - (a.savedAt || 0); })[0] || null;
    }).catch(function () { return null; });
  }
  function onConv(id, u, run, bakCode, role, hostCode) {
    var same = !!S && id === rawConv, mine = S;
    cloudHost(hostCode);
    if (id !== rawConv || (role || '') !== curRole) cloudSwitch();
    foreign = null; rawConv = id; conv = id; curRole = role || ''; userCnt = u; curRun = run || '';
    loadConv(u, bakCode, same, mine, false);
  }
  var loadN = 0;
  function loadConv(u, bakCode, same, mine, alt) {
    var n = ++loadN;
    ST.get(key()).then(function (s) {
      if (n !== loadN) return;
      /* 儲存空間讀不到，但面板手上就是這個對話的角色：照用，不要清掉 */
      if (!s && same && S === mine) { s = JSON.parse(JSON.stringify(S)); ST.set(key(), s); }
      /* 再不行就用 LunaTalk 頁面裡的備份 */
      if (!s && bakCode) { try { var b = ST.importCode(bakCode); if (b && b.player && b.pack && !otherCard(b)) { s = b; ST.set(key(), s); toast('已從備份讀回：' + b.player.name); } } catch (e) {} }
      /* 讀到的是另一張卡的存檔（模式或卡片不同）：對話編號被平台給錯了（手機版常見）。不載入、也不能蓋掉它，這個對話改用分開的存檔位置 */
      if (s && !alt && ((s.mode && s.mode !== MODE) || (s.role && curRole && s.role !== curRole))) {
        conv = rawConv + '@' + (curRole || MODE);
        return loadConv(u, '', false, mine, true);
      }
      /* run 的算法在載入器改過（手機版原本讀不到開場白、電腦與手機算出來不同）。兩邊算法版本不同時不能拿來比，
         否則更新後會把玩家目前的角色當成舊的收走：只把編號換成新的。真的重新開始時 u 是 0，由下面的檢查處理 */
      if (s && curRun && s.runSig !== undefined && (s.runV | 0) !== curRv) { if (curRv > (s.runV | 0)) { s.runSig = curRun; s.runV = curRv; ST.set(key(), s); } }
      else if (s && curRun && s.runSig !== undefined && s.runSig !== curRun) {
        ST.set(key() + '~old~' + (s.runSig || '0'), s);
        s = null; ST.del(key()); RW.load().then(function () { RW.clear(); });
        toast('偵測到這個對話重新開始，舊角色已備份');
      }
      /* 內容對不上：這份存檔是另一局的。不載入、也不蓋掉它，這個對話改用分開的位置 */
      if (s && u > 0 && !fits(s, curFt)) {
        if (alt === 2) s = null;
        else { conv = rawConv + '~' + ownOf(curFt); foreign = s; return loadConv(u, '', false, null, 2); }
      }
      if (!s && u > 0 && ridOf(curFt)) {
        var ck0 = conv;
        return findRid(ridOf(curFt)).then(function (f) {
          if (n !== loadN || conv !== ck0) return;
          if (f) { f = JSON.parse(JSON.stringify(f)); f.conv = conv; f.runSig = curRun; f.runV = curRv; f.uSeen = u; toast('已接回這一局的存檔：' + f.player.name); ST.set(key(), f); }
          afterLoad(f, u, same);
        });
      }
      afterLoad(s, u, same);
    });
  }
  var foreign = null;
  function afterLoad(s, u, same) {
      if (s && u > 0 && curFt) { var h0 = ownOf(curFt); if (s.own !== h0 || s.imp) { s.own = h0; delete s.imp; ST.set(key(), s); } }
      /* 平台的「刪除」是清空整段對話、對話編號不變：畫面只剩開場白，存檔卻已經玩過。
         不立刻清掉：平台重新開啟時可能先只顯示開場白、歷史還沒載完。6 秒後還是只有開場白，才問玩家（這段時間載入器不會把舊狀態附到訊息上） */
      clearTimeout(wipeT); if (u > 0 && $('modal').dataset.wipe) closeModal();
      if (s && u === 0 && (s.uSeen === undefined ? s.phase === 'play' : s.uSeen > 0)) { var wid = conv; wipeT = setTimeout(function () { if (conv === wid && userCnt === 0 && S) askWipe(); }, 6000); }
      if (s && u > (s.uSeen | 0)) { s.uSeen = u; ST.set(key(), s); }
      if (s && s.runSig === undefined) { s.runSig = curRun; ST.set(key(), s); }
      RW.load();
      /* 換到有存檔的對話：上一個對話留下的視窗（例如登記表）要關掉 */
      if (s && !same) closeModal();
      if (s) { S = E.migrate(s); WG.img.retryFailed(S); stPlace(); render(); arm(); post({ t: 'brief', data: E.brief(S), conv: conv }); WG.img.sync(S); resume(); cloudCheck(); return; }
      S = null; render(); arm();
      if (u === 0) openCreate(); else if (foreign && conv.indexOf('~') > 0) openForeign(foreign); else openNoSave();
  }
  function openForeign(o) {
    modal('<h3>這份存檔好像是另一局的</h3><p>面板找到「' + esc(o.player.name) + '」的存檔，但和這個對話的開局對不上。先不載入，免得兩局混在一起；那份存檔沒有動。</p>' +
      '<div class="nav"><button class="btn" id="foKeep">就是這一局，照用</button><button class="btn" id="foMore">匯入／雲端</button><button class="btn pri" id="foNew">重新登記</button></div>');
    $('foKeep').onclick = function () { var s = JSON.parse(JSON.stringify(o)); conv = rawConv; foreign = null; bindTo(s); s.uSeen = userCnt; s.runSig = curRun; s.runV = curRv; ST.set(key(), s).then(function () { closeModal(); loadConv(userCnt, '', false, null, false); }); };
    $('foMore').onclick = openNoSave; $('foNew').onclick = openCreate;
  }
  function resume() { if (S) checkEnd(); }
  var wipeT = 0;
  function askWipe() {
    var nm = S.player.name;
    modal('<h3>這個對話好像清空重來了</h3><p>畫面上只剩開場白，但面板裡還有「' + esc(nm) + '」的存檔。</p><p class="small">剛刪除對話、想重新開始，選「重新登記」，舊角色會另外備份。只是畫面還沒載完，選「繼續用原本的角色」。</p><div class="nav"><button class="btn" id="wpKeep">繼續用原本的角色</button><button class="btn pri" id="wpNew">重新登記</button></div>', true);
    $('modal').dataset.wipe = '1';
    $('wpKeep').onclick = function () { S.uSeen = 0; delete S.own; delete S.rid; S.imp = 1; save(); arm(); closeModal(); };
    $('wpNew').onclick = function () {
      keepOld(S); ST.del(key()); clearTimeout(bakT); post({ t: 'bak', conv: conv, code: '' }); post({ t: 'brief', data: null, conv: conv });
      S = null; cf = null; RW.clear(); render(); arm(); closeModal(); toast('舊角色已備份：' + nm); openCreate();
    };
  }

  function parseBlock(text) { return WG.parseBlock(text); }
  function onEvents(d) {
    /* AI 還在打字時不讀：半截的區塊會被修復成「完整」的，打完又再套用一次 */
    if (!S || busy || !mineMsg(d)) { post({ t: 'ingested', id: d.id, status: 'later' }); return; }
    var j = parseBlock(d.text);
    if (!j) { post({ t: 'ingested', id: d.id, status: 'ok' }); toast('⚠ 這回合的帳目格式壞了，沒有記到；可以重說一次，或按「✏ 修改」補上'); return; }
    /* 已經套用過的回覆不重套（換裝置、雲端載入、重新整理後載入器沒記到時） */
    if ((S.evd || []).indexOf(d.id) >= 0 || (d.alt && (S.evd || []).indexOf(d.alt) >= 0)) { post({ t: 'ingested', id: d.id, status: 'ok' }); return; }
    /* 更早回合的回覆換了指紋又被送來（換模板、重畫），後面的回合都已套用過：只記下、不重套 */
    var rr = RW.beforeEvents({ id: d.id, pu: d.pu, bf: d.bf, uf: d.uf, lt: d.lt });
    if (rr === 'stale') { S.evd = (S.evd || []).concat(d.id).slice(-40); save(); post({ t: 'ingested', id: d.id, status: 'ok' }); return; }
    var had = {}, hadN = Object.keys(S.npcs); S.items.forEach(function (i) { had[i.name] = 1; });
    var r = E.turn(S, j.events);   /* 套用事件、回合數 +1、時空列校正 */
    S.items.forEach(function (i) { if (!had[i.name]) i.nw = S.turns | 0; }); Object.keys(S.npcs).forEach(function (n) { if (hadN.indexOf(n) < 0) S.npcs[n].nw = S.turns | 0; });
    S.evd = (S.evd || []).concat(d.id).slice(-40);
    save(); render();
    if (Object.keys(S.npcs).length !== hadN.length) renderStream();   /* 新人物的頭像補進劇情 */
    post({ t: 'ingested', id: d.id, status: 'ok', msg: r.msg });
    if (rr === 'far') toast('⚠ 前一版回覆的點數、錢和物品沒有退回，請按「✏ 修改」檢查'); else if (r.msg) toast(r.msg);
    clearTimeout(fmtT); fmtT = setTimeout(fmtCheck, 2500);   /* 事件比正文晚到時再檢查一次 */
    checkEnd();
  }

  /* ---------- 送出 ---------- */
  function sendText(t) {
    t = String(t || '').trim(); if (!t || busy) return;
    if (!S) { openCreate(); return; }
    if (S.dead) { checkEnd(); return; }
    if (WG.zh.on || WG.isHans(t)) { zhNames(); t = WG.toHant(t); }   /* 世界書關鍵字和物品名都是繁體 */
    post({ t: 'fill', text: t, send: true, keep: true });
    $('input').value = '';
  }
  $('sendBtn').onclick = function () { sendText($('input').value); };
  $('input').addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); sendText(this.value); }
  });
  function zhNames() { if (S) WG.zhNames([].concat((S.items || []).map(function (x) { return x.name; }), (S.trash || []).map(function (x) { return x.name; }), Object.keys(S.npcs || {}), (S.npcs && S.npcs.map ? S.npcs.map(function (x) { return x.name; }) : []), S.scene || [], [S.place || '', (S.player || {}).name || '']).filter(Boolean)); }
  function draft(t, back) {
    if (WG.zh.on) t = WG.t2s(t);
    var i = $('input'); $('app').dataset.m = 'mid'; [].forEach.call($('mtabs').children, function (x) { x.classList.toggle('on', x.dataset.m === 'mid'); });
    i.value = t; i.focus(); i.setSelectionRange(t.length - (back || 0), t.length - (back || 0));
  }
  document.querySelector('.quick').addEventListener('click', function (e) {
    var b = e.target.closest('[data-q]'); if (!b) return;
    if (!S) { openCreate(); return; }
    var q = b.dataset.q, who = S.scene[0];
    if (q === 'shop') draft('我打開香格里拉，搜尋「」。', 2);
    else if (q === 'sell') { itemTab = ''; $('app').dataset.m = 'right'; [].forEach.call($('mtabs').children, function (x) { x.classList.toggle('on', x.dataset.m === 'right'); }); toast(S.items.length ? '點一下物品，選「放進收購窗口」' : '物品箱是空的，先找點能賣的東西'); }
    else if (q === 'talk') draft(who ? '我向' + who + '搭話：「」' : '我找附近的人搭話：「」', 1);
    else if (q === 'look') draft('我停下來，仔細觀察四周。');
    else if (q === 'rest') draft('我找個安全的地方休息一陣子。');
  });

  function setBusy(v) {
    var was = busy; busy = v; $('busy').hidden = !v; $('sendBtn').disabled = v;
    if (v && !setBusy.t0) setBusy.t0 = Date.now();
    if (!v) setBusy.t0 = 0;
    if (was !== v) renderStream();
  }
  setInterval(function () {
    if (!busy || !setBusy.t0) return;
    var s = Math.floor((Date.now() - setBusy.t0) / 1000);
    $('busyT').textContent = (s < 20 ? 'AI 回覆中… ' : s < 60 ? '回應較慢，仍在等待… ' : '等很久了，可能卡住（可重新整理確認）… ') + s + ' 秒';
  }, 1000);

  /* 天數、時段、地點、天氣以正文的時空列為準（AI 常漏送 time、go 事件） */
  function stPlace() {
    if (!S || S.phase !== 'play' || S.dead || !mineMsg(histTag)) return;
    if (!hist.some(function (h) { return h.r === 'u'; })) return;   /* 只有開場白：它的時空列是「？？？」，不是目前地點 */
    var last = null;
    for (var i = hist.length - 1; i >= 0; i--) if (hist[i].r === 'a') { last = hist[i]; break; }
    var st = last && (last.b || []).filter(function (b) { return b.k === 'st'; }).pop();   /* 一則回覆跨了兩幕：以最後一條為準 */
    if (!st || !E.header(S, WG.fixZh(st.t))) return;
    save(); render(); post({ t: 'brief', data: E.brief(S), conv: conv }); arm();
  }

  /* 最新一則回覆少了什麼就在下一則訊息提醒 AI；同一則只提醒一次 */
  var fmtT = 0, histTag = {};
  function fmtCheck() {
    if (!S || !mineMsg(histTag) || S.phase !== 'play' || S.dead || busy || !hist.length || !hist.some(function (h) { return h.r === 'u'; })) return;
    var last = hist[hist.length - 1]; if (!last || last.r !== 'a' || !last.tg) return;
    var bl = last.b || [], tg = last.tg, miss = [], txt = bl.filter(function (b) { return b.k === 'p' || b.k === 'd'; }).map(function (b) { return b.t; }).join('');
    var sig = txt.length + ':' + ((bl[0] && bl[0].t) || '').slice(0, 30) + txt.slice(0, 20); if (S.fmtSig === sig) return;
    if (!txt) miss.push('正文是空的（故事只寫在思考裡，或沒有寫）'); else if (!tg.p) miss.push('正文與對白沒有包在標籤裡');
    if (!tg.b) miss.push('沒有輸出 hc-btn 行動按鈕');
    if (!tg.s) miss.push('沒有 hc-st 時空列');
    /* 沒附 wg 區塊、正文卻像有收支或得失：請它補送（真的沒有就不必） */
    var ev = !tg.e && /成交|入帳|扣款|下單|付(了|給|出)|收下|找零|\d\s*pt|[銅銀金]幣|放進物品箱|收進物品箱/.test(txt);
    /* 付了大幣、正文寫到找錢，帳上卻沒有找零 */
    var lu = hist.filter(function (h) { return h.r === 'u'; }).pop(), chg = S.chg && /找零|找錢|找你|找回|找給|找了|零錢/.test(txt + ((lu && lu.t) || ''));
    /* 撿到、賣掉、買下卻沒登記：每套用一回合事件只查一次（事件還沒到就等下一次） */
    var ms = [];
    if (tg.e && S.evs && S.missN !== (S.turns | 0)) { S.missN = S.turns | 0; ms = WG.miss(S.evs, txt, lu && lu.t, S.items.map(function (i) { return i.name; })); }
    if (!miss.length && !ev && !chg && !ms.length) return;
    S.fmtSig = sig; var a = [];
    ms.forEach(function (m) {
      a.push(m.k === 'get' ? '上回合寫到「' + m.msg + '」，但沒有登記入手；玩家真的拿到了，這回合的 wg 區塊先補 item（名稱、數量）'
        : m.k === 'sold' ? '上回合賣貨有收錢（' + m.msg + '），但沒有扣掉賣出的物品；這回合的 wg 區塊先補 use（名稱照物品箱、賣出的數量），不要再寫一次 earn'
        : '上回合付錢買了東西（' + m.msg + '），但沒有登記入手；東西還在手上的話，這回合的 wg 區塊先補 item，不要再寫一次 pay');
    });
    if (ms.length) a.push('其實沒有這回事、已經登記過、或當場用掉了，就不必補');
    if (miss.length) a.push('上回合的回覆沒有照輸出格式寫：' + miss.join('、') + '。這回合起恢復：正文一定要寫出來；時空列寫成 <p class="hc-st">…</p>，旁白寫成 <p class="hc-p">…</p>，對白寫成 <p class="hc-d">【名字】「台詞」</p>，最後輸出 3 顆 <hc-btn send="…">…</hc-btn>');
    if (ev) a.push('上回合的回覆沒有附 wg 區塊，面板什麼都沒記到；上回合如果真的有買賣、收支或得失物品，這回合的 wg 區塊先補送那些事件，再寫這回合的；沒有就不必補');
    if (chg) a.push('上回合帳上記了支出 ' + S.chg + '，沒有記找零；若實際價格比較低，這回合的 wg 區塊先補一筆 earn（why 寫「找零」）把差額還給玩家；價格剛好就不必補');
    addFix(a.join('；')); save();
    if (chg) toast('AI 可能漏記找零（付了 ' + S.chg + '），下一則會請它補；也可以按「✏ 修改」');
    if (ms.length) toast({ get: '撿到的東西好像沒登記', sold: '賣掉的貨好像沒扣', bought: '買到的東西好像沒登記' }[ms[0].k] + '，下一則會請 AI 補；也可以按「✏ 修改」');
    if (ev) toast('這回合 AI 沒有附帳目，下一則訊息會請它補記');
  }

  /* ---------- 劇情串流 ---------- */
  function npcOf(name) {
    if (!S || !name) return null;
    if (S.npcs[name]) return S.npcs[name];
    var k, first, hit = null;
    for (k in S.npcs) {
      first = k.split(/[·・．.\s]/)[0];
      if (first === name || (name.length >= 2 && k.indexOf(name) >= 0) || (first.length >= 2 && name.indexOf(first) >= 0)) {
        if (hit) return null; hit = S.npcs[k];
      }
    }
    return hit;
  }
  function npcSrc(name) { var n = npcOf(name); return n ? (WG.img.npc(nameOf(name), n) || sil(n.sex)) : ''; }
  function nameOf(name) { var n = npcOf(name), k; if (S.npcs[name] === n) return name; for (k in S.npcs) if (S.npcs[k] === n) return k; return name; }
  function face(name) { return pic(npcSrc(name), name, 'fa'); }
  var CJK = '[㐀-鿿　-〿＀-￯]';
  var FW = { ',': '，', '?': '？', '!': '！', ':': '：', ';': '；' };
  function fw(s) {
    return WG.fixZh(s).replace(new RegExp('(' + CJK + ')\\s*([,?!:;])|([,?!:;])\\s*(?=' + CJK + ')', 'g'), function (m, a, p1, p2) { return a ? a + FW[p1] : FW[p2]; });
  }
  /* 場景圖：地點換了（或時段換成黃昏、夜晚）才放一張，同一個地方連續幾回合不重複 */
  var scPrev = '';
  $('stream').addEventListener('error', function (e) { if (e.target.closest && e.target.closest('.sc')) e.target.closest('.sc').remove(); }, true);   /* 圖載不到就收掉 */
  function scImg(line) {
    if (S && S.opt && S.opt.noSc) return '';
    var c = WG.scene.of(line), k = c ? c.c + c.tone : ''; if (!c || k === scPrev) return ''; scPrev = k;
    return '<div class="sc' + (c.tone ? ' t' + c.tone : '') + '"><img src="' + c.url + '" alt="" loading="lazy"></div>';
  }
  function renderBlocks(bl) {
    var h = '', btns = '';
    bl = bl.map(function (b) { var c = {}; for (var k in b) c[k] = (k === 't' || k === 'h') ? fw(b[k]) : b[k]; return c; });
    bl.forEach(function (b) {
      if (b.k === 'st') h += scImg(b.t) + '<div class="st">' + esc(b.t) + '</div>';
      else if (b.k === 'd') {
        var m = /^【([^】]{1,12})】\s*([\s\S]*)$/.exec(b.t);
        if (m) h += '<p class="d">' + face(m[1]) + '<span><span class="nm">' + esc(m[1]) + '</span>' + esc(m[2]) + '</span></p>';
        else h += '<p>' + esc(b.t) + '</p>';
      }
      else if (b.k === 'btn') btns += '<button data-send="' + esc(b.s) + '">' + esc(b.t) + '</button>';
      else if (b.k === 'col') h += '<details><summary>' + esc(b.h || '展開') + '</summary><div style="white-space:pre-wrap">' + esc(b.t) + '</div></details>';
      else if (b.k === 'hr') h += '<hr>';
      else h += '<p>' + esc(b.t).replace(/\n/g, '<br>') + '</p>';
    });
    if (btns) h += '<div class="btns">' + btns + '</div>';
    return h;
  }
  function renderStream() {
    var box = $('stream'), atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 80; scPrev = '';
    box.innerHTML = hist.map(function (it, i) {
      if (it.r === 'u') {
        var t = it.t;
        if (/^【開局】/.test(t)) t = '【開局】（登記表已送出）';
        return '<div class="msg u"><div class="ub">' + esc(t) + '</div></div>';
      }
      var last = i === hist.length - 1;
      var bl = last ? it.b : (it.b || []).filter(function (b) { return b.k !== 'btn'; });
      if (!bl || !bl.length) return '';
      return '<div class="msg a">' + renderBlocks(bl) + '</div>';
    }).join('') || '<p class="small" style="text-align:center;margin-top:40px">劇情會顯示在這裡。</p>';
    /* 開局訊息沒送成功（輸入框被擋、AI 沒回）：給重送的按鈕 */
    if (S && !busy && !(S.turns | 0) && !hist.some(function (x) { return x.r === 'u'; })) box.innerHTML += '<div class="btns"><button data-open="1">▶ 送出開局</button></div>';
    if (atBottom || renderStream.first !== false) { box.scrollTop = box.scrollHeight; renderStream.first = false; }
  }
  $('stream').addEventListener('click', function (e) {
    if (e.target.closest('[data-open]')) { sendOpen(); return; }
    var b = e.target.closest('[data-send]'); if (!b) return;
    if (btnSend()) sendText(b.dataset.send); else draft(b.dataset.send);
  });

  /* ---------- 三欄 ---------- */
  function bar(v, d) { var p = d.max > d.min ? Math.round((v - d.min) / (d.max - d.min) * 100) : 0; return '<div class="bar"><i style="width:' + Math.max(0, Math.min(100, p)) + '%"></i></div>'; }
  function yenOf() { return '約 ' + E.fmt(E.coinWealth(S) * 100) + ' 日圓'; }
  function render() {
    if (!S) {
      ['tTime', 'tPlace', 'tHurt'].forEach(function (id) { $(id).textContent = '—'; });
      ['tRes', 'meFame', 'mePurse', 'mePt', 'meKv', 'meSkills', 'scene', 'npcs', 'items', 'quests', 'itemTabs', 'itemFoot'].forEach(function (id) { $(id).innerHTML = ''; });
      ['meSub', 'meLook', 'sceneCount', 'npcCount'].forEach(function (id) { $(id).textContent = ''; });
      $('tHint').textContent = '尚未登記'; $('meName').textContent = '—';
      $('meAvatar').innerHTML = '<span class="av-in">？</span>'; $('pendBox').hidden = true; $('skillBox').hidden = true;
      return;
    }
    var p = S.player, pk = S.pack, hi = E.hurtIdx(S), fm = S.stats.fame | 0;
    $('tTime').textContent = E.timeLabel(S);
    $('tPlace').textContent = '📍 ' + (S.place || '未定');
    $('tRes').innerHTML = '<span class="t-cell t-pt" data-tip="香格里拉餘額，1 pt＝1 日圓">🛒 ' + E.fmt(S.res.pt) + ' pt</span><span class="t-cell" data-tip="' + esc(purseText()) + '">👛 ' + yenOf() + '</span>';
    $('tHurt').textContent = '❤ ' + (hi > 0 || S.dead ? S.hurt : '健康');
    $('tHurt').classList.toggle('warn', hi > 0 || !!S.dead);
    $('tHint').textContent = S.weather || '';
    $('meAvatar').outerHTML = '<div class="avatar" id="meAvatar" data-a="pic" data-tip="點一下換頭像">' + pic(WG.img.player(p), p.name, 'av-in') + '</div>';
    $('meName').textContent = p.name;
    $('meSub').textContent = [p.age ? p.age + '歲' : '', p.who].filter(Boolean).join('・');
    $('mePt').innerHTML = '<div class="ptbox"><small>香格里拉餘額</small><b>' + E.fmt(S.res.pt) + '<small> pt</small></b></div>';
    $('mePurse').innerHTML = WG.COINS.map(function (c) { var n = S.res[c.key] | 0; return '<div class="coin' + (n ? '' : ' no') + '" data-tip="1 枚約 ' + E.fmt(c.v * 100) + ' 日圓"><i class="ci ' + c.key + '"></i><span>' + c.name + '</span><b>' + E.fmt(n) + '</b></div>'; }).join('') + '<p class="small r">' + yenOf() + '</p>';
    $('meFame').innerHTML = '<div class="stat"><span>' + esc(WG.FAME[fm]) + '</span><b class="' + (fm >= 3 ? 'red' : '') + '">' + fm + '<small> / 5</small></b></div><div class="steps fame' + (fm >= 3 ? ' hot' : '') + '">' + [1, 2, 3, 4, 5].map(function (i) { return '<i' + (i <= fm ? ' class="on"' : '') + ' title="' + i + '：' + WG.FAME[i] + '"></i>'; }).join('') + '</div>';
    $('meKv').innerHTML = '<dt>身體</dt><dd' + (hi > 0 ? ' class="red"' : '') + '>' + esc(hi > 0 || S.dead ? S.hurt : '健康') + '</dd>';
    $('skillBox').hidden = !p.skills.length;
    $('meSkills').innerHTML = p.skills.map(function (k) { return '<li data-tip="' + esc(k.desc) + '">' + esc(k.name) + '</li>'; }).join('');
    $('meLook').textContent = p.look || '（未描述）';

    $('pendBox').hidden = !S.pending.length;
    $('pending').innerHTML = S.pending.map(function (q, i) {
      var e = q.e;
      if (q.kind === 'use') return '<li>AI 寫了用掉<b>「' + esc(e.name) + '」' + (e.n > 1 ? '×' + e.n : '') + '</b>，這通常用完還在，先幫你留著。<div class="pb"><button data-pend="' + i + '" data-ok="0">還在</button><button data-pend="' + i + '" data-ok="1">已經沒了</button></div></li>';
      if (q.kind === 'sell') return '<li>賣掉了<b>「' + esc(e.name) + '」' + (e.n > 1 ? '×' + e.n : '') + '</b>，' + E.fmt(e.price) + ' pt 已入帳。<br><small>這件東西之前沒有入手紀錄。如果你沒有要賣，可以取消。</small><div class="pb"><button data-pend="' + i + '" data-ok="1">沒問題</button><button data-pend="' + i + '" data-ok="0">取消，東西還我</button></div></li>';
      return '<li><b>' + esc(e.name) + '</b> <small>' + (q.kind === 'skill' ? esc(pk.skillName) : esc(e.cat || '')) + '</small><br><small>' + esc(e.desc || '') + '</small>' +
        '<div class="pb"><button data-pend="' + i + '" data-ok="1">收下</button><button data-pend="' + i + '" data-ok="0">不收</button></div></li>';
    }).join('');

    var here = S.scene.filter(function (n) { return S.npcs[n]; });
    $('sceneCount').textContent = here.length ? '（' + here.length + '/4）' : '';
    $('scene').innerHTML = here.length ? here.map(npcCard).join('') : '<p class="small">獨自一人。</p>';
    var others = Object.keys(S.npcs).filter(function (n) { return here.indexOf(n) < 0; })
      .sort(function (a, b) { return (S.npcs[b].upd || 0) - (S.npcs[a].upd || 0); });
    $('npcCount').textContent = others.length ? '（' + others.length + '）' : '';
    $('npcs').innerHTML = others.length ? others.map(npcCard).join('') : '<p class="small">還沒有其他認識的人。</p>';

    var trash = S.trash || [], TR = '🗑', tabs = ['全部'].concat(pk.itemCats, [TR]);
    if (tabs.indexOf(itemTab) < 0) itemTab = '全部';
    $('itemTabs').innerHTML = tabs.map(function (c) {
      var n = c === TR ? trash.length : S.items.filter(function (i) { return c === '全部' || i.cat === c; }).length;
      if (!n && c !== '全部' && c !== TR && c !== itemTab) return '';
      return '<button data-tab="' + esc(c) + '"' + (c === itemTab ? ' class="on"' : '') + (c === TR ? ' title="垃圾桶"' : '') + '>' + esc(c) + (n ? ' ' + n : '') + '</button>';
    }).join('');
    var isT = itemTab === TR, src = isT ? trash : S.items, h = '';
    src.forEach(function (i, x) { if (isT || itemTab === '全部' || i.cat === itemTab) h += '<button class="cell" data-it="' + (isT ? 't' : 'i') + x + '" data-tip="' + esc(i.name + (i.desc ? '：' + i.desc : '') + (i.from ? '（' + i.from + '）' : '')) + '"><span class="ii" style="' + esc(WG.img.item(i)) + '"></span><b>' + esc(i.name) + '</b>' + (i.nw && !isT && i.nw === (S.turns | 0) ? '<em class="nw">新</em>' : '') + (i.n > 1 ? '<i>×' + E.fmt(i.n) + '</i>' : '') + '</button>'; });
    $('items').innerHTML = h || '<div class="none">' + (isT ? '垃圾桶是空的' : '空') + '</div>';
    $('itemFoot').innerHTML = isT && trash.length ? '<p class="small">清空前都撿得回來。<button class="btn sm" id="trClr">清空垃圾桶</button></p>' : '';

    var qs = S.quests.filter(function (q) { return !q.done; });
    $('quests').innerHTML = qs.length ? qs.map(function (q) {
      return '<li data-quest="' + esc(q.name) + '" data-tip="' + esc((q.note ? q.note + '　' : '') + '（點一下可以標為完成或放棄）') + '">' + esc(q.name) + ' <small>' + esc(q.stage || '') + (q.ask > 1 ? '　很久沒進展' : '') + '</small></li>';
    }).join('') : '<li class="empty">目前沒有</li>';
  }
  function purseText() { return WG.COINS.map(function (c) { return c.name + ' ' + (S.res[c.key] | 0); }).join('、'); }
  /* 點物品：儲值、拿出來用、丟掉；垃圾桶：撿回 */
  $('items').addEventListener('click', function (e) {
    var b = e.target.closest('[data-it]'); if (!b || !S) return; $('tip').hidden = true;
    var tr = b.dataset.it[0] === 't', x = +b.dataset.it.slice(1), it = (tr ? S.trash : S.items)[x]; if (!it) return;
    var info = '<span class="it-pic" style="' + esc(WG.img.item(it)) + '"></span><h3>' + esc(it.name) + (it.n > 1 ? ' <small>×' + E.fmt(it.n) + '</small>' : '') + '</h3><p>' + esc(it.desc || '沒有說明。') + '</p><p class="small">' + esc([it.cat, it.from ? '來源：' + it.from : ''].filter(Boolean).join('｜')) + '</p>';
    if (tr) {
      modal(info + '<div class="nav"><button class="btn" data-a="close">關閉</button><button class="btn pri" id="itBack">撿回物品箱</button></div>');
      $('itBack').onclick = function () { E.trashRecover(S, x); save(); render(); closeModal(); toast('撿回' + it.name); };
      return;
    }
    modal(info + (it.n > 1 ? '<div class="fld"><label>數量</label><input id="itN" type="number" min="1" max="' + it.n + '" value="1"></div>' : '') +
      '<div class="nav itnav"><button class="btn pri" id="itSell">💰 放進收購窗口</button><button class="btn" id="itUse">拿出來用</button><button class="btn" id="itDrop">🗑 丟掉</button></div><p class="small">收購價由系統鑑定，你確認後才成交。</p>');
    var q = function () { return $('itN') ? Math.max(1, Math.min(it.n, Math.round(num($('itN').value, 1)))) : 1; };
    var nm = function () { var n = q(); return '「' + it.name + '」' + (n > 1 ? n + '個' : ''); };
    $('itSell').onclick = function () { var t = '我把' + nm() + '放進收購窗口，先看看系統開價多少。'; closeModal(); draft(t); };
    $('itUse').onclick = function () { var t = '我從物品箱拿出' + nm() + '，'; closeModal(); draft(t); };
    $('itDrop').onclick = function () { E.trashItem(S, { name: it.name, n: q() }, []); save(); render(); closeModal(); toast('丟進垃圾桶，清空前撿得回來'); };
  });
  $('itemFoot').addEventListener('click', function (e) {
    if (e.target.id !== 'trClr' || !S) return;
    if (!confirm('清空垃圾桶？裡面的東西會永遠消失。')) return;
    E.trashEmpty(S); E.log(S, '清空垃圾桶。'); save(); render();
  });
  var REL_C = ['#8a8f98', '#9fb3c8', '#6fbf9f', '#5aa6d9', '#e08ab0', '#d8b46a', '#d9645a'];
  function relColor(rel) { var i = S.pack.rels.indexOf(rel); return REL_C[Math.max(0, i) % REL_C.length]; }
  function npcCard(n) {
    var v = S.npcs[n], c = relColor(v.rel), fv = (v.st && v.st.favor) | 0;
    var stats = PK.allNpcStats(S.pack).map(function (d) { return '<span class="ns' + '' + '">' + esc(d.name) + ' ' + ((v.st && v.st[d.key]) | 0) + '</span>'; }).join('');
    var src = WG.img.npc(n, v);
    return '<details class="npc" style="border-left-color:' + c + '"><summary>' + face(n) +
      '<span class="nm"><b>' + esc(n) + (v.nw && v.nw === (S.turns | 0) ? ' <em class="nw">新</em>' : '') + '</b><small>' + esc([v.who, /\d$/.test(v.age) ? v.age + '歲' : ''].filter(Boolean).join('・')) + '</small></span>' +
      '<span class="fv" style="color:' + c + '">' + esc(v.rel || '陌生') + ' ' + fv + '</span></summary>' +
      '<div class="bd">' + (src ? '<img class="npc-pic" src="' + esc(src) + '" data-zoom="' + esc(src) + '" alt="">' : '') +
      '<div class="nss">' + stats + '</div>' + (v.aka && v.aka.length ? '<small>曾用名：' + esc(v.aka.join('、')) + '</small><br>' : '') +
      esc(v.desc || '') + (v.where ? '<br>📍 ' + esc(v.where) : '') + (v.gone ? '<br>✝ ' + esc(v.gone) : '') +
      '<div class="npc-acts"><button data-ren="' + esc(n) + '">改名／合併</button>' + (v.gone ? '<button data-alive="' + esc(n) + '">其實還活著</button>' : '<button data-dead="' + esc(n) + '">標記已故</button>') + '</div></div></details>';
  }
  /* 玩家在面板做的更正，跟下一則訊息一起告訴 AI */
  function addFix(t) { S.fix = (S.fix ? S.fix + '；' : '') + t; }
  /* 補登人物：AI 沒送 npc 事件時，玩家輸入名字，面板先建檔，下回合請 AI 補齊 */
  $('npcAdd').onclick = function () {
    if (!S) return;
    modal('<h3>＋補登人物</h3><p class="small">劇情裡已經出場、人物欄卻沒有的人。面板先建檔，下回合請 AI 補上身分、年紀與外貌。</p><div class="fld"><label>名字（照劇情裡的寫法）</label><input id="naName" maxlength="12" placeholder="例如：瑟琳妲"></div><div class="nav"><button class="btn" data-a="close">取消</button><button class="btn pri" id="naGo">補登</button></div>');
    $('naName').focus();
    $('naGo').onclick = function () {
      var n = E.safeName(($('naName').value || '').replace(/[\s【】「」]/g, '')); if (!n) return toast('請輸入名字');
      if (n === S.player.name) return toast('不能用主角的名字');
      if (npcOf(n)) return toast(n + ' 已經在人物欄');
      var v = E.npc(S, n); if (!v) return; v.nw = S.turns | 0; v.where = S.place || '';
      addFix('玩家補登人物：「' + n + '」已在劇情中出場，但面板沒有資料；這回合請在 wg 區塊送一筆 npc 事件補齊（name、who、age、sex、where、desc），之後有變化照常回報');
      save(); render(); closeModal(); toast('已補登 ' + n + '，下回合 AI 會補上資料');
    };
  };
  /* 任務手動結案：AI 漏送完成事件時玩家自己收掉 */
  $('quests').addEventListener('click', function (e) {
    var li = e.target.closest('[data-quest]'); if (!li || !S) return;
    var q = S.quests.filter(function (x) { return x.name === li.dataset.quest && !x.done; })[0]; if (!q) return;
    modal('<h3>📜 ' + esc(q.name) + '</h3>' + (q.note ? '<p>' + esc(q.note) + '</p>' : '') + '<p class="small">劇情裡已經結束、面板卻沒收掉時，可以在這裡手動結案。下回合會告訴 AI。</p><div class="nav"><button class="btn" data-a="close">取消</button><button class="btn" id="qGiveUp">放棄</button><button class="btn pri" id="qDone">完成</button></div>');
    var end = function (how) { q.done = true; addFix('玩家把任務「' + q.name + '」標為' + how + '，不必再送這個任務的事件'); E.log(S, how + '任務：' + q.name + '（手動）'); save(); render(); closeModal(); toast(how + '：' + q.name); };
    $('qDone').onclick = function () { end('完成'); }; $('qGiveUp').onclick = function () { end('放棄'); };
  });
  /* 換頭像 */
  function openPic() {
    if (!S) return; var cur = WG.img.playerCode(S.player);
    modal('<h3>換頭像</h3><div class="pics" id="pics">' + picBtns(cur, S.player.gender) + '</div>');
    $('pics').onclick = function (e) { var b = e.target.closest('[data-pic]'); if (!b) return; S.player.pic = b.dataset.pic; save(); render(); closeModal(); };
  }
  function picBtns(cur, g) { return WG.img.players(g).map(function (c) { return '<button type="button" data-pic="' + c + '"' + (c === cur ? ' class="on"' : '') + '><img src="' + WG.img.av(c) + '" alt=""></button>'; }).join(''); }
  /* 改名／合併：劇情裡取了名字、或 AI 用新名字另建了一筆時用；下回合告訴 AI */
  function openRename(n) {
    if (!S || !S.npcs[n]) return;
    var others = Object.keys(S.npcs).filter(function (x) { return x !== n; });
    modal('<h3>改名／合併：' + esc(n) + '</h3><p class="small">劇情裡這個人有了新名字時用。新名字如果已經在人物欄（AI 另外建了一筆），兩筆會合併成一筆：好感取比較高的，關係、外貌、描述以新名字那筆為準，缺的用舊的補。</p>' +
      '<div class="fld"><label>新名字</label><input id="rnTo" maxlength="12" list="rnList" placeholder="例如：青篁"><datalist id="rnList">' + others.map(function (x) { return '<option value="' + esc(x) + '">'; }).join('') + '</datalist></div>' +
      '<p class="small" id="rnHint"></p><div class="nav"><button class="btn" data-a="close">取消</button><button class="btn pri" id="rnGo">確定</button></div>');
    var clean = function () { return E.safeName(($('rnTo').value || '').replace(/[\s【】「」]/g, '')); };
    $('rnTo').oninput = function () { var t = clean(); $('rnHint').textContent = t && t !== n && S.npcs[t] ? '「' + t + '」已經在人物欄，會把兩筆合併。' : ''; };
    $('rnTo').focus();
    $('rnGo').onclick = function () {
      var to = clean();
      if (!to || to === n) { toast('請輸入新名字'); return; }
      if (to === S.player.name) { toast('不能用主角的名字'); return; }
      var how = E.renameNpc(S, n, to); if (!how) return;
      S.fix = (S.fix ? S.fix + '；' : '') + '玩家更正：「' + n + '」現在叫「' + to + '」' + (how === 'merge' ? '，兩者是同一人' : '') + '，之後一律用「' + to + '」稱呼並送事件';
      save(); render(); closeModal(); toast(how === 'merge' ? '已把「' + n + '」併入 ' + to : n + ' 改名為 ' + to);
    };
  }
  ['scene', 'npcs'].forEach(function (id) {
    $(id).addEventListener('click', function (e) { var b = e.target.closest('[data-ren],[data-dead],[data-alive]'); if (!b || !S) return;
      if (b.dataset.ren) return openRename(b.dataset.ren);
      var n = b.dataset.dead || b.dataset.alive, v = S.npcs[n]; if (!v) return;
      if (b.dataset.alive) { delete v.gone; addFix('玩家更正：「' + n + '」其實還活著'); E.log(S, n + '其實還活著（手動）'); save(); render(); return toast(n + ' 已改回在世'); }
      modal('<h3>✝ ' + esc(n) + '</h3><div class="fld"><label>怎麼死的（下回合會告訴 AI）</label><input id="ngWhy" maxlength="20" value="已身亡"></div><div class="nav"><button class="btn" data-a="close">取消</button><button class="btn pri" id="ngGo">標記已故</button></div>');
      $('ngGo').onclick = function () {
        v.gone = ($('ngWhy').value || '').trim().slice(0, 20) || '已身亡'; S.scene = S.scene.filter(function (x) { return x !== n; });
        addFix('玩家更正：「' + n + '」已經死亡（' + v.gone + '），之後不要再讓他出場或行動'); E.log(S, n + '已故：' + v.gone + '（手動）'); save(); render(); closeModal(); toast(n + ' 已標記為已故');
      };
    });
  });
  $('itemTabs').addEventListener('click', function (e) {
    var b = e.target.closest('[data-tab]'); if (b) { itemTab = b.dataset.tab; render(); }
  });

  /* ---------- 提示、浮層 ---------- */
  var tip = $('tip');
  document.addEventListener('mouseover', function (e) {
    var t = e.target.closest('[data-tip]');
    if (!t || !t.dataset.tip) { tip.hidden = true; return; }
    tip.textContent = t.dataset.tip; tip.hidden = false;
    var r = t.getBoundingClientRect(), x = Math.min(r.left, innerWidth - 300), y = r.bottom + 6;
    if (y + 120 > innerHeight) y = r.top - tip.offsetHeight - 6;
    tip.style.left = Math.max(6, x) + 'px'; tip.style.top = Math.max(6, y) + 'px';
  });
  function modal(html, lock) { $('mBody').innerHTML = html; $('modal').hidden = false; if (lock) $('modal').dataset.lock = '1'; else delete $('modal').dataset.lock; }
  function closeModal() { $('modal').hidden = true; delete $('modal').dataset.lock; delete $('modal').dataset.wipe; }
  var toastT = 0;
  function toast(s) { var t = $('toast'); t.textContent = s; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; }, 3200); }

  document.addEventListener('click', function (e) {
    var z = e.target.closest('[data-zoom]');
    if (z && z.dataset.zoom) { modal('<img src="' + esc(z.dataset.zoom) + '" alt="" style="width:100%;border-radius:8px">'); return; }
    var a = e.target.closest('[data-a]'); if (!a) return;
    var act = a.dataset.a;
    if (act === 'close') {
      /* 鎖住的視窗也要關得掉：登記表＝回聊天（填到一半的內容留著）；從登記表進去的雲端清單＝回上一頁；「對話清空了」＝繼續用原本的角色 */
      if (!$('modal').dataset.lock) closeModal();
      else if ($('cfName')) { keepForm(); post({ t: 'min' }); }
      else if ($('cpBack')) $('cpBack').click();
      else if ($('wpKeep')) $('wpKeep').click();
      else post({ t: 'min' });
    }
    else if (act === 'min') post({ t: 'min' });
    else if (act === 'menu') openMenu();
    else if (act === 'cloud') { if (cs.st === 'conflict') openConflict(); else openMenu(); }
    else if (act === 'edit') openEdit();
    else if (act === 'pic') openPic();
    else if (act === 'world') openWorldInfo();
    else if (act === 'lore') modal('<h3>見聞</h3>' + (S && S.lore.length ? '<ul>' + S.lore.map(function (l) { return '<li><b>' + esc(l.name) + '</b>：' + esc(l.text) + '</li>'; }).join('') + '</ul>' : '<p>尚無。</p>'));
    else if (act === 'log') modal('<h3>紀事</h3>' + (S ? '<ul>' + S.log.slice().reverse().map(function (l) { return '<li><small>' + esc(l.t) + '</small> ' + esc(l.s) + '</li>'; }).join('') + '</ul>' : '<p>尚無。</p>'));
  });
  $('modal').addEventListener('click', function (e) { if (e.target === this && !this.dataset.lock) closeModal(); });
  $('mtabs').addEventListener('click', function (e) {
    var b = e.target.closest('[data-m]'); if (!b) return;
    $('app').dataset.m = b.dataset.m;
    [].forEach.call(this.children, function (x) { x.classList.toggle('on', x === b); });
  });

  function openWorldInfo() {
    modal('<h3>說明</h3><h4>香格里拉</h4><p>日本的網購站，1 pt＝1 日圓。餘額只能靠「儲值」：把實物賣給系統換點數。<b>硬幣一律拒收</b>，要先用硬幣買當地的實物，再賣給系統。餘額不夠就買不成，不能賒帳。</p>' +
      '<h4>AI 模型與篇幅</h4><p>劇情由 AI 寫，換模型、換篇幅（☰）效果差很多。以下是 2026-12-27 實測，每種只測 5 回合，僅供參考：</p><p>・<b>可能替你行動</b>：極光、Claude Sonnet 4.5 選「長」時，會自己付錢、進貨、替你講話。不想要就選短或中，或重說一次。<br>・<b>可能記錯帳</b>：AI 偶爾漏記撿到的東西或寫錯硬幣種類，用「✏ 修改」調回來。<br>・<b>字數會有出入</b>：Muse Ember 1.1 選「中」也會寫到約 1450 字。<br>・<b>點數</b>依平台規則計算，開始前先看模型選單上的標示。</p><h4>硬幣</h4><table>' + WG.COINS.map(function (c) { return '<tr><th>' + c.name + '</th><td>約 ' + E.fmt(c.v * 100) + ' 日圓</td></tr>'; }).join('') + '</table>' +
      '<h4>風聲</h4><table>' + WG.FAME.map(function (x, i) { return '<tr><th>' + i + '</th><td>' + x + '</td></tr>'; }).join('') + '</table><p class="small">公開使用明顯的現代物品、大量賣稀罕貨會上升；低調一陣子、找到靠山、搬家會下降。</p>' +
      '<h4>記帳</h4><p>點數、硬幣、物品都由面板計算。AI 漏記或記錯時，按右上角「✏ 修改」。</p>');
  }

  /* ---------- 選單：匯出、匯入、重建 ---------- */
  /* 存檔碼：壓縮格式；玩家立繪預設附上（縮成 192 寬小圖），玩家取消勾選就不帶，匯入後依同一個種子重畫 */
  function expCode(cb, withPic, src) {
    var S0 = src || S, c = S0.player && S0.player.img, d = c && c.data;
    var done = function (pd) { var o = JSON.parse(JSON.stringify(S0)); o.mode = o.mode || MODE; if (!o.role && curRole) o.role = curRole; if (pd && o.player.img) o.player.img.pd = pd; ST.exportCodeZ(o).then(cb); };
    if (!d || !withPic) return done('');
    var im = new Image();
    im.onload = function () {
      try { var w = 192, h = Math.round(w * im.height / im.width), cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(im, 0, 0, w, h); done(cv.toDataURL('image/jpeg', 0.75)); }
      catch (e) { done(''); }
    };
    im.onerror = function () { done(''); };
    im.src = d;
  }
  function copyBox(ta) {
    var v = ta.value; if (!v) return toast('還沒有存檔碼');
    var ok = function () { toast('已複製存檔碼'); };
    var old = function () {
      try { ta.removeAttribute('readonly'); ta.focus(); ta.select(); ta.setSelectionRange(0, v.length); if (document.execCommand('copy')) ok(); else toast('無法自動複製，請長按文字框手動複製'); }
      catch (e) { toast('無法自動複製，請長按文字框手動複製'); }
    };
    try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(v).then(ok, old); return; } } catch (e) {}
    old();
  }
  function impFix(s) { var c = s.player && s.player.img; if (c && c.pd) { c.data = c.pd; delete c.pd; c.st = 'ok'; } if (!s.mode) s.mode = MODE; if (curRole) s.role = curRole; if (WG.img) WG.img.retryFailed(s); return s; }
  /* 篇幅：跟著存檔走（換裝置也一樣），新角色用上次選的 */
  var lenMem = '';
  function lenSel() { var v = S && S.len || lenMem; if (!v) try { v = localStorage.getItem('wg-len'); } catch (e) {} return WG.lenOf(v); }
  function lenSet(v) { lenMem = v = WG.lenOf(v); try { localStorage.setItem('wg-len', v); } catch (e) {} if (S) { S.len = v; save(); } arm(); }
  function zhHtml() { return '<span class="lenseg notr">' + [['auto', WG.zh.on ? '跟着网站' : '跟著網站'], ['hant', '繁體'], ['hans', '简体']].map(function (x) { return '<button type="button" class="btn sm' + (WG.zh.pref() === x[0] ? ' on' : '') + '" data-zh="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</span>'; }
  function zhBind(el) { if (el) el.onclick = function (e) { var b = e.target.closest('[data-zh]'); if (!b) return; WG.zh.set(b.dataset.zh); el.innerHTML = zhHtml(); }; }
  function lenHtml() { var c = lenSel(); return '<span class="lenseg">' + Object.keys(WG.LEN).map(function (k) { return '<button type="button" class="btn sm' + (k === c ? ' on' : '') + '" data-len="' + k + '" aria-pressed="' + (k === c) + '">' + k + '<small> ' + (/約 \d+/.exec(WG.LEN[k]) || [''])[0] + ' 字</small></button>'; }).join('') + '</span>'; }
  /* 實測風險：選「長」又用容易替玩家行動的模型時提醒 */
  function lenRisk() { var m = window.LTModelUI && LTModelUI.current() || ''; return lenSel() === '長' && /helium|極光|sonnet\s*4\.5/i.test(m) ? '提醒：目前的模型選「長」時，實測會替你講話、付錢或買東西。想自己決定每一步，建議改「中」或換 V4 Flash。' : ''; }
  function lenBind(el, quiet) { if (el) el.onclick = function (e) { var b = e.target.closest('[data-len]'); if (!b) return; lenSet(b.dataset.len); el.innerHTML = lenHtml(); var rk = lenRisk(); if (rk) toast(rk); else if (!quiet) toast('下一回合起，正文篇幅：' + b.dataset.len); }; }
  function btnSend() { try { return localStorage.getItem('wg-btnsend') !== '0'; } catch (e) { return true; } }
  /* 找回先前的角色：重新開始、刪除、清空時都會備份；同一張卡的才列，這個對話的排前面 */
  function openOld() {
    var none = '<h3>找回先前的角色</h3><p>沒有找到備份的角色。</p><p class="small">瀏覽器會清資料的話，請改用存檔碼或雲端存檔保存。</p><div class="nav"><button class="btn" data-a="close">關閉</button></div>';
    ST.keys('conv:').then(function (ks) {
      return Promise.all(ks.filter(function (k) { return k.indexOf('~old~') > 0; }).map(function (k) { return ST.get(k).then(function (s) { return s && s.player && s.pack && !otherCard(s) ? { k: k, s: s } : null; }); }));
    }).then(function (list) {
      list = list.filter(Boolean).map(function (o) { var x = +o.k.split('~old~')[1]; return { k: o.k, s: o.s, t: x > 1e12 ? x : (o.s.savedAt || o.s.created || 0), mine: o.k.indexOf(key() + '~old~') === 0 }; })
        .sort(function (a, b) { return (b.mine - a.mine) || (b.t - a.t); }).slice(0, 20);
      if (!list.length) return modal(none);
      modal('<h3>找回先前的角色</h3><p class="small">選一個換回來；目前的角色會先備份。</p>' + list.map(function (o, i) {
        return '<p><button class="btn" data-old="' + i + '">' + esc(o.s.player.name) + '・' + esc(E.timeLabel(o.s)) + '・' + E.fmt((o.s.res && o.s.res.pt) | 0) + ' pt</button><br><small>' + (o.mine ? '這個對話' : '其他對話') + (o.t ? '・備份於 ' + esc(when(o.t)) : '') + '</small></p>';
      }).join('') + '<div class="nav"><button class="btn" data-a="close">關閉</button></div>');
      [].forEach.call($('mBody').querySelectorAll('[data-old]'), function (b) { b.onclick = function () {
        var o = list[+b.dataset.old]; keepOld(S); if (o.mine) ST.del(o.k);
        applySave(JSON.parse(JSON.stringify(o.s)), '已換回：');
      }; });
    }).catch(function () { toast('讀取備份失敗'); });
  }
  function keepOld(s) { if (s && s.player) ST.set(key() + '~old~' + Date.now(), s); }
  function openMenu() {
    modal('<h3>存檔與設定</h3>' +
      '<p><button class="btn" id="mExp">匯出存檔碼</button> <button class="btn" id="mCopy">複製</button> <button class="btn" id="mImp">匯入存檔碼</button></p>' +
      '<p><button class="btn sm" id="mDl">下載成檔案</button> <button class="btn sm" id="mUp">從檔案匯入</button><input type="file" id="mFile" accept=".txt,text/plain" hidden></p>' +
      '<textarea id="mCode" rows="5" style="width:100%;background:var(--bg);color:var(--ink);border:1px solid var(--line);border-radius:6px" placeholder="存檔碼"></textarea>' +
      '<p class="small">存檔跟著這個對話。換新對話時可以用匯入接續。存檔碼只能匯入同一張卡。</p>' +
      '<div id="mCloud" class="cloud"></div>' +
      '<p><label class="ck"><input type="checkbox" id="mBtn"' + (btnSend() ? ' checked' : '') + '> 劇情選項按了直接送出（不勾：先填進輸入框，可以改了再送）</label></p>' +
      '<div class="lenrow"><b>正文篇幅</b> <span id="mLen">' + lenHtml() + '</span><p class="small">這是目標字數，實際長短依 AI 模型而定。選「長」時，有些模型（極光、Claude Sonnet 4.5）可能替你講話、付錢或買東西。</p></div>' +
      '<div class="lenrow"><b>文字</b> <span id="mZh">' + zhHtml() + '</span><p class="small">只換畫面上的字，存檔不變。用簡體輸入也可以，送出時會自動換成繁體。</p></div>' +
      '<div class="lenrow"><label class="ck"><input type="checkbox" id="mSc"' + (S && S.opt && S.opt.noSc ? '' : ' checked') + '> 劇情裡顯示場景圖</label></div>' +
      '<p><button class="btn" id="mOld">找回先前的角色</button></p>' +
      '<p><button class="btn" id="mReset" style="border-color:var(--red);color:var(--red)">刪除這個對話的角色，重新登記</button></p>');
    $('mExp').onclick = function () { if (!S) return toast('沒有角色'); expCode(function (code) { $('mCode').value = code; $('mCode').select(); toast('存檔碼已產生（' + code.length + ' 字），按「複製」帶走'); }, false); };
    $('mCopy').onclick = function () { copyBox($('mCode')); };
    var doImp = function (text) {
      ST.importCodeZ(text).then(function (s) {
        if (!s || !s.player || !s.pack) throw 0; applySave(s, '已匯入：');
      }).catch(function () { toast('存檔碼無法讀取（請確認整段都有貼上）'); });
    };
    $('mImp').onclick = function () { doImp($('mCode').value); };
    /* 手機複製長文字不方便：存檔碼也能存成 .txt 檔，再從檔案匯入 */
    $('mDl').onclick = function () {
      if (!S) return toast('沒有角色');
      expCode(function (code) {
        $('mCode').value = code;
        try { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([code], { type: 'text/plain' })); a.download = '異世界網購存檔_' + (S.player.name || '角色') + '_' + new Date().toISOString().slice(0, 10) + '.txt'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000); toast('已下載存檔檔'); }
        catch (e) { toast('無法下載，請改用「複製」'); }
      }, false);
    };
    $('mUp').onclick = function () { $('mFile').click(); };
    $('mFile').onchange = function () { var f = this.files && this.files[0]; if (!f) return; var r = new FileReader(); r.onload = function () { $('mCode').value = String(r.result || '').trim(); doImp(r.result); }; r.readAsText(f); this.value = ''; };
    $('mOld').onclick = openOld; lenBind($('mLen')); zhBind($('mZh'));
    $('mSc').onchange = function () { if (!S) return; S.opt = S.opt || {}; if (this.checked) delete S.opt.noSc; else S.opt.noSc = 1; save(); renderStream(); };
    $('mBtn').onchange = function () { try { localStorage.setItem('wg-btnsend', this.checked ? '1' : '0'); } catch (e) {} toast(this.checked ? '選項按了直接送出' : '選項會先填進輸入框'); };
    $('mReset').onclick = function () {
      if (!confirm('確定刪除這個對話的角色？（會先備份，之後可以從「找回先前的角色」換回來）')) return;
      keepOld(S);
      ST.del(key()); clearTimeout(bakT); post({ t: 'bak', conv: conv, code: '' }); S = null; RW.clear(); render(); arm(); post({ t: 'brief', data: null, conv: conv }); closeModal(); openCreate();
    };
    renderCloud();
  }
  /* 把讀到的存檔（存檔碼、沿用、雲端）套用到這個對話。另一張卡的一律拒絕 */
  function applySave(s, msg) {
    if (otherCard(s)) { toast(OTHER_MSG); return false; }
    var other = s.conv !== conv; s = impFix(E.migrate(s)); s.conv = conv; if (other) post({ t: 'skipold' });   /* 別段對話的角色：畫面上舊回覆的帳不是他的，不套用 */
    bindTo(s); s.runSig = curRun; s.uSeen = userCnt; S = s; RW.clear(); save(); render(); closeModal(); toast(msg + s.player.name); resume();
    return true;
  }

  /* ---------- 雲端存檔（P1：手動上傳／下載／清單）---------- */
  /* 同步碼一組通用所有卡；雲端紀錄依卡片 roleId 分開，伺服器只給同一張卡的（不能跨卡讀檔）。
     這個對話在雲端的鍵＝conv:<平台對話編號>（不用 @ 分流後的本機鍵，換裝置時才對得上） */
  var CL = window.LTCloud ? LTCloud.create({ game: 'wg', store: ST, role: function () { return curRole; } }) : null;
  function ck() { return 'conv:' + (conv.indexOf('~') > 0 ? conv : rawConv); }
  function cloudLabel(s) { return ((s.pack && s.pack.name) || '') + '・' + s.player.name + '・' + E.timeLabel(s); }
  function when(t) { try { return new Date(t).toLocaleString('zh-TW', { hour12: false }); } catch (e) { return ''; } }
  function copyText(v, okMsg) {
    var ok = function () { toast(okMsg); };
    var old = function () {
      try { var ta = document.createElement('textarea'); ta.value = v; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); var r = document.execCommand('copy'); ta.remove(); if (r) ok(); else toast('無法自動複製，請手動抄下'); }
      catch (e) { toast('無法自動複製，請手動抄下'); }
    };
    try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(v).then(ok, old); return; } } catch (e) {}
    old();
  }
  function renderCloud() {
    var box = $('mCloud'); if (!box) return;
    if (!CL) { box.innerHTML = ''; return; }
    CL.load().then(function (c) {
      if (!$('mCloud')) return;
      if (!c) {
        box.innerHTML = '<h4>雲端存檔 <small>（測試中）</small></h4>' +
          '<p class="small">開啟後會得到一組同步碼。換電腦或手機時，輸入同一組同步碼，就能讀回這張卡的進度。</p>' +
          '<p><button class="btn" id="cOn">開啟雲端存檔</button></p>' +
          '<p><input id="cIn" maxlength="24" placeholder="已經有同步碼？貼在這裡" style="width:14em"> <button class="btn sm" id="cSet">使用這組同步碼</button></p>';
        $('cOn').onclick = function () {
          var nc = LTCloud.genCode();
          setCloud(nc).then(function () { renderCloud(); toast('已開啟。請把同步碼複製或抄下來，換裝置時要用'); cloudCheck(); });
        };
        $('cSet').onclick = function () {
          var nc = LTCloud.norm($('cIn').value);
          if (!nc) return toast('同步碼格式不對（16 個英數字）');
          setCloud(nc).then(function () {
            renderCloud();
            CL.list().then(function (r) { toast(r.ok ? '已設定同步碼，這張卡在雲端有 ' + (r.body.items || []).length + ' 份存檔' : LTCloud.msg(r.err)); if (r.ok) cloudList(); cloudCheck(); });
          });
        };
        return;
      }
      box.innerHTML = '<h4>雲端存檔 <small>（測試中）</small></h4>' +
        '<p>同步碼：<b id="cCode" style="letter-spacing:1px">' + esc(LTCloud.fmt(c)) + '</b> <button class="btn sm" id="cCopy">複製</button><br><span class="small">同步碼像鑰匙，不要給別人。只能讀到這張卡的雲端存檔。</span></p>' +
        '<p><label class="ck"><input type="checkbox" id="cAuto"' + (cloudAutoOn ? ' checked' : '') + '> 自動上傳（存檔後約 10 秒、離開頁面時）</label><span class="small" id="cSt">' + esc(cloudStText()) + '</span></p>' +
        '<p><button class="btn" id="cUp">上傳這個對話</button> <button class="btn" id="cDown">從雲端載入這個對話</button> <button class="btn sm" id="cList">雲端清單</button></p>' +
        '<div id="cListBox"></div>' +
        '<p><button class="btn sm" id="cOff">在這台裝置移除同步碼</button></p>';
      $('cCopy').onclick = function () { copyText(LTCloud.fmt(c), '已複製同步碼'); };
      $('cAuto').onchange = function () { cloudAutoOn = this.checked; ST.set('cloud.auto', cloudAutoOn ? 1 : 0); updCloud(); if (cloudAutoOn) cloudSoon(true); else { clearTimeout(cs.t); cs.t = 0; if (cs.st === 'wait') cloudMark(''); } };
      $('cUp').onclick = function () { cloudUp(); };
      $('cDown').onclick = function () { cloudLoad(ck()); };
      $('cList').onclick = cloudList;
      $('cOff').onclick = function () {
        if (!confirm('只會移除這台裝置記住的同步碼，雲端上的存檔還在。之後要用，再輸入同一組同步碼就好。確定移除？')) return;
        setCloud('').then(function () { renderCloud(); toast('已移除這台裝置的同步碼'); });
      };
    });
  }
  var cloudBusy = false;
  function cloudUp() {
    if (!S) return toast('這個對話還沒有角色');
    if (!rawConv) return toast('讀不到對話編號，不能上傳');
    if (otherCard(S)) return toast(OTHER_MSG);
    if (cloudBusy) return; cloudBusy = true;
    var k = ck(), label = cloudLabel(S), sa = S.savedAt;
    var put = function (code, base) {
      return CL.put(k, { mode: MODE, base: base, label: label, uSeen: userCnt, data: code }).then(function (r) {
        if (r.ok) { CL.setVer(k, r.body.ver); syncAt(k, curRole, sa); cs.sig = code; cs.sigKey = k; cs.remote = null; clearTimeout(cs.t); cs.t = 0; cloudMark('ok'); toast('已上傳到雲端：' + label); return; }
        if (r.err === 'conflict') {
          var rm = r.body && r.body.remote;
          if (!rm) return put(code, 0);   /* 雲端那份已被刪掉：當新存檔 */
          if (confirm('雲端已經有這個對話比較新的進度：\n' + (rm.label || '') + '（' + when(rm.updated) + '）\n\n要用這台裝置的進度覆蓋它嗎？')) return put(code, rm.ver);
          toast('沒有上傳。可以先「從雲端載入這個對話」');
          return;
        }
        toast(LTCloud.msg(r.err));
      });
    };
    CL.ver(k).then(function (base) {
      expCode(function (code) { put(code, base).then(function () { cloudBusy = false; }, function () { cloudBusy = false; }); }, true);
    }, function () { cloudBusy = false; });
  }
  function cloudLoad(k, noAsk) {
    if (cloudBusy) return; cloudBusy = true;
    var done = function () { cloudBusy = false; };
    CL.get(k).then(function (r) {
      if (!r.ok) { toast(r.err === 'not_found' ? (k === ck() ? '雲端沒有這個對話的存檔' : '雲端沒有這份存檔') : LTCloud.msg(r.err)); return done(); }
      var b = r.body;
      if (b.mode && b.mode !== MODE) { toast(OTHER_MSG); return done(); }
      ST.importCodeZ(b.data).then(function (s) {
        if (!s || !s.player || !s.pack) throw 0;
        if (otherCard(s)) { toast(OTHER_MSG); return done(); }
        if (S && !noAsk && !confirm('要用雲端的進度取代目前面板裡的角色嗎？\n雲端：' + (b.label || s.player.name) + '（' + when(b.updated) + '）')) return done();
        clearTimeout(cs.t); cs.t = 0;
        if (k === ck()) CL.setVer(k, b.ver);
        if (applySave(s, '已從雲端載入：') && k === ck()) { clearTimeout(cs.t); cs.t = 0; cs.pre = null; syncAt(k, curRole, S.savedAt); cs.remote = null; cloudMark('ok'); }   /* 剛載入的就是雲端那份，不用再傳回去 */
        done();
      }).catch(function () { toast('雲端存檔無法讀取'); done(); });
    });
  }
  /* 雲端清單：box 預設是選單裡的 cListBox；pick＝挑一份接到這個對話（登記畫面、沒有角色時用，不顯示刪除） */
  function cloudList(boxId, pick) {
    boxId = typeof boxId === 'string' ? boxId : 'cListBox';
    var box = $(boxId); if (!box) return;
    box.innerHTML = '<p class="small">讀取中…</p>';
    CL.list().then(function (r) {
      if (!$(boxId)) return;
      if (!r.ok) { box.innerHTML = '<p class="small">' + esc(LTCloud.msg(r.err)) + '</p>'; return; }
      var it = r.body.items || [];
      if (!it.length) { box.innerHTML = '<p class="small">這張卡在雲端還沒有存檔。</p>'; return; }
      box.innerHTML = '<table class="cloudList">' + it.map(function (x, i) {
        return '<tr><td>' + esc(x.label || x.key) + (x.key === ck() ? ' <small>（這個對話）</small>' : '') + '<br><small>' + esc(when(x.updated)) + '・' + Math.max(1, Math.round(x.size / 1024)) + ' KB</small></td>' +
          '<td style="white-space:nowrap"><button class="btn sm' + (pick ? ' pri' : '') + '" data-cl="' + i + '">載入</button>' + (pick ? '' : ' <button class="btn sm" data-cd="' + i + '">刪除</button>') + '</td></tr>';
      }).join('') + '</table><p class="small">「載入」會把那份進度接到這個對話。</p>';
      box.onclick = function (e) {
        var t = e.target, i;
        if (t.dataset.cl !== undefined) cloudLoad(it[+t.dataset.cl].key, !!pick);
        else if (t.dataset.cd !== undefined) {
          i = +t.dataset.cd;
          if (!confirm('刪除雲端存檔「' + (it[i].label || it[i].key) + '」？刪除後不能復原。')) return;
          CL.del(it[i].key).then(function (d) { if (!d.ok) return toast(LTCloud.msg(d.err)); if (it[i].key === ck()) CL.setVer(ck(), 0); toast('已刪除雲端存檔'); cloudList(boxId, pick); });
        }
      };
    });
  }
  /* ---------- 雲端存檔 P2：自動上傳、衝突、同步碼備份到 LunaTalk 頁面 ---------- */
  var cs = { st: '', t: 0, sig: '', sigKey: '', remote: null, busy: false, msg: '', pre: null }, cloudAutoOn = true;
  if (CL) ST.get('cloud.auto').then(function (v) { if (v === 0) cloudAutoOn = false; });
  /* 同步碼寫進面板儲存，並請載入器另存一份在 LunaTalk 頁面（瀏覽器封鎖面板儲存時，重新整理還找得回來） */
  function setCloud(c) { clearTimeout(cs.t); cs.t = 0; cs.pre = null; cs.sig = ''; cs.sigKey = ''; cs.remote = null; cs.st = ''; return CL.setCode(c).then(function () { post({ t: 'cloud', code: CL.code() }); updCloud(); }); }
  /* 載入器每次通報對話時帶來頁面那份：面板沒有就用它；面板有、頁面沒有或不同，就把面板的寫過去 */
  function cloudHost(h) {
    if (!CL || DEMO) return;
    CL.load().then(function (c) {
      var hc = LTCloud.norm(h);
      if (!c && hc) { CL.setCode(hc).then(updCloud); return; }
      if (c && hc !== c) post({ t: 'cloud', code: c });
      updCloud();
    });
  }
  function cloudReady() { return !!(CL && CL.code() && rawConv && curRole && !DEMO && S && S.phase === 'play' && !otherCard(S)); }
  function cloudStText() {
    if (!CL || !CL.code()) return '';
    return { '': cloudAutoOn ? '' : '（自動上傳已關閉）', wait: '有新進度，稍後上傳', up: '上傳中…', ok: '已同步', err: '上次上傳失敗：' + cs.msg + '（下次存檔會再試）', conflict: '雲端和這台的進度不一樣，自動上傳暫停（按頂欄雲朵選擇）' }[cs.st] || '';
  }
  function updCloud() {
    var b = $('tCloud'); if (!b) return;
    if (!CL || DEMO || !CL.code()) { b.hidden = true; return; }
    b.hidden = false;
    b.textContent = { wait: '☁ …', up: '☁ ↑', ok: '☁ ✓', err: '☁ ✕', conflict: '☁ ⚠' }[cs.st] || '☁';
    b.title = '雲端存檔：' + (cloudStText() || (cloudAutoOn ? '自動上傳已開啟' : '自動上傳已關閉'));
    b.classList.toggle('warn', cs.st === 'conflict' || cs.st === 'err');
    var t = $('cSt'); if (t) t.textContent = cloudStText();
  }
  function cloudMark(st, msg) { cs.st = st; cs.msg = msg || ''; updCloud(); }
  /* 存檔後排一次上傳（10 秒內的多次存檔合併成一次）。now＝馬上 */
  function cloudSoon(now) {
    if (!cloudAutoOn || !cloudReady() || cs.st === 'conflict') return;
    clearTimeout(cs.t);
    if (cs.st !== 'up') cloudMark('wait');
    cs.t = setTimeout(function () { cloudAuto(); }, now ? 50 : (window.LT_CLOUD_DELAY || 10000));   /* LT_CLOUD_DELAY：測試用 */
    if (!now) cloudPrep();
  }
  /* 這台上次和雲端同步時的存檔時間（依卡片、對話記）：重新整理後用來判斷有沒有還沒上傳的進度 */
  function atKey(k, role) { return 'cloud.at.' + (role || curRole || '') + '.' + k; }
  function syncAt(k, role, sa) { if (sa) ST.set(atKey(k, role), sa); }
  /* 先把要上傳的內容準備好（壓縮、版本號）：離開頁面時來不及做這些，只能直接送。
     keepalive 有 64KB 上限，附立繪太大就準備不附立繪的版本，之後正常上傳會再補 */
  function cloudPrep() {
    if (!cloudReady()) return;
    var snap = S, sa = S.savedAt, k = ck(), role = curRole, label = cloudLabel(S), uc = userCnt;
    var keep = function (code) {
      CL.ver(k, role).then(function (base) {
        if (S === snap && S.savedAt === sa && k === ck()) cs.pre = { k: k, role: role, label: label, uc: uc, sa: sa, code: code, base: base };
      });
    };
    cs.pre = null;
    expCode(function (code) { if (code.length < 58000) keep(code); else expCode(keep, false, snap); }, true, snap);
  }
  /* 上傳結果（自動上傳、離開頁面時送出共用） */
  function cloudDone(r, k, role, code, sa) {
    if (r.ok) { CL.setVer(k, r.body.ver, role); syncAt(k, role, sa); if (k === ck()) { cs.sig = code; cs.sigKey = k; cloudMark('ok'); } return; }
    if (k !== ck()) return;
    if (r.err === 'conflict') { cs.remote = r.body.remote; cloudMark('conflict'); return; }
    cloudMark('err', LTCloud.msg(r.err));
  }
  /* 實際上傳。抓住當下的存檔、對話與卡片，換對話途中送出也不會寫錯位置 */
  function cloudAuto(keep) {
    clearTimeout(cs.t); cs.t = 0;
    if (!cloudReady()) return;
    if (cs.busy) { cs.t = setTimeout(function () { cloudAuto(); }, 3000); return; }
    var snap = S, sa = S.savedAt, k = ck(), role = curRole, label = cloudLabel(S), uc = userCnt;
    cs.busy = true; cs.pre = null; cloudMark('up');
    var fin = function () { cs.busy = false; };
    expCode(function (code) {
      if (code === cs.sig && k === cs.sigKey) { fin(); if (k === ck()) cloudMark('ok'); return; }
      CL.ver(k, role).then(function (base) {
        var go = function (b0) { return CL.put(k, { mode: MODE, base: b0, label: label, uSeen: uc, data: code }, { role: role, keep: keep }); };
        return go(base).then(function (r) {
          if (!r.ok && r.err === 'conflict' && r.body && !r.body.remote) return go(0);   /* 雲端那份被刪了：當新存檔 */
          return r;
        });
      }).then(function (r) {
        fin();
        cloudDone(r, k, role, code, sa);
      }, function () { fin(); if (k === ck()) cloudMark('err', LTCloud.msg('net')); });
    }, true, snap);
  }
  /* 換對話：上一個對話還有沒送的進度就先送，再清狀態 */
  function cloudSwitch() {
    if (cs.t && cs.st === 'wait' && cloudReady()) cloudAuto();
    else clearTimeout(cs.t);
    cs.t = 0; cs.sig = ''; cs.sigKey = ''; cs.remote = null; cs.st = ''; cs.pre = null; updCloud();
  }
  /* 讀到本機存檔後：雲端那份的版本和這台上次同步的不同（別的裝置玩過）→ 問要用哪一份 */
  function cloudCheck() {
    if (!CL || DEMO || !rawConv || !curRole) return;
    CL.load().then(function (c) {
      if (!c || !S || S.phase !== 'play') return;
      var k = ck();
      CL.list().then(function (r) {
        if (!r.ok || k !== ck() || !S) return;
        var x = (r.body.items || []).filter(function (i) { return i.key === k; })[0];
        if (!x) { cloudMark(''); if (cloudAutoOn) cloudSoon(true); return; }
        CL.ver(k).then(function (base) {
          if (k !== ck()) return;
          if (x.ver === base) {
            /* 雲端沒被別台動過；這台若有還沒傳上去的進度（上次離開前沒送到），現在補傳 */
            ST.get(atKey(k)).then(function (a) {
              if (k !== ck() || !S) return;
              if (cloudAutoOn && S.savedAt && (a || 0) < S.savedAt) cloudSoon(true); else cloudMark('ok');
            });
            return;
          }
          cs.remote = x; cloudMark('conflict');
          if ($('modal').hidden || !$('modal').dataset.lock) openConflict();   /* 鎖住的視窗（登記表等）不打斷 */
        });
      });
    });
  }
  /* 雲端與這台不同時的選擇視窗：抓回雲端那份，和這台並排比較（存檔時間、遊戲內時間、回合數），標出較新、進度較多的一份 */
  function openConflict() {
    var rm = cs.remote; if (!rm) return openMenu();
    var k = ck();
    modal('<h3>雲端和這台的進度不一樣</h3><p class="small">讀取雲端那份來比較…</p>');
    CL.get(k).then(function (r) {
      if (k !== ck()) return;
      if (!r.ok) return conflictView(rm, null, null);
      ST.importCodeZ(r.body.data).then(function (cl) { conflictView(rm, r.body, cl && cl.player && cl.pack ? cl : null); }, function () { conflictView(rm, r.body, null); });
    });
  }
  function absMin(t) { return t ? (((t.y * 12 + t.m) * 31 + t.d) * 24 + t.hh) * 60 + t.mm : 0; }
  function conflictView(rm, body, cl) {
    if ($('modal').hidden) return;   /* 讀取途中玩家關掉了 */
    var me = S, tag = function (on, txt) { return on ? ' <span class="cfTag">' + txt + '</span>' : ''; };
    /* 較新：比最後存檔時間（雲端那份沒有就用上傳時間）；進度較多：比回合數，同回合再比遊戲內時間 */
    var tMe = me && me.savedAt || 0, tCl = (cl && cl.savedAt) || (body && body.updated) || rm.updated || 0;
    var newer = tMe && tCl ? (tMe > tCl ? 'me' : tCl > tMe ? 'cl' : '') : '';
    /* 進度：比這份存檔套用過的回合數（uSeen 是對話的訊息數，打開對話就會更新，不能拿來比） */
    var uMe = me && me.turns != null ? me.turns | 0 : -1, uCl = cl && cl.turns != null ? cl.turns | 0 : -1;
    var gMe = me ? absMin(me.time) : 0, gCl = cl ? absMin(cl.time) : 0;
    var more = uMe >= 0 && uCl >= 0 && uMe !== uCl ? (uMe > uCl ? 'me' : 'cl') : (cl && me && gMe !== gCl ? (gMe > gCl ? 'me' : 'cl') : '');
    var row = function (h, a, b) { return '<tr><th>' + h + '</th><td>' + a + '</td><td>' + b + '</td></tr>'; };
    var nm = function (x) { return x ? esc(x.player.name) + (x.pack && x.pack.name ? '<br><small>' + esc(x.pack.name) + '</small>' : '') : '—'; };
    var tbl = '<table class="cfTbl"><tr><th></th><th>☁ 雲端' + tag(newer === 'cl', '較新') + tag(more === 'cl', '進度較多') + '</th><th>💻 這台' + tag(newer === 'me', '較新') + tag(more === 'me', '進度較多') + '</th></tr>' +
      row('角色', nm(cl), nm(me)) +
      row('最後存檔', esc(when(tCl)) + (cl && cl.savedAt ? '' : (tCl ? '<br><small>（上傳時間）</small>' : '')), tMe ? esc(when(tMe)) : '不明') +
      row('遊戲內時間', cl ? esc(E.timeLabel(cl)) : esc(rm.label || '—'), me ? esc(E.timeLabel(me)) : '—') +
      row('玩過的回合', uCl >= 0 ? uCl + ' 回合' : '—', uMe >= 0 ? uMe + ' 回合' : '—') +
      row('地點', cl ? esc(cl.place || '未定') : '—', me ? esc(me.place || '未定') : '—') +
      row('狀態', cl ? esc(cl.hurt || '') : '—', me ? esc(me.hurt || '') : '—') +
      row('紀事', cl ? (cl.log || []).length + ' 條' : '—', me ? (me.log || []).length + ' 條' : '—') + '</table>';
    var hint = newer ? (newer === 'cl' ? '雲端那份比較新（別的裝置後來又玩過）。' : '這台的比較新（雲端那份是比較早上傳的）。') : '分不出哪一份比較新，請看下面的內容決定。';
    if (newer && more && newer !== more) hint += '不過<b>' + (more === 'cl' ? '雲端' : '這台') + '</b>那份玩得比較多，可能是另一份被回溯過，請確認。';
    modal('<h3>雲端和這台的進度不一樣</h3><p>這個對話在別的裝置玩過。' + hint + '</p>' + tbl +
      '<p><button class="btn' + (newer !== 'me' ? ' pri' : '') + '" id="cfCloud">用雲端的進度</button> <button class="btn' + (newer === 'me' ? ' pri' : '') + '" id="cfMine">用這台的進度（覆蓋雲端）</button></p>' +
      '<p><button class="btn sm" id="cfLater">先不要決定</button> <span class="small">不決定的話，這個對話暫停自動上傳。沒選的那份不會留下。</span></p>');
    var ver = body && body.ver || rm.ver;
    $('cfCloud').onclick = function () { closeModal(); cloudLoad(ck(), true); };
    $('cfMine').onclick = function () { var k = ck(); CL.setVer(k, ver).then(function () { cs.remote = null; cs.st = ''; closeModal(); cloudSoon(true); toast('會用這台的進度覆蓋雲端'); }); };
    $('cfLater').onclick = closeModal;
  }
  /* 離開頁面、切到背景：有排著的上傳就立刻送 */
  /* 頁面可能馬上被關掉：用事先準備好的內容直接送（keepalive），不再壓縮或讀版本號。沒準備好才退回一般流程 */
  function cloudFlush() {
    if (!(cs.t && cs.st === 'wait')) return;
    var p = cs.pre;
    if (!p || cs.busy || !S || p.sa !== S.savedAt || p.k !== ck() || !cloudReady()) { cloudAuto(true); return; }
    clearTimeout(cs.t); cs.t = 0; cs.pre = null; cs.busy = true; cloudMark('up');
    var go = function (b0) { return CL.put(p.k, { mode: MODE, base: b0, label: p.label, uSeen: p.uc, data: p.code }, { role: p.role, keep: true }); };
    go(p.base).then(function (r) {
      if (!r.ok && r.err === 'conflict' && r.body && !r.body.remote) return go(0);
      return r;
    }).then(function (r) { cs.busy = false; cloudDone(r, p.k, p.role, p.code, p.sa); },
      function () { cs.busy = false; if (p.k === ck()) cloudMark('err', LTCloud.msg('net')); });
  }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') cloudFlush(); });
  window.addEventListener('pagehide', cloudFlush);

  /* 登記畫面、「這個對話還沒有角色」用：列出這張卡所有雲端存檔，挑一份接到這個對話（換裝置開新對話時用）。back＝返回原本的畫面 */
  function openCloudPick(back) {
    modal('<h3>從雲端載入</h3><div id="cPickBox" class="cloud"></div><p><button class="btn" id="cpBack">返回</button></p>', !!$('modal').dataset.lock);
    $('cpBack').onclick = back;
    CL.load().then(function (c) {
      var box = $('cPickBox'); if (!box) return;
      if (!c) {
        box.innerHTML = '<p class="small">這台裝置還沒有同步碼。在原本的裝置打開 ☰ →「雲端存檔」複製同步碼，貼在這裡。</p>' +
          '<p><input id="cIn" maxlength="24" placeholder="同步碼" style="width:14em"> <button class="btn sm" id="cSet">使用這組同步碼</button></p>';
        $('cSet').onclick = function () {
          var nc = LTCloud.norm($('cIn').value);
          if (!nc) return toast('同步碼格式不對（16 個英數字）');
          setCloud(nc).then(function () { openCloudPick(back); });
        };
        return;
      }
      box.innerHTML = '<div id="cPickList"></div>';
      cloudList('cPickList', true);
    });
  }
  function openNoSave() {
    ST.get('last.' + MODE).then(function (last) {
      if (last && last.role && curRole && last.role !== curRole) last = null; /* 另一張卡留下的，不提供沿用 */
      modal('<h3>這個對話還沒有角色</h3><p>這是已經開始的對話，但面板裡沒有它的存檔。</p>' +
        '<p><button class="btn pri" id="nsNew">登記新角色</button> <button class="btn" id="nsImp">匯入存檔碼</button></p>' +
        '<p id="nsCloud"></p>' +
        (last ? '<p class="small">要把另一個對話的進度搬過來，才按這個：<br><button class="btn sm" id="nsLast">把「' + esc(last.name) + '」整份搬過來</button></p>' : ''));
      /* 換裝置：這台有同步碼 → 查雲端有沒有這個對話的進度；沒有同步碼 → 提供輸入 */
      if (CL && rawConv) CL.load().then(function (c) {
        var p = $('nsCloud'); if (!p) return;
        if (!c) { p.innerHTML = '<button class="btn" id="nsCode">從雲端載入（輸入同步碼）</button>'; $('nsCode').onclick = function () { openCloudPick(openNoSave); }; return; }
        CL.list().then(function (r) {
          var p2 = $('nsCloud'); if (!p2 || !r.ok) return;
          var x = (r.body.items || []).filter(function (i) { return i.key === ck(); })[0];
          if (x) { p2.innerHTML = '<button class="btn pri" id="nsCl">從雲端載入：' + esc(x.label || '這個對話') + '（' + esc(when(x.updated)) + '）</button>'; $('nsCl').onclick = function () { cloudLoad(ck()); }; }
          else if ((r.body.items || []).length) { p2.innerHTML = '<button class="btn" id="nsCl">從雲端清單挑一份（' + r.body.items.length + ' 份）</button>'; $('nsCl').onclick = function () { openCloudPick(openNoSave); }; }
        });
      });
      if (last) $('nsLast').onclick = function () {
        ST.get('conv:' + last.conv).then(function (s) { if (!s) return toast('找不到最近的存檔'); if (!confirm('會把「' + s.player.name + '」的時間、點數、物品、人物全部帶進這個對話，AI 也會照那一局接著寫。確定嗎？')) return; applySave(s, '已沿用：'); });
      };
      $('nsImp').onclick = openMenu;
      $('nsNew').onclick = openCreate;
    });
  }

  /* ---------- 開局表單 ---------- */
  var cf = null;
  function openCreate() {
    if (cfConv !== conv) { cf = null; cfConv = conv; }   /* 換了對話就用空白登記表，不帶上一局的名字 */
    cf = cf || { name: '', gender: '男', age: 38, look: '', job: WG.JOBS[0].name, custom: '' };
    modal('<div class="cc reg"><h3>📋 轉生登記</h3><p class="small">最後的記憶很普通：一個尋常的日子，一個在日本鄉下過日子的中年人。然後，什麼都沒有了。</p>' +
      (CL && !DEMO ? '<p class="small">在別的裝置玩過、想接著玩？<button class="btn sm" id="cfCloud" type="button">從雲端載入</button></p>' : '') +
      '<div class="rg"><div class="rg-a"><div class="row2"><div class="fld"><label>姓名</label><input id="cfName" maxlength="12" value="' + esc(cf.name) + '" placeholder="' + sexEg('name') + '"></div>' +
      '<div class="fld"><label>年齡 <small>（30～55）</small></label><input id="cfAge" type="number" inputmode="numeric" min="30" max="55" value="' + esc(cf.age) + '"></div></div>' +
      '<div class="fld"><label>性別 <small>（決定別人怎麼稱呼你）</small></label><span id="cfSex" class="lenseg">' + ['男', '女'].map(function (g) { return '<button type="button" class="btn sm' + (cf.gender === g ? ' on' : '') + '" data-sex="' + g + '" aria-pressed="' + (cf.gender === g) + '">' + g + '</button>'; }).join(' ') + '</span></div>' +
      '<div class="fld"><label>外貌 <small>（一句話，可空）</small></label><input id="cfLook" maxlength="60" value="' + esc(cf.look) + '" placeholder="' + sexEg('look') + '"></div>' +
      '<div class="fld"><label>頭像 <small>（之後點頭像可以換）</small></label><div class="pics" id="cfPics">' + picBtns(cf.pic || WG.img.playerCode({ age: cf.age, gender: cf.gender }), cf.gender) + '</div></div>' +
      '</div><div class="rg-b"><div class="fld"><label>轉生前的職業 <small>（決定你做什麼比較順手）</small></label><div class="jobs" id="cfJobs">' +
      WG.JOBS.map(function (j) { return '<button type="button" data-job="' + j.name + '"' + (cf.job === j.name ? ' class="on"' : '') + '><b>' + j.name + '</b><span>◎ ' + j.good + '</span><span class="bad">△ ' + j.bad + '</span></button>'; }).join('') +
      '<button type="button" data-job="自訂"' + (cf.job === '自訂' ? ' class="on"' : '') + '><b>自訂</b><span>自己寫，擅長與不擅長由 AI 依常識判斷</span></button></div>' +
      '<input id="cfCustom" maxlength="40" value="' + esc(cf.custom) + '" placeholder="例：便利商店店長，二十年夜班"' + (cf.job === '自訂' ? '' : ' hidden') + '></div></div><div class="rg-c">' +
      '<div class="row2">' + (window.LTModelUI ? '<div class="fld"><label>AI 模型 <small>（之後也能在頂欄換）</small></label><button class="btn sm" id="cfModel" type="button"></button></div>' : '') + '<div class="fld"><label>文字 <small>（之後能在 ☰ 換）</small></label><span id="cfZh">' + zhHtml() + '</span></div></div>' +
      '<div class="fld"><label>正文篇幅 <small>（之後能在 ☰ 換）</small></label><span id="cfLen">' + lenHtml() + '</span></div></div></div>' +
      '<div class="nav"><button class="btn" data-a="min">回聊天</button><button class="btn pri" id="cfGo">確認，開始異世界生活</button></div></div>', true);
    $('cfPics').onclick = function (e) { var b = e.target.closest('[data-pic]'); if (!b) return; cf.pic = b.dataset.pic; [].forEach.call(this.children, function (x) { x.classList.toggle('on', x === b); }); };
    $('cfAge').addEventListener('change', function () { if (!cf.pic) $('cfPics').innerHTML = picBtns(WG.img.playerCode({ age: this.value, gender: cf.gender }), cf.gender); });
    $('cfSex').onclick = function (e) {
      var b = e.target.closest('[data-sex]'); if (!b || b.dataset.sex === cf.gender) return; cf.gender = b.dataset.sex; cf.pic = '';
      [].forEach.call(this.querySelectorAll('button'), function (x) { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
      $('cfName').placeholder = sexEg('name'); $('cfLook').placeholder = sexEg('look');
      $('cfPics').innerHTML = picBtns(WG.img.playerCode({ age: $('cfAge').value, gender: cf.gender }), cf.gender);
    };
    $('cfJobs').onclick = function (e) {
      var b = e.target.closest('[data-job]'); if (!b) return; cf.job = b.dataset.job;
      [].forEach.call(this.children, function (x) { x.classList.toggle('on', x === b); });
      $('cfCustom').hidden = cf.job !== '自訂'; if (cf.job === '自訂') $('cfCustom').focus();
    };
    if ($('cfCloud')) $('cfCloud').onclick = function () { keepForm(); openCloudPick(openCreate); };
    lenBind($('cfLen'), true); zhBind($('cfZh'));
    if ($('cfModel')) { cfModelTxt(); $('cfModel').onclick = function () { LTModelUI.open(); }; }
    $('cfGo').onclick = function () {
      keepForm();
      if (busy) return toast('AI 還在回覆，等它回完再開始');
      if (!cf.name) { $('cfName').focus(); return toast('請填姓名'); }
      if (!(cf.age >= 30 && cf.age <= 55)) { $('cfAge').focus(); return toast('年齡要在 30～55 之間'); }
      if (cf.job === '自訂' && !cf.custom) { $('cfCustom').focus(); return toast('請描述你的前職'); }
      var ln = lenSel(); S = E.createWG({ name: cf.name, age: cf.age, look: cf.look, job: cf.job, custom: cf.custom, gender: cf.gender, who: cf.job === '自訂' ? cf.custom : cf.job }, conv, MODE); S.len = ln;
      if (cf.pic) S.player.pic = cf.pic;
      S.rid = WG.newRid(); if (curFt) S.own = ownOf(curFt);
      S.uSeen = userCnt; S.runSig = curRun; RW.clear(); post({ t: 'skipold' });
      closeModal(); save(); render(); renderStream(); sendOpen();
    };
  }
  function sexEg(k) { return cf.gender === '女' ? (k === 'name' ? '例：濱田惠子' : '例：短髮、戴眼鏡、眼角有細紋') : (k === 'name' ? '例：濱田健一' : '例：微胖、戴眼鏡、下巴有鬍渣'); }
  function keepForm() {
    if (!$('cfName')) return;
    cf.name = $('cfName').value.replace(/[\s【】「」｜|]+/g, ' ').trim(); cf.age = Math.round(num($('cfAge').value, 0));
    cf.look = $('cfLook').value.trim(); cf.custom = $('cfCustom').value.trim();
  }
  function sendOpen() {
    if (!S || busy) return;
    var om = WG.openMsg(S); RW.sent(om, RW.snap());
    post({ t: 'fill', text: om, send: true, keep: true });
  }

  /* ---------- 手動修改 ---------- */
  function openEdit() {
    if (!S || S.phase !== 'play') return toast('還沒登記角色');
    var pk = S.pack;
    var h = '<div class="cc ed"><h3>✏ 手動修改</h3><p class="small">AI 漏記或記錯時在這裡修正；改動會寫進紀事。</p>' +
      '<div class="row2"><div class="fld"><label>地點</label><input id="edPlace" maxlength="30" value="' + esc(S.place) + '"></div>' +
      '<div class="fld"><label>狀態</label><select id="edHurt">' + pk.hurt.map(function (x) { return '<option' + (x === S.hurt ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</select></div></div>' +
      '<div class="row2"><div class="fld"><label>性別</label><select id="edSex">' + ['男', '女'].map(function (g) { return '<option' + (g === (S.player.gender || '男') ? ' selected' : '') + '>' + g + '</option>'; }).join('') + '</select></div><div class="fld"><label>外貌</label><input id="edLook" maxlength="60" value="' + esc(S.player.look) + '"></div></div>' +
      '<div class="grid2"><div><h4>資源</h4>' + pk.res.map(function (r) { return '<div class="er"><span class="en2">' + esc(r.name) + '</span><input class="ev" type="number" data-res="' + r.key + '" value="' + S.res[r.key] + '"></div>'; }).join('') + '</div>' +
      '<div><h4>屬性</h4>' + pk.stats.map(function (d) {
        return '<div class="er"><span class="en2">' + esc(d.name) + '</span>' + (d.kind === 'ladder' ? '<select data-stat="' + d.key + '">' + d.steps.map(function (st, i) { return '<option value="' + i + '"' + (i === (S.stats[d.key] | 0) ? ' selected' : '') + '>' + esc(st) + '</option>'; }).join('') + '</select>' :
          '<input class="ev" type="number" data-stat="' + d.key + '" value="' + S.stats[d.key] + '" min="' + d.min + '" max="' + d.max + '">') + '</div>';
      }).join('') + '</div>' +
      (pk.factions.length ? '<div><h4>聲望</h4>' + pk.factions.map(function (f) { return '<div class="er"><span class="en2">' + esc(f.name) + '</span><input class="ev" type="number" data-rep="' + f.key + '" value="' + (S.rep[f.key] | 0) + '"></div>'; }).join('') + '</div>' : '') + '</div>' +
      '<h4>物品</h4><table class="et"><tr><th>名稱</th><th>分類</th><th>數量</th><th></th></tr>' + S.items.map(function (it, i) {
        return '<tr><td>' + esc(it.name) + '</td><td><select data-icat="' + i + '">' + pk.itemCats.map(function (c) { return '<option' + (c === it.cat ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select></td><td><input type="number" min="0" data-in="' + i + '" value="' + it.n + '"></td><td><small>0＝刪除</small></td></tr>';
      }).join('') + '<tr><td><input id="edNewItem" placeholder="新增物品" maxlength="20"></td><td><select id="edNewCat">' + pk.itemCats.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('') + '</select></td><td><input id="edNewN" type="number" min="1" value="1"></td><td></td></tr></table>' +
      '<h4>人物</h4><table class="et"><tr><th>名字</th><th>在場</th><th>關係</th>' + PK.allNpcStats(pk).map(function (d) { return '<th>' + esc(d.name) + '</th>'; }).join('') + '<th>刪除</th></tr>' +
      Object.keys(S.npcs).map(function (n) {
        var v = S.npcs[n];
        return '<tr data-npc="' + esc(n) + '"><td>' + esc(n) + '</td><td><input type="checkbox" class="nHere"' + (S.scene.indexOf(n) >= 0 ? ' checked' : '') + '></td><td><select class="nRel">' + pk.rels.map(function (r) { return '<option' + (r === v.rel ? ' selected' : '') + '>' + esc(r) + '</option>'; }).join('') + '</select></td>' +
          PK.allNpcStats(pk).map(function (d) { return '<td><input type="number" class="nSt" data-k="' + d.key + '" min="' + d.min + '" max="' + d.max + '" value="' + ((v.st && v.st[d.key]) | 0) + '"></td>'; }).join('') +
          '<td><input type="checkbox" class="nDel"></td></tr>';
      }).join('') + '</table><p class="small">在場最多 4 位，多勾的會被忽略。</p>' +
      (S.quests.length ? '<h4>任務</h4>' + S.quests.map(function (q, i) { return '<label class="ck"><input type="checkbox" data-qd="' + i + '"' + (q.done ? ' checked' : '') + '> ' + esc(q.name) + ' <small>（勾選＝已完成）</small></label>'; }).join('') : '') +
      '<div class="nav"><button class="btn" data-a="close">取消</button><button class="btn pri" id="edSave">儲存修改</button></div></div>';
    modal(h);
    $('edSave').onclick = saveEdit;
  }
  function saveEdit() {
    var pk = S.pack, ch = [], q = function (s) { return document.querySelectorAll('#mBody ' + s); };
    var pl = $('edPlace').value.trim(); if (pl !== S.place) { ch.push('地點→' + pl); S.place = pl; }
    var hu = $('edHurt').value; if (hu !== S.hurt) { ch.push('狀態→' + hu); S.hurt = hu; }
    var sx = $('edSex').value, lk = $('edLook').value.trim();
    if (sx !== (S.player.gender || '男')) { ch.push('性別→' + sx); S.player.gender = sx; delete S.player.pic; addFix('玩家的性別是' + sx + '，之後的稱呼、體態與旁人的反應都照這個寫，不解釋'); }
    if (lk !== (S.player.look || '')) { ch.push('外貌→' + (lk || '未描述')); S.player.look = lk; }
    [].forEach.call(q('[data-res]'), function (el) { var k = el.dataset.res, v = Math.max(0, Math.round(num(el.value, S.res[k]))); if (v !== S.res[k]) { ch.push(pk.res.filter(function (r) { return r.key === k; })[0].name + '→' + v); S.res[k] = v; } });
    [].forEach.call(q('[data-stat]'), function (el) {
      var d = E.statDef(S, el.dataset.stat), v = num(el.value, S.stats[d.key]);
      if (d.kind !== 'ladder') v = Math.max(d.min, Math.min(d.max, v)); else v = v | 0;
      if (v !== S.stats[d.key]) { S.stats[d.key] = v; ch.push(d.name + '→' + E.statLabel(S, d)); }
    });
    [].forEach.call(q('[data-rep]'), function (el) { var k = el.dataset.rep, v = Math.round(num(el.value, 0)); if (v !== (S.rep[k] | 0)) { S.rep[k] = v; ch.push('聲望調整'); } });
    [].forEach.call(q('[data-icat]'), function (el) { var it = S.items[+el.dataset.icat]; if (it && it.cat !== el.value) { it.cat = el.value; ch.push(it.name + '改分類'); } });
    var del = [];
    [].forEach.call(q('[data-in]'), function (el) { var i = +el.dataset.in, it = S.items[i], v = Math.max(0, Math.round(num(el.value, it.n))); if (v !== it.n) { ch.push(it.name + '×' + v); it.n = v; if (!v) del.push(i); } });
    del.sort(function (a, b) { return b - a; }).forEach(function (i) { S.items.splice(i, 1); });
    var ni = $('edNewItem').value.trim(); if (ni) { E.addItem(S, { name: ni, cat: $('edNewCat').value, n: num($('edNewN').value, 1), from: '手動加入' }, true); ch.push('加入' + ni); }
    var scene = [], love = [];
    [].forEach.call(q('[data-npc]'), function (tr) {
      var n = tr.dataset.npc, v = S.npcs[n]; if (!v) return;
      if (tr.querySelector('.nDel').checked) { delete S.npcs[n]; ch.push('刪除人物' + n); return; }
      if (tr.querySelector('.nHere').checked) scene.push(n);
      var r = tr.querySelector('.nRel').value; if (r !== v.rel) { if (r === '戀人') { v.rel0 = v.rel; love.push(n); } v.rel = r; ch.push(n + '：' + r); }
      [].forEach.call(tr.querySelectorAll('.nSt'), function (el) { var d = PK.allNpcStats(pk).filter(function (x) { return x.key === el.dataset.k; })[0], val = Math.max(d.min, Math.min(d.max, Math.round(num(el.value, 0)))); if (val !== (v.st[d.key] | 0)) { v.st[d.key] = val; ch.push(n + d.name + '→' + val); } });
    });
    E.lockRel(S); love = love.filter(function (n) { return S.npcs[n] && S.npcs[n].rel !== '戀人'; });   /* 未成年、非戀愛對象、年齡沒登記的人，手動也不能設成戀人 */
    scene = scene.slice(0, 4);
    if (scene.join() !== S.scene.join()) { S.scene = scene; ch.push('在場人物調整'); }
    [].forEach.call(q('[data-qd]'), function (el) { var x = S.quests[+el.dataset.qd]; if (x && x.done !== el.checked) { x.done = el.checked; ch.push('任務' + x.name + (x.done ? '完成' : '重開')); } });
    if (S.dead && S.hurt !== '死亡') S.dead = false;
    if (ch.length) E.log(S, '（手動修改）' + ch.slice(0, 6).join('、') + (ch.length > 6 ? '…' : ''));
    closeModal(); save(); render(); toast(love.length ? love.join('、') + ' 不能設成戀人（未成年、不是戀愛對象，或年齡還沒登記）' : ch.length ? '已儲存 ' + ch.length + ' 項修改' : '沒有變動');
  }

  /* ---------- 待收下 ---------- */
  $('pending').addEventListener('click', function (e) {
    var b = e.target.closest('[data-pend]'); if (!b || !S) return;
    E.resolvePending(S, +b.dataset.pend, b.dataset.ok === '1'); save(); render();
  });

  /* ---------- 結局 ---------- */
  function checkEnd() {
    if (!S || !S.dead) return;
    var d = S.dead;
    modal('<div class="end"><h3>角色死亡</h3><p>' + esc(S.player.name) + '，死於' + esc(d.at) + (d.age ? '，享年 ' + d.age + ' 歲' : '') + '。<br>' + esc(d.why) + '</p>' +
      '<p class="small">可以匯出存檔留念；如果覺得是 AI 判斷錯誤，可以用「手動修改」把狀態改回來。</p>' +
      '<div class="nav"><button class="btn" id="endExp">匯出存檔</button><button class="btn" id="endCopy" hidden>複製</button><button class="btn" id="endFix">手動修改</button><button class="btn" data-a="min">回聊天</button><button class="btn pri" id="endNew">刪除角色，重新開始</button></div>' +
      '<textarea id="endCode" rows="3" hidden style="width:100%;margin-top:8px;background:var(--bg);color:var(--ink);border:1px solid var(--line)"></textarea></div>', true);
    $('endExp').onclick = function () { var t = $('endCode'); t.hidden = false; $('endCopy').hidden = false; expCode(function (code) { t.value = code; t.select(); }, true); };
    $('endCopy').onclick = function () { copyBox($('endCode')); };
    $('endFix').onclick = function () { closeModal(); S.hurt = S.pack.hurt[S.pack.hurt.length - 1]; S.dead = false; openEdit(); };
    $('endNew').onclick = function () {
      if (!confirm('刪除這個角色？建議另開新對話。')) return;
      ST.del(key()); clearTimeout(bakT); post({ t: 'bak', conv: conv, code: '' }); S = null; RW.clear(); closeModal(); render(); arm(); post({ t: 'brief', data: null, conv: conv }); openCreate();
    };
  }

  /* ---------- 展示模式（直接開網址時） ---------- */
  var demoN = 0;
  var DEMO_EV = [
    [{ type: 'time', add: '1小時' }, { type: 'item', name: '生鏽的劍', cat: '貴重物', desc: '劍柄嵌著看不清的石頭', from: '騎士骸骨' }, { type: 'item', name: '帶鞘小刀', cat: '工具', from: '騎士骸骨' }],
    [{ type: 'sell', name: '生鏽的劍', n: 1, price: 100000 }, { type: 'buy', name: '礦泉水', n: 6, price: 600, cat: '食品', desc: '500ml' }, { type: 'buy', name: '杯麵', n: 12, price: 2400, cat: '食品' }],
    [{ type: 'go', place: '達利亞・市集邊緣' }, { type: 'npc', name: '瑟琳妲', who: '市集攤位管理員', age: 28, sex: '女', where: '達利亞市集', desc: '守時、愛算帳', rel: '相識' }, { type: 'scene', names: ['瑟琳妲'] }, { type: 'earn', coins: { 銀幣: 1, 銅幣: 8 }, why: '擺攤' }, { type: 'pay', coins: { 銅幣: 3 }, why: '住宿' }, { type: 'stat', key: 'fame', n: 1, why: '賣怪夾子的大叔' }, { type: 'quest', name: '辦好商業公會註冊', stage: '湊 1 枚銀幣' }],
    [{ type: 'buy', name: '發電機', n: 1, price: 298000, cat: '工具' }]
  ];
  /* 展示模式的模型清單：只為了看畫面，正式清單由平台提供 */
  function demoModel(m) {
    var ln = function (a) { return a.map(function (x) { return { line: x, cost: '點數依平台', st: 'green' }; }); };
    var back = function (d) { setTimeout(function () { LTModelUI.handle(d); cfModelTxt(); }, 300); };
    if (m.t === 'model:list') back({ t: 'model:list', groups: [
      { g: 'DeepSeek', fams: [{ f: 'DeepSeek V4 Flash', d: '（展示用清單）', lines: ln(['凌波']) }, { f: 'DeepSeek V4 Pro', d: '（展示用清單）', lines: ln(['凌波']) }] },
      { g: 'Claude', fams: [{ f: 'Claude Sonnet 4.5', d: '（展示用清單）', lines: ln(['凌波']) }] }] });
    else if (m.t === 'model:pick') back({ t: 'model:res', ok: true, cur: m.family + ' · ' + m.line });
    else if (m.t === 'model:native') toast('展示模式：在 LunaTalk 裡會打開平台的模型選單');
  }
  function demoHandle(m) {
    if (String(m.t).indexOf('model:') === 0) return demoModel(m);
    if (m.t === 'fill' && m.send) {
      hist.push({ r: 'u', t: m.text }); renderStream(); setBusy(true); onConsumed([]);
      setTimeout(function () {
        var k = demoN++, ev = k && DEMO_EV[k - 1], mk = k > 2;
        hist.push({ r: 'a', b: [
          { k: 'st', t: '異世界第' + (mk ? 2 : 1) + '天｜' + (mk ? '午後' : '上午') + '｜' + (mk ? '達利亞・市集邊緣' : '針葉林空地') + '｜晴' },
          { k: 'p', t: '（展示模式：這裡會是 AI 的回覆。）陽光從倒下的巨樹撞出的空隙灑下來，針葉的味道很濃。' }
        ].concat(mk ? [{ k: 'd', t: '【瑟琳妲】「攤位費先付，貨再擺。我不收『等賣完再說』。」' }] : [], [
          { k: 'btn', s: '調查樹根下的騎士骸骨', t: '1. 調查骸骨' }, { k: 'btn', s: '打開香格里拉看看', t: '2. 試用香格里拉' }, { k: 'btn', s: '往有煙的方向走', t: '3. 找路' }]) });
        setBusy(false); renderStream();
        if (ev) onEvents({ id: 'demo' + k, text: JSON.stringify({ protocol: 'wg/v1', events: ev }) });
        stPlace();
      }, 500);
    } else if (m.t === 'min') toast('展示模式：在 LunaTalk 裡會回到平台聊天');
  }

  /* 頁面開著不關會一直用舊版：每三分鐘（和切回頁面時）比對線上的版本，不同就亮按鈕，玩家點了才更新 */
  var upT = 0;
  function upCheck() {
    if (DEMO || document.hidden || $('upBtn') || Date.now() - upT < 60000) return; upT = Date.now();
    fetch('index.html?_=' + upT, { cache: 'no-store' }).then(function (r) { return r.ok ? r.text() : ''; }).then(function (h) {
      var list = h.match(/(?:src|href)="(?:js|css)\/[^"]+\?v=[^"]+"/g) || [];
      if ($('upBtn') || !list.some(function (x) { return !document.querySelector('[' + x + ']'); })) return;
      var b = document.createElement('button'); b.id = 'upBtn'; b.className = 'btn pri'; b.textContent = '面板有新版，點這裡更新（進度會保留）';
      b.onclick = function () { if (S) save(); b.disabled = true; setTimeout(function () { var u = new URL(location.href); u.searchParams.set('_', Date.now()); location.replace(u.href); }, 600); };
      document.body.appendChild(b);
    }).catch(function () {});
  }
  setInterval(upCheck, 180000); document.addEventListener('visibilitychange', upCheck);

  render(); renderStream();
  if (DEMO) { document.title += '（展示模式）'; onConv('demo', 0); }
  else post({ t: 'hello' });
})();
