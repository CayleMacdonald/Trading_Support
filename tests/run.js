/* Automatic checks for Gold Diggers FX. Run:  cd tests && npm install && npx playwright install chromium && npm test
   It opens the app in a hidden browser with fake prices (no internet needed) and checks the important behaviour.
   Each line printed is PASS or FAIL. Nothing here is loaded by the live website. */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), http = require('http');
const ROOT = path.join(__dirname, '..');
const LWC = path.join(path.dirname(require.resolve('lightweight-charts/package.json')), 'dist', 'lightweight-charts.standalone.production.js');
const TYPES = { js: 'text/javascript', css: 'text/css', html: 'text/html', png: 'image/png', json: 'application/json' };
let pass = 0, fail = 0;
const ok = (c, name, extra) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + name + (c || !extra ? '' : '  -> ' + extra)); };

const server = http.createServer((q, res) => {
  const n = q.url.split('?')[0].slice(1) || 'index.html', f = path.join(ROOT, n);
  fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': TYPES[n.split('.').pop()] || 'text/plain' }); res.end(d); });
});
const STUB = "window.supabase={createClient:(u,k,o)=>({auth:{getSession:async()=>({data:{session:(o&&o.auth&&o.auth.storage&&o.auth.storage.getItem('sb-test'))?{user:{id:'u',email:'a@b.c'}}:null}}),onAuthStateChange(){},signInWithPassword:async()=>({error:null}),signOut:async()=>{}}})};";

async function page(browser, base, { auth = false } = {}) {
  const pg = await browser.newPage({ viewport: { width: 1300, height: 900 } }); pg.errs = [];
  pg.on('pageerror', e => pg.errs.push(e.message));
  await pg.route('**/*', r => {
    const u = r.request().url();
    if (u.endsWith('auth-config.js') && !auth) return r.fulfill({ contentType: 'text/javascript', body: 'window.GDFX=null' });
    if (u.startsWith(base)) return r.continue();
    if (/supabase/.test(u) && /\.js/.test(u)) return r.fulfill({ contentType: 'text/javascript', body: STUB });
    if (/lightweight-charts/.test(u)) return r.fulfill({ path: LWC, contentType: 'text/javascript' });
    return r.abort();                                   // no real network in tests
  });
  return pg;
}
const seedCandles = pg => pg.evaluate(() => {
  const mk = st => { let p = 1.05, b = []; const t0 = Math.floor(Date.now() / 1000) - st * 300; for (let i = 0; i < 300; i++) { const o = p; p = p * (1 + 0.0006 + Math.sin(i / 7) * 0.0004); b.push({ time: t0 + i * st, open: o, high: Math.max(o, p) * 1.0004, low: Math.min(o, p) * 0.9996, close: p }); } return b; };
  [['1h', 3600], ['4h', 14400], ['1d', 86400], ['1w', 604800]].forEach(([k, s]) => acache.set('EUR/USD|' + k, { b: mk(s), t: Date.now() + 1e9 }));
});

(async () => {
  await new Promise(r => server.listen(0, r)); const base = 'http://localhost:' + server.address().port;
  const br = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});

  /* 1. app loads */
  let pg = await page(br, base); await pg.goto(base + '/'); await pg.waitForTimeout(2200);
  ok(pg.errs.length === 0, 'app loads with no JavaScript errors', pg.errs.join(' | '));
  const ids = await pg.evaluate(() => ['price', 'main', 'tfs', 'side', 'rAsk', 'rDesk', 'askP', 'deskP', 'rAI', 'sideTog', 'liveBadge'].filter(i => !document.getElementById(i)));
  ok(ids.length === 0, 'key page elements exist', ids.join(','));
  const tfs = await pg.evaluate(() => [...document.querySelectorAll('#tfs [data-tf]')].map(b => b.dataset.tf).join(','));
  ok(/M1.*M5.*M15.*M30.*H1.*H4.*D1.*W1.*MN1/.test(tfs), 'all timeframes visible in the toolbar', tfs);

  /* 2. badge + tab title */
  const badge = () => pg.evaluate(() => document.getElementById('liveBadge').innerText);
  ok(await badge() === 'SIMULATED', 'badge says SIMULATED when feeds are unreachable', await badge());
  await pg.evaluate(() => { demoOff(); prov = 'binance'; tickFx(1.1); }); await pg.waitForTimeout(1300);
  ok(await badge() === 'LIVE', 'badge says LIVE right after a real tick', await badge());
  await pg.evaluate(() => { prov = 'idx'; }); await pg.waitForTimeout(1300);
  ok(await badge() === 'DELAYED', 'badge says DELAYED for the index feed', await badge());
  ok(/^EUR\/USD [\d.]+ [▲▼]/.test(await pg.title()), 'browser tab title shows pair, price and direction', await pg.title());

  /* 3. switching markets keeps the chart in view */
  await pg.evaluate(() => { mainC.priceScale('right').applyOptions({ autoScale: false }); mainC.timeScale().scrollToPosition(-300, false); });
  for (const p of ['XAU/USD', 'US30', 'USD/JPY']) {
    await pg.evaluate(p => document.querySelector('[data-pair="' + p + '"]').click(), p); await pg.waitForTimeout(1200);
    const v = await pg.evaluate(() => { const y = activeSeries().priceToCoordinate(data[data.length - 1].close); return { y, h: document.getElementById('main').clientHeight }; });
    ok(v.y != null && v.y > 0 && v.y < v.h, 'after switching to ' + p + ' the last price is on screen', JSON.stringify(v));
  }

  /* 4. Ask AI report */
  await pg.goto(base + '/'); await pg.waitForTimeout(1500); await seedCandles(pg);
  await pg.evaluate(() => { askRun('Analyse EUR/USD on the 4h'); document.getElementById('askP').classList.remove('hidden'); }); await pg.waitForTimeout(900);
  const rep = await pg.evaluate(() => ({ txt: document.getElementById('askO').innerText, copy: lastTxt, hist: JSON.parse(localStorage.getItem('fxhist') || '[]').length }));
  ok(/confidence/i.test(rep.txt) && /\/ 100/.test(rep.txt), 'Ask AI report shows a confidence score');
  ok(/financial advice/.test(rep.txt) && /financial advice/.test(rep.copy), 'report and copied text carry the disclaimer');
  ok(rep.hist >= 1, 'report is logged to signal history');

  /* 5. Tools desk */
  await pg.evaluate(() => document.getElementById('rDesk').click()); await pg.waitForTimeout(500);
  const bt = await pg.evaluate(() => document.querySelectorAll('#dkBody .dk-t tr').length);
  ok(bt >= 7, 'backtest lists all six strategies', String(bt));
  await pg.evaluate(() => document.querySelector('[data-tab="jr"]').click());
  await pg.fill('#dkj_entry', '1.1000'); await pg.fill('#dkj_sl', '1.0950'); await pg.fill('#dkj_tp', '1.1100');
  await pg.evaluate(() => document.querySelector('[data-a="jadd"]').click()); await pg.waitForTimeout(200);
  await pg.fill('[data-jx]', '1.1100'); await pg.evaluate(() => document.querySelector('[data-a="jclose"]').click()); await pg.waitForTimeout(200);
  ok(/2\.00 R/.test(await pg.evaluate(() => document.getElementById('dkBody').innerText)), 'journal: a 50-pip stop and 100-pip win is +2.00 R');
  await pg.evaluate(() => document.querySelector('[data-tab="rk"]').click()); await pg.evaluate(() => document.querySelector('[data-a="rlong"]').click()); await pg.waitForTimeout(400);
  const r0 = await pg.evaluate(() => deskRisk().sl);
  const pos = await pg.evaluate(() => { const r = document.getElementById('main').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + activeSeries().priceToCoordinate(deskRisk().sl) }; });
  await pg.mouse.move(pos.x, pos.y); await pg.mouse.down(); await pg.mouse.move(pos.x, pos.y + 25, { steps: 5 }); await pg.mouse.up();
  ok(await pg.evaluate(() => deskRisk().sl) !== r0, 'risk tool: dragging the stop line moves it');

  /* 6. old saved drawings move to the new timeframe names */
  const mg = await page(br, base);
  await mg.addInitScript(() => { if (!localStorage.getItem('seeded')) { localStorage.setItem('seeded', '1'); localStorage.setItem('fxdraws', JSON.stringify({ 'EUR/USD|1H': [{ type: 'hline' }], 'XAU/USD|1M': [{ type: 'hline' }], 'EUR/USD|H4': [{ type: 'hline' }] })); } });
  await mg.goto(base + '/'); await mg.waitForTimeout(1500);
  const keys = await mg.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('fxdraws'))).sort().join(','));
  ok(keys === 'EUR/USD|H1,EUR/USD|H4,XAU/USD|H4', 'old drawings are renamed to the new timeframes', keys);

  /* 7. login: remember is opt-in; sign-in required */
  const lg = await page(br, base, { auth: true }); await lg.goto(base + '/login.html'); await lg.waitForTimeout(700);
  const at = () => lg.evaluate(() => [siU.getAttribute('autocomplete'), siP.getAttribute('autocomplete'), siR.checked].join());
  ok(await at() === 'off,new-password,false', 'login: remember is off by default and autofill is off', await at());
  await lg.check('#siR'); ok(await at() === 'username,current-password,true', 'login: ticking remember turns autofill on', await at());
  const gate = await page(br, base, { auth: true }); await gate.goto(base + '/index.html'); await gate.waitForTimeout(1800);
  ok(/login\.html/.test(gate.url()), 'app sends you to the login page when you are not signed in', gate.url());
  await gate.evaluate(() => sessionStorage.setItem('sb-test', '1')); await gate.goto(base + '/index.html'); await gate.waitForTimeout(1800);
  ok(/index\.html/.test(gate.url()), 'a signed-in tab stays in the app', gate.url());


  /* 8. trader dashboard */
  const fsx = require('fs'), xlsxJs = fsx.readFileSync(require.resolve('xlsx/dist/xlsx.full.min.js'));
  const dp = await br.newPage({ viewport: { width: 1360, height: 900 } }); const derr = [];
  dp.on('pageerror', e => derr.push(e.message));
  await dp.route('**/cdn.jsdelivr.net/npm/xlsx**', r => r.fulfill({ body: xlsxJs, contentType: 'application/javascript' }));
  await dp.goto(base + '/dashboard.html'); await dp.waitForSelector('#lb tbody tr', { timeout: 8000 }); await dp.waitForTimeout(400);
  const D = () => dp.evaluate(() => ({ n: kTrades.textContent, net: kNet.textContent, lb: document.querySelectorAll('#lb tbody tr').length, svg: document.querySelectorAll('.viz svg').length, log: document.querySelectorAll('#log tbody tr').length }));
  let d0 = await D();
  ok(d0.lb === 10 && d0.svg >= 7 && d0.log === 15 && /^[+−]\$/.test(d0.net), 'dashboard: loads data/trades.xlsx with 10 traders, charts and a trade log', JSON.stringify(d0));
  await dp.selectOption('#fTrader', 'Thabo M.'); await dp.waitForTimeout(250);
  const d1 = await D(); ok(d1.n !== d0.n && d1.lb === 10, 'dashboard: choosing a trader changes the figures but keeps the leaderboard', d1.n);
  await dp.click('#fReset'); await dp.click('#presets [data-p="7"]'); await dp.waitForTimeout(250);
  const d2 = await D(); ok(+d2.n.replace(/,/g, '') < +d0.n.replace(/,/g, ''), 'dashboard: the 7-day filter shows fewer trades', d2.n);
  await dp.click('#fReset'); await dp.click('.tbtn[data-t="ins"]'); await dp.waitForTimeout(150);
  ok(await dp.evaluate(() => !!document.querySelector('.tview table tbody tr')), 'dashboard: the Table button shows the chart as a table');
  await dp.setInputFiles('#upFile', { name: 't.csv', mimeType: 'text/csv', buffer: Buffer.from('Trader,Instrument,Side,Timeframe,Lots,EntryTime,ExitTime,Profit\nAnna,EURUSD,Buy,H1,0.1,2026-01-05 10:00,2026-01-05 12:00,50\nAnna,XAU/USD,Sell,M15,0.2,2026-01-06 09:00,2026-01-06 09:30,-20\n') });
  await dp.waitForTimeout(600); const d3 = await D();
  ok(d3.n === '2' && d3.lb === 1 && /\$30\.00/.test(d3.net), 'dashboard: uploading your own file replaces the data', JSON.stringify(d3));
  ok(!derr.length, 'dashboard: no script errors', derr.join('|'));

  await br.close(); server.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})();
