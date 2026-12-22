// 해적 실사 범선 보기: ?f=gok|black&v=..&t=..
import { glb } from '../../shipmat.js';
import { buildGLBModel, FAC } from '../../pirates.js';
const NAME = { gok: 'dutch_ship_medium', black: 'dutch_ship_large_02' };
export default async ({ THREE, S, C }) => {
  const Q = new URLSearchParams(location.search), f = Q.get('f') || 'gok', src = await glb(NAME[f]);
  const names = []; src.traverse(o => { if (o.isMesh) names.push(o.name + '|' + (o.parent && o.parent.name) + '|' + o.material.name); });
  const M = buildGLBModel(f, src); S.add(M.root);
  window.info = { names, zb: M.zb, zs: M.zs, dY: M.dY, hw: M.hw, guns: M.guns.length, sails: M.sails.length };
  const v = (Q.get('v') || '30,14,30').split(',').map(Number), t = (Q.get('t') || '0,5,0').split(',').map(Number); C.position.set(...v); C.lookAt(...t);
};
