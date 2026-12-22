// 배 스레드 확인용 실험실(게임에 올리지 않음): ?m=모듈.js 로 장면을 꾸며 렌더한다. node tools/... lab.js 로 찍는다
import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { allPhotos } from '../../look.js';
const Q = new URLSearchParams(location.search);
const R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); R.setSize(innerWidth, innerHeight); R.setPixelRatio(1); document.body.appendChild(R.domElement);
R.toneMapping = THREE.AgXToneMapping; R.toneMappingExposure = +(Q.get('exp') || 1); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
const S = new THREE.Scene(), C = new THREE.PerspectiveCamera(+(Q.get('fov') || 40), innerWidth / innerHeight, .05, 3000);
Object.assign(window, { THREE, S, C, R });
const hdr = await new RGBELoader().loadAsync((Q.get('hdr') || 'day') + '.hdr'); hdr.mapping = THREE.EquirectangularReflectionMapping;
S.environment = hdr; S.background = hdr; S.environmentIntensity = +(Q.get('env') || 1);
const sun = new THREE.DirectionalLight('#fff0d8', +(Q.get('sun') || 3)); sun.position.set(20, 30, 14); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const sc = sun.shadow.camera; sc.left = sc.bottom = -12; sc.right = sc.top = 12; sc.far = 120; sun.shadow.bias = -.0003; sun.shadow.normalBias = .02; S.add(sun, sun.target);
const sea = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#0a2230', roughness: .12 })); sea.receiveShadow = true; S.add(sea);
Object.assign(window, { sun, sea });
window.cam = (p, l) => { C.position.set(...p); C.lookAt(...l); };
window.rr = () => R.render(S, C);
const mod = Q.get('m'); if (mod) { const m = await import('./' + mod); await m.default(window); }
await allPhotos(); await new Promise(r => setTimeout(r, 300));
R.render(S, C); window.__done = true;
