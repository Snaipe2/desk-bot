// Motor de análise: funções puras, usadas pela página e pelo teste (node test.js).
// Barra: {t (ms UTC), o, h, l, c, v}. A última barra ainda está em formação.
const Engine=(()=>{
const CFG={
  BTC:{sp:.0002,name:'BTC/USDT',dec:2},   // spread usado na simulação, em parte do preço
  XAU:{sp:.00005,name:'XAU/USD',dec:2},
  n:120,bins:50,area:.7,maxSp:.25,rr:1.5,slT:1.5,slV:.5,be:.5,warm:135
};
const sydFmt=new Intl.DateTimeFormat('en-US',{timeZone:'Australia/Sydney',hourCycle:'h23',year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'numeric'});
const offCache={};
// O Twelve Data entrega o ouro no horário de Sydney e o BTC em UTC.
function parseTime(s,sydney){
  const wall=Date.parse(s.replace(' ','T')+'Z');if(!sydney)return wall;
  const k=s.slice(0,13);
  if(!(k in offCache)){
    const guess=wall-10*36e5,p={};for(const x of sydFmt.formatToParts(guess))p[x.type]=+x.value;
    offCache[k]=Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute)-guess;
  }
  return wall-offCache[k];
}
/* Relógio do ouro, no horário de Nova York: abre domingo 18h, fecha sexta 17h, com pausa diária das 17h às 18h.
   Feriados até 27/11/2026 conferidos nos preços do Twelve Data; os seguintes repetem o mesmo padrão. */
const DIA_TODO={'2025-12-25':'Natal','2026-01-01':'Ano-Novo','2026-04-03':'Sexta-feira Santa','2026-12-25':'Natal','2027-01-01':'Ano-Novo','2027-03-26':'Sexta-feira Santa','2027-12-24':'Natal'};
const MEIO_DIA={'2025-12-24':[825,'véspera de Natal'],'2026-01-19':[870,'feriado nos EUA'],'2026-02-16':[870,'feriado nos EUA'],'2026-05-25':[870,'feriado nos EUA'],'2026-06-19':[870,'feriado nos EUA'],'2026-07-03':[780,'feriado nos EUA'],'2026-09-07':[870,'feriado nos EUA'],'2026-11-26':[870,'feriado nos EUA'],'2026-11-27':[885,'feriado nos EUA'],
  '2026-12-24':[825,'véspera de Natal'],'2027-01-18':[870,'feriado nos EUA'],'2027-02-15':[870,'feriado nos EUA'],'2027-05-31':[870,'feriado nos EUA'],'2027-06-18':[870,'feriado nos EUA'],'2027-07-05':[780,'feriado nos EUA'],'2027-09-06':[870,'feriado nos EUA'],'2027-11-25':[870,'feriado nos EUA'],'2027-11-26':[885,'feriado nos EUA']};
const nyFmt=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hourCycle:'h23',year:'numeric',month:'numeric',day:'numeric',hour:'numeric'}),nyOff={};
function motivoFechado(t){ // null = aberto
  const k=Math.floor(t/36e5);if(!(k in nyOff)){const p={};for(const x of nyFmt.formatToParts(k*36e5))p[x.type]=+x.value;nyOff[k]=Date.UTC(p.year,p.month-1,p.day,p.hour)-k*36e5}
  const l=t+nyOff[k],d=new Date(l),w=d.getUTCDay(),m=d.getUTCHours()*60+d.getUTCMinutes(),dia=d.toISOString().slice(0,10),am=new Date(l+864e5).toISOString().slice(0,10);
  if(DIA_TODO[dia]&&m<1020)return DIA_TODO[dia];
  if(w===6||(w===0&&m<1080)||(w===5&&m>=1020))return'fim de semana';
  if(DIA_TODO[am]&&m>=1080)return DIA_TODO[am];
  const h=MEIO_DIA[dia];if(h&&m>=h[0]&&m<1080)return h[1];
  return m>=1020&&m<1080?'pausa diária':null}
const goldClosed=t=>motivoFechado(t)!==null;
// Fim de semana e feriado: os preços que chegam nesse período não são negócio. A pausa diária de 1 hora fica de fora.
const semPregao=t=>{const m=motivoFechado(t);return m!==null&&m!=='pausa diária'};
// Situação agora e o próximo horário em que muda
let mercCache={};
function mercado(t){const P=9e5,k=Math.floor(t/P);if(mercCache.k!==k){const m=motivoFechado(t),ab=m===null;let j=k+1;while(j<k+960&&(motivoFechado(j*P)===null)===ab)j++;mercCache={k,aberto:ab,motivo:m,muda:j*P}}return mercCache}
// Diário: a vela do ouro abre às 7h de Sydney, e a sobra de sexta (datada de sábado) entra na própria sexta.
function parseCSV(txt,asset,step=9e5){
  const out=[],dia=step===864e5,sab=[];
  for(const l of txt.trim().split(/\r?\n/).slice(1)){
    const a=l.split(';'),b={t:parseTime(dia?a[0].slice(0,10)+(asset==='XAU'?' 07:00:00':' 00:00:00'):a[0],asset==='XAU'),o:+a[1],h:+a[2],l:+a[3],c:+a[4],v:+(a[5]||0)};
    if(!(b.c>0)||!(b.o>0)||!(b.h>=b.l)||!isFinite(b.t))continue;
    if(asset==='XAU'&&dia){const w=new Date(a[0].slice(0,10)).getUTCDay();if(w===6)sab.push(b);if(w===6||w===0)continue}
    else if(asset==='XAU'&&semPregao(b.t)&&semPregao(b.t+step-1))continue;
    out.push(b);
  }
  for(const s of sab){const f=out.find(x=>s.t-x.t>0&&s.t-x.t<9e7);if(f){f.h=Math.max(f.h,s.h);f.l=Math.min(f.l,s.l);f.c=s.c}}
  return out.sort((x,y)=>x.t-y.t);
}
const ema=(a,n)=>{const k=2/(n+1);let e=a[0];return a.map(x=>e=x*k+e*(1-k))};
const rma=(a,n)=>{let e=a[0];return a.map(x=>e=(x+e*(n-1))/n)};
function indicators(b){
  const c=b.map(x=>x.c),d=c.map((x,i)=>i?x-c[i-1]:0);
  const g=rma(d.map(x=>Math.max(x,0)),14),l=rma(d.map(x=>Math.max(-x,0)),14);
  const atr=rma(b.map((x,i)=>i?Math.max(x.h-x.l,Math.abs(x.h-c[i-1]),Math.abs(x.l-c[i-1])):x.h-x.l),14);
  const pd=rma(b.map((x,i)=>{if(!i)return 0;const u=x.h-b[i-1].h,w=b[i-1].l-x.l;return u>w&&u>0?u:0}),14);
  const md=rma(b.map((x,i)=>{if(!i)return 0;const u=x.h-b[i-1].h,w=b[i-1].l-x.l;return w>u&&w>0?w:0}),14);
  const adx=rma(pd.map((p,i)=>100*Math.abs(p-md[i])/((p+md[i])||1)),14);
  const e12=ema(c,12),e26=ema(c,26),m=e12.map((x,i)=>x-e26[i]),s=ema(m,9);
  return{c,atr,pd,md,adx,rsi:g.map((x,i)=>100-100/(1+x/(l[i]||1e-9))),hist:m.map((x,i)=>x-s[i]),
    e21:ema(c,21),e50:ema(c,50),e200:ema(c,200),e800:ema(c,800)};
}
// VWAP, POC, VAH e VAL das 120 velas fechadas até a barra k. Guarda o resultado de cada vela já fechada.
const guarda=new WeakMap();
function faixas(b,k){
  const de=k-CFG.n+1;if(de<0)return null;const z=b[k],s=z.h+z.l*3+z.c*7+z.v*11+b[de].t+b[de].v,g=guarda.get(z);if(g&&g.s===s)return g.L;
  let pv=0,sv=0,H=-Infinity,B=Infinity;for(let i=de;i<=k;i++){const x=b[i],v=x.v>0?x.v:1;pv+=(x.h+x.l+x.c)/3*v;sv+=v;if(x.h>H)H=x.h;if(x.l<B)B=x.l}
  let L=null;if(H>B){const N=CFG.bins,w=(H-B)/N,f=new Float64Array(N);
    for(let i=de;i<=k;i++){const x=b[i];f[Math.max(0,Math.min(N-1,Math.floor(((x.h+x.l+x.c)/3-B)/w)))]+=x.v>0?x.v:1}
    let p=0;for(let i=1;i<N;i++)if(f[i]>f[p])p=i;
    let u=p,d=p,q=f[p];while(q<sv*CFG.area&&(u<N-1||d>0)){const a=u<N-1?f[u+1]:0,c=d>0?f[d-1]:0;if(a>=c&&u<N-1){u++;q+=a}else if(d>0){d--;q+=c}else break}
    L={vwap:pv/sv,poc:B+(p+.5)*w,vah:B+(u+1)*w,val:B+d*w}}
  guarda.set(z,{s,L});return L}
// Volatilidade: média simples de 14 velas fechadas, como o iATR do MetaTrader
function atr14(b,k){let a=0;for(let i=k-13;i<=k;i++)a+=Math.max(b[i].h-b[i].l,Math.abs(b[i].h-b[i-1].c),Math.abs(b[i].l-b[i-1].c))/14;return a}
const media10=(b,k)=>{let s=0;for(let i=k-9;i<=k;i++)s+=(b[i].v||0)/10;return s};
// Lado da entrada pela vela fechada k. tipo: 'tend' a favor da tendência pela VWAP, 'volta' da borda da área de valor para a POC.
function sinal(b,k){const y=b[k];if(!((y.v||0)>media10(b,k)))return null;const L=faixas(b,k);if(!L)return null;const alta=y.c>y.o,baixa=y.c<y.o;
  if(y.c>L.vwap&&y.c>L.vah&&y.l<=L.vwap&&alta)return{d:1,tipo:'tend',L};
  if(y.c<L.vwap&&y.c<L.val&&y.h>=L.vwap&&baixa)return{d:-1,tipo:'tend',L};
  if(y.l<L.val&&y.c>L.val&&alta&&L.poc>y.c)return{d:1,tipo:'volta',L};
  if(y.h>L.vah&&y.c<L.vah&&baixa&&L.poc<y.c)return{d:-1,tipo:'volta',L};
  return null}
// Entrada na abertura da vela i: preço, stop, alvo e, se for o caso, por que o sinal foi recusado.
function entrada(b,i,bid,sp){const s=sinal(b,i-1);if(!s)return null;const{d,tipo,L}=s,y=b[i-1],at=atr14(b,i-1),e=d>0?bid+sp:bid,c=x=>Math.round(x*100+1e-7)/100,
    sl=c(d>0?y.l-at*(tipo==='tend'?CFG.slT:CFG.slV):y.h+at*(tipo==='tend'?CFG.slT:CFG.slV)),r=d*(e-sl),tp=c(tipo==='tend'?e+d*r*CFG.rr:L.poc),g=d*(tp-e);
  return{d,tipo,e,sl,tp,r,recusa:sp>at*CFG.maxSp?'spread alto para a volatilidade':g<=sp*3||r<=0||tipo==='volta'&&g<=r?'o alvo não paga o risco':''}}
// Refaz as operações como o robô: entra na abertura da vela seguinte ao sinal, uma por vez. Sai no alvo ou no stop; na metade do
// caminho até o alvo, o stop vai para a entrada. Dentro da vela, supõe abertura, extremo contrário, extremo a favor e fechamento.
function replay(b,q,asset,from=CFG.warm,to=b.length,sp0){
  const tr=[];let T=null;
  for(let i=Math.max(from,CFG.warm);i<to;i++){const x=b[i],sp=sp0??CFG[asset].sp*x.o;
    const passo=(p0,p1)=>{const y=T.d>0?0:sp,a=p0+y,z=p1+y,fim=(p,why)=>{T.open=false;T.x=p;T.R=T.d*(p-T.e)/T.r;T.why=why;T.j=i;T.tx=x.t;T=null};
      if(T.d*(z-T.stop)<=0)return fim(T.d*(a-T.stop)<0?a:T.stop,T.seguro?'Voltou para a entrada, sem perda':'Stop');
      if(T.d*(z-T.tp)>=0)return fim(T.d*(a-T.tp)>0?a:T.tp,'Alvo');
      if(!T.seguro&&T.d*(z-T.prot)>=0){T.seguro=true;T.stop=T.e}};
    if(T&&!x.x)passo(x.o,x.o);
    if(!T&&!x.x&&!b[i-1].x){const n=entrada(b,i,x.o,sp);if(n&&!n.recusa){T={d:n.d,i,t:x.t,e:n.e,r:n.r,sl:n.sl,tp:n.tp,stop:n.sl,prot:n.e+(n.tp-n.e)*CFG.be,open:true,seguro:false,R:0,tipo:n.tipo};tr.push(T)}}
    let p0=x.o;for(const p1 of x.c>=x.o?[x.l,x.h,x.c]:[x.h,x.l,x.c]){if(T&&!x.x)passo(p0,p1);p0=p1}}
  return tr;
}
// Cada operação fechada: com lucro (tp) ou com perda (sl), já com o custo.
const batidas=tr=>tr.filter(T=>!T.open).map(T=>({t:T.tx,tipo:T.R>0?'tp':'sl',R:T.R,T}));
function stats(tr){
  const c=tr.filter(x=>!x.open),w=c.filter(x=>x.R>0),gp=w.reduce((s,x)=>s+x.R,0),gl=-c.filter(x=>x.R<=0).reduce((s,x)=>s+x.R,0);
  let run=0,streak=0;for(const x of c){run=x.R<0?run+1:x.R>0?0:run;streak=Math.max(streak,run)}
  return{n:c.length,wins:w.length,wr:c.length?w.length/c.length*100:0,exp:c.length?(gp-gl)/c.length:0,pf:gl?gp/gl:(gp?99:0),streak};
}
// Veredito para "agora", no preço ao vivo. idade = há quanto tempo o preço foi lido (ms).
// Só a regra decide. vetos guarda apenas falta de mercado ou de preço, nunca opinião.
function verdict(b,asset,now,price,idade=0,step=9e5,extra=[],sp0){
  const q=indicators(b),tr=replay(b,q,asset,CFG.warm,b.length,sp0),st=stats(tr),n=b.length-1,i=n-1,y=b[i],sp=sp0??CFG[asset].sp*price,at=atr14(b,i);
  const last=tr[tr.length-1],open=last&&last.open?last:null,niv=faixas(b,i)||{vwap:price,poc:price,vah:price,val:price},md=media10(b,i),d=price>=niv.vwap?1:-1;
  // só referência: o stop e o alvo que uma entrada a favor da tendência teria no preço de agora
  const sl=d>0?Math.min(y.l,price)-CFG.slT*at:Math.max(y.h,price)+CFG.slT*at,r=Math.abs(price-sl),ref={d,e:price,sl,r,tp:price+d*r*CFG.rr,prot:price+d*r*CFG.rr*CFG.be,cond:true};
  const nv=open?null:entrada(b,n,b[n].o,sp);
  const R={q,tr,st,bat:batidas(tr),open,side:d,niv,lugar:(price-niv.val)/((niv.vah-niv.val)||1),price,atr:at,rsi:q.rsi[i],adx:q.adx[i],vol:y.v||0,media:md,forte:(y.v||0)>md,semVol:!(md>0),recusa:nv?.recusa||'',vetos:[],action:'AGUARDAR',plan:ref};
  R.perto=Math.abs(price-niv.vah)<=Math.abs(price-niv.val)?niv.vah:niv.val;
  if(open)R.run=open.d*(price+(open.d>0?0:sp)-open.e)/open.r;
  if(asset==='XAU'&&goldClosed(now))R.vetos.push('Mercado do ouro fechado');
  else if(now-b[n].t>Math.max(3e5,step*8/3)||idade>9e4)R.vetos.push('Cotação atrasada');
  R.vetos.push(...extra);R.perdendo=st.n>=10&&st.exp<=0;
  if(open){R.side=open.d;R.plan={d:open.d,e:open.e,r:open.r,sl:open.stop,tp:open.tp,prot:open.prot,t:open.t};
    if(open.i===n){R.sinal={d:open.d,t:b[n].t,e:open.e,r:open.r,tipo:open.tipo};R.action=R.vetos.length?'VETO':'ENTRAR';R.plan.ate=b[n].t+step}
    else R.action='DENTRO'}
  return R;
}
// Direção num timeframe de h horas, só com velas fechadas: 1 alta, -1 baixa, 0 neutra
function direcao(b,h,rapida=21,lenta=50){
  const s=[];let k=null;for(const x of b){const z=Math.floor((x.t/36e5+(h===168?72:0))/h);if(z===k)s[s.length-1]=x.c;else{s.push(x.c);k=z}}
  s.pop();if(s.length<lenta)return null;const f=ema(s,rapida).pop(),m=ema(s,lenta).pop(),c=s.pop();return f>m&&c>m?1:f<m&&c<m?-1:0;
}
// Fundo e topo de giro mais próximos do preço (extremo de 8 velas para cada lado, últimos 5 dias)
function niveis(b,price,atr){
  let sup=null,res=null;const n=b.length-1;
  for(let i=n-8;i>Math.max(8,n-480);i--){let topo=true,fundo=true;
    for(let j=i-8;j<=i+8;j++){if(b[j].h>b[i].h)topo=false;if(b[j].l<b[i].l)fundo=false}
    if(topo&&b[i].h>price+.3*atr&&(res===null||b[i].h<res))res=b[i].h;
    if(fundo&&b[i].l<price-.3*atr&&(sup===null||b[i].l>sup))sup=b[i].l}
  return{sup,res};
}
// Zonas de reação: fundos e topos (extremo de 8 velas para cada lado) de onde o preço saiu pelo menos 3 ATR
// em até 8 velas, e que nenhum fechamento rompeu depois. Devolve a mais próxima de cada lado, em até 480 velas.
function zonas(b,q,price){
  const n=b.length-1,atr=q.atr[n-1],R={compra:null,venda:null};
  for(let i=n-9;i>Math.max(8,n-480);i--)for(const s of[1,-1]){
    const y=s>0?b[i].l:b[i].h,meia=.3*atr;if(s*(price-y)<-meia)continue;
    let ok=true,f=0;for(let j=i-8;ok&&j<=i+8;j++){if(s>0?b[j].l<y:b[j].h>y)ok=false;if(j>i)f=Math.max(f,s>0?b[j].h-y:y-b[j].l)}
    f/=q.atr[i];if(!ok||f<3)continue;
    for(let j=i+1;ok&&j<n;j++)if(s*(b[j].c-y)<-meia)ok=false;if(!ok)continue;
    const k=s>0?'compra':'venda',o=R[k];if(!o||s*(y-o.y)>0)R[k]={s,y,de:y-meia,ate:y+meia,f,t:b[i].t,dist:Math.max(0,s*(price-y)-meia),tocando:s*(price-y)<=meia}}
  return R;
}
// dir: os três tempos de tendência, em horas
// Leitura do book: soma dos dois lados na mesma distância do meio, maior ordem de cada lado e spread
function lerBook(k){
  const n=l=>(l||[]).map(x=>({p:+x.price,q:+x.qty})).filter(x=>x.p>0&&x.q>0),c=n(k?.bids).sort((x,y)=>y.p-x.p),v=n(k?.asks).sort((x,y)=>x.p-y.p);
  if(!c.length||!v.length||v[0].p<c[0].p)return null;
  const meio=(c[0].p+v[0].p)/2,faixa=Math.min(meio-c.at(-1).p,v.at(-1).p-meio),C=c.filter(x=>meio-x.p<=faixa+1e-9),V=v.filter(x=>x.p-meio<=faixa+1e-9),s=l=>l.reduce((t,x)=>t+x.q,0),m=l=>l.reduce((a,x)=>x.q>a.q?x:a);
  const sc=s(C),sv=s(V);return{meio,spread:v[0].p-c[0].p,faixa,compra:sc,venda:sv,pct:sc/(sc+sv)*100,muroC:m(C),muroV:m(V),c,v};
}
// Fluxo: volume de quem comprou e de quem vendeu a mercado nos negócios recentes
function lerFluxo(t,now){
  const l=(t||[]).map(x=>({t:Date.parse(x.timestamp),q:+x.qty,s:x.side})).filter(x=>x.q>0&&isFinite(x.t));if(!l.length)return null;
  const s=d=>l.filter(x=>x.s===d).reduce((a,x)=>a+x.q,0),c=s('buy'),v=s('sell'),fim=Math.max(...l.map(x=>x.t)),ini=Math.min(...l.map(x=>x.t));
  return{compra:c,venda:v,pct:c/((c+v)||1)*100,n:l.length,min:Math.max(1/60,(now-ini)/6e4),parado:(now-fim)/6e4};
}
function analise(b,q,price,dir=[1,4,24]){
  const i=b.length-2,atr=q.atr[i],a=q.atr.slice(-481,-1);
  return{dir:dir.map(h=>h>=24?direcao(b,h,9,21):direcao(b,h)),vol:atr/(a.reduce((s,x)=>s+x,0)/a.length),...niveis(b,price,atr),zonas:zonas(b,q,price)};
}
return{CFG,parseCSV,goldClosed,semPregao,mercado,indicators,faixas,sinal,entrada,replay,batidas,stats,verdict,analise,direcao,lerBook,lerFluxo,zonas};
})();
if(typeof module!=='undefined')module.exports=Engine;
