"""性別選項（0.4.7）：python3 -I test/sex.py <repo> [截圖資料夾]"""
import sys, re, threading, http.server, functools
from playwright.sync_api import sync_playwright
repo = sys.argv[1]; shots = sys.argv[2] if len(sys.argv) > 2 else None; U = 'http://127.0.0.1:8769/'
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8769), functools.partial(Q, directory=repo)); threading.Thread(target=srv.serve_forever, daemon=True).start()
code = open(repo + '/loader/loader.js', encoding='utf-8').read().replace('https://yenshijeng.github.io/wanggou-panel/', U)
errs = []; bad = 0
def ok(c, m):
    global bad; print('✓' if c else '✗', m); bad += (not c)
def frame(pg, sel):
    for _ in range(60):
        pg.wait_for_timeout(200); f = next((f for f in pg.frames if f.url.startswith(U + '?')), None)
        if f:
            try: f.wait_for_selector(sel, timeout=400); return f
            except Exception: pass
    raise SystemExit('面板沒出現')
def start(b, conv, vp=(1366, 768)):
    pg = b.new_page(viewport={'width': vp[0], 'height': vp[1]}); pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: d.accept())
    pg.goto(U + 'test/host.html?roleId=test-role'); pg.evaluate("c => { localStorage.clear(); window.__wgNet = { id: c, vue: '' }; }", conv); pg.evaluate('c => { (0,eval)(c) }', code)
    return pg, frame(pg, '#cfName')
pics = lambda f, s: f.eval_on_selector_all(s + ' [data-pic]', 'a => a.map(x => x.dataset.pic).join()')
M, F = 'player_a,player_d,player_b,player_e,player_c,player_f', 'player_g,player_h,player_i,player_j,player_k,player_l'
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome')
    pg, f = start(b, 'S1')
    ok(pics(f, '#cfPics') == M and f.get_attribute('[data-sex="男"]', 'aria-pressed') == 'true', '預設男、男性頭像')
    f.click('#cfPics [data-pic="player_e"]'); f.click('[data-sex="女"]')
    ok(pics(f, '#cfPics') == F and '惠子' in f.get_attribute('#cfName', 'placeholder') and '鬍渣' not in f.get_attribute('#cfLook', 'placeholder'), '選女：頭像、範例文字都換')
    ok(f.eval_on_selector('#cfPics .on', 'x => x.dataset.pic') == 'player_h', '女 38 歲預選頭像')
    f.fill('#cfAge', '50'); f.press('#cfAge', 'Tab'); ok(f.eval_on_selector('#cfPics .on', 'x => x.dataset.pic') == 'player_k', '改年齡，預選頭像跟著換')
    miss = f.evaluate("() => Promise.all([...document.querySelectorAll('#cfPics img')].map(i => i.complete ? i.naturalWidth : new Promise(r => { i.onload = () => r(i.naturalWidth); i.onerror = () => r(0) })))"); ok(all(miss), f'六張女性頭像都載得到 {miss}')
    if shots: pg.screenshot(path=shots + '/sex_form.png')
    f.fill('#cfName', '濱田惠子'); f.click('[data-job="廚師"]'); f.click('#cfGo'); pg.wait_for_timeout(2500)
    s = pg.evaluate('SENT'); ok('性別：女' in s[0] and '中年女性' in s[0] and '大叔' not in s[0], '開局訊息帶性別、沒有大叔')
    f.fill('#input', '看看四周'); f.press('#input', 'Enter'); pg.wait_for_timeout(2500); s = pg.evaluate('SENT'); ok('濱田惠子／女／50歲' in s[1], '每回合狀態是女')
    ok('player_k' in f.eval_on_selector('#meAvatar', 'x => x.innerHTML + x.style.backgroundImage'), '左欄頭像')
    f.click('#meAvatar'); ok(pics(f, '#pics') == F, '換頭像只列女性'); f.click('.m-x')
    f.click('[data-a="edit"]'); ok(f.input_value('#edSex') == '女', '修改視窗讀到女'); f.select_option('#edSex', '男'); f.fill('#edLook', '留鬍子'); f.click('#edSave')
    ok(any(c in f.eval_on_selector('#meAvatar', 'x => x.innerHTML + x.style.backgroundImage') for c in M.split(',')), '改成男後頭像換回男性')
    f.fill('#input', '繼續'); f.press('#input', 'Enter'); pg.wait_for_timeout(2500); s = pg.evaluate('SENT'); ok('濱田惠子／男／50歲' in s[2] and '玩家的性別是男' in s[2] and '留鬍子' in s[2], '修改後送給 AI')
    f.fill('#input', '再繼續'); f.press('#input', 'Enter'); pg.wait_for_timeout(2500); ok('玩家的性別是' not in pg.evaluate('SENT')[3], '更正只提一次')
    pg, f = start(b, 'S2'); f.fill('#cfName', '甲'); f.click('#cfGo'); pg.wait_for_timeout(2500); s = pg.evaluate('SENT'); ok('性別：男' in s[0] and '普通的中年大叔' in s[0], '男性開局照舊')
    for vp in ((1366, 768), (1280, 720), (1920, 1080), (390, 844), (360, 640)):
        pg, f = start(b, 'V%d' % vp[0], vp); f.click('[data-sex="女"]')
        r = f.evaluate("() => { var m = document.querySelector('.m-box'), g = document.querySelector('#cfGo').getBoundingClientRect(); return [m.scrollWidth <= m.clientWidth + 1, g.bottom <= innerHeight + 1, m.scrollHeight - m.clientHeight] }"); ok(r[0] and r[1], f'{vp} 沒橫向溢出、確認鈕看得到（可捲 {r[2]}px）')
        if shots: pg.screenshot(path=f'{shots}/sex_{vp[0]}.png')
print('錯誤：', errs or '無'); print('失敗', bad)
