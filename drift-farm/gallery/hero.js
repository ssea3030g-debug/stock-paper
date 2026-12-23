// 주인공 뼈대 풀이: realtime/site/hero.js의 계산(두 마디 역운동학, 손아귀 맞추기, 손가락 굽힘)을 게임용으로 떼어 냈다.
// 좌표: 모델은 +z를 보고 왼쪽이 +x, 발바닥이 y=0. 각 뼈의 기준 자세 축은 모델 축과 같다(뼈의 회전 = 모델 공간 회전).
import * as THREE from 'three';
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), sm = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), damp = (k, dt) => 1 - Math.exp(-k * dt);
const m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), t2 = V(), t3 = V(), qT = new THREE.Quaternion();
// 방향 d와 굽힘축 n으로 만든 틀
function basis(d, n, m) { const z = t3.crossVectors(d, n).normalize(), x = t2.crossVectors(z, d).normalize(); return m.makeBasis(x, d, z); }
export function align(d0, n0, d1, n1, q) { basis(d0, n0, m1).transpose(); basis(d1, n1, m2); return q.setFromRotationMatrix(m2.multiply(m1)); }

export class Rig {
  constructor(data) {
    this.names = data.bones.map(b => b[0]); this.par = data.bones.map(b => b[1]); this.rest = data.bones.map(b => V(b[2], b[3], b[4])); this.id = Object.fromEntries(this.names.map((n, i) => [n, i]));
    this.bones = data.bones.map(() => new THREE.Bone()); this.top = new THREE.Group();
    this.bones.forEach((b, i) => { const p = this.par[i]; b.position.copy(this.rest[i]); if (p >= 0) { b.position.sub(this.rest[p]); this.bones[p].add(b); } else this.top.add(b); });
    this.top.updateMatrixWorld(true); this.skel = new THREE.Skeleton(this.bones, this.rest.map(r => new THREE.Matrix4().makeTranslation(-r.x, -r.y, -r.z)));
    this.wq = this.names.map(() => new THREE.Quaternion()); this.wp = this.names.map(() => V()); this.set = this.names.map(() => false); this.pelvis = this.rest[this.id.pelvis].clone();
    const R = n => this.rest[this.id[n]];
    // 팔다리의 기준 길이·방향·굽힘축
    this.limb = {};
    for (const s of 'lr') for (const [k, a, b, c] of [['arm', 'upperarm_', 'lowerarm_', 'hand_'], ['leg', 'thigh_', 'calf_', 'foot_']]) {
      const A = R(a + s), B = R(b + s), C = R(c + s), d1 = B.clone().sub(A), d2 = C.clone().sub(B), L = { a: this.id[a + s], b: this.id[b + s], c: this.id[c + s], l1: d1.length(), l2: d2.length() };
      L.d1 = d1.normalize(); L.d2 = d2.normalize(); L.n = k === 'arm' ? V().crossVectors(L.d1, L.d2).normalize() : V(1, 0, 0); this.limb[k + s] = L;
    }
    // 손아귀: 새끼→검지 축(k), 손가락 방향(f), 손바닥 쪽(n)
    this.palm = {}; for (const s of 'lr') { const w = R('hand_' + s), m = R('middle_01_' + s), f = m.clone().sub(w), len = f.length(); f.normalize(); const k = R('index_01_' + s).clone().sub(R('pinky_01_' + s)); k.addScaledVector(f, -k.dot(f)).normalize(); const n = V().crossVectors(k, f); if (n.dot(R('middle_03_' + s).clone().sub(R('middle_01_' + s))) < 0) n.negate(); this.palm[s] = { f, k, n, len }; }
    // 손가락은 원래 굽은 쪽으로 더 굽힌다
    this.finger = []; for (const s of 'lr') { const a = R('middle_01_' + s), b = R('middle_02_' + s), c = R('middle_03_' + s), k = R('index_01_' + s).clone().sub(R('pinky_01_' + s)).normalize(), f = V().crossVectors(b.clone().sub(a), c.clone().sub(b)); if (f.dot(k) < 0) k.negate(); for (const n of ['index', 'middle', 'ring', 'pinky']) for (let j = 1; j < 4; j++) this.finger.push([this.id[`${n}_0${j}_${s}`], k, j, s, n]); const ta = R('thumb_01_' + s), tb = R('thumb_02_' + s), tc = R('thumb_03_' + s), tk = V().crossVectors(tb.clone().sub(ta), tc.clone().sub(tb)).normalize(); for (let j = 2; j < 4; j++) this.finger.push([this.id[`thumb_0${j}_${s}`], tk, j, s, 'thumb']); }
    this.fq = this.finger.map(() => new THREE.Quaternion());
    this.ank = R('foot_l').y; const an = R('foot_l'), bl = R('ball_l'); this.ball = V(0, bl.y - an.y, bl.z - an.z); this.hipX = Math.abs(R('thigh_l').x);
  }
  begin() { this.set.fill(false); }
  W(n, q) { const i = this.id[n]; this.wq[i].copy(q); this.set[i] = true; }
  P(n) { return this.wp[this.id[n]]; }
  solve() { for (let i = 0; i < this.names.length; i++) { const p = this.par[i]; if (p < 0) { this.wp[i].copy(this.rest[i]); this.wq[i].identity(); continue; } if (!this.set[i]) this.wq[i].copy(this.wq[p]); if (this.names[i] === 'pelvis') this.wp[i].copy(this.pelvis); else this.wp[i].copy(this.rest[i]).sub(this.rest[p]).applyQuaternion(this.wq[p]).add(this.wp[p]); } }
  // 두 마디 역운동학: 끝(손목·발목)을 target에, 마디(팔꿈치·무릎)는 pole 쪽으로
  ik(key, target, pole) {
    const L = this.limb[key], a = this.wp[L.a], u = V().subVectors(target, a), D = clamp(u.length(), .08, (L.l1 + L.l2) * .998); u.normalize(); const p = V().copy(pole).addScaledVector(u, -pole.dot(u)).normalize(), ca = clamp((L.l1 * L.l1 + D * D - L.l2 * L.l2) / (2 * L.l1 * D), -1, 1), sa = Math.sqrt(1 - ca * ca), el = V().copy(a).addScaledVector(u, ca * L.l1).addScaledVector(p, sa * L.l1), n = V().crossVectors(p, u).normalize();
    const d1 = V().subVectors(el, a).normalize(), d2 = V().copy(a).addScaledVector(u, D).sub(el).normalize(); align(L.d1, L.n, d1, n, this.wq[L.a]); align(L.d2, L.n, d2, n, this.wq[L.b]); this.set[L.a] = this.set[L.b] = true; return D;
  }
  // 자루(점 h, 축 o: 새끼→검지 방향)를 손바닥으로 감아쥘 때의 손 회전과 손목 자리. up: 손가락이 대략 향할 쪽
  grip(s, h, o, up, outQ, outWrist) {
    const P = this.palm[s], f = V().copy(up); f.addScaledVector(o, -f.dot(o)).normalize(); align(P.k, P.f, o, f, outQ); const n = P.n.clone().applyQuaternion(outQ);
    return outWrist.copy(h).addScaledVector(n, -.034).addScaledVector(f, -P.len * .92);
  }
  // 손가락 굽힘(0 = 편히 벌림, 1 = 꽉 쥠). 뼈 회전을 쓰기 직전에 부른다
  commit(curl) {
    this.solve(); const B = this.bones, q = qT;
    for (let i = 0; i < B.length; i++) { const p = this.par[i]; B[i].quaternion.copy(p < 0 ? this.wq[i] : q.copy(this.wq[p]).invert().multiply(this.wq[i])); }
    this.finger.forEach(([i, ax, j, s, n], k) => { const c = curl[s], th = n === 'thumb'; this.fq[k].setFromAxisAngle(ax, th ? (j === 2 ? .1 + .35 * c : .15 + .5 * c) : (j === 1 ? .28 : .34) * (1 - c) + c * (j === 1 ? .95 : 1.15)); B[i].quaternion.copy(this.fq[k]); });
    const pi = this.id.pelvis; B[pi].position.copy(this.pelvis).sub(this.rest[this.par[pi]]);
  }
}
