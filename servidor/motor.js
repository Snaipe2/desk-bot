// Recorte do engine.js do app: só o que o robô usa. Gerado por monta.sh.
const CFG={
  BTC:{cost:.0006,name:'BTC/USDT',dec:2},   // custo ida e volta: spread + taxa
  XAU:{cost:.00012,name:'XAU/USD',dec:2},
  sl:2.5,tp1:1,tp2:2,warm:800,adx:20,maxBar:3,late:.3
};
const ema=(a,n)=>{const k=2/(n+1);let e=a[0];return a.map(x=>e=x*k+e*(1-k))};
const rma=(a,n)=>{let e=a[0];return a.map(x=>e=(x+e*(n-1))/n)};
// Direção em velas m vezes maiores, na barra i, só com as velas maiores já fechadas: 1 alta, -1 baixa, 0 sem definição
function maior(b,step,m){
  const s=[],idx=[];let z=null;
  for(const x of b){const g=Math.floor(x.t/step/m);if(g!==z){s.push(x.c);z=g}else s[s.length-1]=x.c;idx.push(s.length-2)}
  const f=ema(s,21),l=ema(s,50);
  return idx.map(j=>j<50?0:f[j]>l[j]&&s[j]>l[j]?1:f[j]<l[j]&&s[j]<l[j]?-1:0);
}
function indicators(b){
  const dt=b.slice(-300).map((x,i,a)=>i?x.t-a[i-1].t:0).slice(1).sort((x,y)=>x-y),step=dt[dt.length>>1]||9e5,m4=maior(b,step,4),m16=maior(b,step,16);
  const c=b.map(x=>x.c),d=c.map((x,i)=>i?x-c[i-1]:0);
  const g=rma(d.map(x=>Math.max(x,0)),14),l=rma(d.map(x=>Math.max(-x,0)),14);
  const atr=rma(b.map((x,i)=>i?Math.max(x.h-x.l,Math.abs(x.h-c[i-1]),Math.abs(x.l-c[i-1])):x.h-x.l),14);
  const pd=rma(b.map((x,i)=>{if(!i)return 0;const u=x.h-b[i-1].h,w=b[i-1].l-x.l;return u>w&&u>0?u:0}),14);
  const md=rma(b.map((x,i)=>{if(!i)return 0;const u=x.h-b[i-1].h,w=b[i-1].l-x.l;return w>u&&w>0?w:0}),14);
  const adx=rma(pd.map((p,i)=>100*Math.abs(p-md[i])/((p+md[i])||1)),14);
  const e12=ema(c,12),e26=ema(c,26),m=e12.map((x,i)=>x-e26[i]),s=ema(m,9);
  return{c,atr,pd,md,adx,rsi:g.map((x,i)=>100-100/(1+x/(l[i]||1e-9))),hist:m.map((x,i)=>x-s[i]),
    e21:ema(c,21),e50:ema(c,50),e200:ema(c,200),e800:ema(c,800),maior:m4.map((x,i)=>x===m16[i]?x:0)};
}
// Condições para o lado d (1 compra, -1 venda) na barra fechada i.
function checks(b,q,i,d){return{
  tendencia:d*(q.c[i]-q.e200[i])>0&&d*(q.e50[i]-q.e200[i])>0&&d*(q.e21[i]-q.e50[i])>0,
  macro:d*(q.e200[i]-q.e800[i])>0,
  maiores:q.maior[i]===d,
  forca:q.adx[i]>CFG.adx,
  recuo:d>0?b[i].l<=q.e21[i]:b[i].h>=q.e21[i],
  gatilho:d*(b[i].c-b[i].o)>0&&d*(b[i].c-q.e21[i])>0,
  volatilidade:b[i].h-b[i].l<=CFG.maxBar*q.atr[i]
}}
function signal(b,q,i){if(b[i].x)return 0;for(const d of[1,-1])if(Object.values(checks(b,q,i,d)).every(Boolean))return d;return 0}
export default {CFG,indicators,checks,signal};
