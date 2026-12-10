// 섬 종류별 화면: node isles.cjs <game 폴더> <three 폴더> <출력 폴더> [접두사]
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const [ROOT, NM, OUT, PRE = 'isle'] = process.argv.slice(2); const MIME = { '.js': 'text/javascript', '.html': 'text/html' };
const srv = http.createServer((q, r) => { const p = q.url.split('?')[0]; const f = path.join(ROOT, p === '/' ? 'index.html' : p); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); }).listen(8793);
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 960, height: 540 } });
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', rt => rt.fulfill({ body: fs.readFileSync(path.join(NM, rt.request().url().split('three@0.170.0/')[1])), contentType: 'text/javascript' }));
  await pg.route('https://fonts.googleapis.com/**', rt => rt.fulfill({ body: '', contentType: 'text/css' }));
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://localhost:8793/?skipintro'); await pg.waitForSelector('#start'); await pg.waitForTimeout(6000); await pg.click('#start'); await pg.waitForTimeout(800);
  await pg.addStyleTag({ content: 'body > *:not(#c){visibility:hidden !important}' });
  const L = await pg.evaluate(async () => { const m = await import('./isle.js'); const got = {}; for (let r = 1; r < 8; r++) for (let a = -r; a <= r; a++) for (let c = -r; c <= r; c++) { const I = m.isleAt(a, c); if (I && !got[I.lh ? 'lh' : I.type]) got[I.lh ? 'lh' : I.type] = { x: I.x, z: I.z, R: I.R }; } return got; });
  for (const [k, I] of Object.entries(L)) {
    await pg.evaluate(I => { const S = window.__raft; S.x = I.x - 4; S.z = I.z + I.R + 10; S.vx = S.vz = 0; S.hd = Math.PI; }, I);
    await pg.waitForTimeout(5000); await pg.screenshot({ path: path.join(OUT, `${PRE}_${k}.png`) }); console.log('shot', k);
  }
  console.log('errors', JSON.stringify(errs.slice(0, 4))); await b.close(); srv.close();
})();
