// 爆炸頭大哥手臂上的原創刺青：龍鱗、波浪、花。左半張是左手、右半張是右手；橫的是繞手臂一圈、直的是肩膀（上）到手腕（下）。
// 只有裝飾花紋，沒有文字，也不用真實幫派的符號。改這裡後重跑 pack_assets.mjs thug 即可。
export function tattooSVG(skin){const W=512,H=512,A=256,INK='#1f3f73',INK2='#2f78a8',RED='#d23a3a',PK='#ee7f96',GR='#2f8a5c',o=[];
  const scales=(x0,y0,y1,s)=>{for(let r=0,y=y0;y<y1;y+=s*.55,r++)for(let x=-s;x<A+s;x+=s){const X=x0+x+(r%2)*s/2;o.push(`<path d="M${X-s/2} ${y}A${s/2} ${s*.62} 0 0 0 ${X+s/2} ${y}" fill="${r%3?INK2:'#3f9a8c'}" stroke="${INK}" stroke-width="5"/>`)}};
  const flower=(x,y,r,c)=>{o.push(`<g transform="translate(${x} ${y})">`);for(const a of [35,145,260])o.push(`<path transform="rotate(${a})" d="M${r*.7} 0Q${r*1.3} ${-r*.5} ${r*1.75} 0Q${r*1.3} ${r*.5} ${r*.7} 0Z" fill="${GR}" stroke="${INK}" stroke-width="4"/>`);for(let i=0;i<5;i++)o.push(`<ellipse transform="rotate(${i*72-90})" cx="${r*.62}" cy="0" rx="${r*.52}" ry="${r*.42}" fill="${c}" stroke="${INK}" stroke-width="4.5"/>`);o.push(`<circle r="${r*.27}" fill="#ffd24a" stroke="${INK}" stroke-width="4"/></g>`)};
  const waves=(x0,y,n,h)=>{const w=A/n;for(let i=0;i<n;i++){const X=x0+i*w;o.push(`<path d="M${X} ${y+h}C${X+w*.05} ${y-h*.2} ${X+w*.75} ${y-h*.7} ${X+w*.86} ${y+h*.12}C${X+w*.62} ${y-h*.12} ${X+w*.5} ${y+h*.35} ${X+w} ${y+h}Z" fill="${INK2}" stroke="${INK}" stroke-width="5"/><path d="M${X+w*.2} ${y+h*.8}Q${X+w*.28} ${y+h*.2} ${X+w*.58} ${y+h*.02}" fill="none" stroke="#e6f4fa" stroke-width="5"/>`)}};
  for(const [x0,k] of [[0,0],[A,1]]){o.push(`<svg x="${x0}" y="0" width="${A}" height="${H}" viewBox="${x0} 0 ${A} ${H}">`);
    if(k){scales(x0,150,330,43);flower(x0+128,262,44,RED);flower(x0+14,300,34,PK);flower(x0+242,300,34,PK);waves(x0,356,3,54);scales(x0,418,486,43)}
    else{waves(x0,190,3,54);waves(x0,236,3,54);flower(x0+128,318,42,PK);flower(x0+20,330,34,RED);flower(x0+236,330,34,RED);scales(x0,368,486,43)}
    o.push(`<rect x="${x0}" y="492" width="${A}" height="8" fill="${INK}"/></svg>`)}
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="${skin}"/>${o.join('')}</svg>`}
