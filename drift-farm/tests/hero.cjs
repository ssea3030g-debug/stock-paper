// 3D 후프 확인: 가까이서 서 있기, 걷기, 그물 던지기. node hero.cjs <game> <three> <out>
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const [ROOT, NM, OUT] = process.argv.slice(2); const MIME = { '.js': 'text/javascript', '.html': 'text/html' };
const srv = http.createServer((q, r) => { const p = q.url.split('?')[0]; const f = path.join(ROOT, p === '/' ? 'index.html' : p); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); }).listen(8795);
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 960, height: 540 } });
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', rt => rt.fulfill({ body: fs.readFileSync(path.join(NM, rt.request().url().split('three@0.170.0/')[1])), contentType: 'text/javascript' }));
  await pg.route('https://fonts.googleapis.com/**', rt => rt.fulfill({ body: '', contentType: 'text/css' }));
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://localhost:8795/?skipintro'); await pg.waitForSelector('#start'); await pg.waitForTimeout(6000); await pg.click('#start'); await pg.waitForTimeout(800);
  await pg.addStyleTag({ content: 'body > *:not(#c){visibility:hidden !important}' });
  await pg.mouse.move(480, 270); for (let i = 0; i < 7; i++) { await pg.mouse.wheel(0, -200); await pg.waitForTimeout(60); }
  await pg.waitForTimeout(2500); await pg.screenshot({ path: path.join(OUT, 'h_idle.png') });
  await pg.mouse.click(700, 330); await pg.waitForTimeout(150); await pg.screenshot({ path: path.join(OUT, 'h_throw.png') }); await pg.waitForTimeout(3500);
  await pg.keyboard.press('f'); await pg.waitForTimeout(300); await pg.keyboard.down('d'); await pg.waitForTimeout(900); await pg.screenshot({ path: path.join(OUT, 'h_walk.png') }); await pg.keyboard.up('d');
  await pg.keyboard.down('w'); await pg.waitForTimeout(700); await pg.screenshot({ path: path.join(OUT, 'h_walk2.png') }); await pg.keyboard.up('w');
  console.log('errors', JSON.stringify(errs.slice(0, 4))); await b.close(); srv.close();
})();
