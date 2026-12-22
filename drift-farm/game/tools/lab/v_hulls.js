// 선체 7종을 한 줄로: ?sail 이면 돛을 올린다
import { createShip, HULLS } from '../../ship.js';
export default async ({ THREE, S, C, sun }) => {
  const Q = new URLSearchParams(location.search), list = (Q.get('h') || 'raft,cat,canoe,barge,keel,junk,iron').split(',');
  let x = 0; window.ships = [];
  for (const h of list) { const H = HULLS[h], W = Math.min(H.maxW, Math.max(H.minW, 4)), L = Math.min(H.maxL, Math.max(H.minL, 6));
    localStorage.setItem('drift-ship', JSON.stringify({ hull: h, W, L, hp: 100, armor: Q.has('armor'), stock: {}, items: [{ t: 'mast', i: Math.floor(W / 2), j: 2, r: 0 }, { t: 'helm', i: Math.floor(W / 2), j: L - 1, r: 0 }, { t: 'barrel', i: 0, j: 0, r: 0 }] }));
    const raft = new THREE.Group(); S.add(raft); const ship = createShip({ raft }); raft.position.set(x, .1, 0); x += W + 3.5; ships.push(ship);
    for (const m of ship.masts) m.R.rig.visible = Q.has('sail'); if (Q.has('sail')) ship.updateRigs(1, 1, 6, 0, 0); }
  sun.shadow.camera.left = -40; sun.shadow.camera.right = 40; sun.shadow.camera.top = 40; sun.shadow.camera.bottom = -40; sun.shadow.camera.updateProjectionMatrix(); sun.position.set(x / 2 + 20, 30, 20); sun.target.position.set(x / 2, 0, 0);
  await new Promise(r => setTimeout(r, 2500));
  const v = (Q.get('v') || `${x / 2 - 3},9,22`).split(',').map(Number); C.position.set(...v); C.lookAt(x / 2 - 3, 0, 0);
};
