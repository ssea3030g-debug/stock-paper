// 실사 모델 하나 보기: ?g=이름&v=..&t=..  (+x 빨강, +z 파랑 막대)
import { glb } from '../../shipmat.js';
export default async ({ THREE, S, C }) => {
  const Q = new URLSearchParams(location.search), src = await glb(Q.get('g')); S.add(src);
  const bb = new THREE.Box3().setFromObject(src); window.info = [bb.min.toArray(), bb.max.toArray()];
  const ax = (c, x, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(.5, 3, .5), new THREE.MeshBasicMaterial({ color: c })); m.position.set(x, 1.5, z); S.add(m); };
  ax('#ff0000', bb.max.x + 2, 0); ax('#0000ff', 0, bb.max.z + 2);
  const v = (Q.get('v') || '0,60,1').split(',').map(Number), t = (Q.get('t') || '0,0,0').split(',').map(Number); C.position.set(...v); C.lookAt(...t);
};
