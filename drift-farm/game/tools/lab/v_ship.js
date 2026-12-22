// 배 한 척: ?hull=raft&W=3&L=3&items=[...]&st=3&sail&v=x,y,z&t=lx,ly,lz
import { createShip } from '../../ship.js';
export default async ({ THREE, S, C }) => {
  const Q = new URLSearchParams(location.search), hull = Q.get('hull') || 'raft', W = +(Q.get('W') || 4), L = +(Q.get('L') || 5);
  const items = Q.get('items') ? JSON.parse(Q.get('items')) : [{ t: 'mast', i: 1, j: 2, r: 0 }, { t: 'planter', i: 0, j: 0, r: 0 }, { t: 'barrel', i: 3, j: 0, r: 0 }, { t: 'lamp', i: 3, j: 4, r: 0 }, { t: 'cannon', i: 2, j: 0, r: 0 }, { t: 'tent', i: 0, j: 4, r: 0 }, { t: 'chest', i: 1, j: 0, r: 0 }, { t: 'hearth', i: 3, j: 2, r: 0 }, { t: 'helm', i: 1, j: L - 1, r: 0 }];
  localStorage.setItem('drift-ship', JSON.stringify({ hull, W, L, hp: 100, armor: Q.has('armor'), stock: {}, items }));
  const raft = new THREE.Group(); S.add(raft);
  const ship = createShip({ raft }); window.ship = ship;
  for (const m of ship.masts) m.R.rig.visible = Q.has('sail');
  if (Q.has('sail')) ship.updateRigs(1, 1, 6, 0, 0);
  for (const p of ship.planters) { p.c.st = +(Q.get('st') || 3); ship.growLook(p, .5, 1); }
  for (const h of ship.hearths) h.c.fuel = 9; ship.updateFx(1, .016);
  raft.position.y = .12;
  await new Promise(r => setTimeout(r, 3000));   // 모델 받기
  const v = (Q.get('v') || '6,4,7').split(',').map(Number), t = (Q.get('t') || '0,.6,0').split(',').map(Number); C.position.set(...v); C.lookAt(...t);
};
