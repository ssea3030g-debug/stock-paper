// 터치 조이스틱(왼쪽 아래), 노 잡기 단추(오른쪽 아래), 자판(WASD·화살표, E)
export function controls(test) {
  const $ = id => document.getElementById(id), st = $('stick'), kn = $('knob'), I = { x: 0, y: 0, onToggle: null }, keys = new Set(); let id = null, tip = 0;
  const say = s => { const t = $('tip'); t.textContent = s; t.style.opacity = 1; clearTimeout(tip); tip = setTimeout(() => { t.style.opacity = 0; }, 5200); };
  const put = (x, y) => { kn.style.transform = `translate(${x * 46}px,${y * 46}px)`; };
  const mv = e => { const b = st.getBoundingClientRect(); let x = (e.clientX - b.left - b.width / 2) / 48, y = (e.clientY - b.top - b.height / 2) / 48; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; } put(x, y); I.x = Math.abs(x) < .08 ? 0 : x; I.y = Math.abs(y) < .08 ? 0 : -y; };
  st.addEventListener('pointerdown', e => { if (id !== null) return; id = e.pointerId; try { st.setPointerCapture(id); } catch {} mv(e); e.preventDefault(); });
  st.addEventListener('pointermove', e => { if (e.pointerId === id) mv(e); });
  const end = e => { if (e.pointerId !== id) return; id = null; I.x = I.y = 0; put(0, 0); }; st.addEventListener('pointerup', end); st.addEventListener('pointercancel', end); st.addEventListener('lostpointercapture', end);
  $('act').addEventListener('click', () => I.onToggle && I.onToggle());
  const K = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] }, sum = () => { let x = 0, y = 0; for (const k of keys) { x += K[k][0]; y += K[k][1]; } const m = Math.hypot(x, y) || 1; I.x = x / m; I.y = y / m; put(I.x, -I.y); };
  addEventListener('keydown', e => { if (K[e.code]) { keys.add(e.code); sum(); e.preventDefault(); } else if (e.code === 'KeyE' && !e.repeat && I.onToggle) I.onToggle(); });
  addEventListener('keyup', e => { if (keys.delete(e.code)) sum(); }); addEventListener('blur', () => { if (keys.size) { keys.clear(); sum(); } });
  I.mode = m => { $('act').innerHTML = m === 'row' ? '노<br>놓기' : '노 잡기'; say(m === 'row' ? '위로 밀면 나아가고, 옆으로 밀면 돌아요' : '왼쪽 동그라미를 밀면 걸어요'); };
  if (test) $('ui').hidden = true; else setTimeout(() => say('왼쪽 동그라미를 밀면 걸어요'), 1500);
  return I;
}
