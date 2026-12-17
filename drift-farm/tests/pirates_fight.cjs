const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ proxy: { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' }, args: ['--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1000, height: 460 }, ignoreHTTPSErrors: true });
  const pg = await ctx.newPage(); const errs = [];
  pg.on('pageerror', e => errs.push('PE ' + e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push('CE ' + m.text()); });
  await pg.addInitScript(() => { localStorage.clear(); });
  await pg.goto('http://127.0.0.1:8123/index.html?skipintro&seed=7', { waitUntil: 'load' });
  await pg.waitForTimeout(8000);
  const r = await pg.evaluate(async (p) => { document.querySelector('#start .go').click(); await new Promise(r => setTimeout(r, 1200)); __ATM.st.p = p; window.__noPirates = 1;
    const sh = __ship; let n = 0; for (let j = 0; j < sh.SH.L && n < 2; j++) for (let i = 0; i < sh.SH.W && n < 2; i++) { const c = { t: 'cannon', i, j, r: 1 }; if (!sh.fits(c)) { sh.add(c); n++; } }
    const P = __PIR.spawn(window.__PT||'black', 1.2, 55); window.__P = P; return { n, x: P.x, z: P.z }; }, +process.argv[2] || .3);
  console.log(JSON.stringify(r));
  for (let k = 0; k < 5; k++) {
    await pg.evaluate(() => { const P = __P, S = __raft; const mx = (P.x + S.x) / 2, mz = (P.z + S.z) / 2, dx = P.x - S.x, dz = P.z - S.z, l = Math.hypot(dx, dz);
      window.__camAbs = { p: [S.x - dx / l * 14 + dz / l * 16, 8, S.z - dz / l * 14 - dx / l * 16], l: [mx + dx / l * 8, 2, mz + dz / l * 8] }; if (__PIR.ships.length) __PIR.fire(); });
    await pg.waitForTimeout(1500);
    await pg.screenshot({ path: `f${k}.jpg`, type: 'jpeg', quality: 85 });
  }
  console.log(await pg.evaluate(() => JSON.stringify({ st: __P.st, hp: __P.hp, d: __P.d, hull: __ship.SH.hp, act: document.getElementById('netbtn').innerText, cls: document.getElementById('netbtn').className })));
  console.log(errs.slice(0, 10).join('\n'));
  await b.close();
})();
