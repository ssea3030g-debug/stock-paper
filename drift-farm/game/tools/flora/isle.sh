#!/bin/bash
# isle.sh out.jpg type p [camOffset "x,y,z"] [look "x,y,z"] [extra json]
T=${2:-forest}; P=${3:-0.4}; C=${4:-}; L=${5:-}
JS="const M=await import('./isle.js');let B=null;for(let r=0;r<12&&!B;r++)for(let a=-r;a<=r;a++)for(let c=-r;c<=r;c++){if(Math.max(Math.abs(a),Math.abs(c))!==r)continue;const I=M.isleAt(a,c);if(!I||I.site||I.pile||I.sunk||I.goal)continue;if('$T'==='lh'?!I.lh:(I.lh||I.type!=='$T'||I.R<7))continue;if(!B)B=I;}const I=B;window.__G0=I;window.__game.S.x=I.x+I.R*1.7;window.__game.S.z=I.z+I.R*1.7;const c=[${C:-I.R*1.3,I.R*.6,I.R*1.3}],l=[${L:-0,I.H*.4,0}];window.__camAbs={p:[I.x+c[0],c[1],I.z+c[2]],l:[I.x+l[0],l[1],I.z+l[2]]};"
cd /home/user/stock-paper/drift-farm/game && node tools/shot.js $1 "{\"p\":$P,\"w\":1280,\"h\":720,\"n\":40,\"js\":\"$JS\"${6:+,$6}}"
