# 표류 농장 (Drift Farm)

Pixel-art 2.5D mobile survival game prototype: surviving and farming on a raft at sea.

- `game/` — playable prototype (three.js 0.170 via CDN importmap). Open `game/index.html` through any static server.
  - `game.js` main loop, raft/sailing/walking, survival, map, lighthouse survey cutscene
  - `intro.js` 도입부(약 83초): 게임 엔진으로 그린 여명호 추락 장면과 소리. 우주 장면은 자체 씬, 바다 장면은 본 씬을 그대로 사용. `?skipintro`로 건너뜀
  - `isle.js` island generation (height field, trails, lighthouse), `fx.js` sea/sky shaders, `px.js`/`kit.js` pixel helpers, `castaway.js` hero
- `storybook/` — story PDF (A5, 14 pages). Rebuild: put GowunBatang-Regular/Bold.ttf and DoHyeon-Regular.ttf (Google Fonts, OFL) in `storybook/fonts/`, run `python art.py` for illustrations, then `node topdf.cjs` (paths inside point at the old scratchpad; adjust).
- `intro/` — (보관용) 평면 도트 영상 초안의 기획서·소리. 최종본은 `game/intro.js`
- `tests/` — `intro.cjs`(시각별 정지 화면), `intro_full.cjs`(실시간 완주) 포함. Playwright scripts used to check landing, survey and trails (serve `game/` and route the three CDN URLs to a local `three` package).

Live prototype: https://claude.ai/artifact/ApsqDnK7KLC92Dt19tacSw
Design doc: https://claude.ai/artifact/GBEowaFCuvPQuNrL93sFea
