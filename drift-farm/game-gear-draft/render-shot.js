// usage: node shot.js out_prefix
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = '/home/user/art';
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; const f = path.join(ROOT, p);
  if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : 'text/html' }); r.end(fs.readFileSync(f)); }).listen(8123);
(async () => {
  const out = process.argv[2] || '/tmp/shot', LH = +(process.argv[3] || 3);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const pg = await b.newPage({ viewport: { width: 1280, height: 600 }, deviceScaleFactor: +(process.env.DSF || 1) });
  pg.on('pageerror', e => console.log('ERR', e.message)); pg.on('console', m => { if (m.type() === 'error') console.log('CONSOLE', m.text().slice(0, 3000)); });
  await pg.goto('http://localhost:8123/?seed=7&skipintro', { waitUntil: 'load' });
  await pg.waitForTimeout(5000);
  await pg.click('#start .go').catch(e => console.log('noclick', e.message));
  await pg.waitForTimeout(1500);
  await pg.addStyleTag({ content: 'body *:not(canvas){visibility:hidden!important} #map{display:none!important}' });
  const views = JSON.parse(process.argv[4] || '[]');
  const info = await pg.evaluate(([LH]) => { const L = window.__WRLD_LH ? window.__WRLD_LH[LH] : null; return L; }, [LH]);
  for (let i = 0; i < views.length; i++) {
    const v = views[i];
    await pg.evaluate(async ([LH, v]) => { const L = window.__lhPos(LH); const M = await import('./isle.js'); const I = M.isleAt(Math.floor(L.x / 80), Math.floor(L.z / 80));
      if (v.lit) window.__light(LH); window.__fogK = v.fog ?? 1;
      if (v.foot) { const a = I.gph + v.foot[0], b = a + Math.PI; v.p = [Math.cos(a) * v.foot[1], I.H + v.foot[2], Math.sin(a) * v.foot[1]]; v.l = [Math.cos(b) * v.foot[3], v.foot[4], Math.sin(b) * v.foot[3]]; } const S = window.__raft; S.x = L.x + v.rx; S.z = L.z + v.rz; S.vx = S.vz = 0; S.hd = 0;
      window.__camAbs = { p: [L.x + v.p[0], v.p[1], L.z + v.p[2]], l: [L.x + v.l[0], v.l[1], L.z + v.l[2]], fov: v.fov || 50 };
      const A = window.__ATM; A.st.p = v.t ?? .2; A.update(0, true); }, [LH, v]);
    await pg.waitForTimeout(v.wait || 5000);
    await pg.screenshot({ path: `${out}_${i}.png` });
    console.log('shot', i);
  }
  await b.close(); srv.close();
})();
