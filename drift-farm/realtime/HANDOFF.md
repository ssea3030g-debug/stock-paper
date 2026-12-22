# 표류 농장 · 실사풍 실시간 뗏목 장면 (인계 메모)

목표: 도트를 버리고, 휴대폰 브라우저에서 실시간으로 도는 최대 품질의 한 장면(three.js)을 만들어 화질과 속도를 확인한다.
기존 게임은 그대로 둔다. 기준 화면: 공개 저장소 `ssea3030g-debug/video-creator`, 브랜치 `claude/nice-dirac-o97tuh`, `films/drift-raft/still.jpg`.
기존 게임 코드: 이 저장소의 브랜치 `claude/determined-meitner-pcb2v7`, `drift-farm/`.

## 상태
- 됨: 자료 내려받기, 텍스처 변환(약 4.7MB), 굽기·내보내기 스크립트의 저해상도 시험(256px, 4샘플, 약 2분).
- 안 됨: 2048px 본 굽기(시작 직후 중단. 바위·등불 폴리곤 줄이기와 밧줄 간격 수정은 넣었지만 끝까지 돌려 확인하지 못함), 실시간 렌더러(코드 없음), 휴대폰 확인, 게시.

## 다시 만들기 (이 폴더에서, Python 3.13)
1. `uv venv -p 3.13 bl && uv pip install -p bl/bin/python bpy==5.3.1 pillow numpy` (또는 https://download.blender.org/pypi/bpy/ 의 휠)
2. `python3 fetch.py` → `assets/` (Poly Haven CC0, 141MB)
3. `mkdir -p out site/tex`
4. `bl/bin/python sky.py` 다음 `bl/bin/python texs.py` → `site/tex/*.webp`
5. `bl/bin/python mk.py 2048 48` → `out/{sky,ao,lamp,wet}.npy`, `out/raft_raw.glb` (몇 분 이상, 백그라운드 권장)

## 파일
- `scene.py`, `fetch.py`: 다른 세션의 원본 복사본. `mk.py`가 `scene.py`를 읽어 저폴리로 고쳐 실행한다.
- `mk.py`: 재질별로 합치고 굽는다. 텍스처 굽기(UV1 아틀라스): wood, pole, soil, planter, bucket, crate. 정점 굽기(`_SKY` `_AO` `_LAMP`): rope, ropeH, weed, lantern, glass, boulder, tower.
- `texs.py`: 재질 webp와 하늘. `sky.webp`는 8192×2248, 위쪽 반구와 지평선 아래 200줄.

## 알아낸 값
- 하늘 인코딩: `v = (c/(c+1.5))^(1/2.2)`. 원본 최댓값 75.5, 중앙값 1.0. 세기 0.55, 블렌더 노출 -0.95, AgX Medium High Contrast.
- 하늘 방향: three 방향 d → 블렌더 (d.x, -d.z, d.y) → Z축으로 -106° 회전 → `u = atan(y,-x)/2π+0.5`, `v = asin(z)/π+0.5`.
- 구운 DIFFUSE 값은 E/π이므로 three의 irradiance에는 π를 곱한다.
- 등불(three 좌표): 매단 점 (1.08, 1.31, 0.41), 불꽃 (1.08, 1.005, 0.41). 색 (1, .50, .18). 블렌더 42W.
- 등대 불(three 좌표): (-62, 20.9, -208.6).
- 시험 때 삼각형: boulder 133k, rope 113k, wood 97k, weed 55k, pole 40k, lantern 31k. 전체 30만 안팎이 목표.

## 렌더러 설계안 (미검증)
- 뗏목: MeshStandardMaterial + onBeforeCompile. 하늘빛은 구운 맵 × 노멀맵 비율, 등불빛은 따로 구워 깜빡임, 반사는 PMREM × AO, 젖은 곳은 어둡고 매끈하게.
- 바다: 사인파 합을 128² half-float 타일 4장(길이 약 37, 9.7, 2.6, 0.7m)에 매 프레임 그려 변위·기울기로 사용. 기울기 제곱도 저장해 먼 바다의 거칠기를 밉맵으로 구한다. 하늘 반사 + 뗏목 평면 반사 + 등불 반짝임.
- 뗏목은 CPU에서 같은 파도로 높이와 기울기를 맞추고, 주변 잔물결은 1.6m 안에서 눌러 준다.
- 후처리: MSAA, 블룸, AgX, 비네트. 화면에 fps 표시, 느리면 해상도 자동 조절. 세로 화면은 화각을 따로 잡는다.
- 아티팩트에 올릴 때: three는 jsdelivr에서 불러오고 텍스처는 별도 파일로 둔다. 후프는 아직 이 장면에 없다.
