# 표류 농장 (Drift Farm)

Pixel-art 2.5D mobile survival game prototype: surviving and farming on a raft at sea.

- `game/` — playable prototype (three.js 0.170 via CDN importmap). Open `game/index.html` through any static server.
  - `game.js` main loop, raft/sailing/walking, survival, map, lighthouse survey cutscene
  - `isle.js` island generation (height field, trails, lighthouse), `fx.js` sea/sky shaders, `px.js`/`kit.js` pixel helpers, `castaway.js` hero
- `storybook/` — story PDF (A5, 14 pages). Rebuild: put GowunBatang-Regular/Bold.ttf and DoHyeon-Regular.ttf (Google Fonts, OFL) in `storybook/fonts/`, run `python art.py` for illustrations, then `node topdf.cjs` (paths inside point at the old scratchpad; adjust).
- `tests/` — Playwright scripts used to check landing, survey and trails (serve `game/` and route the three CDN URLs to a local `three` package).

Live prototype: https://claude.ai/artifact/ApsqDnK7KLC92Dt19tacSw
Design doc: https://claude.ai/artifact/GBEowaFCuvPQuNrL93sFea
