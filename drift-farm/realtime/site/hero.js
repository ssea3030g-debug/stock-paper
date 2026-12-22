// 주인공: 뼈대 자세는 전부 계산으로 만든다. 발은 갑판에 디딘 자리에 고정되고(미끄러짐 없음), 팔다리는 두 마디 역운동학으로 푼다.
// 좌표: 모델은 +z를 보고 왼쪽이 +x. 각 뼈의 기준 자세 축은 모델 축과 같다.
import * as THREE from 'three';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), sm = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), damp = (k, dt) => 1 - Math.exp(-k * dt);
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1), m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), t1 = V(), t2 = V(), t3 = V();
// 방향 d와 굽힘축 n으로 만든 틀
function basis(d, n, m) { const z = t3.crossVectors(d, n).normalize(), x = t2.crossVectors(z, d).normalize(); return m.makeBasis(x, d, z); }
function align(d0, n0, d1, n1, q) { basis(d0, n0, m1).transpose(); basis(d1, n1, m2); return q.setFromRotationMatrix(m2.multiply(m1)); }

export class Hero {
  constructor(data, view, makeMat) {
    this.group = new THREE.Group(); this.names = data.bones.map(b => b[0]); this.par = data.bones.map(b => b[1]); this.rest = data.bones.map(b => V(b[2], b[3], b[4])); this.id = Object.fromEntries(this.names.map((n, i) => [n, i]));
    this.bones = data.bones.map(() => new THREE.Bone()); this.bones.forEach((b, i) => { const p = this.par[i]; b.position.copy(this.rest[i]); if (p >= 0) { b.position.sub(this.rest[p]); this.bones[p].add(b); } else this.group.add(b); });
    this.group.updateMatrixWorld(true); this.skel = new THREE.Skeleton(this.bones, this.rest.map(r => new THREE.Matrix4().makeTranslation(-r.x, -r.y, -r.z)));
    this.wq = this.names.map(Q); this.wp = this.names.map(() => V()); this.set = this.names.map(() => false);
    for (const [k, p] of Object.entries(data.parts)) {
      const g = new THREE.BufferGeometry(), at = (n, a, c, nm) => g.setAttribute(n, new THREE.BufferAttribute(view(a), c, nm)); at('position', p.pos, 3); at('nor', p.nor, 4, true); at('uv', p.uv, 2); at('skinIndex', p.si, 4); at('skinWeight', p.sw, 4, true); g.setIndex(new THREE.BufferAttribute(view(p.idx), 1)); g.boundingSphere = new THREE.Sphere(V(), 1e5);
      const o = new THREE.SkinnedMesh(g, makeMat(k)); o.bind(this.skel, new THREE.Matrix4()); o.frustumCulled = false; o.renderOrder = k === 'hair' || k === 'brow' || k === 'lash' ? 1 : 0; const u = o.material.uniforms.uNM.value; o.onBeforeRender = () => { u.setFromMatrix4(o.matrixWorld); o.material.uniformsNeedUpdate = true; }; this.group.add(o);
    }
    // 팔다리의 기준 길이·방향·굽힘축
    this.limb = {}; const R = n => this.rest[this.id[n]];
    for (const s of 'lr') for (const [k, a, b, c] of [['arm', 'upperarm_', 'lowerarm_', 'hand_'], ['leg', 'thigh_', 'calf_', 'foot_']]) {
      const A = R(a + s), B = R(b + s), C = R(c + s), d1 = B.clone().sub(A), d2 = C.clone().sub(B), L = { a: this.id[a + s], b: this.id[b + s], c: this.id[c + s], l1: d1.length(), l2: d2.length() }; L.d1 = d1.normalize(); L.d2 = d2.normalize(); L.n = k === 'arm' ? V().crossVectors(L.d1, L.d2).normalize() : V(1, 0, 0); this.limb[k + s] = L;
    }
    // 손아귀: 새끼→검지 축, 손가락 방향, 손바닥 쪽
    this.palm = {}; for (const s of 'lr') { const w = R('hand_' + s), m = R('middle_01_' + s), f = m.clone().sub(w), len = f.length(); f.normalize(); const k = R('index_01_' + s).clone().sub(R('pinky_01_' + s)); k.addScaledVector(f, -k.dot(f)).normalize(); const n = V().crossVectors(k, f); if (n.dot(R('middle_03_' + s).clone().sub(R('middle_01_' + s))) < 0) n.negate(); this.palm[s] = { f, k, n, len }; }
    // 손가락은 원래 굽은 쪽으로 더 굽힌다
    this.finger = []; for (const s of 'lr') { const a = R('middle_01_' + s), b = R('middle_02_' + s), c = R('middle_03_' + s), k = R('index_01_' + s).clone().sub(R('pinky_01_' + s)).normalize(), f = V().crossVectors(b.clone().sub(a), c.clone().sub(b)); if (f.dot(k) < 0) k.negate(); for (const n of ['index', 'middle', 'ring', 'pinky']) for (let j = 1; j < 4; j++) this.finger.push([this.id[`${n}_0${j}_${s}`], k, j, s]); const ta = R('thumb_01_' + s), tb = R('thumb_02_' + s), tc = R('thumb_03_' + s), tk = V().crossVectors(tb.clone().sub(ta), tc.clone().sub(tb)).normalize(); for (let j = 2; j < 4; j++) this.finger.push([this.id[`thumb_0${j}_${s}`], tk, j, s]); }
    this.pos = V(.26, 0, .34); this.vel = V(); this.yaw = Math.PI; this.phase = 0; this.t = 0; this.grip = 0; this.row = 0; this.gait = 0; this.pel = 0; this.look = 0; this.turn = 0; this.gy = .1;
    this.hipX = .092; this.ank = R('foot_l').y; const an = R('foot_l'), bl = R('ball_l'); this.ball = V(0, bl.y - an.y, bl.z - an.z);
    this.feet = [0, 1].map(i => ({ i, side: i ? -1 : 1, p: this.home(i, V()), yaw: this.yaw, h: 0, from: V(), fy: 0, sw: false, pitch: 0, y: 0 }));
  }
  home(i, o) { const x = (i ? -1 : 1) * (this.hipX + this.rowWide()), z = this.row ? (i ? -.10 : .12) * this.row : 0, c = Math.cos(this.yaw), s = Math.sin(this.yaw); return o.set(this.pos.x + c * x + s * z, 0, this.pos.z - s * x + c * z); }
  rowWide() { return .07 * (this.row || 0); }
  // 갑판 위 걸음. want: 뗏목 기준 원하는 속도(x,z), ground(x,z): 바닥 높이
  update(dt, t, want, ground, oar) {
    this.t = t; const k = damp(want.lengthSq() > .001 ? 7 : 10, dt); this.vel.x += (want.x - this.vel.x) * k; this.vel.z += (want.z - this.vel.z) * k; const sp = Math.hypot(this.vel.x, this.vel.z);
    let ty = this.yaw; if (oar.on > .5) ty = oar.yaw; else if (sp > .08) ty = Math.atan2(this.vel.x, this.vel.z); const dy = wrap(ty - this.yaw), yr = clamp(dy * 8, -5.5, 5.5); this.yaw += yr * dt; this.turn += (yr - this.turn) * damp(8, dt); this.row += ((oar.on > .5 ? 1 : 0) - this.row) * damp(5, dt); if (this.row < .002) this.row = 0;
    this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
    // 발디딤
    const stride = .52 + .52 * sp, F = Math.max(sp / stride, .95), hm = t1; let need = sp > .07; for (const f of this.feet) if (!f.sw) { this.home(f.i, hm); if (Math.hypot(hm.x - f.p.x, hm.z - f.p.z) > .07 || Math.abs(wrap(this.yaw - f.yaw)) > .45) need = true; }
    const any = this.feet.some(f => f.sw); if (need || any) this.phase = (this.phase + F * dt) % 1; this.gait += ((need ? clamp(sp / 1.1, .25, 1) : 0) - this.gait) * damp(6, dt);
    for (const f of this.feet) {
      const ph = (this.phase + f.i * .5) % 1, ST = .62;
      if (ph >= ST && !f.sw && need) { f.sw = true; f.from.copy(f.p); f.fy = f.yaw; f.p0 = f.pitch; }
      if (f.sw) { let s = (ph - ST) / (1 - ST); if (ph < ST) s = 1; this.home(f.i, hm); const rem = (1 - Math.min(s, 1)) * (1 - ST) / F, lead = need ? rem + ST * .5 / F : 0; hm.x += this.vel.x * lead; hm.z += this.vel.z * lead; const e = sm(s); f.p.lerpVectors(f.from, hm, e); f.yaw = f.fy + wrap(this.yaw - f.fy) * e; const am = clamp(.35 + sp, .35, 1); f.lift = Math.sin(Math.PI * Math.min(1, s * 1.05)) * .085 * am + ground(f.p.x, f.p.z, .13); f.pitch = (f.p0 || 0) * (1 - sm(s * 2.2)) + (-.30 * sm((s - .45) / .5)) * clamp(sp, 0, 1); f.y = Math.max(f.lift, 0); if (s >= 1) { f.sw = false; f.y = ground(f.p.x, f.p.z, .05); } }
      else { const late = need ? sm((ph - .36) / .26) * clamp(sp * .95, 0, 1) : 0; f.pitch += (late * .85 - f.pitch) * damp(f.pitch < 0 ? 22 : 16, dt); f.y += (ground(f.p.x, f.p.z, .05) - f.y) * damp(25, dt); }
    }
    { const a = ground(this.feet[0].p.x, this.feet[0].p.z, .05), b = ground(this.feet[1].p.x, this.feet[1].p.z, .05); this.gy += ((a + b) / 2 - this.gy) * damp(9, dt); }
    this.pose(dt, t, sp, oar);
  }
  W(n, q) { const i = this.id[n]; this.wq[i].copy(q); this.set[i] = true; }
  solve() { for (let i = 0; i < this.names.length; i++) { const p = this.par[i]; if (p < 0) { this.wp[i].copy(this.rest[i]); this.wq[i].identity(); continue; } if (!this.set[i]) this.wq[i].copy(this.wq[p]); if (this.names[i] === 'pelvis') this.wp[i].copy(this.pelvis); else this.wp[i].copy(this.rest[i]).sub(this.rest[p]).applyQuaternion(this.wq[p]).add(this.wp[p]); } }
  ik(key, target, pole) {
    const L = this.limb[key], a = this.wp[L.a], u = V().subVectors(target, a), D = clamp(u.length(), .08, (L.l1 + L.l2) * .998); u.normalize(); const p = V().copy(pole).addScaledVector(u, -pole.dot(u)).normalize(), ca = clamp((L.l1 * L.l1 + D * D - L.l2 * L.l2) / (2 * L.l1 * D), -1, 1), sa = Math.sqrt(1 - ca * ca), el = V().copy(a).addScaledVector(u, ca * L.l1).addScaledVector(p, sa * L.l1), n = V().crossVectors(p, u).normalize();
    const d1 = V().subVectors(el, a).normalize(), d2 = V().copy(a).addScaledVector(u, D).sub(el).normalize(); align(L.d1, L.n, d1, n, this.wq[L.a]); align(L.d2, L.n, d2, n, this.wq[L.b]); this.set[L.a] = this.set[L.b] = true; return [d2, n];
  }
  pose(dt, t, sp, oar) {
    const g = this.gait, ph = this.phase * Math.PI * 2, r = this.row, id = 1 - g, br = Math.sin(t * 1.55), e = new THREE.Euler(), q = Q(), c = Math.cos(this.yaw), s = Math.sin(this.yaw); this.set.fill(false);
    const loc = (x, y, z, o) => { x -= this.pos.x; z -= this.pos.z; return o.set(c * x - s * z, y, s * x + c * z); };     // 뗏목 → 모델
    // 골반: 디딘 발 쪽으로 무게를 옮기고, 한 걸음에 두 번 오르내린다
    const side = Math.sin(ph + .55) * -1, bal = this.lean || { x: 0, z: 0 }, st = oar.on > .5 ? oar.push * r : 0; this.pelvis = V(side * .022 * g + id * (1 - r) * .012 * Math.sin(t * .43), this.gy + .899 - .008 - .022 * g - .030 * r + .013 * g * Math.cos(ph * 2 + 2.3) - .004 * id * (1 - br) * .5, .012 * g + st * .085);
    // 다리가 닿는 높이까지만
    const an = [V(), V()], hq = [Q(), Q()]; let lim = 9; this.feet.forEach((f, i) => { const fy = wrap(f.yaw - this.yaw) + f.side * (.13 + .22 * r); loc(f.p.x, f.y, f.p.z, an[i]); hq[i].setFromEuler(e.set(f.pitch, fy, 0, 'YXZ')); const pv = f.pitch >= 0 ? V(this.ball.x, this.ball.y, this.ball.z) : V(0, -this.ank, -.045); const off = V().copy(pv).negate().applyQuaternion(hq[i]).add(pv.clone().applyQuaternion(Q().setFromEuler(e.set(0, fy, 0)))); an[i].y += this.ank; an[i].add(off); const hx = this.pelvis.x + f.side * .106, L = this.limb.legl, R = (L.l1 + L.l2) * .993, dx = an[i].x - hx, dz = an[i].z - this.pelvis.z, h2 = R * R - dx * dx - dz * dz; lim = Math.min(lim, an[i].y + Math.sqrt(Math.max(h2, .2)) + .008); });
    const drop = Math.min(0, lim - this.pelvis.y); this.pel += (drop - this.pel) * damp(drop < this.pel ? 30 : 9, dt); this.pelvis.y += Math.min(this.pel, drop + .012);
    const tw = Math.sin(ph) * .10 * g; q.setFromEuler(e.set(.02 + .05 * g + st * .10 + bal.x * .35, tw * -1, side * .045 * g + .02 * id * Math.sin(t * .43) + bal.z * .35, 'YXZ')); this.W('pelvis', q);
    const lookY = this.look, tx = .015 + .03 * g + st * .17, tz = -side * .025 * g; let ay = -tw * .5;
    [['spine_01', .25], ['spine_02', .55], ['spine_03', 1]].forEach(([n, k]) => { q.setFromEuler(e.set(tx * k * 1.3 + br * .006 * k + bal.x * (.35 - .5 * k) - .02 * k, tw * -1 + (tw * 2.1 + ay * 0) * k + this.turn * .03 * k + r * (oar.twist || 0) * k, tz * k + bal.z * (.35 - .5 * k), 'YXZ')); this.W(n, q); });
    q.setFromEuler(e.set(.05 - bal.x * .1, lookY * .45 + this.turn * .05, 0, 'YXZ')); this.W('neck_01', q); q.setFromEuler(e.set((this.nod || 0) + .02 * Math.sin(t * .7) * id, lookY + this.turn * .07, .015 * Math.sin(t * .5), 'YXZ')); this.W('head', q);
    this.solve();
    // 다리
    this.feet.forEach((f, i) => { const k = i ? 'r' : 'l', fy = wrap(f.yaw - this.yaw) + f.side * (.13 + .22 * r); this.ik('leg' + k, an[i], V(Math.sin(fy * .8), 0, Math.cos(fy * .8))); this.W('foot_' + k, hq[i]); if (f.pitch > .02) { q.setFromEuler(e.set(f.pitch * .15, fy, 0, 'YXZ')); this.W('ball_' + k, q); } });
    // 팔: 걸을 때는 반대 발과 함께 흔들고, 노를 잡으면 손잡이를 따라간다
    [['l', 1], ['r', -1]].forEach(([k, sd]) => {
      const L = this.limb['arm' + k], sh = this.wp[L.a], sw = -Math.sin(ph + (sd > 0 ? 0 : Math.PI) + .35) * .42 * g + .03 * id * Math.sin(t * .8 + sd), ln = .468 - .022 * Math.max(0, sw) * 2 * g, tg = V(sh.x + sd * (.050 + .012 * id), sh.y - ln * Math.cos(sw), sh.z + ln * Math.sin(sw) + .045), pole = V(sd * .45, 0, -1);
      let hq2 = null;
      if (r > 0) {
        // 손바닥을 아래로 얹어 자루를 감아쥔다: 손의 가로축을 자루에 맞추고 손목 자리를 거꾸로 구한다
        const P = this.palm[k], h = loc(oar.hand[k].x, oar.hand[k].y, oar.hand[k].z, V()), o = loc(this.pos.x + oar.dir.x, oar.dir.y, this.pos.z + oar.dir.z, V()).multiplyScalar(-sd), f = V(-sd * .1, .12, 1); f.addScaledVector(o, -f.dot(o)).normalize();
        hq2 = align(P.k, P.f, o, f, Q()); const n = P.n.clone().applyQuaternion(hq2); h.addScaledVector(n, -.034).addScaledVector(f, -P.len * .92); tg.lerp(h, sm(r)); pole.lerp(V(sd * .75, -.9, -.45), r);
      }
      this.ik('arm' + k, tg, pole.normalize()); if (hq2) this.W('hand_' + k, Q().copy(this.wq[L.b]).slerp(hq2, sm(r)));
    });
    // 손가락
    const gr = sm(r); for (const [i, ax, j] of this.finger) { this.bones[i].userData.c = this.bones[i].userData.c || Q(); this.bones[i].userData.c.setFromAxisAngle(ax, (j === 1 ? .28 : .34) * (1 - gr) + gr * (j === 1 ? .95 : 1.15)); }
    this.solve(); const root = this.bones; for (let i = 0; i < root.length; i++) { const p = this.par[i], b = root[i]; if (b.userData.c) { b.quaternion.copy(b.userData.c); continue; } b.quaternion.copy(p < 0 ? this.wq[i] : q.copy(this.wq[p]).invert().multiply(this.wq[i])); } const pi = this.id.pelvis; root[pi].position.copy(this.pelvis).sub(this.rest[this.par[pi]]);
    this.group.position.set(this.pos.x, 0, this.pos.z); this.group.rotation.set(0, this.yaw, 0);
  }
}
