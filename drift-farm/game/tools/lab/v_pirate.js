// 해적선 보기: ?f=gok|black|drift&v=..&t=..&crew (선원 가까이)
import { glb } from '../../shipmat.js';
import { buildGLBModel, buildModel } from '../../pirates.js';
import { createShip } from '../../ship.js';
const NAME = { gok: 'dutch_ship_medium', black: 'dutch_ship_large_02' };
export default async ({ THREE, S, C }) => {
  const Q = new URLSearchParams(location.search), f = Q.get('f') || 'gok';
  let M; if (Q.has('proc') || !NAME[f]) { localStorage.removeItem('drift-ship'); const raft = new THREE.Group(); const ship = createShip({ raft }); M = buildModel(ship, f); await new Promise(r => setTimeout(r, 2500)); } else M = buildGLBModel(f, await glb(NAME[f]));
  M.root.scale.setScalar(M.sc); S.add(M.root);
  window.M = M; window.info = { zb: M.zb, zs: M.zs, dY: M.dY, hw: M.hw, sc: M.sc, guns: M.guns.length };
  const v = (Q.get('v') || '30,14,30').split(',').map(Number), t = (Q.get('t') || '0,5,0').split(',').map(Number); C.position.set(...v); C.lookAt(...t);
};
