// 게임 화면 확인: node tools/shot.js 출력.jpg '{"p":0.5,"wx":0,"day":0,"w":960,"h":540,"cam":{"p":[0,3,12],"l":[0,1,0]},"at":[0,0],"js":"..."}'
//  p 시각(0 해돋이 .25 한낮 .5 해넘이 .75 한밤) · wx 날씨(0 맑음 1 구름 2 흐림 3 비 4 안개) · day 날짜(3일마다 계절) · at 뗏목 자리 · cam 절대 시점 · hold 배 기준 시점 · js 찍기 전에 돌릴 코드 · intro 도입부 시각(초)
//  THREE_DIR: npm으로 받은 three 0.170.0 폴더 (기본 /tmp/n170/node_modules/three)
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const [out, js = '{}'] = process.argv.slice(2), list = [].concat(JSON.parse(js)), O = list[0], root = path.join(__dirname, '..'), three = process.env.THREE_DIR || '/tmp/n170/node_modules/three';
const T = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.txt': 'text/plain' };
(async () => {
  const s = http.createServer((q, a) => { const p = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(p, (e, d) => { a.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(p)] || 'application/octet-stream' }); a.end(d); }); }).listen(0);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: O.w || 960, height: O.h || 540 } });
  const seen = {}; const log = x => { x = x.slice(0, 1500); if (seen[x]) return; seen[x] = 1; console.log(x); };
  p.on('console', m => { const x = m.text(); if (!/GPU stall|Performance|GL Driver/.test(x)) log(x); }); p.on('pageerror', e => log('ERR ' + e.stack));
  await p.route(/cdn\.jsdelivr\.net/, q => q.fulfill({ path: path.join(three, new URL(q.request().url()).pathname.replace(/^\/npm\/three@[^/]+/, '')), contentType: 'text/javascript' })); await p.route(/fonts\.g|cdnjs/, q => q.abort());
  // 화면 갱신은 손으로 한 장씩 넘긴다
  await p.addInitScript(() => { let q = []; window.requestAnimationFrame = f => { q.push(f); return q.length; }; let now = 1000; const real = performance.now.bind(performance); window.__step = (n = 1, dt = 33) => { for (let i = 0; i < n; i++) { now += dt; const k = q; q = []; k.forEach(f => f(now)); } return q.length; }; });
  await p.goto(`http://localhost:${s.address().port}/?seed=${O.seed || 7}${O.intro === undefined ? '&skipintro' : ''}${O.q || ''}`, { waitUntil: 'load' }); await p.waitForFunction('window.__ATM && window.__SEA', null, { timeout: 90000, polling: 200 }).catch(() => log('시작 실패'));
  await p.evaluate(() => document.getElementById('start').click()); if (O.intro !== undefined) await p.waitForFunction('window.__INTRO && window.__INTRO.active', null, { timeout: 90000, polling: 200 }); await p.evaluate(() => window.__step(1)); await p.waitForTimeout(300);
  for (const [i, o] of list.entries()) {
    const r = await p.evaluate(async o => { if (o.intro !== undefined) { window.__INTRO.freeze = o.intro; window.__step(6); await window.__look.wait(); window.__SKY.invalidate(); window.__step(2); return [document.getElementById('c').toDataURL('image/jpeg', .92), 'intro ' + o.intro]; } const A = window.__ATM, G = window.__game; if (o.p !== undefined) A.st.p = o.p; if (o.day !== undefined) A.st.day = o.day; if (o.at) { G.S.x = o.at[0]; G.S.z = o.at[1]; } if (o.hd !== undefined) G.S.hd = o.hd; A.setWeather(o.wx || 0); window.__camAbs = o.cam; window.__camHold = o.hold; if (o.yaw !== undefined) G.YAW.a = o.yaw; if (o.js) await (0, eval)('(async()=>{' + o.js + '})()');
      A.update(0, true); await window.__look.wait(); window.__step(o.n || 12); if (o.sw !== undefined) { window.__SEA.u.sw.value = o.sw; } await window.__look.wait(); window.__SKY.invalidate(); window.__step(1); if (o.js2) await (0, eval)('(async()=>{' + o.js2 + '})()'); const t0 = performance.now(); window.__step(1); const u = document.getElementById('c').toDataURL('image/jpeg', .92); const I = window.__R.info.render; return [u, performance.now() - t0 | 0, A.label(), A.st.exp]; }, o);
    const f = list.length > 1 ? out.replace(/(\.\w+)$/, '_' + i + '$1') : out; fs.writeFileSync(f, Buffer.from(r[0].split(',')[1], 'base64')); console.log(f, r.slice(1).join(' '));
  }
  await b.close(); s.close();
})().catch(e => { console.error(e); process.exit(1); });
