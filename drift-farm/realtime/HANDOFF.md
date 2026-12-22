# 표류 농장 · 실사풍 실시간 뗏목 장면 (인계 메모)

목표: 휴대폰 브라우저에서 실시간으로 도는 최대 품질의 한 장면(three.js)으로 화질과 속도를 확인한다. 기존 게임은 건드리지 않는다.
- 결과물(별도 아티팩트): https://claude.ai/artifact/HsJN3Z8HgU4Rj7BsAVU7aR (slug 88981b76-e38e-4d51-b056-45079626dc82). `site/` 전체가 그대로 올라가 있다.
- 기준 화면: 공개 저장소 `ssea3030g-debug/video-creator`, 브랜치 `claude/nice-dirac-o97tuh`, `films/drift-raft/still.jpg`.

## 상태
- 됨: 2048px 굽기, 실시간 렌더러, 기준 화면과 비교, 게시.
- 안 됨: 실제 휴대폰 속도 측정(개발 환경에 GPU가 없음). 화면 오른쪽 위 fps 표시를 사용자에게 확인받는다.

## 다시 만들기 (이 폴더에서, Python 3.13)
1. `uv venv -p 3.13 bl && uv pip install -p bl/bin/python bpy==5.3.1 pillow numpy oidn tbb`
2. `python3 fetch.py` → `assets/` (Poly Haven CC0, 141MB). `mkdir -p out site/tex`
3. `bl/bin/python sky.py`, `bl/bin/python texs.py`, `bl/bin/python lut.py` → `site/tex/`
4. `bl/bin/python mk.py 2048 48` → `out/` (4코어로 약 9분)
5. `bl/bin/python pack.py` → `site/raft.txt`, `site/raft.json`, `site/tex/lm_*.webp` (잡음 제거 포함)
6. 확인: `npm i three@0.187.0` 뒤 `THREE_DIR=…/three/build node shot.js 출력.jpg [가로 세로 시각 dθ φ 거리]`

`site/tex/`는 저장소에 없다. 3~5번으로 다시 만들거나 아티팩트에서 받는다. `raft.txt`는 저장소에 있다.

## 파일
- `scene.py`, `fetch.py`: 다른 세션의 원본 복사본. `mk.py`가 `scene.py`를 읽어 저폴리로 고쳐 굽는다.
- `site/main.js`: 불러오기, 카메라, 뗏목 물리, 등불 흔들림, 화면 순서, 자동 해상도.
- `site/waves.js`: 바다 4단(41, 11.3, 3.1, 0.83m). `slope`가 물결 세기. 긴 두 단은 CPU에서도 계산해 뗏목이 탄다.
- `site/shaders.js`: 재질(OBJ), 바다(SEA), 불꽃·등대, 번짐·색(FINAL).

## 알아낸 값
- 하늘 인코딩: `v = (c/(c+1.5))^(1/2.2)`, 세기 0.55, 노출 -0.95. 색은 블렌더의 AgX Medium High Contrast를 그대로 뽑은 `agx.png` 표.
- 하늘 방향: three 방향 d → (d.x, -d.z, d.y) → Z축 -106° 회전 → `u = 0.5 - atan(y,x)/2π`. 예전 메모의 식은 반 바퀴 틀렸었다.
- 원본 판자 옆면은 법선이 안쪽을 본다. 굽기 전에 뒤집지 않으면 전부 검게 나온다(`mk.py`에서 처리).
- 구운 DIFFUSE 값은 E/π. 등불 I/π = 0.88(빨강 기준).
- 등불(three 좌표): 매단 점 (1.08, 1.31, 0.41), 불꽃 (1.08, 1.005, 0.41). 등대 불 (-62, 20.9, -208.6).
- 한 프레임 삼각형 약 83만(물에 비친 뗏목 포함), 그리기 45회, 내려받기 약 14MB.
- 아티팩트 화면은 `.bin` 요청을 415로 막는다. 그래서 형상은 base64 `raft.txt`로 싣는다.
