// 움직임 확인: node play.js 출력접두어 '[{"n":프레임수,"x":0,"y":1,"act":1,"shot":"이름","th":0,"ph":0,"r":0}, ...]' [가로 세로]  — 그림은 찍을 때만 그린다
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const [out, plan, w = 960, h = 540] = process.argv.slice(2), root = path.join(__dirname, 'site'), three = process.env.THREE_DIR, T = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.txt': 'text/plain' };
(async () => {
  const s = http.createServer((q, a) => { const p = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(p, (e, d) => { a.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(p)] || 'application/octet-stream' }); a.end(d); }); }).listen(0);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: +w, height: +h } });
  p.on('console', m => { const x = m.text(); if (!/GPU stall|Performance/.test(x)) console.log(x.slice(0, 1500)); }); p.on('pageerror', e => console.log('ERR', e.stack.slice(0, 600)));
  await p.route('**/cdn.jsdelivr.net/**', q => q.fulfill({ path: path.join(three, path.basename(q.request().url())), contentType: 'text/javascript' }));
  await p.goto(`http://localhost:${s.address().port}/?test`); await p.waitForFunction('window.ready', null, { timeout: 25000 });
  for (const st of JSON.parse(plan)) {
    const r = await p.evaluate(st => { const D = window.dbg; window.T = window.T ?? 5; if (st.act) D.toggle(); if (st.x !== undefined) D.inp.x = st.x; if (st.y !== undefined) D.inp.y = st.y; for (const k of ['th', 'ph', 'r']) if (st[k] !== undefined) D.cur[k] = D.to[k] = st[k]; for (let i = 0; i < (st.n || 0); i++) { window.T += 1 / 60; D.sim(window.T, 1 / 60); } window.T += 1 / 60; let u = null; if (st.shot) { D.frame(window.T, 1 / 60); u = document.getElementById('c').toDataURL('image/jpeg', .93); } const f = x => +x.toFixed(2); return [u, { raft: [f(D.boat.x), f(D.boat.z), f(D.boat.yaw)], hero: [f(D.hero.pos.x), f(D.hero.pos.z), f(D.hero.yaw), f(D.hero.row)], tris: D.R.info.render.triangles }]; }, st);
    if (r[0]) fs.writeFileSync(`${out}${st.shot}.jpg`, Buffer.from(r[0].split(',')[1], 'base64')); console.log(st.shot || '-', JSON.stringify(r[1]));
  }
  await b.close(); s.close();
})();
