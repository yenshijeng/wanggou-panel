/* 產生 js/zh.js 裡的字表與專名表：node tools/gen_zh.js <opencc-js 路徑> <世界書 json> */
const set0 = [];
const fs = require('fs'), O = require(process.argv[2] + '/dist/umd/full.js');
const conv = O.Converter({ from: 'tw', to: 'cn' });
const FIX = { 著: '着', 乾: '干', 妳: '你', 牠: '它', 瞭: '了', 藉: '借', 於: '于', 裡: '里', 裏: '里', 麼: '么', 隻: '只', 嚐: '尝', 週: '周', 佔: '占', 祕: '秘', 臺: '台', 徵: '征', 鍾: '钟', 鬍: '胡', 鬚: '须', 餘: '余', 捨: '舍', 準: '准', 製: '制', 錶: '表', 噁: '恶', 麵: '面', 纔: '才' };
let A = '', B = '';
for (let i = 0x4e00; i <= 0x9fff; i++) { const c = String.fromCharCode(i); if (c === '么') continue; const d = FIX[c] || conv(c); if (d !== c && [...d].length === 1 && d.length === 1) { A += c; B += d; } }
let s = fs.readFileSync(__dirname + '/../js/zh.js', 'utf8');
s = s.replace(/var A = '[^']*'/, "var A = '" + A + "'").replace(/, B = '[^']*'/, ", B = '" + B + "'").replace(/var GL = '[^']*'/, "var GL = ''");
global.window = global; global.WG = {};
eval(fs.readFileSync(__dirname + '/../js/s2t.js', 'utf8')); eval(s);
'香格里拉|達利亞|生鏽的劍|帶鞘小刀|板甲'.split('|').forEach(x => set0.push(x));
const wb = JSON.parse(fs.readFileSync(process.argv[3], 'utf8')), set = new Set(set0);
wb.forEach(e => { const ks = [].concat(e.keywords || e.keys || [], e.secondaryKeywords || []); ks.push(String(e.name || '').replace(/^[A-Z]\d+\s*/, '')); ks.forEach(k => String(k).split(/[\/／、,，|｜（）()・·\s]+/).forEach(x => { if (x.length > 1 && x.length <= 10 && /[一-鿿]/.test(x)) set.add(x); })); });
const bad = [...set].filter(n => WG.toHant(WG.t2s(n)) !== n);
s = s.replace("var GL = ''", "var GL = '" + bad.join('|') + "'");
fs.writeFileSync(__dirname + '/../js/zh.js', s); console.log('字表', A.length, '專名', set.size, '需要對照', bad.length, bad.slice(0, 80).join(' '));
