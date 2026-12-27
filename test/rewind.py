"""回溯測試（假 LunaTalk 頁）：python3 -I test/rewind.py <repo>"""
import sys, threading, http.server, functools
from playwright.sync_api import sync_playwright
repo = sys.argv[1]
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8767), functools.partial(Q, directory=repo))
threading.Thread(target=srv.serve_forever, daemon=True).start()
code = open(repo + '/loader/loader.js', encoding='utf-8').read().replace('https://yenshijeng.github.io/wanggou-panel/', 'http://127.0.0.1:8767/')
bad = 0; errs = []
def ok(c, m, extra=''):
    global bad
    print('✓' if c else '✗', m, '' if c else extra); bad += (not c)
def fr(pg, sel):
    for _ in range(60):
        pg.wait_for_timeout(200)
        f = next((f for f in pg.frames if f.url.startswith('http://127.0.0.1:8767/?')), None)
        if f:
            try: f.wait_for_selector(sel, timeout=400); return f
            except Exception: pass
    raise AssertionError(sel)
HIST = """h => { var c=document.querySelector('#chat'); h.forEach(function(x){ var u=document.createElement('div');u.className='message-item is-user';u.innerHTML='<div class="message-bubble"></div>';u.firstChild.textContent=x[0];c.appendChild(u);
 var a=document.createElement('div');a.className='message-item is-ai';a.innerHTML='<div class="message-bubble"><p class="hc-st">異世界第1天｜上午｜針葉林空地｜晴</p><p class="hc-p"></p><div class="wg-ev" style="display:none"></div></div>';a.querySelector('.hc-p').textContent=x[1];a.querySelector('.wg-ev').textContent=JSON.stringify({protocol:'wg/v1',events:x[2]});c.appendChild(a); }) }"""
def start(b, conv, hist=None, sel='#cfName'):
    pg = b.new_page(viewport={'width': 1366, 'height': 820}); pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: d.accept())
    pg.goto('http://127.0.0.1:8767/test/host.html?roleId=test-role')
    if hist: pg.evaluate(HIST, hist)
    pg.evaluate("c => { localStorage.clear(); window.__wgNet = { id: c, vue: '' }; }", conv); pg.evaluate('c => { (0,eval)(c) }', code)
    return pg, fr(pg, sel)
def reg(f): f.fill('#cfName', '濱田健一'); f.click('[data-job="業務員"]'); f.click('#cfGo')
def say(pg, f, t, w=5000): f.fill('#input', t); f.press('#input', 'Enter'); pg.wait_for_timeout(w)
def back(pg, n=1, w=7000): pg.evaluate("n => { [...document.querySelectorAll('#chat .message-item')].slice(-2*n).forEach(x => x.remove()); }", n); pg.wait_for_timeout(w)
def top(f): return f.inner_text('#top')
def rep(pg, evs): pg.evaluate("e => { REP[nrep] = ['異世界第4天｜上午｜達利亞・市集｜晴', e]; }", evs)
def tst(f): return f.evaluate("(document.querySelector('#toast')||document.querySelector('.toast')||{}).textContent||''")
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome')
    # A 匯入／雲端載入／沿用後，只玩一回合就回溯
    pg, f = start(b, 'A'); reg(f); pg.wait_for_timeout(5500); say(pg, f, '賣劍買杯麵')
    f.click('[data-a="menu"]'); f.click('#mExp'); pg.wait_for_timeout(500); cs = f.input_value('#mCode'); f.fill('#mCode', cs); f.click('#mImp'); pg.wait_for_timeout(4500)
    rep(pg, [{'type': 'buy', 'name': '露營燈', 'n': 1, 'price': 50000}]); say(pg, f, '買露營燈')
    ok('47,600 pt' in top(f), 'A 讀檔後買東西扣款', top(f)); back(pg, 1, 4500); print('   提示：', tst(f)); pg.wait_for_timeout(2500)
    ok('97,600 pt' in top(f) and '露營燈' not in f.inner_text('#items'), 'A 讀檔後第一回合就回溯：錢退回、東西消失', top(f))
    back(pg, 1, 4500); print('   更早的回溯提示：', tst(f)); ok('修改' in tst(f), 'A 再往前沒有紀錄時有提示'); ok('97,600 pt' in top(f), 'A 沒有紀錄時不亂動')
    # B 在別人玩過的舊對話裡重新登記
    h = [['舊的一', '舊的正文一，換了一段說法。', [{'type': 'sell', 'name': '舊劍', 'price': 70000}]], ['舊的二', '舊的正文二，又換了一段說法。', [{'type': 'item', 'name': '舊徽章', 'cat': '貴重物'}]]]
    pg, f = start(b, 'B', h, '#nsNew'); f.click('#nsNew'); reg(f); pg.wait_for_timeout(6000)
    ok('舊徽章' not in f.inner_text('#items') and '生鏽的劍' in f.inner_text('#items'), 'B 舊對話重新登記：不套用舊回覆的帳', f.inner_text('#items'))
    say(pg, f, '賣劍'); ok('97,600' in top(f), 'B 賣劍入帳', top(f)); back(pg); ok('🛒 0 pt' in top(f) and '生鏽的劍' in f.inner_text('#items'), 'B 回溯一回合', top(f))
    back(pg); ok('生鏽的劍' not in f.inner_text('#items'), 'B 再回溯到登記前', f.inner_text('#items'))
    # C 回溯後立刻送下一則
    pg, f = start(b, 'C'); reg(f); pg.wait_for_timeout(5500); say(pg, f, '賣劍'); rep(pg, [{'type': 'buy', 'name': '露營燈', 'n': 1, 'price': 50000}]); say(pg, f, '買燈')
    ok('47,600' in top(f), 'C 買燈', top(f)); back(pg, 1, 300); rep(pg, [{'type': 'buy', 'name': '帳篷', 'n': 1, 'price': 10000}]); say(pg, f, '買帳篷', 7000)
    ok('87,600' in top(f) and '露營燈' not in f.inner_text('#items'), 'C 回溯後馬上送下一則：不會扣兩次', top(f))
    # D 一般回溯 2 回合、重說、重新整理
    rep(pg, [{'type': 'buy', 'name': '睡袋', 'n': 1, 'price': 7600}]); say(pg, f, '買睡袋'); ok('80,000' in top(f), 'D 買睡袋', top(f))
    pg.evaluate("""() => { var a = [...document.querySelectorAll('#chat .is-ai')].pop(); a.querySelector('.hc-p').textContent = '你改買了一條毛毯，店家替你包好。'; a.querySelector('.wg-ev').textContent = JSON.stringify({ protocol: 'wg/v1', events: [{ type: 'buy', name: '毛毯', n: 1, price: 600 }] }); }"""); pg.wait_for_timeout(5000)
    ok('87,000' in top(f) and '睡袋' not in f.inner_text('#items'), 'D 重說', top(f))
    f.evaluate('location.reload()'); pg.wait_for_timeout(7000); f = fr(pg, '#items .cell'); ok('87,000' in top(f), 'D 重新整理不變', top(f))
    back(pg, 2); ok('97,600' in top(f) and '帳篷' not in f.inner_text('#items'), 'D 一次回溯兩回合', top(f))
    # E 讀檔後馬上重說舊回覆：沒有快照可退，要有提示
    f.click('[data-a="menu"]'); f.click('#mExp'); pg.wait_for_timeout(500); cs = f.input_value('#mCode'); f.fill('#mCode', cs); f.click('#mImp'); pg.wait_for_timeout(5000)
    f.evaluate("() => { window.TS = []; new MutationObserver(() => TS.push(document.querySelector('#toast').textContent)).observe(document.querySelector('#toast'), { childList: true, characterData: true, subtree: true }); }")
    pg.evaluate("""() => { var a = [...document.querySelectorAll('#chat .is-ai')].pop(); a.querySelector('.hc-p').textContent = '你改變主意，只買了一瓶水就離開。'; a.querySelector('.wg-ev').textContent = JSON.stringify({ protocol: 'wg/v1', events: [{ type: 'buy', name: '水', n: 1, price: 100 }] }); }"""); pg.wait_for_timeout(5000)
    ok(any('沒有退回' in x for x in f.evaluate('TS')), 'E 讀檔後重說舊回覆：有提示', str(f.evaluate('TS')))
    b.close()
srv.shutdown(); print('錯誤：', errs or '無'); print('失敗 %d 項' % bad)
