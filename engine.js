// Motor de análise: funções puras, usadas pela página e pelo teste (node test.js).
// Barra: {t (ms UTC), o, h, l, c, v}. A última barra ainda está em formação.
const Engine=(()=>{
const CFG={
  BTC:{cost:.0006,name:'BTC/USDT',dec:2},   // custo ida e volta: spread + taxa
  XAU:{cost:.00012,name:'XAU/USD',dec:2},
  sl:2.5,tp1:1,tp2:2,warm:800,adx:20,maxBar:3,late:.3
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
// Acompanha uma entrada feita na abertura da vela i+1 até o stop ou a saída 2. Se stop e alvo caem na mesma barra, conta o stop.
function simula(b,q,asset,i,d,to=b.length){
  const e=b[i+1].o,r=CFG.sl*q.atr[i],T={d,i:i+1,t:b[i+1].t,e,r,sl:e-d*r,tp1:e+d*CFG.tp1*r,tp2:e+d*CFG.tp2*r,half:false,open:true,R:0};
  let stop=T.sl,j=i+1;
  for(;j<to;j++){
    const hit=p=>d>0?b[j].h>=p:b[j].l<=p,lost=d>0?b[j].l<=stop:b[j].h>=stop;
    if(lost){T.open=false;T.R=T.half?CFG.tp1/2:-1;T.why=T.half?'Zero a zero':'Stop';break}
    if(!T.half&&hit(T.tp1)){T.half=true;T.t1=b[j].t;stop=T.e;if(!hit(T.tp2))continue}
    if(T.half&&hit(T.tp2)){T.open=false;T.R=(CFG.tp1+CFG.tp2)/2;T.why='Alvo 2';break}
  }
  T.stop=stop;T.fee=CFG[asset].cost*e/r;
  if(T.open){T.R=0}else{T.R-=T.fee;T.j=j;T.tx=b[j].t}
  return T;
}
// Uma operação por vez.
function replay(b,q,asset,from=CFG.warm,to=b.length){
  const tr=[];
  for(let i=from;i<to-1;i++){const d=signal(b,q,i);if(!d)continue;
    const T=simula(b,q,asset,i,d,to);tr.push(T);if(T.open)break;i=T.j}
  return tr;
}
// Cada batida de take profit ou stop loss de TODAS as entradas que o app mostra, mesmo com outra em aberto.
// Sinais do mesmo lado em velas seguidas são a mesma entrada. O custo sai na primeira batida.
function batidas(b,q,asset){
  const out=[],ult={1:-9,[-1]:-9};
  for(let i=CFG.warm;i<b.length-1;i++){const d=signal(b,q,i);if(!d)continue;
    const nova=i-ult[d]>2;ult[d]=i;if(!nova)continue;
    const T=simula(b,q,asset,i,d);
    if(T.half)out.push({t:T.t1,tipo:'tp1',R:CFG.tp1/2-T.fee,T});
    if(!T.open&&T.why==='Alvo 2')out.push({t:T.tx,tipo:'tp2',R:CFG.tp2/2,T});
    if(!T.open&&T.why==='Stop')out.push({t:T.tx,tipo:'sl',R:-1-T.fee,T});
  }
  return out.sort((x,y)=>x.t-y.t||x.T.t-y.T.t);
}
function stats(tr){
  const c=tr.filter(x=>!x.open),w=c.filter(x=>x.R>0),gp=w.reduce((s,x)=>s+x.R,0),gl=-c.filter(x=>x.R<=0).reduce((s,x)=>s+x.R,0);
  let run=0,streak=0;for(const x of c){run=x.R<=0?run+1:0;streak=Math.max(streak,run)}
  return{n:c.length,wins:w.length,wr:c.length?w.length/c.length*100:0,exp:c.length?(gp-gl)/c.length:0,pf:gl?gp/gl:(gp?99:0),streak};
}
// Veredito para "agora", no preço ao vivo. idade = há quanto tempo o preço foi lido (ms).
// O sinal olha só as velas: a operação simulada em aberto não esconde uma entrada nova.
function verdict(b,asset,now,price,idade=0,step=9e5,extra=[],igual=false){
  const q=indicators(b),tr=replay(b,q,asset),st=stats(tr),n=b.length-1,i=n-1,conta=o=>Object.values(o).filter(Boolean).length;
  const last=tr[tr.length-1],open=last&&last.open?last:null,side=q.e50[i]>q.e200[i]?1:-1,ck=checks(b,q,i,side);
  const plano=(d,k)=>{const r=CFG.sl*q.atr[k];return{d,e:price,r,sl:price-d*r,tp1:price+d*CFG.tp1*r,tp2:price+d*CFG.tp2*r}};
  const R={q,tr,st,bat:batidas(b,q,asset),open,side,ck,score:conta(ck),nc:7,price,atr:q.atr[i],rsi:q.rsi[i],adx:q.adx[i],vetos:[],action:'AGUARDAR',plan:{...plano(side,i),cond:true}};
  if(open)R.run=open.d*(price-open.e)/open.r;
  if(asset==='XAU'&&goldClosed(now))R.vetos.push('Mercado do ouro fechado');
  else if(now-b[n].t>Math.max(3e5,step*8/3))R.vetos.push('Cotação atrasada');
  R.vetos.push(...extra);
  // igual à Carteira: a regra perdendo vira aviso, não bloqueio
  R.perdendo=st.n>=10&&st.exp<=0;if(R.perdendo&&!igual)R.vetos.push('Regra no prejuízo no histórico recente');
  // sinal da última vela fechada ou da anterior, valendo por duas velas
  for(const k of[i,i-1]){const d=signal(b,q,k);if(!d)continue;
    const e=b[k+1].o,t=b[k+1].t,r=CFG.sl*q.atr[k],anda=d*(price-e)/r;if(now-t>=2*step)break;
    R.sinal={d,t,e,r,anda};R.side=d;R.ck=checks(b,q,k,d);R.score=7;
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
// Condições da vela em formação se ela fechasse em p. Avança cada indicador um passo a partir da última vela fechada.
function seFechar(b,q,p,d){
  const n=b.length-1,m=n-1,L=b[n],h=Math.max(L.h,p),l=Math.min(L.l,p),a=b[m],E=(x,k)=>p*2/(k+1)+x[m]*(1-2/(k+1)),W=(x,v)=>(v+x[m]*13)/14;
  const u=h-a.h,w=a.l-l,pd=W(q.pd,u>w&&u>0?u:0),md=W(q.md,w>u&&w>0?w:0),atr=W(q.atr,Math.max(h-l,Math.abs(h-a.c),Math.abs(l-a.c))),v=x=>({[n]:x});
  return checks({[n]:{o:L.o,h,l,c:p}},{c:v(p),e21:v(E(q.e21,21)),e50:v(E(q.e50,50)),e200:v(E(q.e200,200)),e800:v(E(q.e800,800)),maior:v(q.maior[n]),atr:v(atr),adx:v(W(q.adx,100*Math.abs(pd-md)/((pd+md)||1)))},n,d);
}
// Onde a vela em formação precisa fechar para virar sinal, testando a própria regra até 3 ATR daqui.
function gatilho(b,q,price){
  const atr=q.atr[b.length-2],ok=p=>[1,-1].find(d=>Object.values(seFechar(b,q,p,d)).every(Boolean)),z=ok(price);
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
return{CFG,auditoria,parseCSV,goldClosed,semPregao,mercado,indicators,checks,signal,replay,batidas,stats,verdict,analise,direcao,lerBook,lerFluxo,zonas,gatilho,seFechar};
})();
if(typeof module!=='undefined')module.exports=Engine;
