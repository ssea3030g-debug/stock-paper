const { chromium } = require('playwright');
const http = require('http'), fs = require('fs');
const ROOT = '/tmp/claude-0/s/795240434795/scratchpad/game', NM = '/root/lemo-opuscar/node_modules/three/';
const srv = http.createServer((q, r) => { let p = q.url.split('?')[0]; const f = p === '/' ? ROOT + '/index.html' : ROOT + p; if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : 'text/html' }); r.end(fs.readFileSync(f)); }).listen(8772);
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 412, height: 860 } });
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', rt => rt.fulfill({ body: fs.readFileSync(NM + rt.request().url().split('three@0.170.0/')[1]), contentType: 'text/javascript' }));
  await pg.route('https://fonts.googleapis.com/**', rt => rt.fulfill({ body: '', contentType: 'text/css' }));
  const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.goto('http://localhost:8772/'); await pg.waitForTimeout(7000);
  if (errs.length) { console.log('early errors', JSON.stringify(errs)); }
  await pg.click('#start'); await pg.waitForTimeout(800); await pg.screenshot({ path: 'b0.png' });
  const I = await pg.evaluate(async () => { const m = await import('./isle.js'); let best = null; for (let a = -3; a <= 3; a++) for (let c = -3; c <= 3; c++) { const I = m.isleAt(a, c); if (I && I.lh && (!best || Math.hypot(I.x, I.z) < Math.hypot(best.x, best.z))) best = I; } return { x: I = best, y: 0 }.x; });
  console.log('isle', I.name, I.type, I.x.toFixed(1), I.z.toFixed(1), I.R.toFixed(1));
  const P = await pg.evaluate(async () => { const m = await import('./isle.js'); let best = null; for (let a = -3; a <= 3; a++) for (let c = -3; c <= 3; c++) { const I = m.isleAt(a, c); if (I && I.lh && (!best || Math.hypot(I.x, I.z) < Math.hypot(best.x, best.z))) best = I; }
    const I = best, e = I.R * m.prof(I, I.lp.a); return { name: I.name, x: I.x, z: I.z, a: I.lp.a, e, lx: I.lp.x, lz: I.lp.z }; });
  console.log('isle', JSON.stringify(P));
  // 1. raft jammed into the shallows: can it back off?
  await pg.evaluate(P => { const S = window.__raft; S.x = P.x + Math.cos(P.a) * (P.e - .3); S.z = P.z + Math.sin(P.a) * (P.e - .3); S.vx = S.vz = 0; S.hd = P.a; }, P);
  await pg.waitForTimeout(2500); const s0 = await pg.evaluate(() => [window.__raft.x, window.__raft.z]);
  for (const k of ['s', 'd', 'w', 'a']) { await pg.keyboard.down(k); await pg.waitForTimeout(1500); await pg.keyboard.up(k); }
  const s1 = await pg.evaluate(() => [window.__raft.x, window.__raft.z]); console.log('raft moved', Math.hypot(s1[0] - s0[0], s1[1] - s0[1]).toFixed(2), 'm');
  await pg.screenshot({ path: 'c1.png' });
  // 2. at the lighthouse door
  await pg.evaluate(P => { const S = window.__raft; S.x = P.x + Math.cos(P.a) * (P.e + 3); S.z = P.z + Math.sin(P.a) * (P.e + 3); S.vx = S.vz = 0; S.hd = P.a; }, P);
  await pg.waitForTimeout(1500); await pg.keyboard.press('f'); await pg.waitForTimeout(300);
  await pg.evaluate(P => { const F = window.__F, tx = P.x + P.lx, tz = P.z + P.lz; F.x = tx + Math.cos(P.a) * 3.4; F.z = tz + Math.sin(P.a) * 3.4; }, P);
  await pg.waitForTimeout(2500); await pg.screenshot({ path: 'c2.png' });
  console.log('act', await pg.$eval('#netbtn', e => e.innerText.replace(/\n/g, ' ')));
  await pg.keyboard.press(' '); await pg.waitForTimeout(2000); await pg.screenshot({ path: 'c3.png' });
  await pg.waitForTimeout(3000); await pg.screenshot({ path: 'c4.png' });
  for (let i = 0; i < 30 && !(await pg.$eval('#svcap', e => e.innerText)); i++) await pg.waitForTimeout(500); await pg.screenshot({ path: 'c5.png' }); console.log('cap', await pg.$eval('#svcap', e => e.innerText.replace(/\n/g, ' ')));
  await pg.mouse.click(200, 400); await pg.waitForTimeout(3000); await pg.screenshot({ path: 'c6.png' }); await pg.mouse.click(30, 820); await pg.waitForTimeout(800); await pg.keyboard.down('d'); await pg.waitForTimeout(1200); await pg.keyboard.up('d'); await pg.waitForTimeout(500); await pg.screenshot({ path: 'c7.png' });
  for (let i = 0; i < 3; i++) { await pg.mouse.move(80, 350); await pg.mouse.down(); for (let k = 1; k <= 10; k++) { await pg.mouse.move(80 + k * 22, 350); await pg.waitForTimeout(30); } await pg.mouse.up(); await pg.waitForTimeout(900); await pg.screenshot({ path: 'd' + i + '.png' }); }
  console.log('errors', JSON.stringify(errs)); await b.close(); srv.close();
})();
