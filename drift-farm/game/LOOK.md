# 실사 그래픽 공통 규칙 (모든 스레드)

기준 화면은 `../realtime/`의 새벽 뗏목 장면이다. 도트 질감, 윤곽선, 발광으로 띄우는 명암은 쓰지 않는다.

## 빛과 색
- **재질은 `THREE.MeshStandardMaterial`(또는 Physical)로 만든다.** Lambert, Basic(불꽃·빛무리 제외), 전용 ShaderMaterial은 쓰지 않는다. 필요한 변형은 `onBeforeCompile`로 한다.
- 간접광은 `scene.environment`(그 시각의 하늘과 바다를 담은 환경맵)가, 직접광은 해/달 `key` 하나와 등불(PointLight)이 맡는다. 반구광·보조광은 껐다. `emissive`로 밝기를 보정하지 않는다. 불·창문·등만 emissive.
- 톤매핑은 렌더러 끝에서 한 번만(`post.js`: 번짐 → 노출 → AgX 표). 재질과 셰이더는 선형 HDR 값을 그대로 내보낸다. `gl_FragColor`에 색 보정을 넣지 않는다.
- 색(albedo)은 실제 값으로: 흰 천 .6~.75, 마른 나무 .15~.3, 젖은 바위 .05~.1, 모래 .3~.4, 잎 .03~.12(선형). 1에 가까운 흰색이나 0에 가까운 검정은 피한다.
- 그림자: `castShadow`/`receiveShadow`를 켠다. 틈새 그늘은 정점색이나 질감에 곱해 둔다.
- 단위는 미터, 세기는 하늘 기준. 등불 PointLight 세기 6 안팎, 색 `#ff9a48`.

## 날씨·계절은 자동
`look.js`가 three의 셰이더 조각을 고쳐 **모든 표준 재질에** 비 젖음, 물가 젖음, 눈 쌓임, 바다 안개를 얹는다. 재질마다 따로 넣지 않는다.
- 실내·캐릭터처럼 빼고 싶으면 `material.defines.NO_WEATHER = 1`.
- 잎의 계절 색: 표준 재질 조각 셰이더 안에서 `uLk[4].rgb`(잎 색 곱)와 `uLk[4].w`(가을 0~1)를 바로 쓸 수 있다. `onBeforeCompile`에서 `#include <color_fragment>` 뒤에 `diffuseColor.rgb *= uLk[4].rgb;`를 넣으면 된다. JS에서는 `lk.autumn`, `lk.snow`, `lk.wet`, `lk.wind`. atmos.js는 더 이상 재질 색을 직접 바꾸지 않는다(`leafA..`, `grounds`, `tuft`, `frond` 물들이기 폐지, `__atmosAdopt`는 빈 함수).
- 정점 셰이더에서 바람이 필요하면 `sh.uniforms.uLk2 = uLk`처럼 다른 이름으로 물려 `uLk2[0].x`(시각), `uLk2[5]`(바람 xz, 세기)를 쓴다.

## 사진 질감
`import { real, realNew, photo, lk, uLk } from './look.js'`
- `real('planks', { m: 1.2, grain: 'x', tint: '#fff', rough: 1, ns: 1, metal: 0 })` → 삼면 투영 표준 재질(UV 필요 없음, 같은 인수면 재사용). `realNew`는 새로 만든다. `uv: true`면 기하의 UV를 쓴다.
- `grain`은 나뭇결이 달리는 물체 축. 질감 가로가 결 방향이다.
- 이름은 `tex/texinfo.json`: planks, planks_grey, planks_dark, planks_paint, wood, wood_fine, driftwood, bark, bark_palm, bark_smooth, cliff, rock, rock_wet, rock_mossy, rock_dark, seaside, sand, sand_wet, grass, grass_dry, forest, dirt, mud, gravel, coral, snow, rust, rust_paint, rust_heavy, iron_sheet, metal, metal_blue, grate, linen, burlap, denim, leather, stone_wall, stone_block, brick, plaster, concrete, cobble, roof, thatch.
- 새 질감은 `tools/assets.py`의 `T`에 한 줄 더하고 `python3 tools/assets.py 이름`(Poly Haven CC0). 직접 만든 그림은 `tex/<스레드 머리글>_이름.webp`(예: `isle_`, `p_`, `hero_`, `ship_`)로 둔다. 바이너리 형상은 `.txt`(base64)로: 아티팩트는 `.bin`을 막는다.

## 파일 경계
| 맡은 일 | 고치는 파일 |
|---|---|
| 공통 기반 | look.js, sky.js, sea.js, waves.js, post.js, atmos.js, fx.js, px.js, kit.js, intro.js, index.html, game.js의 렌더러·조명·바다·카메라 부분, tex/texinfo.json과 위 목록 질감 |
| 섬·식물·지형 | isle.js(buildGoal/buildPart 제외), flora.js, tex/isle_* |
| 주인공·생물 | castaway.js, 새 hero.js, 생물 새 파일, tex/hero_* |
| 배·갑판·해적선 | ship.js, ship_data.js, pirates.js, game.js의 뗏목 재질(deckM~capM, 돛)·표류물(proto), tex/ship_* |
| 등대섬·바깥 장소 | piles.js, sites.js, isle.js의 buildGoal/buildPart, pbr.js, tex/p_* |

game.js는 공용이므로 자기 부분 몇 줄만 고친다.

## 합치는 법
- 기반 브랜치: `claude/project-thread-14fl1e`의 `drift-farm/game/`. 여기서 가져와(merge) 자기 브랜치에서 작업한다.
- 아티팩트에는 **자기 파일만** 올린다(publish_files의 patch 방식). 올리기 직전 최신 파일을 받아 그 위에 얹는다. 기반이 아티팩트에 올라간 뒤에 올려야 하며, 올라갔는지는 프로젝트 메모리 realtime-raft.md에 적는다.
- 확인: `node tools/shot.js 출력.jpg '{"p":0.5}'`. 값은 그 파일 머리말 참고(시각 p, 날씨 wx, 날짜 day, 자리 at, 시점 cam/hold, 도입부 intro). 배열로 주면 한 번에 여러 장.

## 기반이 돌아가는 방식
- `sky.js`: 사진 하늘(tex/sky_*.webp) 최대 넷을 섞어 그리고 같은 하늘로 환경맵을 만든다. `atmos.js`가 층의 무게·해와 달 자리·노출을 정한다. 하늘을 더하려면 tools/skies.py로 만들고 SKIES·HOR에 값을 넣는다.
- 안개색은 그 방위의 수평선 색: `uLk[8..23]` 열여섯 칸, GLSL `horizonC(월드 방향)`. 직접 만든 셰이더의 먼 것도 이것으로 녹인다. `uLk`는 vec4 24칸이므로 손으로 선언하지 말고 `GLSL_LK`를 붙인다.
- `sea.js`: `SEA.heightAt(x,z,t)`(긴 파도 두 단), `SEA.splash(x,z,깊이,거품)`(물살 시뮬레이션에 물방울), `SEA.hide.add(물체)`(물 비침에서 뺌: 입자·투명막), `SEA.setBoat(...)`. 물은 얕은 곳에서 투명해지므로 섬 지형이 물밑 1.5m까지 이어져야 한다.
- `post.js`: 톤매핑·번짐·낟알은 여기 한 번뿐. 노출은 `ATM.st.exp`.
- `space.js`: 도입부의 행성·우주선 외판.

## 합친 뒤 고친 것 (2026-12-22)
- real() 재질은 `clone()`해도 셰이더와 질감이 같이 넘어간다(예전에는 하얗게 나왔다).
- 물 비침은 60m보다 멀고 화면에서 아주 작은 물체를 뺀다(sea.js cull). 그림자도 비침 단계에서 그려지므로 60m 안은 빼지 않는다.

## 바다 흰 번쩍임 (2026-12-23)
- 해 쪽 물이 하얗게 타던 것: 비침·햇빛 반짝임을 `soft()`로 누르고, 저녁·아침에 해를 마주 보면 노출을 최대 30% 낮춘다(atmos.js).
- 센 파도 거품은 마루에서 찢기듯 옅어진다(sea.js cap). 거품 잔무늬는 화소보다 작아지면 평균으로 뭉갠다.
- 휴대폰 칩에서 계산이 깨진 화소(NaN)가 번짐으로 커지지 않게 opaque_fragment, post.js, sea.js 끝에서 거른다. pow의 밑은 늘 clamp할 것.
- 긴 너울 셋(waves.js SWELL)을 더해 41m 반복 무늬를 깬다. height()도 같은 값을 쓴다.
