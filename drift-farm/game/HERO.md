# 주인공·생물 (인계 메모)

## 파일
- `castaway.js` — `makeCastaway()`. 예전 사용법 그대로(root, mesh, frame, update(dt, heading, t), walk, sit, reach, chopU, rowT, swimT, hand(), tint(), face(), setOutfit()).
  - 형상은 `hero.json` + `hero.txt`(base64)를 모듈 맨 위에서 `await`로 읽는다. 질감은 `tex/hero_*.webp`.
  - 재질은 전부 `MeshStandardMaterial`(SkinnedMesh). 살갗은 직접광 확산을 채널마다 감싸 붉게 번지는 산란만 더했다. 모두 `NO_WEATHER`.
  - 구석 그늘(AO)은 정점색. 모자 속 정수리 살은 어둡게 구워 두었다.
  - 동작은 전부 계산: 걷기/달리기(발이 디딘 자리에 붙어 있음, 3.1m/s에서 뛰기), 숨쉬기·둘러보기, 그물(wind/throw/follow), 도끼질(chop, 두 손으로 자루), 노 젓기(row, 앉아서 양손으로 노 손잡이), 돛 잡기(sail), 헤엄(swim, 평영·제자리 헤엄).
  - `hero.grips = (sd, p, dir) => bool` — 노 손잡이 월드 위치와 노 날 방향. game.js가 넣어 둔다.
  - 발 디딤은 root가 움직인 만큼 발을 거꾸로 옮겨 유지한다. row·sail·swim에서는 발을 몸에 붙인다. 한 프레임에 0.6m 넘게 뛰면 발을 다시 놓는다.
- `hero.js` — 뼈대 풀이(두 마디 역운동학, 손아귀 맞추기, 손가락 굽힘). realtime/site/hero.js에서 떼어 냄.
- `critters.js` — 생물. 예전 모델과 같은 방향·관절 이름.
  - `fishMesh(len)`(+x 머리, userData.body/tail/setDry/swim), `henModel(white)`(userData.hd/body, 발끝이 root 아래 0.14), `catModel()`(userData.body/head/legs/tail), `whaleMesh(L)`(+z 머리, userData.body/tail), `jellyMesh(s)`(userData.bell/arms), `jellyMats()`(밤에 빛낼 때 emissiveIntensity).
  - 질감은 모두 계산으로 그린다(색 + 법선, 법선 질감의 알파가 거칠기). 고양이·닭은 털/깃 껍질(furShells) 겹을 쌓는다.

## 옷 바꾸기
같은 모델에서 구역만 숨긴다. `setOutfit({ top: { sleeve: 'long'|'short', color }, bottom: { length: 'long'|'short', color } })`.
구역 번호(정점 속성 `zone`): 0 기본, 1 팔뚝 살, 2 종아리 살, 3 아래 소매, 4 아래 바지(무릎 아래), 5 걷은 소매 단, 6 접은 바짓단. 그림자도 같은 구역을 버린다(customDepthMaterial).
색은 옷 질감에 곱한다(흰색 = 본래 색). 셔츠/바지는 UV x .36~.71(바지)로 나눈다.

## 다시 만들기
`../realtime/HANDOFF.md`의 "주인공 다시 만들기" 그대로 하되, 마지막 단계만 `bl/bin/python hero/pack.py /tmp/mh/hero.npz /tmp/mh/assets ../game` (→ `game/hero.json`, `game/hero.txt`, `game/tex/hero_*.webp`).
MakeHuman 자산: `http://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip`, MPFB 2.0.18(extensions.blender.org).
`dress.py`는 소매·바짓단을 지우지 않고 구역으로 나눠 둔다. realtime 장면의 `site/hero.*`는 예전 것을 그대로 둔다(그 장면의 셰이더는 구역을 모른다).

## 확인
`drift-farm/`에서 `python3 -m http.server 8765`, `drift-farm/three`를 three@0.170.0 폴더로 링크한 뒤
- `game/tools/charlab.html?poses=idle0,walk,run,sail,wind,throw,chop:0.5,row,swim,long` → `sim(초, yaw)`, `shot([카메라x,y,z,보는x,y,z])`
- `game/tools/crlab.html?what=fish,dry,hen,henw,cat,whale,jelly`
