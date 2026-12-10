// 시점 확인: 3인칭 확대/축소, 1인칭. node view.cjs <game> <three> <out>
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const [ROOT, NM, OUT] = process.argv.slice(2); const MIME = { '.js': 'text/javascript', '.html': 'text/html' };
const srv = http.createServer((q, r) => { const p = q.url.split('?')[0]; const f = path.join(ROOT, p === '/' ? 'index.html' : p); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); }).listen(8794);
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 960, height: 540 } });
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', rt => rt.fulfill({ body: fs.readFileSync(path.join(NM, rt.request().url().split('three@0.170.0/')[1])), contentType: 'text/javascript' }));
  await pg.route('https://fonts.googleapis.com/**', rt => rt.fulfill({ body: '', contentType: 'text/css' }));
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://localhost:8794/?skipintro'); await pg.waitForSelector('#start'); await pg.waitForTimeout(6000); await pg.click('#start'); await pg.waitForTimeout(800);
  const I = await pg.evaluate(async () => { const m = await import('./isle.js'); for (let r = 1; r < 8; r++) for (let a = -r; a <= r; a++) for (let c = -r; c <= r; c++) { const I = m.isleAt(a, c); if (I && I.type === 'forest') return { x: I.x, z: I.z, R: I.R }; } });
  await pg.evaluate(I => { const S = window.__raft; S.x = I.x; S.z = I.z + I.R + 9; S.vx = S.vz = 0; S.hd = Math.PI; }, I);
  await pg.waitForTimeout(4000); await pg.screenshot({ path: path.join(OUT, 'v_tp.png') });
  await pg.mouse.move(480, 270); for (let i = 0; i < 6; i++) { await pg.mouse.wheel(0, -200); await pg.waitForTimeout(80); } await pg.waitForTimeout(1500); await pg.screenshot({ path: path.join(OUT, 'v_zoomin.png') });
  for (let i = 0; i < 12; i++) { await pg.mouse.wheel(0, 200); await pg.waitForTimeout(80); } await pg.waitForTimeout(1500); await pg.screenshot({ path: path.join(OUT, 'v_zoomout.png') });
  await pg.click('#view'); await pg.waitForTimeout(2500); await pg.screenshot({ path: path.join(OUT, 'v_fp.png') });
  await pg.mouse.move(480, 300); await pg.mouse.down(); for (let k = 1; k <= 10; k++) { await pg.mouse.move(480 - k * 25, 300 + k * 6); await pg.waitForTimeout(30); } await pg.mouse.up(); await pg.waitForTimeout(1500); await pg.screenshot({ path: path.join(OUT, 'v_fp_look.png') });
  console.log('errors', JSON.stringify(errs.slice(0, 4))); await b.close(); srv.close();
})();
