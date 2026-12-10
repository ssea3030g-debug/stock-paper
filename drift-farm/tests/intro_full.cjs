// 도입부를 실시간으로 끝까지 재생해 종료·이어짐을 확인: node intro_full.cjs <game 폴더> <three 폴더> <출력 폴더>
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const [ROOT, NM, OUT] = process.argv.slice(2); const MIME = { '.js': 'text/javascript', '.html': 'text/html' };
const srv = http.createServer((q, r) => { const p = q.url.split('?')[0]; const f = path.join(ROOT, p === '/' ? 'index.html' : p); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); }).listen(8792);
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const pg = await b.newPage({ viewport: { width: 640, height: 360 } });
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', rt => rt.fulfill({ body: fs.readFileSync(path.join(NM, rt.request().url().split('three@0.170.0/')[1])), contentType: 'text/javascript' }));
  await pg.route('https://fonts.googleapis.com/**', rt => rt.fulfill({ body: '', contentType: 'text/css' }));
  const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.goto('http://localhost:8792/'); await pg.waitForSelector('#start', { timeout: 60000 }); await pg.waitForTimeout(6000);
  await pg.click('#start'); const t0 = Date.now(); let last = -1;
  while (Date.now() - t0 < 140000) { const st = await pg.evaluate(() => ({ a: window.__INTRO.active, t: window.__INTRO.t })); if (Math.floor(st.t / 10) !== last) { last = Math.floor(st.t / 10); console.log('intro t', st.t.toFixed(1), 'active', st.a); } if (!st.a) break; await pg.waitForTimeout(1000); }
  await pg.waitForTimeout(1500); await pg.screenshot({ path: path.join(OUT, 'i_after.png') });
  console.log('body.intro', await pg.evaluate(() => document.body.classList.contains('intro')), 'errors', JSON.stringify(errs.slice(0, 5))); await b.close(); srv.close();
})();
