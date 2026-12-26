// Motor de análise: funções puras, usadas pela página e pelo teste (node test.js).
// Barra: {t (ms UTC), o, h, l, c, v}. A última barra ainda está em formação.
const Engine=(()=>{
const CFG={
  BTC:{cost:.0006,name:'BTC/USDT',dec:2},   // custo ida e volta: spread + taxa
  XAU:{cost:.00012,name:'XAU/USD',dec:2},
  sl:2.5,k:20,prot:.5,atras:1,warm:800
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
// Canal da barra i: resistência = máxima e suporte = mínima das 20 velas anteriores (a própria barra fica de fora).
function canal(b,i){let mx=-Infinity,mn=Infinity;for(let j=Math.max(0,i-CFG.k);j<i;j++){if(b[j].h>mx)mx=b[j].h;if(b[j].l<mn)mn=b[j].l}return{mx,mn}}
// Rompimento: preço acima da resistência compra (1), abaixo do suporte vende (-1).
const rompe=(c,p)=>p>c.mx?1:p<c.mn?-1:0;
// Refaz as operações como o robô: entra no toque, uma por vez, uma por lado em cada vela. Romper o outro lado fecha e inverte.
// O custo entra na conta desde o começo, como no robô, que mede pelo preço de saída da corretora. Depois de andar 0,5R o stop vai para o lucro e segue 1R atrás. Dentro da vela, supõe abertura, extremo contrário, extremo a favor e fechamento.
// modo 1, a regra: rompeu, entra a favor; tocou e não rompeu, entra contra. modo 0: só o rompimento.
// modo 2: a tendência (média de 50 contra a de 200, na última vela fechada) decide se o rompimento continua ou volta.
const tendencia=(q,k)=>q.e50[k]>=q.e200[k]?1:-1;
const decide=(lado,tend,modo)=>modo===2&&lado!==tend?-lado:lado;
// Tocou e não rompeu: a vela chegou ao nível e fechou de volta dentro do canal (exato: sem passar nem um centavo). A seguinte abre contra o lado tocado.
function naoRompeu(b,k,exato=false){const c=canal(b,k),x=b[k];if(x.x||rompe(c,x.c))return 0;const u=exato?x.h===c.mx:x.h>=c.mx,d=exato?x.l===c.mn:x.l<=c.mn;return u===d?0:u?-1:1}
// Refaz as operações como o robô: decide no toque, uma por vez, uma por lado em cada vela. O sinal contrário fecha e inverte.
// conf: só entra quando a vela fecha e confirma (fechou fora, rompeu; tocou e fechou dentro, não rompeu), na abertura da seguinte.
// Quem entrou por um nível (T.nv) e toca o outro lado do canal, fecha.
// O custo entra na conta desde o começo, como no robô, que mede pelo preço de saída da corretora. Depois de andar 0,5R o stop
// vai para o lucro e segue 1R atrás. Dentro da vela, supõe abertura, extremo contrário, extremo a favor e fechamento.
function replay(b,q,asset,from=CFG.warm,to=b.length,modo=0,conf=false){
  const tr=[];let T=null,st=-1,mx=0;
  const fim=(p,why,j)=>{T.open=false;T.stop=T.e+T.d*st*T.r;T.R=T.d*(p-T.e)/T.r-T.fee;T.why=why;T.j=j;T.tx=b[j].t;T=null};
  const entra=(D,e,i,tipo,nv)=>{const r=CFG.sl*q.atr[i-1],fee=CFG[asset].cost*e/r;st=fee-1;mx=0;
    T={d:D,i,t:b[i].t,e,r,sl:e+D*st*r,prot:e+D*(CFG.prot+fee)*r,open:true,seguro:false,R:0,fee,tipo,nv};tr.push(T)};
  const anda=p=>{mx=Math.max(mx,T.d*(p-T.e)/T.r);if(mx>=CFG.prot+T.fee){T.seguro=true;st=Math.max(st,.05+T.fee,mx-CFG.atras)}};
  for(let i=from;i<to;i++){const x=b[i],C=canal(b,i),usou={},tend=tendencia(q,i-1);let p0=x.o;
    if(conf&&!x.x&&!b[i-1].x){
      if(T&&modo!==2&&(T.nv<0?x.o>=C.mx:x.o<=C.mn)){anda(x.o);fim(x.o,'Tocou o outro lado',i)}
      const F=rompe(canal(b,i-1),b[i-1].c),N=!F&&modo?naoRompeu(b,i-1,modo===2):0,D=F?decide(F,tend,modo):N;
      if(D){if(T&&T.d===-D)fim(x.o,'Sinal contrário',i);if(!T)entra(D,x.o,i,F?(D===F?'segue':'volta'):'nao',F||-D)}}
    if(!conf&&modo&&!x.x&&!rompe(C,x.o)){const D=naoRompeu(b,i-1,modo===2);if(D){if(T&&T.d===-D)fim(x.o,'Sinal contrário',i);if(!T){usou[D]=true;entra(D,x.o,i,'nao',-D)}}}
    for(const p1 of x.c>=x.o?[x.o,x.l,x.h,x.c]:[x.o,x.h,x.l,x.c]){
      for(const D of p1>p0?[1]:p1<p0?[-1]:[1,-1]){ // D = para onde o preço anda, X = lado da entrada se romper
        const nv=D>0?C.mx:C.mn,X=decide(D,tend,modo),alem=y=>D*(p0-y)>0?p0:y,passa=!conf&&D*(p1-nv)>0;
        const parou=lim=>{const S=T.e+T.d*st*T.r;if(D*(p1-S)<0||lim&&D*(S-nv)>0)return;const z=alem(S);fim(z,st>0?'Seguiu o lucro':'Stop',i);p0=z};
        if(T&&T.d===-D)parou(passa&&X===D);
        if(T&&modo!==2&&T.nv===-D&&D*(p1-nv)>=0){const z=alem(nv);if(T.d===D)anda(z);fim(z,'Tocou o outro lado',i);p0=z}
        if(T&&passa&&T.d!==X){const z=alem(nv);if(T.d===D)anda(z);fim(z,'Sinal contrário',i);p0=z}
        if(!T&&passa&&!usou[X]&&!x.x){const e=alem(nv);usou[X]=true;p0=e;entra(X,e,i,X===D?'segue':'volta',D)}
        if(T&&T.d===-D)parou(false);
        if(T&&T.d===D)anda(p1)}
      p0=p1}}
  if(T)T.stop=T.e+T.d*st*T.r;return tr;
}
// Cada operação fechada: com lucro (tp) ou com perda (sl), já com o custo.
const batidas=tr=>tr.filter(T=>!T.open).map(T=>({t:T.tx,tipo:T.R>0?'tp':'sl',R:T.R,T}));
function stats(tr){
  const c=tr.filter(x=>!x.open),w=c.filter(x=>x.R>0),gp=w.reduce((s,x)=>s+x.R,0),gl=-c.filter(x=>x.R<=0).reduce((s,x)=>s+x.R,0);
  let run=0,streak=0;for(const x of c){run=x.R<=0?run+1:0;streak=Math.max(streak,run)}
  return{n:c.length,wins:w.length,wr:c.length?w.length/c.length*100:0,exp:c.length?(gp-gl)/c.length:0,pf:gl?gp/gl:(gp?99:0),streak};
}
// Veredito para "agora", no preço ao vivo. idade = há quanto tempo o preço foi lido (ms).
// Só o canal decide: rompeu, a favor; tocou e não rompeu, contra. vetos guarda apenas falta de mercado ou de preço, nunca opinião.
function verdict(b,asset,now,price,idade=0,step=9e5,extra=[],modo=0,conf=false){
  const q=indicators(b),tr=replay(b,q,asset,CFG.warm,b.length,modo,conf),st=stats(tr),n=b.length-1,i=n-1,C=canal(b,n);
  const last=tr[tr.length-1],open=last&&last.open?last:null,perto=C.mx-price<=price-C.mn?1:-1,side=decide(perto,tendencia(q,i),modo),r=CFG.sl*q.atr[i];
  const plano=d=>({d,e:price,r,sl:price-d*r,prot:price+d*CFG.prot*r});
  const tend=tendencia(q,i);
  const R={perto,modo,conf,volta:modo===2,contra:modo===1,tend,cima:decide(1,tend,modo),baixo:decide(-1,tend,modo),q,tr,st,bat:batidas(tr),open,side,canal:C,lugar:(price-C.mn)/((C.mx-C.mn)||1),price,atr:q.atr[i],rsi:q.rsi[i],adx:q.adx[i],vetos:[],action:'AGUARDAR',plan:{...plano(side),cond:true}};
  if(open)R.run=open.d*(price-open.e)/open.r;
  if(asset==='XAU'&&goldClosed(now))R.vetos.push('Mercado do ouro fechado');
  else if(now-b[n].t>Math.max(3e5,step*8/3)||idade>9e4)R.vetos.push('Cotação atrasada');
  R.vetos.push(...extra);R.perdendo=st.n>=10&&st.exp<=0;
  if(open){R.side=open.d;
    if(open.i===n){R.sinal={d:open.d,t:b[n].t,e:open.e,r,tipo:open.tipo};R.action=R.vetos.length?'VETO':'ENTRAR';R.plan={...plano(open.d),t:b[n].t,ate:b[n].t+step}}
    else{R.action='DENTRO';R.plan={d:open.d,e:open.e,r:open.r,sl:open.stop,prot:open.prot,t:open.t}}}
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
// Os dois preços que geram entrada e o que está mais perto.
function gatilho(b,q,price){const c=canal(b,b.length-1),d=c.mx-price<=price-c.mn?1:-1;return{...c,d,p:d>0?c.mx:c.mn}}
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
return{CFG,parseCSV,goldClosed,semPregao,mercado,indicators,canal,rompe,naoRompeu,decide,replay,batidas,stats,verdict,analise,direcao,lerBook,lerFluxo,zonas,gatilho};
})();
if(typeof module!=='undefined')module.exports=Engine;
