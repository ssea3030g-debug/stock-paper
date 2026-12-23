# 표류 농장 둘러보기 (아티팩트 https://claude.ai/artifact/X5X3V4GvQzbFesvf3VypKE)
2026-12-23: 실사풍 게임 아티팩트 버전 1797983991-4892 위에 gallery.js를 얹은 별도 뷰어.
질감(tex/*)·hero.txt·isle_flora.txt는 용량 때문에 여기 넣지 않음: 게임 아티팩트와 같은 파일(브랜치 14fl1e/5boca0/j0a5vg/lp6s8k/osnn07의 drift-farm/*/tex, sha 일치).
- index.html: 메모리 localStorage(게임 저장 안 건드림, 등대 7개 모두 켠 상태로 시작), __VIEWER, __tapStart
- game.js: __VIEWER면 인트로 건너뜀·엔딩 안 띄움, window.__scene/__camera 노출
- atmos.js: 안개 밀도 × window.__fogK
- ship_data.js: 빈 스텁
