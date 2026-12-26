// Motor de análise: funções puras, usadas pela página e pelo teste (node test.js).
// Barra: {t (ms UTC), o, h, l, c, v}. A última barra ainda está em formação.
const Engine=(()=>{
const CFG={
  BTC:{cost:.0006,name:'BTC/USDT',dec:2},   // custo ida e volta: spread + taxa
  XAU:{cost:.00012,name:'XAU/USD',dec:2},
  sl:2.5,k:20,teta:2,prot:.5,atras:1,warm:800,late:.3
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
// Momentum na barra fechada i: o preço contra o de 20 velas atrás. m = diferença, lim = limite (2 ATR).
function momento(b,q,i){const a=b[i-CFG.k].c;return{m:b[i].c-a,lim:CFG.teta*q.atr[i],pct:(b[i].c/a-1)*100,limPct:CFG.teta*q.atr[i]/a*100}}
// Sinal: a vela em que o momentum passa do limite. 1 compra, -1 venda.
const cruza=(m,lim,m0,lim0)=>m>lim&&m0<=lim0?1:m<-lim&&m0>=-lim0?-1:0;
function signal(b,q,i){if(b[i].x||i<=CFG.k)return 0;const a=momento(b,q,i),z=momento(b,q,i-1);return cruza(a.m,a.lim,z.m,z.lim)}
// Acompanha uma entrada feita na abertura da vela i+1, como o robô: depois de andar 0,5R o stop vai para o lucro e segue 1R atrás;
// o sinal contrário fecha na abertura seguinte. Dentro da vela, o stop anterior é conferido primeiro.
function simula(b,q,asset,i,d,to=b.length){
  const e=b[i+1].o,r=CFG.sl*q.atr[i],T={d,i:i+1,t:b[i+1].t,e,r,sl:e-d*r,prot:e+d*CFG.prot*r,open:true,seguro:false,R:0,fee:CFG[asset].cost*e/r};
  let st=-1,mx=0,j=i+1;const R=p=>d*(p-e)/r,fim=(x,why,k)=>{T.open=false;T.R=x-T.fee;T.why=why;T.j=k;T.tx=b[k].t};
  for(;j<to;j++){
    const w=st>0?'Seguiu o lucro':'Stop';
    if(R(d>0?b[j].l:b[j].h)<=st){fim(j>i+1?Math.min(st,R(b[j].o)):st,w,j);break}
    mx=Math.max(mx,R(d>0?b[j].h:b[j].l));if(mx>=CFG.prot){T.seguro=true;st=Math.max(st,.05,mx-CFG.atras)}
    if(j<to-1){if(R(b[j].c)<=st){fim(st,'Seguiu o lucro',j);break}
      if(signal(b,q,j)===-d){fim(R(b[j+1].o),'Momentum virou',j+1);T.virou=true;break}}
  }
  T.stop=e+d*st*r;return T;
}
// Uma operação por vez, como o robô em cada tempo. Na virada, a entrada contrária sai na mesma vela.
function replay(b,q,asset,from=CFG.warm,to=b.length){
  const tr=[];
  for(let i=from;i<to-1;i++){const d=signal(b,q,i);if(!d)continue;
    const T=simula(b,q,asset,i,d,to);tr.push(T);if(T.open)break;i=T.virou?T.j-2:T.j-1}
  return tr;
}
// Cada operação fechada: com lucro (tp) ou com perda (sl), já com o custo.
const batidas=tr=>tr.filter(T=>!T.open).map(T=>({t:T.tx,tipo:T.R>0?'tp':'sl',R:T.R,T}));
function stats(tr){
  const c=tr.filter(x=>!x.open),w=c.filter(x=>x.R>0),gp=w.reduce((s,x)=>s+x.R,0),gl=-c.filter(x=>x.R<=0).reduce((s,x)=>s+x.R,0);
  let run=0,streak=0;for(const x of c){run=x.R<=0?run+1:0;streak=Math.max(streak,run)}
  return{n:c.length,wins:w.length,wr:c.length?w.length/c.length*100:0,exp:c.length?(gp-gl)/c.length:0,pf:gl?gp/gl:(gp?99:0),streak};
}
// Veredito para "agora", no preço ao vivo. idade = há quanto tempo o preço foi lido (ms).
// O sinal olha só as velas: a operação simulada em aberto não esconde uma entrada nova.
function verdict(b,asset,now,price,idade=0,step=9e5,extra=[],igual=false){
  const q=indicators(b),tr=replay(b,q,asset),st=stats(tr),n=b.length-1,i=n-1;
  const last=tr[tr.length-1],open=last&&last.open?last:null,mom=momento(b,q,i),side=mom.m>=0?1:-1;
  const plano=(d,k)=>{const r=CFG.sl*q.atr[k];return{d,e:price,r,sl:price-d*r,prot:price+d*CFG.prot*r}};
  const R={q,tr,st,bat:batidas(tr),open,side,mom,frac:Math.abs(mom.m)/mom.lim,price,atr:q.atr[i],rsi:q.rsi[i],adx:q.adx[i],vetos:[],action:'AGUARDAR',plan:{...plano(side,i),cond:true}};
  if(open)R.run=open.d*(price-open.e)/open.r;
  if(asset==='XAU'&&goldClosed(now))R.vetos.push('Mercado do ouro fechado');
  else if(now-b[n].t>Math.max(3e5,step*8/3))R.vetos.push('Cotação atrasada');
  R.vetos.push(...extra);
  // igual à Carteira: a regra perdendo vira aviso, não bloqueio
  R.perdendo=st.n>=10&&st.exp<=0;if(R.perdendo&&!igual)R.vetos.push('Regra no prejuízo no histórico recente');
  // sinal da última vela fechada ou da anterior, valendo por duas velas
  for(const k of[i,i-1]){const d=signal(b,q,k);if(!d)continue;
    const e=b[k+1].o,t=b[k+1].t,r=CFG.sl*q.atr[k],anda=d*(price-e)/r;if(now-t>=2*step)break;
    R.sinal={d,t,e,r,anda};R.side=d;
    if(Math.abs(anda)<=CFG.late){if(idade>9e4)R.vetos.push('Preço ao vivo desatualizado');R.action=R.vetos.length?'VETO':'ENTRAR';R.plan={...plano(d,k),t,ate:t+2*step,limite:e+d*CFG.late*r}}
    else{R.action='ATRASADO';R.plan={...plano(d,k),cond:true}}
    break}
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
// Lado do sinal se a vela em formação fechasse em p: 1, -1 ou 0
function seFechar(b,q,p){
  const n=b.length-1,a=b[n-1],L=b[n],h=Math.max(L.h,p),l=Math.min(L.l,p),atr=(Math.max(h-l,Math.abs(h-a.c),Math.abs(l-a.c))+q.atr[n-1]*13)/14,z=momento(b,q,n-1);
  return cruza(p-b[n-CFG.k].c,CFG.teta*atr,z.m,z.lim);
}
// Onde a vela em formação precisa fechar para virar sinal, testando a própria regra até 3 ATR daqui.
function gatilho(b,q,price){
  const atr=q.atr[b.length-2],ok=p=>seFechar(b,q,p),z=ok(price);
  if(z)return{d:z,agora:true,p:price};
  for(let k=1;k<=60;k++)for(const w of[1,-1]){const p=price+w*k*.05*atr,d=ok(p);if(d)return{d,agora:false,p,acima:w>0}}
  return{d:0};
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
  return{dir:dir.map(h=>h>=24?direcao(b,h,9,21):direcao(b,h)),vol:atr/(a.reduce((s,x)=>s+x,0)/a.length),...niveis(b,price,atr),zonas:zonas(b,q,price),gat:gatilho(b,q,price)};
}
// Auditoria: aplica à própria regra os testes contra as ilusões de backtest. ideias = quantas variações já foram testadas.
function auditoria(b,q,tr,asset,ideias){
  const f=tr.filter(x=>!x.open),n=f.length,R=f.map(x=>x.R),soma=l=>l.reduce((s,x)=>s+x,0),m=l=>l.length?soma(l)/l.length:0,acum=l=>{let s=0;return[0,...l.map(x=>s+=x)]};
  // 1. refaz cada sinal recente só com as velas que existiam na hora; e mostra quanto daria "espiando" a vela do sinal
  const ult=f.slice(-12);let iguais=0;for(const x of ult){const c=b.slice(0,x.i);if(signal(c,indicators(c),x.i-1)===x.d)iguais++}
  const esp=f.map(x=>simula(b,q,asset,x.i-2,x.d)).filter(x=>!x.open).map(x=>x.R);
  // 3. começo contra fim do histórico
  const ini=b[CFG.warm].t,corte=ini+(b[b.length-1].t-ini)*.6,A=f.filter(x=>x.t<corte).map(x=>x.R),B=f.filter(x=>x.t>=corte).map(x=>x.R);
  // 4. melhor resultado de N ideias sem valor nenhum: mesmos ganhos e perdas, com a média levada a zero
  const z=R.map(x=>x-m(R));let sem=7;const al=()=>{sem=(sem*1664525+1013904223)>>>0;return sem/4294967296};
  const mel=[],tot=soma(R);if(n)for(let k=0;k<60;k++){let top=-1e9;for(let i=0;i<ideias;i++){let s=0;for(let j=0;j<n;j++)s+=z[al()*n|0];if(s>top)top=s}mel.push(top)}
  mel.sort((x,y)=>x-y);
  // 6. alta, baixa e mercado agitado (ATR 30% acima da média de 480 velas)
  const reg={alta:[],baixa:[],agitado:[]};for(const x of f){const i=x.i-1,j=Math.max(0,i-480),v=q.atr[i]/m(q.atr.slice(j,i));reg[v>1.3?'agitado':x.d>0?'alta':'baixa'].push(x.R)}
  return{n,media:m(R),tot,iguais,ult:ult.length,espia:soma(esp),cEspia:acum(esp),cLiq:acum(R),cBru:acum(f.map(x=>x.R+x.fee)),bruto:m(f.map(x=>x.R+x.fee)),custo:m(f.map(x=>x.fee)),
    A:{n:A.length,m:m(A)},B:{n:B.length,m:m(B)},sorte:n?mel[30]:0,pSorte:n?mel.filter(x=>x>=tot).length/60:1,reg:Object.fromEntries(Object.entries(reg).map(([k,l])=>[k,{n:l.length,m:m(l)}]))};
}
return{CFG,auditoria,parseCSV,goldClosed,semPregao,mercado,indicators,momento,signal,simula,replay,batidas,stats,verdict,analise,direcao,lerBook,lerFluxo,zonas,gatilho,seFechar};
})();
if(typeof module!=='undefined')module.exports=Engine;
