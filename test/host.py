"""整合測試（假 LunaTalk 頁）：python3 -I test/host.py <repo> [截圖資料夾]"""
import sys, threading, http.server, functools
from playwright.sync_api import sync_playwright
repo = sys.argv[1]; shots = sys.argv[2] if len(sys.argv) > 2 else None
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8766), functools.partial(Q, directory=repo))
threading.Thread(target=srv.serve_forever, daemon=True).start()
code = open(repo + '/loader/loader.js', encoding='utf-8').read().replace('https://yenshijeng.github.io/wanggou-panel/', 'http://127.0.0.1:8766/')
assert '127.0.0.1' in code
errs = []; n = 0
def ok(c, m):
    global n
    assert c, m; n += 1; print('✓', m)
def frame(pg, sel='#cfName'):
    for _ in range(60):
        pg.wait_for_timeout(200)
        f = next((f for f in pg.frames if f.url.startswith('http://127.0.0.1:8766/?')), None)
        if f:
            try: f.wait_for_selector(sel, timeout=400); return f
            except Exception: pass
    raise AssertionError('面板沒出現 ' + sel)
def start(b, conv, vp=(1366, 820), init=None):
    pg = b.new_page(viewport={'width': vp[0], 'height': vp[1]}); pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: d.accept())
    if init: pg.add_init_script(init)
    pg.goto('http://127.0.0.1:8766/test/host.html?roleId=test-role')
    pg.evaluate("c => { localStorage.clear(); window.__wgNet = { id: c, vue: '' }; }", conv); pg.evaluate('c => { (0,eval)(c) }', code)
    return pg, frame(pg)
def reg(f, name='濱田健一'):
    f.fill('#cfName', name); f.click('[data-job="業務員"]'); f.click('#cfGo')
def shot(pg, k):
    if shots: pg.screenshot(path=f'{shots}/{k}.png')
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome')
    pg, f = start(b, 'conv-A'); shot(pg, 'form')
    f.click('#cfGo'); ok(f.is_visible('#cfName'), '沒填姓名不能開始')
    ok(f.is_visible('#top .ltm-btn') and f.is_visible('#cfModel') and pg.evaluate('!!window.LTModel'), '頂欄與表單都有選擇模型，宿主端模組有載入')
    f.click('#cfModel'); ok(f.is_visible('.ltm-box'), '按下打開選模型視窗'); f.click('.ltm-x')
    f.fill('#cfName', '甲')
    for bad in ('29', '56'): f.fill('#cfAge', bad); f.click('#cfGo'); assert f.is_visible('#cfName'), bad
    ok(True, '年齡超出 30～55 不能開始')
    f.fill('#cfAge', '55'); f.click('[data-job="自訂"]'); f.click('#cfGo'); ok(f.is_visible('#cfCustom'), '自訂前職要填說明')
    f.click('#cfLen [data-len="長"]')
    reg(f); pg.wait_for_timeout(2500)
    s = pg.evaluate('SENT'); import re as _re; ok('【篇幅：長】' in s[0] and '1400' in s[0] and _re.sub(r'（以上是面板狀態[\s\S]*?）', '', s[0]).rstrip().endswith('[[/WG]]'), '開局表單選的篇幅附在提醒句裡，聊天畫面會一起藏起來'); ok(len(s) == 1 and s[0].startswith('【開局】') and '濱田健一' in s[0] and '業務員' in s[0] and '[[WG]]' in s[0], '開局訊息送出一次，附狀態')
    ok('生鏽的劍' in f.inner_text('#items'), '第一回合撿到的東西進物品箱')
    f.fill('#input', '把劍賣掉買杯麵和發電機'); f.press('#input', 'Enter'); pg.wait_for_timeout(2500)
    ok('97,600 pt' in f.inner_text('#top') and '發電機' not in f.inner_text('#items') and '午後' in f.inner_text('#top'), '儲值、購買入帳；發電機錢不夠沒成交；時段跟上')
    pg.wait_for_timeout(2500); f.fill('#input', '進城'); f.press('#input', 'Enter'); pg.wait_for_timeout(2500)
    s = pg.evaluate('SENT'); ok('未成交' in s[2] and '發電機' in s[2], '下一則訊息告訴 AI 沒成交')
    ok('46,' not in f.inner_text('#top') and '47,000' in f.inner_text('#top') and '第3天' in f.inner_text('#top') and '達利亞・市集邊緣' in f.inner_text('#top') and '小雨' in f.inner_text('#top'), '硬幣找零、天數、地點、天氣')
    ok('瑟琳妲' in f.inner_text('#scene') and '小有名氣' in f.inner_text('#meFame'), '在場人物、風聲'); shot(pg, 'play')
    f.fill('#input', '繼續'); f.press('#input', 'Enter'); pg.wait_for_timeout(2500); ok('未成交' not in pg.evaluate('SENT')[3], '未成交只提一次')
    # 物品：丟掉、撿回、儲值草稿
    f.click('#items .cell:has-text("杯麵")'); shot(pg, 'item'); f.fill('#itN', '5'); f.click('#itDrop'); ok('×7' in f.inner_text('#items'), '丟掉 5 個')
    f.click('[data-tab="🗑"]'); f.click('#items .cell'); f.click('#itBack'); f.click('[data-tab="全部"]'); ok('×12' in f.inner_text('#items'), '從垃圾桶撿回')
    f.click('#items .cell:has-text("杯麵")'); f.click('#itSell'); ok('杯麵' in f.input_value('#input') and '收購窗口' in f.input_value('#input'), '儲值只填草稿、不自動送出'); f.fill('#input', '')
    f.click('[data-a="world"]'); ok('硬幣一律拒收' in f.inner_text('#mBody') and '王都' not in f.inner_text('#mBody'), '說明不洩漏隱藏傳聞'); f.click('.m-x')
    f.click('[data-a="menu"]'); ok(f.get_attribute('#mLen [data-len="長"]', 'aria-pressed') == 'true', '設定頁記得選過的篇幅'); f.click('#mLen [data-len="短"]'); shot(pg, 'len'); f.click('.m-x')
    f.fill('#input', '看看四周'); f.press('#input', 'Enter'); pg.wait_for_timeout(2500); s = pg.evaluate('SENT'); ok(s[-1].count('【篇幅：') == 1 and '【篇幅：短】' in s[-1], '改成短，下一則就換')
    f.click('[data-a="menu"]'); f.click('#mExp'); pg.wait_for_timeout(500); codeS = f.input_value('#mCode'); ok(codeS.startswith('SZ1.'), '匯出存檔碼'); f.click('.m-x')
    f.click('[data-a="edit"]'); f.fill('[data-res="pt"]', '5000'); f.click('#edSave'); ok('5,000 pt' in f.inner_text('#top'), '手動修改')
    f.click('[data-a="menu"]'); f.fill('#mCode', codeS); f.click('#mImp'); pg.wait_for_timeout(500); ok('97,600 pt' in f.inner_text('#top'), '匯入存檔碼')
    f.click('[data-a="min"]'); pg.wait_for_timeout(500); ok('97,600' in pg.inner_text('.wg-card'), '縮小後聊天頁有狀態卡')
    # 重說、回溯、重新載入、清空
    pg, f = start(b, 'conv-D'); reg(f); pg.wait_for_timeout(2500); f.fill('#input', '賣劍'); f.press('#input', 'Enter'); pg.wait_for_timeout(4000)
    pg.evaluate("""() => { var a = [...document.querySelectorAll('#chat .is-ai')].pop(); a.querySelector('.hc-p').textContent = '系統開價變低了。'; a.querySelector('.wg-ev').textContent = JSON.stringify({ protocol: 'wg/v1', events: [{ type: 'sell', name: '生鏽的劍', price: 60000 }] }); }""")
    pg.wait_for_timeout(3500); ok('60,000 pt' in f.inner_text('#top') and '杯麵' not in f.inner_text('#items'), '重說：先退回再套用')
    pg.evaluate("() => { [...document.querySelectorAll('#chat .message-item')].slice(-2).forEach(x => x.remove()); }"); pg.wait_for_timeout(7000)
    ok('🛒 0 pt' in f.inner_text('#top') and '生鏽的劍' in f.inner_text('#items'), '回溯：點數退回、劍回來')
    f.evaluate('location.reload()'); pg.wait_for_timeout(6000); f = frame(pg, '#items .cell'); ok('生鏽的劍' in f.inner_text('#items'), '重新載入進度還在')
    pg.evaluate("() => { [...document.querySelectorAll('#chat .message-item')].slice(1).forEach(x => x.remove()); }"); pg.wait_for_timeout(5000)
    ok(not f.is_visible('#modal') and '生鏽的劍' in f.inner_text('#items'), '只剩開場白時先不清，等歷史載完')
    f.wait_for_selector('#wpNew', timeout=15000); f.click('#wpNew'); ok(f.is_visible('#cfName') and f.input_value('#cfName') == '', '6 秒後詢問，選重新登記：回到空白登記表（0.4.8 起不帶上一局資料）')
    f.evaluate("() => { document.querySelector('#modal').hidden = true; }"); f.click('[data-a="menu"]'); f.click('#mOld'); f.wait_for_selector('[data-old]'); f.click('[data-old="0"]'); pg.wait_for_timeout(800); ok('生鏽的劍' in f.inner_text('#items'), '找回先前的角色')
    # 格式飄掉、沒附帳目
    pg, f = start(b, 'conv-F'); reg(f); pg.wait_for_timeout(5500)
    f.click('#npcAdd'); f.fill('#naName', '灰袍男子'); f.click('#naGo'); ok('灰袍男子' in f.inner_text('#npcs'), '補登人物')
    f.click('#npcs summary'); f.click('[data-dead]'); f.click('#ngGo'); ok('已身亡' in f.text_content('#npcs'), '標記已故')
    f.click('#meAvatar'); f.click('[data-pic="player_f"]'); ok('player_f' in f.evaluate("document.querySelector('#meAvatar img')?.src || WG.img.player({pic:'player_f'})"), '換頭像')
    pg.evaluate("""() => { var c = document.querySelector('#chat'), u = [...c.querySelectorAll('.is-user')].pop().cloneNode(true), a = document.createElement('div'); a.className = 'message-item is-ai'; a.innerHTML = '<div class="message-bubble">你把劍放進收購窗口，系統顯示成交，98,000 pt 入帳。</div>'; (u.querySelector('.message-bubble') || u).textContent = '賣掉它'; c.appendChild(u); c.appendChild(a); }""")
    pg.wait_for_timeout(9000); ok('98,000 pt 入帳' in f.inner_text('#stream'), '沒包標籤的正文照樣顯示')
    f.fill('#input', '繼續走'); f.press('#input', 'Enter'); pg.wait_for_timeout(1500); s = pg.evaluate('SENT')[-1]
    ok('沒有附 wg 區塊' in s and 'hc-btn' in s and '灰袍男子' in s, '下一則訊息提醒格式、請補帳目，並告知人物更正')
    # 撿到東西沒登記：下一則請 AI 補
    pg, f = start(b, 'conv-G'); reg(f); pg.wait_for_timeout(5500)
    pg.evaluate("""() => { var c = document.querySelector('#chat'), u = [...c.querySelectorAll('.is-user')].pop().cloneNode(true), a = document.createElement('div'); a.className = 'message-item is-ai'; a.innerHTML = '<div class="message-bubble"><p class="hc-st">異世界第3天｜傍晚｜達利亞・市集邊緣</p><p class="hc-p">你蹲下來，撿起一枚藍色徽章。</p><hc-btn send="繼續">繼續</hc-btn><pre><code class="language-wg">{"protocol":"wg/v1","events":[{"type":"time","add":"1小時"}]}</code></pre></div>'; (u.querySelector('.message-bubble') || u).textContent = '撿起徽章'; c.appendChild(u); c.appendChild(a); }""")
    pg.wait_for_timeout(9000); f.fill('#input', '繼續走'); f.press('#input', 'Enter'); pg.wait_for_timeout(1500); s = pg.evaluate('SENT')[-1]
    ok('沒有登記入手' in s and '藍色徽章' in s, '撿到沒登記：下一則訊息請 AI 補')
    ok(f.locator('#stream .sc img').count() >= 2 and 'img/sc/' in f.locator('#stream .sc img').first.get_attribute('src'), '換地點時劇情上方有場景圖')
    f.click('[data-a="menu"]'); f.uncheck('#mSc'); pg.wait_for_timeout(300); ok(f.locator('#stream .sc').count() == 0, '可以關掉場景圖'); f.check('#mSc'); pg.wait_for_timeout(300); ok(f.locator('#stream .sc').count() >= 2, '再打開')
    # 封鎖儲存
    pg, f = start(b, 'conv-B', init="""if (window !== window.top) ['indexedDB','localStorage'].forEach(function (k) { Object.defineProperty(window, k, { get: function () { throw new DOMException('blocked', 'SecurityError'); } }); });""")
    reg(f); pg.wait_for_timeout(3500); f.evaluate('location.reload()'); f = frame(pg, '#items .cell'); ok('生鏽的劍' in f.inner_text('#items'), '瀏覽器封鎖儲存：從頁面備份讀回')
    # 手機
    pg, f = start(b, 'conv-M', (390, 800)); shot(pg, 'm_form'); f.evaluate("document.querySelector('#mBody').scrollTop=9999"); ok(f.evaluate('document.documentElement.scrollWidth') <= 390, '手機表單沒有橫向溢出')
    reg(f); pg.wait_for_timeout(2500); shot(pg, 'm_mid'); f.click('[data-m="left"]'); shot(pg, 'm_left'); f.click('[data-m="right"]'); shot(pg, 'm_right'); ok(f.evaluate('document.documentElement.scrollWidth') <= 390, '手機三頁沒有橫向溢出')
    # 展示模式
    pg = b.new_page(viewport={'width': 1366, 'height': 820}); pg.on('pageerror', lambda e: errs.append(str(e))); pg.goto('http://127.0.0.1:8766/')
    pg.click('#cfModel'); pg.wait_for_selector('.ltm-ln'); shot(pg, 'model'); pg.click('.ltm-ln[data-f="DeepSeek V4 Flash"]'); pg.wait_for_timeout(800)
    ok('DeepSeek V4 Flash' in pg.inner_text('#top') and 'DeepSeek V4 Flash' in pg.inner_text('#cfModel'), '展示模式可以選模型')
    b.close()
srv.shutdown(); print('錯誤：', errs or '無'); print('全部通過：%d 項' % n if not errs else '有錯誤')
