# 큰 등대 7개 섬 시안 3 (미승인): 2배 규모(makePile S=2), 섬마다 다른 탑(buildTower). atmos.js의 __fogK 줄은 렌더링용 TEST
아티팩트 버전 1796994313-ffae 기준. 큰 등대 섬은 자연 지형 대신 구조물 더미(piles.js):
0 접시 안테나, 1 종자 사일로, 2 십자 의무 블록, 3 톱니 더미, 4 나선 코일, 5 조타륜, 6 동면 캡슐.
걷기는 조각 윗면(pileTop), 계단은 0.45m 단. isle.js가 piles.js를 import.
fx.js는 원본 그대로. game.js diff 중 `I.pile ? 0 : I.R` 한 줄만 반영 대상(TEST 줄은 렌더링용).
