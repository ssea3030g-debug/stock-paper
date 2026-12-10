const { chromium } = require('playwright');
const http = require('http'), fs = require('fs');
const ROOT = '/tmp/claude-0/s/795240434795/scratchpad/game', NM = '/root/lemo-opuscar/node_modules/three/';
const srv = http.createServer((q, r) => { let p = q.url.split('?')[0]; const f = p === '/' ? ROOT + '/index.html' : ROOT + p; if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : 'text/html' }); r.end(fs.readFileSync(f)); }).listen(8774);
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 960, height: 600 } });
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', rt => rt.fulfill({ body: fs.readFileSync(NM + rt.request().url().split('three@0.170.0/')[1]), contentType: 'text/javascript' }));
  await pg.route('https://fonts.googleapis.com/**', rt => rt.fulfill({ body: '', contentType: 'text/css' }));
  const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.goto('http://localhost:8774/'); await pg.waitForTimeout(7000);
  await pg.click('#start'); await pg.waitForTimeout(500);
  await pg.addStyleTag({ content: 'body > *:not(#c):not(#survey):not(#fade){visibility:hidden !important}' });
  const out = '/tmp/claude-0/s/795240434795/scratchpad/book/img/';
  await pg.waitForTimeout(4000); await pg.screenshot({ path: out + 'g_open.png' });
  const P = await pg.evaluate(async () => { const m = await import('./isle.js'); let best = null; for (let a = -3; a <= 3; a++) for (let c = -3; c <= 3; c++) { const I = m.isleAt(a, c); if (I && I.lh && (!best || Math.hypot(I.x, I.z) < Math.hypot(best.x, best.z))) best = I; }
    const I = best, e = I.R * m.prof(I, I.lp.a); return { x: I.x, z: I.z, a: I.lp.a, e, lx: I.lp.x, lz: I.lp.z }; });
  await pg.evaluate(P => { const S = window.__raft; S.x = P.x + Math.cos(P.a) * (P.e + 9); S.z = P.z + Math.sin(P.a) * (P.e + 9); S.vx = S.vz = 0; S.hd = P.a + Math.PI; }, P);
  await pg.waitForTimeout(4500); await pg.screenshot({ path: out + 'g_lh.png' });
  await pg.mouse.move(300, 250); await pg.mouse.down(); for (let k = 1; k <= 12; k++) { await pg.mouse.move(300 + k * 25, 250); await pg.waitForTimeout(30); } await pg.mouse.up(); await pg.waitForTimeout(1500); await pg.screenshot({ path: out + 'g_lh2.png' });
  await pg.evaluate(P => { const S = window.__raft; S.x = P.x + Math.cos(P.a) * (P.e + 3); S.z = P.z + Math.sin(P.a) * (P.e + 3); S.vx = S.vz = 0; S.hd = P.a; }, P);
  await pg.waitForTimeout(1500); await pg.keyboard.press('f'); await pg.waitForTimeout(300);
  await pg.evaluate(P => { const F = window.__F, tx = P.x + P.lx, tz = P.z + P.lz; F.x = tx + Math.cos(P.a) * 3.4; F.z = tz + Math.sin(P.a) * 3.4; }, P);
  await pg.waitForTimeout(2500); await pg.keyboard.press(' '); await pg.waitForTimeout(2300); await pg.screenshot({ path: out + 'g_top.png' });
  for (let i = 0; i < 40 && !(await pg.$eval('#svcap', e => e.innerText)); i++) await pg.waitForTimeout(500);
  await (await pg.$('#svc')).screenshot({ path: out + 'g_chart.png' });
  await pg.mouse.click(480, 300); await pg.waitForTimeout(2500); await pg.mouse.click(20, 580); await pg.waitForTimeout(500);
  // back on the raft, out to sea, sail
  await pg.evaluate(() => { const S = window.__raft; S.x = 0; S.z = 0; S.vx = S.vz = 0; window.__F.x = 0; window.__F.z = 0; });
  await pg.keyboard.press('f'); await pg.waitForTimeout(3000); await pg.screenshot({ path: out + 'g_raft.png' });
  await pg.keyboard.press('e'); await pg.keyboard.down('w'); await pg.waitForTimeout(5000); await pg.screenshot({ path: out + 'g_sail.png' }); await pg.keyboard.up('w');
  console.log('errors', JSON.stringify(errs)); await b.close(); srv.close();
})();
