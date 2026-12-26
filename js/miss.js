/* 這回合的事件少了什麼？只比對正文與事件，不改存檔。window.WG.miss(events, 正文, 玩家輸入, 物品名稱[]) → [{k,msg,tip}] */
(function () {
  window.WG = window.WG || {};
  /* 正文只認「你…撿起／採到／收進物品箱」；玩家自己說要撿、要採也算 */
  var GET = /你[^；]{0,18}(?:(?:撿|拾|採|摘|挖|釣|撈|剝|割|拔)(?:起來|起|到|了|下來|下|出來|出|回來|回)|[收放裝]進(?:了)?物品箱)|塞(?:給|到)你|送(?:給)?你(?:的|了|一|這|幾|兩)/;
  var ASK = /(?:撿|採(?!購|訪|用)|摘|挖(?!土機|掘機)|釣|剝|拔)(?!了?[^，。]{0,6}(?:嗎|？|\?))|收進物品箱/;
  var NOT = /沒(?:有)?(?:撿|採|摘|挖|搜|找)|不(?:撿|採|挖)|如果|要是|想要|可以(?:撿|採|摘|挖)|別(?:撿|採|挖)|丟去|丟向|扔|砸|「|」|她|他|[？?]/;
  var EAT = /吃|喝|湯|麵包|燉|茶|酒|水果|飯|碗|杯/;
  function has(ev, re) { return ev.some(function (e) { return e && re.test(e.type || ''); }); }
  WG.miss = function (ev, txt, user, items) {
    ev = Array.isArray(ev) ? ev : []; txt = String(txt || ''); user = String(user || ''); items = (items || []).filter(function (n) { return n && n.length > 1; });
    var out = [];
    ev.forEach(function (e) { if (e && e.name && /^(use|sell|trash)$/.test(e.type)) items.push(String(e.name)); });
    if (!has(ev, /^(item|buy)$/)) {
      var hit = txt.split(/[。！\n]/).filter(function (l) {
        if (/^\s*【/.test(l) || !GET.test(l) || NOT.test(l) || EAT.test(l)) return false;
        return !items.some(function (n) { return l.indexOf(n) >= 0 || (n.length > 3 && l.indexOf(n.slice(-2)) >= 0); });
      })[0];
      if (!hit && !has(ev, /^sell$/)) {
        var u = user.split(/[。！；\n，]/).filter(function (l) { return ASK.test(l) && !/沒|不|別|怎麼|哪裡|多少|問/.test(l) && !items.some(function (n) { return l.indexOf(n) >= 0; }); })[0];
        if (u && txt) hit = u;
      }
      if (hit) out.push({ k: 'get', msg: hit.trim().slice(0, 30) });
    }
    var sale = ev.filter(function (e) { return e && e.type === 'earn' && /賣|售|擺攤|成交|批發|批給/.test(e.why || '') && !/委託|酬|賞|畫像|肖像/.test(e.why || ''); });
    if (sale.length && items.length && !has(ev, /^(use|sell|trash)$/)) out.push({ k: 'sold', msg: String(sale[0].why).slice(0, 20) });
    var got = ev.filter(function (e) { return e && e.type === 'pay' && /買|購/.test(e.why || '') && !EAT.test(e.why || '') && !/情報|消息/.test(e.why || ''); });
    if (got.length && !has(ev, /^(item|buy)$/)) out.push({ k: 'bought', msg: String(got[0].why).slice(0, 20) });
    return out;
  };
})();
