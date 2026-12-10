// 도입부 확인: node intro.cjs <game 폴더> <three 패키지 폴더> <출력 폴더> t1 t2 ...
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const [ROOT, NM, OUT, ...TS] = process.argv.slice(2);
const MIME = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css' };
const srv = http.createServer((q, r) => { const p = q.url.split('?')[0]; const f = path.join(ROOT, p === '/' ? 'index.html' : p); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); }).listen(8791);
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 960, height: 540 } });
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', rt => rt.fulfill({ body: fs.readFileSync(path.join(NM, rt.request().url().split('three@0.170.0/')[1])), contentType: 'text/javascript' }));
  await pg.route('https://fonts.googleapis.com/**', rt => rt.fulfill({ body: '', contentType: 'text/css' }));
  const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.goto('http://localhost:8791/'); await pg.waitForSelector('#start', { timeout: 60000 }); await pg.waitForTimeout(6000);
  await pg.click('#start'); await pg.waitForTimeout(500);
  for (const t of TS) { await pg.evaluate(t => { window.__INTRO.freeze = +t; }, t); await pg.waitForTimeout(1800); await pg.screenshot({ path: path.join(OUT, 'i_' + t + '.png') }); console.log('shot', t, errs.length ? errs.slice(0, 3) : 'ok'); }
  console.log('errors', JSON.stringify(errs.slice(0, 6))); await b.close(); srv.close();
})();
