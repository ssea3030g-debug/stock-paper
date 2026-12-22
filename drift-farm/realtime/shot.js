// 화면 확인: node shot.js 출력.jpg [가로 세로 시각 dθ φ 거리]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const [out, w = 960, h = 540, t = 2.5, th = 0, ph = 0, r = 0] = process.argv.slice(2), root = path.join(__dirname, 'site'), three = process.env.THREE_DIR;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.txt': 'text/plain' };
(async () => {
  const s = http.createServer((q, a) => { const p = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(p, (e, d) => { a.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(p)] || 'application/octet-stream' }); a.end(d); }); }).listen(0);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: +w, height: +h } });
  p.on('console', m => { const x = m.text(); if (!/GPU stall|Performance/.test(x)) console.log(x.slice(0, 1800)); }); p.on('pageerror', e => console.log('ERR', e.message));
  await p.route('**/cdn.jsdelivr.net/**', q => q.fulfill({ path: path.join(three, path.basename(q.request().url())), contentType: 'text/javascript' }));
  await p.goto(`http://localhost:${s.address().port}/?test`); await p.waitForFunction('window.ready', null, { timeout: 60000 });
  const d = await p.evaluate(([t, th, ph, r]) => { const D = window.dbg; D.cur.th = D.to.th += th; if (ph) D.cur.ph = D.to.ph = ph; if (r) D.cur.r = D.to.r = r; const t0 = performance.now(); D.frame(t, .016); const u = document.getElementById('c').toDataURL('image/jpeg', .93); return [u, performance.now() - t0, D.R.info.render.triangles, D.R.info.render.calls]; }, [+t, +th, +ph, +r]);
  fs.writeFileSync(out, Buffer.from(d[0].split(',')[1], 'base64')); console.log('ms', d[1] | 0, 'tris', d[2], 'calls', d[3]); await b.close(); s.close();
})();
