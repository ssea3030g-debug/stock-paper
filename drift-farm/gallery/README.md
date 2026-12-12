# 표류 농장 둘러보기 (아티팩트 https://claude.ai/artifact/X5X3V4GvQzbFesvf3VypKE)
게임 아티팩트 버전 1797036955-b008 + 등대섬 시안 3(piles.js, isle.js 병합) 위에 gallery.js를 얹은 별도 뷰어.
- index.html: 메모리 localStorage(게임 저장 안 건드림), window.__VIEWER, gallery.js 로드
- game.js: __VIEWER면 인트로 건너뜀, window.__scene/__camera 노출, 바다 파도선 I.pile ? 0
- atmos.js: 안개 밀도 × window.__fogK
- ship_data.js: 빈 스텁(인트로 안 씀)
