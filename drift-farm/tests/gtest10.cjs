const { chromium } = require('playwright');
const http = require('http'), fs = require('fs');
const ROOT = '/tmp/claude-0/s/795240434795/scratchpad/game', NM = '/root/lemo-opuscar/node_modules/three/';
const srv = http.createServer((q, r) => { let p = q.url.split('?')[0]; const f = p === '/' ? ROOT + '/index.html' : ROOT + p; if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : 'text/html' }); r.end(fs.readFileSync(f)); }).listen(8773);
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 412, height: 860 } });
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', rt => rt.fulfill({ body: fs.readFileSync(NM + rt.request().url().split('three@0.170.0/')[1]), contentType: 'text/javascript' }));
  await pg.route('https://fonts.googleapis.com/**', rt => rt.fulfill({ body: '', contentType: 'text/css' }));
  const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.goto('http://localhost:8773/'); await pg.waitForTimeout(7000);
  if (errs.length) { console.log('early errors', JSON.stringify(errs)); }
  await pg.click('#start'); await pg.waitForTimeout(800); await pg.screenshot({ path: 'b0.png' });
  const I = await pg.evaluate(async () => { const m = await import('./isle.js'); let best = null; for (let a = -3; a <= 3; a++) for (let c = -3; c <= 3; c++) { const I = m.isleAt(a, c); if (I && I.lh && (!best || Math.hypot(I.x, I.z) < Math.hypot(best.x, best.z))) best = I; } return { x: I = best, y: 0 }.x; });
  console.log('isle', I.name, I.type, I.x.toFixed(1), I.z.toFixed(1), I.R.toFixed(1));
  const L = await pg.evaluate(async () => { const m = await import('./isle.js'); const out = [];
    for (const ty of ['rocky', 'forest']) { let best = null; for (let a = -4; a <= 4; a++) for (let c = -4; c <= 4; c++) { const I = m.isleAt(a, c); if (I && I.type === ty && !I.lh && I.trail && (!best || Math.hypot(I.x, I.z) < Math.hypot(best.x, best.z))) best = I; }
      const p = best.trail.pts[0], a = Math.atan2(p[1], p[0]); out.push({ name: best.name, x: best.x + p[0] + Math.cos(a) * 4.5, z: best.z + p[1] + Math.sin(a) * 4.5, hd: a + Math.PI }); } return out; });
  const T = await pg.evaluate(async () => { const m = await import('./isle.js'); let best = null; for (let a = -4; a <= 4; a++) for (let c = -4; c <= 4; c++) { const I = m.isleAt(a, c); if (I && I.type === 'rocky' && !I.lh && I.trail && (!best || Math.hypot(I.x, I.z) < Math.hypot(best.x, best.z))) best = I; }
    const p = best.trail.pts; return { x: best.x, z: best.z, p }; });
  { const p0 = T.p[0], a = Math.atan2(p0[1], p0[0]); await pg.evaluate(([T, a]) => { const S = window.__raft; S.x = T.x + T.p[0][0] + Math.cos(a) * 3.2; S.z = T.z + T.p[0][1] + Math.sin(a) * 3.2; S.hd = a; }, [T, a]); }
  await pg.waitForTimeout(2500); await pg.keyboard.press('f'); await pg.waitForTimeout(300);
  for (const [k, u] of [[0, .3], [1, .5], [1, 1]]) { await pg.evaluate(([T, k, u]) => { const F = window.__F, A = T.p[k], B = T.p[k + 1]; F.x = T.x + A[0] + (B[0] - A[0]) * u; F.z = T.z + A[1] + (B[1] - A[1]) * u; }, [T, k, u]); await pg.waitForTimeout(2200); await pg.screenshot({ path: 'f' + k + u + '.png' }); }
  await pg.mouse.move(80, 350); await pg.mouse.down(); for (let k = 1; k <= 10; k++) { await pg.mouse.move(80 + k * 25, 350); await pg.waitForTimeout(30); } await pg.mouse.up(); await pg.waitForTimeout(900); await pg.screenshot({ path: 'f9.png' });
  let i = 0; for (const P of L) { console.log(P.name); await pg.evaluate(P => { const S = window.__raft; S.x = P.x; S.z = P.z; S.vx = S.vz = 0; S.hd = P.hd; }, P); await pg.waitForTimeout(3500); await pg.screenshot({ path: 'e' + (i++) + '.png' }); }
  console.log('errors', JSON.stringify(errs)); await b.close(); srv.close();
})();
