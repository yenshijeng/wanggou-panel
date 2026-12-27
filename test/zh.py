"""簡體介面測試（假 LunaTalk 頁）：python3 -I test/zh.py <repo>"""
import sys, os
exec(open(os.path.join(sys.argv[1], 'test/rewind.py'), encoding='utf-8').read().split("with sync_playwright()")[0])
import re
def alltext(f): return f.evaluate("document.body.innerText + [...document.querySelectorAll('[placeholder],[title]')].map(e => (e.placeholder||'') + (e.title||'')).join(' ')")
HANT = "t => { const keep = new Set('繁體'); return [...new Set([...t].filter(c => !keep.has(c) && WG.t2s(c) !== c))].join('') }"
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome')
    pg = b.new_page(viewport={'width': 1366, 'height': 650}); pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: d.accept())
    pg.goto('http://127.0.0.1:8767/test/host.html?roleId=test-role')
    pg.evaluate("() => { localStorage.clear(); localStorage.UNI_LOCALE = 'zh-Hans'; window.__wgNet = { id: 'Z', vue: '' }; }"); pg.evaluate('c => { (0,eval)(c) }', code); f = fr(pg, '#cfName'); pg.wait_for_timeout(1200)
    ok('转生登记' in f.inner_text('#modal'), '網站是簡體：登記表自動變簡體'); left = f.evaluate(HANT, alltext(f)); ok(not left, '登記表沒有漏換的繁體', left)
    d = f.evaluate("(()=>{var x=document.querySelector('.m-box');return [x.scrollHeight,x.clientHeight]})()"); ok(d[0] == d[1], '登記表不用捲', str(d)); pg.screenshot(path='/tmp/zh_reg.png')
    f.fill('#cfName', '张伟'); f.fill('#cfLook', '微胖、戴眼镜'); f.click('[data-job="廚師"]'); f.click('#cfGo'); pg.wait_for_timeout(5500)
    msg = pg.evaluate("[...document.querySelectorAll('#chat .is-user')].map(x => x.textContent).join('\\n')"); ok('張偉' in msg and '戴眼鏡' in msg and '张' not in msg, '開局送出的是繁體', msg[:300])
    ok('张伟' in f.inner_text('#left'), '畫面顯示簡體名字')
    REP = "e => { REP[nrep] = ['异世界第1天｜上午｜达利亚・市集｜晴', e]; }"
    pg.evaluate(REP, [{'type': 'sell', 'name': '生锈的剑', 'n': 1, 'price': 100000}, {'type': 'buy', 'name': '杯面', 'n': 5, 'price': 1000, 'cat': '食品'}, {'type': 'item', 'name': '魔石', 'n': 1, 'cat': '贵重物'}, {'type': 'earn', 'coins': {'铜币': 8}, 'why': '摆摊'}]); say(pg, f, '我去达利亚市场卖面包和干粮')
    msg = pg.evaluate("[...document.querySelectorAll('#chat .is-user')].pop().textContent"); ok('我去達利亞市場賣麵包和乾糧' in msg, '玩家打簡體，送出繁體', msg[:80])
    ok('99,000' in top(f), 'AI 用簡體回報：帳目正確', top(f)); it = f.inner_text('#items'); ok('杯面' in it and '生锈的剑' not in it, '物品顯示簡體、舊名對得上', it)
    pg.evaluate(REP, [{'type': 'use', 'name': '杯麵', 'n': 2, 'why': '吃掉'}]); say(pg, f, '吃掉两碗杯面'); ok('99,000' in top(f), '帳目不變')
    f.click('[data-a="edit"]'); f.wait_for_selector('#edPlace'); left = f.evaluate(HANT, alltext(f)); ok(not left, '修改視窗沒有漏換', left); ok('达利亚' in f.input_value('#edPlace'), '輸入格顯示簡體', f.input_value('#edPlace'))
    f.fill('#edNewItem', '塑料袋'); btn = f.evaluate("(()=>{var b=[...document.querySelectorAll('#modal .btn.pri')].pop();return b&&b.id})()"); f.click('#' + btn); pg.wait_for_timeout(800)
    sv = f.evaluate("""() => new Promise(r => { var q = indexedDB.databases ? indexedDB.databases() : Promise.resolve([]); q.then(async ds => { var out = ''; for (var x of ds) { await new Promise(k => { var o = indexedDB.open(x.name); o.onsuccess = () => { var db = o.result, n = db.objectStoreNames.length; if (!n) return k(); [...db.objectStoreNames].forEach(s => { db.transaction(s).objectStore(s).getAll().onsuccess = e => { out += JSON.stringify(e.target.result); if (!--n) k(); }; }); }; }); } r(out); }); })""")
    ok('杯麵' in sv and '張偉' in sv and '達利亞' in sv, '存檔是繁體'); ok(not any(('"' + x) in sv for x in ('杯面', '达利亚', '贵重物', '生锈')), '存檔沒有混進簡體', str(re.findall('.{20}(?:杯面|达利亚|贵重物).{10}', sv)[:3])); ok('"n":3' in sv, '杯麵剩 3')
    f.click('[data-a="menu"]'); f.click('[data-zh="hant"]'); pg.wait_for_timeout(300); ok('存檔與設定' in f.inner_text('#modal') and '錢包' in f.inner_text('#left'), '手動切繁體，整頁變回來'); f.click('.m-x'); ok('杯麵' in f.inner_text('#items'), '物品也變回繁體')
    f.click('[data-a="menu"]'); f.click('[data-zh="auto"]'); f.click('.m-x'); ok('钱包' in f.inner_text('#left'), '跟著網站：簡體')
    pg.evaluate("localStorage.UNI_LOCALE = 'zh-Hant'"); pg.wait_for_timeout(2500); ok('錢包' in f.inner_text('#left'), '網站切回繁體，面板跟著變')
    pg.evaluate("localStorage.UNI_LOCALE = 'zh-Hans'"); pg.wait_for_timeout(2500); f.click('[data-q="shop"]'); ok('搜索「」' in f.input_value('#input'), '快捷鈕填入簡體', f.input_value('#input')); left = f.evaluate(HANT, alltext(f)); ok(not left, '主畫面沒有漏換', left); pg.screenshot(path='/tmp/zh_main.png')
    f.click('#top [data-a="min"]'); pg.wait_for_timeout(800); card = pg.inner_text('#wg-root'); left = f.evaluate(HANT, card); ok(not left, '聊天畫面的小卡也是簡體', left + '｜' + card)
    say2 = pg.evaluate("[...document.querySelectorAll('#chat .is-user')].pop().textContent"); ok('兩碗杯麵' in say2, '兩碗杯麵', say2[:40])
    b.close()
srv.shutdown(); print('錯誤：', errs or '無'); print('失敗 %d 項' % bad)
