// 시간대·계절 확인: node atmos.cjs <game> <three> <out>  (숲섬 앞에서 계절 4 × 시간 4 = 16장)
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const [ROOT, NM, OUT] = process.argv.slice(2); const MIME = { '.js': 'text/javascript', '.html': 'text/html' };
const srv = http.createServer((q, r) => { const p = q.url.split('?')[0]; const f = path.join(ROOT, p === '/' ? 'index.html' : p); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); }).listen(8795);
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 960, height: 540 } });
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', rt => rt.fulfill({ body: fs.readFileSync(path.join(NM, rt.request().url().split('three@0.170.0/')[1])), contentType: 'text/javascript' }));
  await pg.route('https://fonts.googleapis.com/**', rt => rt.fulfill({ body: '', contentType: 'text/css' }));
  const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.goto('http://localhost:8795/?skipintro'); await pg.waitForSelector('#start'); await pg.waitForTimeout(6000); await pg.click('#start'); await pg.waitForTimeout(800);
  const I = await pg.evaluate(async () => { const m = await import('./isle.js'); for (let r = 1; r < 8; r++) for (let a = -r; a <= r; a++) for (let c = -r; c <= r; c++) { const I = m.isleAt(a, c); if (I && I.type === 'forest') return { x: I.x, z: I.z, R: I.R }; } });
  await pg.evaluate(I => { const S = window.__raft; S.x = I.x; S.z = I.z + I.R + 9; S.vx = S.vz = 0; S.hd = Math.PI; }, I);
  await pg.waitForTimeout(2500);
  const names = ['spring', 'summer', 'autumn', 'winter'], times = [.06, .25, .5, .75];
  for (let s = 0; s < 4; s++) for (let t = 0; t < 4; t++) {
    await pg.evaluate(([s, t]) => { const A = window.__ATM; A.st.day = s * 3; A.st.p = t; A.update(0, true); }, [s, [.06, .25, .5, .75][t]]);
    await pg.waitForTimeout(1500); await pg.screenshot({ path: path.join(OUT, `${names[s]}_${t}.png`) });
  }
  console.log('errors', JSON.stringify(errs.slice(0, 5))); await b.close(); srv.close();
})();
