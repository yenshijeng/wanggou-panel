/* 產生版面規則 loader/rules.json。用法：node tools/build-rules.js
   規則只放一小段載入碼，之後改面板只要 push，不必重送版面規則（每 10 分鐘換一次快取參數）。 */
var fs = require('fs'), path = require('path');
var out = path.join(__dirname, '..', 'loader/rules.json');
var LOADER = 'https://yenshijeng.github.io/wanggou-panel/loader/loader.js';
var js = "this.onerror=null;window.WG_MODE='all';if(!window.WGP&&!document.getElementById('wg-ld')){var s=document.createElement('script');s.id='wg-ld';s.src='" + LOADER + "?v='+Math.floor(Date.now()/600000);s.onload=function(){s.remove()};s.onerror=function(){s.remove()};document.head.appendChild(s)}";
fs.writeFileSync(out, JSON.stringify([
  { id: 'wg-panel', name: '異世界網購面板載入器', find: '[[WG_PANEL]]', replace: '<span hidden></span><img src="data:," alt="" style="display:none" onerror="' + js + '">', enabled: true },
  { id: 'wg-state', name: '面板狀態摺疊', find: '/\\[\\[WG\\]\\][\\s\\S]*?\\[\\[\\/WG\\]\\]/g', replace: '🧭 已附面板狀態', enabled: true },
  { id: 'wg-tail', name: '隱藏面板提醒句', find: '/（以上是面板狀態[\\s\\S]*?）/g', replace: '', enabled: true },
  { id: 'wg-ev', name: '藏起 AI 的 wg 事件區塊', find: '/```wg\\s*([\\s\\S]*?)```/g', replace: '<div class="wg-ev" style="display:none">$1</div>', enabled: true }
], null, 2));
console.log('寫入 loader/rules.json', fs.statSync(out).size, 'bytes');
