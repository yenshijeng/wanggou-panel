"""存檔互混（0.4.8）：平台給錯對話編號時，舊局不能混進新對話。python3 -I test/mix.py <repo>"""
import sys, re, threading, http.server, functools
from playwright.sync_api import sync_playwright
repo = sys.argv[1]; U = 'http://127.0.0.1:8771/'
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8771), functools.partial(Q, directory=repo)); threading.Thread(target=srv.serve_forever, daemon=True).start()
code = open(repo + '/loader/loader.js', encoding='utf-8').read().replace('https://yenshijeng.github.io/wanggou-panel/', U)
errs = []; bad = 0; dlg = {'ok': True}
def ok(c, m):
    global bad; print('✓' if c else '✗', m); bad += (not c)
def frame(pg):
    for _ in range(60):
        pg.wait_for_timeout(200); f = next((f for f in pg.frames if f.url.startswith(U + '?')), None)
        if f:
            try: f.wait_for_selector('#cfName, #meName', state='attached', timeout=400); return f
            except Exception: pass
    raise SystemExit('面板沒出現')
def start(b, conv):
    pg = b.new_page(viewport={'width': 1366, 'height': 820}); pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: d.accept() if dlg['ok'] else d.dismiss())
    pg.goto(U + 'test/host.html?roleId=test-role'); pg.evaluate("c => { localStorage.clear(); window.__wgNet = { id: c, vue: '' }; window.W0 = document.getElementById('chat').innerHTML; }", conv); pg.evaluate('c => { (0,eval)(c) }', code)
    f = frame(pg); f.wait_for_selector('#cfName', timeout=8000); return pg, f
def reg(pg, f, name, wait=2500):
    f.fill('#cfName', name); f.click('#cfGo'); pg.wait_for_timeout(wait)
def nid(pg, i): pg.evaluate("i => { window.__wgNet = { id: i, vue: '' }; }", i)
def chat(pg, h=None):
    if h is None: return pg.evaluate("document.getElementById('chat').innerHTML")
    pg.evaluate("h => { document.getElementById('chat').innerHTML = h }", h)
def native(pg, t):
    pg.evaluate("t => { document.querySelector('textarea').value = t; document.querySelector('[data-lt=\"send\"]').click(); }", t)
sent = lambda pg: pg.evaluate('SENT[SENT.length-1]')
me = lambda f: f.evaluate("(document.querySelector('#meName')||{}).textContent||''")
md = lambda f: f.evaluate("(m => m && !m.hidden ? m.innerText : '')(document.querySelector('#modal'))")
T = lambda f, s: s in md(f)
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome')
    # A 新對話、編號慢半拍
    pg, f = start(b, 'X'); W0 = pg.evaluate('W0'); reg(pg, f, '舊人甲'); f.fill('#input', '走'); f.press('#input', 'Enter'); pg.wait_for_timeout(3500)
    old = chat(pg); ok(me(f) == '舊人甲' and '舊人甲' in sent(pg), '舊對話正常')
    chat(pg, W0); native(pg, '你好'); ok('[[WG]]' not in sent(pg), '剛換到新對話就送訊息：不附舊狀態'); 
    chat(pg, W0); pg.wait_for_timeout(9500); ok(T(f, '清空重來'), '編號沒變、只剩開場白：會問')
    f.click('#wpNew'); f.wait_for_selector('#cfName'); ok(f.input_value('#cfName') == '', '登記表是空白的，不帶上一局的名字')
    reg(pg, f, '新人乙', 3500); new = chat(pg); s = [x for x in pg.evaluate('SENT') if '【開局】' in x][-1]; ok('新人乙' in s and '舊人甲' not in s, '新局開場只有新角色')
    nid(pg, 'Y'); pg.wait_for_timeout(4000); ok(me(f) == '新人乙' and not T(f, '還沒有角色'), '編號更正後，新角色跟著走')
    f.fill('#input', '走'); f.press('#input', 'Enter'); pg.wait_for_timeout(1500); ok('新人乙' in sent(pg) and '舊人甲' not in sent(pg), '更正後送出的是新角色'); pg.wait_for_timeout(1500); new = chat(pg)
    nid(pg, 'X'); chat(pg, old); pg.wait_for_timeout(5000); ok(me(f) == '舊人甲', '回到舊對話，舊角色還在 ' + me(f))
    nid(pg, 'Y'); chat(pg, new); pg.wait_for_timeout(5000); ok(me(f) == '新人乙', '再回新對話 ' + me(f))
    # B 編號一直是錯的
    pg, f = start(b, 'P'); reg(pg, f, '舊人甲'); f.fill('#input', '走'); f.press('#input', 'Enter'); pg.wait_for_timeout(3500); old = chat(pg)
    chat(pg, W0); native(pg, '你好啊'); pg.wait_for_timeout(5000); ok(T(f, '另一局') or T(f, '還沒有角色'), '沒登記就打字：不載入舊角色，跳說明'); 
    native(pg, '第二句'); ok('舊人甲' not in sent(pg), '之後的訊息也不帶舊狀態'); pg.wait_for_timeout(1500)
    f.click('#foNew'); reg(pg, f, '新人丙', 3500); ok(me(f) == '新人丙', '在錯的編號上重新登記'); new = chat(pg)
    chat(pg, old); pg.wait_for_timeout(5000); ok(me(f) == '舊人甲', '同編號、換回舊內容：讀到舊角色 ' + me(f))
    chat(pg, new); pg.wait_for_timeout(5000); ok(me(f) == '新人丙', '同編號、換回新內容：讀到新角色 ' + me(f))
    # C 0.4.7 以前的存檔：只比姓名；可以選照用
    pg, f = start(b, 'L'); reg(pg, f, '老玩家'); f.fill('#input', '走'); f.press('#input', 'Enter'); pg.wait_for_timeout(3000)
    f.evaluate("async () => { var s = await WG.store.get('conv:L'); delete s.rid; delete s.own; await WG.store.set('conv:L', s); }")
    h = re.sub(r'登記編號 \w{5}', '', chat(pg)); chat(pg, h); pg.wait_for_timeout(4500); ok(me(f) == '老玩家' and not T(f, '另一局'), '舊版存檔照常讀取')
    f.evaluate("async () => { var s = await WG.store.get('conv:L'); delete s.rid; delete s.own; await WG.store.set('conv:L', s); }")
    chat(pg, h.replace('姓名：老玩家', '姓名：別人')); pg.wait_for_timeout(4500); ok(T(f, '另一局'), '舊版存檔、姓名對不上：先不載入')
    f.click('#foKeep'); pg.wait_for_timeout(2500); ok(me(f) == '老玩家' and not T(f, '另一局'), '選「照用」就載入，之後不再問')
    # D 沒有存檔的對話：沿用不是主按鈕，而且要確認
    nid(pg, 'N'); chat(pg, W0); native(pg, '哈囉'); pg.wait_for_timeout(5000)
    ok(T(f, '還沒有角色') and 'pri' in f.get_attribute('#nsNew', 'class') and 'pri' not in f.get_attribute('#nsLast', 'class'), '「登記新角色」是主按鈕')
    dlg['ok'] = False; f.click('#nsLast'); pg.wait_for_timeout(1500); ok(me(f) != '老玩家', '搬舊進度要先確認'); dlg['ok'] = True
    f.click('#nsLast'); pg.wait_for_timeout(1500); ok(me(f) == '老玩家', '確認後可以搬'); native(pg, '繼續'); ok('老玩家' in sent(pg), '搬過來後正常附狀態'); pg.wait_for_timeout(4000); ok(me(f) == '老玩家' and not T(f, '另一局'), '搬過來的不會被誤判')
print('錯誤：', errs or '無'); print('失敗', bad)
