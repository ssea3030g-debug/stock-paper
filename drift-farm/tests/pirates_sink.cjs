const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ proxy: { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' }, args: ['--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1000, height: 460 }, ignoreHTTPSErrors: true });
  const pg = await ctx.newPage(); const errs = [];
  pg.on('pageerror', e => errs.push('PE ' + e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push('CE ' + m.text()); });
  await pg.addInitScript(() => { localStorage.clear(); });
  await pg.goto('http://127.0.0.1:8123/index.html?skipintro&seed=7', { waitUntil: 'load' });
  await pg.waitForTimeout(8000);
  await pg.evaluate(async (p) => { document.querySelector('#start .go').click(); await new Promise(r => setTimeout(r, 1200)); __ATM.st.p = p; window.__noPirates = 1;
    const P = __PIR.spawn('drift', 1.2, 40); P.st = 'leave'; P.v = 0; window.__P = P; await new Promise(r => setTimeout(r, 800)); P.st = 'fight'; __PIR.sink();
    const S = __raft, dx = P.x - S.x, dz = P.z - S.z, l = Math.hypot(dx, dz); window.__camAbs = { p: [P.x - dx / l * 26 + dz / l * 12, 7, P.z - dz / l * 26 - dx / l * 12], l: [P.x, 2.5, P.z] }; }, +process.argv[2]);
  for (const [k, w] of [[0, 2500], [1, 2500], [2, 2500]]) { await pg.waitForTimeout(w); await pg.evaluate(k => { if (k) __P.t0 -= 3.5; }, k); await pg.waitForTimeout(1200); await pg.screenshot({ path: `k${k}.jpg`, type: 'jpeg', quality: 85 }); }
  console.log(await pg.evaluate(() => JSON.stringify({ loots: __PIR.loots.length, st: __P.st })));
  await pg.evaluate(() => { const L = __PIR.loots[0]; if (L) { __raft.x = L.x; __raft.z = L.z; } });
  await pg.waitForTimeout(2500);
  console.log(await pg.evaluate(() => JSON.stringify({ loots: __PIR.loots.length, toast: document.getElementById('toast').textContent, sv: __PIR.SV })));
  console.log(errs.slice(0, 10).join('\n'));
  await b.close();
})();
