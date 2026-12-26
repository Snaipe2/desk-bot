// Gráfico profissional sobre o Lightweight Charts (TradingView, Apache-2.0).
// Recebe as velas e o cálculo prontos do app; não calcula sinal nenhum.
const Grafico=(()=>{
const LC=window.LightweightCharts;if(!LC)return null;
const UP='#089981',DN='#f23645',FUNDO='#131722',AZ='#2962ff',MM=[['e21','MM21','#7fe3ee',21],['e50','MM50','#f3b04b',50],['e200','MM200','#b58be0',200]];
// cores do MetaTrader 5: fundo preto, vela de alta vazada, vela de baixa branca, contorno verde-limão
const M5={v:'#00e600',b:'#ffffff',f:'#000000',g:'#5f6b7a66'},TIPOS=[['mt5','MetaTrader 5'],['velas','Velas'],['vazias','Velas vazias'],['barras','Barras'],['heikin','Heikin Ashi'],['linha','Linha'],['area','Área']];
const PAD={v:5,mm:false,vol:true,rsi:false,zonas:false,can:true,ops:true,niv:false,bb:false,vwap:false,macd:false,atr:false,ses:false,dias:false,mxmn:false,ima:true,ag:true,igual:true,tipo:'mt5',escala:'normal'};
let mtL=[],mtK='',ch,vela,vol,mms={},bb=[],can=[],vwap,sub={},marc,vb=[],ix=[],dp=[],linhas=[],vivoL=null,el,op,on,hover=null,chave='',ass='',ultV=null,ultP=0,plano='',caixas=[],niveis=[],dados=null,ex=null,ha=null,redesenha=()=>{};
const pequeno=()=>el.clientWidth<500,EB=()=>pequeno()?6:9;
/* ---------- velas à mostra ----------
   Como no TradingView: período sem nenhum negócio não vira vela. E o trecho antigo, que só existe em velas maiores,
   aparece nessas velas reais, sem ser dividido. vb = velas na tela; ix = posição de cada uma no app; dp = o contrário. */
function monta(a){const o=a.bars,n=o.length;vb=[];ix=[];dp=[];
  for(let i=0;i<n;i++){const x=o[i],z=vb.at(-1);
    if(!a.mt&&a.k==='XAU'&&a.step<=36e5&&i<n-1&&z&&op.fechado(x.t)){dp[i]=vb.length-1;continue}
    if(x.x){const g=x.g??'s'+Math.floor(x.t/a.step/4);if(z&&z.gr===g){z.h=Math.max(z.h,x.h);z.l=Math.min(z.l,x.l);z.c=x.c;z.v+=x.v;z.n++;ix[vb.length-1]=i}else{vb.push({...x,gr:g,n:1});ix.push(i)}}
    else if(!a.mt&&i<n-1&&z&&x.v===0&&x.h===x.l&&Math.abs(x.c-z.c)<.011){} // sem negócio
    else{vb.push(x);ix.push(i)}
    dp[i]=vb.length-1}}

/* ---------- tempo <-> posição ---------- */
// Os desenhos guardam horário e preço, então valem em todos os tempos do gráfico
function logico(t){const b=vb,n=b.length,s=dados.step;if(t<=b[0].t)return(t-b[0].t)/s;if(t>=b[n-1].t)return n-1+(t-b[n-1].t)/s;
  let a=0,z=n-1;while(z-a>1){const m=(a+z)>>1;b[m].t<=t?a=m:z=m}return a+(t-b[a].t)/(b[z].t-b[a].t)}
function tempo(i){const b=vb,n=b.length;i=Math.round(i);return i<0?b[0].t+i*dados.step:i>=n?b[n-1].t+(i-n+1)*dados.step:b[i].t}
const X=t=>ch.timeScale().logicalToCoordinate(logico(t)),Y=p=>vela.priceToCoordinate(p);

/* ---------- sessões de negociação, com horário de verão ---------- */
const SES=[['Ásia','Asia/Tokyo',9,18,'#f3b04b'],['Londres','Europe/London',8,17,'#4c8dff'],['Nova York','America/New_York',8,17,'#ef5da8']],fz={},relogio={};
function horaEm(z,t){const d=Math.floor(t/864e5),k=z+d;if(!(k in fz)){relogio[z]??=new Intl.DateTimeFormat('en-US',{timeZone:z,hourCycle:'h23',year:'numeric',month:'numeric',day:'numeric',hour:'numeric'});
  const p={},m=d*864e5+432e5;for(const x of relogio[z].formatToParts(m))p[x.type]=+x.value;fz[k]=Date.UTC(p.year,p.month-1,p.day,p.hour)-m}
  return new Date(t+fz[k]).getUTCHours()}

/* ---------- camada de trás: zonas, risco e ganho, dias e sessões ---------- */
const tras={draw:t=>t.useMediaCoordinateSpace(({context:g,mediaSize:m})=>{if(!dados)return;
  for(const c of caixas){const a=Y(c.ate),b=Y(c.de);if(a===null||b===null)continue;
    const x=Math.max(0,(c.t!==undefined?X(c.t):ch.timeScale().logicalToCoordinate(c.i))??0),y=Math.min(a,b),h=Math.max(2,Math.abs(b-a));
    if(x>=m.width)continue;g.fillStyle=c.cor;g.fillRect(x,y,m.width-x,h);if(c.nome){g.strokeStyle=c.tinta;g.globalAlpha=.45;g.lineWidth=1;g.beginPath();g.moveTo(x,y);g.lineTo(m.width,y);g.moveTo(x,y+h);g.lineTo(m.width,y+h);g.stroke();g.globalAlpha=1}
    if(c.nome){g.font='500 11px Inter,sans-serif';g.textAlign='right';g.fillStyle=c.tinta;g.fillText(c.nome,m.width-6,y+(h>16?h/2+4:-4));g.textAlign='left'}}
  const r=ch.timeScale().getVisibleLogicalRange();if(!r||dados.step>=144e5)return;
  const b=vb,i0=Math.max(1,Math.floor(r.from)),i1=Math.min(b.length-1,Math.ceil(r.to)),L=i=>ch.timeScale().logicalToCoordinate(i),w=ch.timeScale().options().barSpacing;
  if(on.dias&&(i1-i0)*dados.step<12*864e5){g.strokeStyle='#ffffff24';g.lineWidth=1;g.setLineDash([3,4]);g.beginPath();
    for(let i=i0;i<=i1;i++)if(new Date(b[i].t).getDate()!==new Date(b[i-1].t).getDate()){const x=Math.round(L(i)-w/2)+.5;g.moveTo(x,0);g.lineTo(x,m.height)}g.stroke();g.setLineDash([])}
  if(on.ses&&(i1-i0)*dados.step<12*864e5)SES.forEach(([nome,z,de,ate,cor],k)=>{let ini=null;const y=m.height-5-k*6;
    for(let i=i0;i<=i1+1;i++){const h=i<=i1?horaEm(z,b[i].t):-1,d=h>=de&&h<ate;if(d&&ini===null)ini=i;
      if(!d&&ini!==null){const x=L(ini)-w/2,l=L(i-1)+w/2-x;g.fillStyle=cor;g.globalAlpha=.75;g.fillRect(x,y,l,3);g.globalAlpha=.06;g.fillRect(x,0,l,m.height);g.globalAlpha=1;
        if(l>58){g.font='500 11px Inter,sans-serif';g.textAlign='left';g.fillText(nome,x+4,m.height-22-k*13)}ini=null}}})})};

/* ---------- desenhos ---------- */
const FIB=[[0,'#9598a1'],[.236,DN],[.382,'#ff9800'],[.5,'#4caf50'],[.618,UP],[.786,'#00bcd4'],[1,'#9598a1']],UM={h:1,v:1};
const D={l:[],k:'',ferr:'',novo:null,med:null,sel:-1,pega:null,desf:[],oculto:false};
const guardaD=()=>op.gravarD(D.k,D.l),lembra=()=>{D.desf.push(JSON.stringify(D.l));if(D.desf.length>30)D.desf.shift()},mudou=()=>{redesenha();op.mudou()};
const dura=ms=>{const m=Math.round(Math.abs(ms)/6e4),d=m/1440|0,h=(m%1440)/60|0;return d?d+' d '+h+' h':h?h+' h '+m%60+' min':m+' min'};
function etiqueta(g,x,y,txt,cor,W){g.font='600 12px Inter,sans-serif';const w=Math.max(...txt.map(s=>g.measureText(s).width))+14,h=txt.length*16+6;x=Math.max(2,Math.min(W-w-2,x-w/2));g.fillStyle=cor;g.beginPath();g.roundRect(x,y,w,h,4);g.fill();g.fillStyle='#fff';g.textAlign='left';txt.forEach((s,i)=>g.fillText(s,x+7,y+16+i*16))}
function traco(g,o,sel,W,H){const x1=X(o.p[0].t),y1=Y(o.p[0].v),b=o.p[1]||o.p[0],x2=X(b.t),y2=Y(b.v),c=o.c||AZ;if([x1,y1,x2,y2].includes(null))return;
  g.strokeStyle=c;g.lineWidth=sel?2.5:1.75;g.beginPath();
  if(o.f==='h'){g.moveTo(0,y1);g.lineTo(W,y1);g.stroke();g.font='600 11px Inter,sans-serif';g.fillStyle=c;g.textAlign='right';g.fillText(op.fmt(o.p[0].v),W-6,y1-5);g.textAlign='left'}
  else if(o.f==='v'){g.moveTo(x1,0);g.lineTo(x1,H);g.stroke()}
  else if(o.f==='linha'||o.f==='raio'){let x=x2,y=y2;if(o.f==='raio'&&(x2!==x1||y2!==y1)){const k=(W+H)*2/Math.hypot(x2-x1,y2-y1);x=x1+(x2-x1)*k;y=y1+(y2-y1)*k}g.moveTo(x1,y1);g.lineTo(x,y);g.stroke()}
  else if(o.f==='ret'){g.globalAlpha=.16;g.fillStyle=c;g.fillRect(x1,y1,x2-x1,y2-y1);g.globalAlpha=1;g.strokeRect(x1,y1,x2-x1,y2-y1)}
  else if(o.f==='fib'){const xa=Math.min(x1,x2),xb=Math.max(x1,x2);let ant=null;g.font='500 11px Inter,sans-serif';
    for(const[n,cor]of FIB){const v=b.v+(o.p[0].v-b.v)*n,y=Y(v);if(ant!==null){g.globalAlpha=.09;g.fillStyle=cor;g.fillRect(xa,ant,xb-xa,y-ant);g.globalAlpha=1}ant=y;
      g.strokeStyle=cor;g.lineWidth=sel?1.75:1.2;g.beginPath();g.moveTo(xa,y);g.lineTo(xb,y);g.stroke();g.fillStyle=cor;if(Math.abs(y2-y1)<76&&n!==0&&n!==1)continue;const fora=xa>112;g.textAlign=fora?'right':'left';g.fillText(op.fmt(n,n===0||n===1?0:3)+' ('+op.fmt(v)+')',fora?xa-5:xa+4,fora?y+4:y-4);g.textAlign='left'}
    g.strokeStyle='#787b86';g.lineWidth=1;g.setLineDash([4,4]);g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.stroke();g.setLineDash([])}
  else if(o.f==='med'){const d=b.v-o.p[0].v,cor=d>=0?AZ:DN,xm=(x1+x2)/2,n=Math.round(logico(b.t)-logico(o.p[0].t)),s=d>=0?'+':'−';
    g.globalAlpha=.2;g.fillStyle=cor;g.fillRect(x1,y1,x2-x1,y2-y1);g.globalAlpha=1;g.strokeStyle=cor;g.lineWidth=1.5;const v=y2>y1?-6:6;
    g.beginPath();g.moveTo(xm,y1);g.lineTo(xm,y2);g.moveTo(xm-5,y2+v);g.lineTo(xm,y2);g.lineTo(xm+5,y2+v);const ym=(y1+y2)/2,u=x2>x1?-6:6;g.moveTo(x1,ym);g.lineTo(x2,ym);g.moveTo(x2+u,ym-5);g.lineTo(x2,ym);g.lineTo(x2+u,ym+5);g.stroke();
    etiqueta(g,xm,Math.max(2,Math.min(H-42,d>=0?y2-46:y2+8)),[s+op.fmt(Math.abs(d))+'  ('+s+op.fmt(Math.abs(d/o.p[0].v*100))+'%)',Math.abs(n)+' velas, '+dura(b.t-o.p[0].t)],cor,W)}
  if(sel)for(const p of o.p){const px=o.f==='h'?W/2:X(p.t),py=o.f==='v'?H/2:Y(p.v);g.beginPath();g.arc(px,py,6,0,7);g.fillStyle=FUNDO;g.fill();g.strokeStyle=AZ;g.lineWidth=2;g.stroke()}}
const frente={draw:t=>t.useMediaCoordinateSpace(({context:g,mediaSize:{width:W,height:H}})=>{if(!dados)return;
  // maior e menor preço do trecho à vista
  const r=ch.timeScale().getVisibleLogicalRange();if(on.mxmn&&r){const b=vb,i0=Math.max(0,Math.ceil(r.from)),i1=Math.min(b.length-1,Math.floor(r.to));let a=i0,z=i0;
    for(let i=i0;i<=i1;i++){if(b[i].h>b[a].h)a=i;if(b[i].l<b[z].l)z=i}
    if(i1>i0){g.font='500 11px Inter,sans-serif';for(const[i,p,s]of[[a,b[a].h,-1],[z,b[z].l,1]]){const x=ch.timeScale().logicalToCoordinate(i),y=Y(p),e=x>W/2?-1:1;g.strokeStyle=g.fillStyle='#d1d4dc';g.lineWidth=1;g.beginPath();g.moveTo(x,y+s*3);g.lineTo(x+e*22,y+s*3);g.stroke();g.textAlign=e>0?'left':'right';g.fillText(op.fmt(p),x+e*26,y+s*3+4)}g.textAlign='left'}}
  if(!D.oculto)D.l.forEach((o,i)=>traco(g,o,i===D.sel,W,H));if(D.novo)traco(g,D.novo,true,W,H);if(D.med)traco(g,D.med,false,W,H)})};
const prim={attached:p=>{redesenha=p.requestUpdate},updateAllViews(){},paneViews:()=>[{zOrder:()=>'bottom',renderer:()=>tras},{zOrder:()=>'top',renderer:()=>frente}]};
const seg=(px,py,x1,y1,x2,y2)=>{const dx=x2-x1,dy=y2-y1,k=Math.max(0,Math.min(1,((px-x1)*dx+(py-y1)*dy)/((dx*dx+dy*dy)||1)));return Math.hypot(px-x1-k*dx,py-y1-k*dy)};
// O que há sob o ponteiro: [desenho, ponta] ou null. ponta -1 = o corpo
function acha(x,y,tol){if(D.oculto)return null;const W=ch.timeScale().width(),H=ch.panes()[0].getHeight();
  const ord=[...D.l.keys()].reverse();if(D.sel>=0)ord.unshift(D.sel);
  for(const i of ord){const o=D.l[i];if(!o)continue;const x1=X(o.p[0].t),y1=Y(o.p[0].v);
    if(UM[o.f]){if(Math.abs(o.f==='h'?y-y1:x-x1)<tol)return[i,-1];continue}
    const x2=X(o.p[1].t),y2=Y(o.p[1].v);if(Math.hypot(x-x1,y-y1)<tol+4)return[i,0];if(Math.hypot(x-x2,y-y2)<tol+4)return[i,1];
    let d;if(o.f==='linha')d=seg(x,y,x1,y1,x2,y2);else if(o.f==='raio'){const k=(W+H)*2/(Math.hypot(x2-x1,y2-y1)||1);d=seg(x,y,x1,y1,x1+(x2-x1)*k,y1+(y2-y1)*k)}
    else if(o.f==='ret')d=Math.min(seg(x,y,x1,y1,x2,y1),seg(x,y,x1,y2,x2,y2),seg(x,y,x1,y1,x1,y2),seg(x,y,x2,y1,x2,y2));
    else d=Math.min(...FIB.map(([n])=>{const Yn=Y(o.p[1].v+(o.p[0].v-o.p[1].v)*n);return seg(x,y,x1,Yn,x2,Yn)}));
    if(d<tol)return[i,-1]}
  return null}
function ponto(x,y){const i=Math.round(ch.timeScale().coordinateToLogical(x)??0);let v=vela.coordinateToPrice(y);
  if(on.ima){const b=vb[i];if(b){let m=14;for(const p of[b.o,b.h,b.l,b.c]){const d=Math.abs(Y(p)-y);if(d<m){m=d;v=p}}}}return{t:tempo(i),v}}
function ligaDesenho(){
  let ini=null,prende=false;const pos=e=>{const r=el.getBoundingClientRect();return[e.clientX-r.left,e.clientY-r.top]};
  const fim=()=>{const n=D.novo;D.novo=null;if(n.f==='med')D.med=n;else{lembra();D.l.push(n);D.sel=D.l.length-1;guardaD()}D.ferr='';el.style.cursor='';mudou()};
  el.addEventListener('pointerdown',e=>{prende=false;if(!dados||!e.isPrimary||e.button)return;const[x,y]=pos(e);if(x>ch.timeScale().width()||y>ch.panes()[0].getHeight())return;
    if(D.med){D.med=null;redesenha()}
    if(D.ferr){prende=true;ini=[x,y];const p=ponto(x,y);
      if(D.novo){D.novo.p[1]=p;D.seg=true}else{D.novo={f:D.ferr,p:UM[D.ferr]?[p]:[p,p],c:AZ};D.seg=false}redesenha()}
    else{const a=acha(x,y,e.pointerType==='touch'?16:8);if(a){prende=true;ini=[x,y];D.sel=a[0];D.pega={j:a[1],x,y,o:JSON.parse(JSON.stringify(D.l[a[0]])),mexeu:false};mudou()}else if(D.sel>=0){D.sel=-1;mudou()}}
    if(prende)try{el.setPointerCapture(e.pointerId)}catch{}},true);
  el.addEventListener('pointermove',e=>{const[x,y]=pos(e);
    if(D.novo&&(prende||e.pointerType==='mouse')){const p=ponto(x,y);if(UM[D.novo.f])D.novo.p[0]=p;else D.novo.p[1]=p;redesenha();return}
    const g=D.pega;if(!g||!prende){if(e.pointerType==='mouse'&&dados&&!D.ferr)el.style.cursor=acha(x,y,8)?'pointer':'';return}
    if(!g.mexeu){if(Math.hypot(x-g.x,y-g.y)<4)return;g.mexeu=true;lembra()}
    const o=D.l[D.sel];if(!o)return;if(g.j>=0)o.p[g.j]=ponto(x,y);
    else if(UM[o.f])o.p[0]=ponto(x,y);
    else{const i=ch.timeScale(),di=(i.coordinateToLogical(x)??0)-(i.coordinateToLogical(g.x)??0),dy=y-g.y;o.p=g.o.p.map(p=>({t:tempo(logico(p.t)+di),v:vela.coordinateToPrice(Y(p.v)+dy)}))}
    redesenha()},true);
  const solta=e=>{if(!prende)return;const[x,y]=pos(e);
    if(D.novo){const longe=ini&&Math.hypot(x-ini[0],y-ini[1])>8;if(e.type==='pointercancel')D.novo=null,mudou();else if(UM[D.novo.f]||D.seg||longe)fim();else mudou()}
    if(D.pega){if(D.pega.mexeu)guardaD();D.pega=null}
    setTimeout(()=>prende=false)};
  el.addEventListener('pointerup',solta,true);el.addEventListener('pointercancel',solta,true);
  // enquanto se desenha ou arrasta um desenho, o gráfico não rola
  for(const t of['touchstart','touchmove','mousedown'])el.addEventListener(t,e=>{if(prende){e.stopPropagation();if(t!=='mousedown'&&e.cancelable)e.preventDefault()}},{capture:true,passive:false});
}
const desenho={
  usa(f){D.ferr=D.ferr===f?'':f;D.novo=D.med=null;D.sel=-1;el.style.cursor=D.ferr?'crosshair':'';mudou()},
  apaga(){if(D.sel<0)return;lembra();D.l.splice(D.sel,1);D.sel=-1;guardaD();mudou()},
  limpa(){if(!D.l.length)return;lembra();D.l=[];D.sel=-1;guardaD();mudou()},
  desfaz(){const x=D.desf.pop();if(!x)return;D.l=JSON.parse(x);D.sel=-1;guardaD();mudou()},
  cor(c){const o=D.l[D.sel];if(!o)return;lembra();o.c=c;guardaD();mudou()},
  oculta(){D.oculto=!D.oculto;D.sel=-1;mudou()},
  larga(){const h=D.ferr||D.novo||D.med||D.sel>=0;D.ferr='';D.novo=D.med=null;D.sel=-1;el.style.cursor='';if(h)mudou();return!!h},
  get estado(){return{ferr:D.ferr,meio:!!D.novo,sel:D.l[D.sel]||null,n:D.l.length,desf:D.desf.length,oculto:D.oculto}}};

/* ---------- séries ---------- */
const pf=()=>({type:'custom',minMove:.01,formatter:x=>op.fmt(x)}),semLinha={lastValueVisible:false,priceLineVisible:false};
function principal(){
  if(vela)ch.removeSeries(vela);linhas=[];mtL=[];mtK='';vivoL=null;
  const o={priceFormat:pf(),...semLinha,autoscaleInfoProvider:f=>{const r=f();if(r?.priceRange)for(const p of niveis){r.priceRange.minValue=Math.min(r.priceRange.minValue,p);r.priceRange.maxValue=Math.max(r.priceRange.maxValue,p)}return r}},t=on.tipo;
  vela=t==='linha'?ch.addSeries(LC.LineSeries,{...o,color:AZ,lineWidth:2}):t==='area'?ch.addSeries(LC.AreaSeries,{...o,lineColor:AZ,lineWidth:2,topColor:'#2962ff55',bottomColor:'#2962ff05'})
    :t==='mt5'?ch.addSeries(LC.CandlestickSeries,{...o,upColor:M5.f,downColor:M5.b,borderUpColor:M5.v,borderDownColor:M5.v,wickUpColor:M5.v,wickDownColor:M5.v}):t==='barras'?ch.addSeries(LC.BarSeries,{...o,upColor:UP,downColor:DN,thinBars:false}):ch.addSeries(LC.CandlestickSeries,{...o,upColor:UP,downColor:DN,borderUpColor:UP,borderDownColor:DN,wickUpColor:UP,wickDownColor:DN});
  {const m=t==='mt5',l={color:m?M5.g:'#f0f3fa0f',style:m?LC.LineStyle.Dotted:LC.LineStyle.Solid};ch.applyOptions({layout:{background:{color:m?M5.f:FUNDO},textColor:m?'#ffffff':'#b2b5be'},grid:{vertLines:l,horzLines:l}});el.parentElement.classList.toggle('m5',m)}
  vela.attachPrimitive(prim);marc=LC.createSeriesMarkers(vela,[]);
  vivoL=vela.createPriceLine({price:0,color:UP,lineWidth:1,lineStyle:t==='mt5'?LC.LineStyle.Solid:LC.LineStyle.Dotted,axisLabelVisible:false,title:''})}
function abre(caixa,opt){el=caixa;op=opt;{const l=op.ler();on={...PAD,...(l.v===5?l:l.v===4?{...l,v:5,can:true,ops:true,ag:true}:{escala:l.escala||'normal'})}}if(!TIPOS.some(x=>x[0]===on.tipo))on.tipo='mt5';
  ch=LC.createChart(el,{autoSize:true,layout:{background:{color:FUNDO},textColor:'#b2b5be',fontFamily:'Inter,sans-serif',fontSize:12,panes:{separatorColor:'#2a2e39',separatorHoverColor:'#434651',enableResize:true}},
    grid:{vertLines:{color:'#f0f3fa0f'},horzLines:{color:'#f0f3fa0f'}},crosshair:{mode:LC.CrosshairMode.Normal,vertLine:{color:'#9598a1',labelBackgroundColor:'#363a45'},horzLine:{color:'#9598a1',labelBackgroundColor:'#363a45'}},
    rightPriceScale:{borderColor:'#2a2e39',scaleMargins:{top:.12,bottom:.2}},timeScale:{borderColor:'#2a2e39',timeVisible:true,secondsVisible:false,rightOffset:pequeno()?4:8,barSpacing:EB(),minBarSpacing:.8},
    localization:{locale:'pt-BR'},handleScroll:{vertTouchDrag:false},kineticScroll:{touch:true,mouse:true}});
  vol=ch.addSeries(LC.HistogramSeries,{priceScaleId:'vol',...semLinha,priceFormat:{type:'volume'}});ch.priceScale('vol').applyOptions({scaleMargins:{top:.84,bottom:0}});
  const fio=(color,lineWidth=1,x)=>ch.addSeries(LC.LineSeries,{priceFormat:pf(),color,lineWidth,...semLinha,crosshairMarkerVisible:false,autoscaleInfoProvider:()=>null,...x});
  bb=[fio('#2962ffcc'),fio('#ff6d00bb'),fio('#2962ffcc')];vwap=fio('#e040fb',2);
  // o canal da regra, vela a vela: em cima a resistência, embaixo o suporte das 20 velas anteriores
  can=['#ff9f43','#4da3ff'].map(c=>fio(c,1,{lineType:LC.LineType.WithSteps}));
  for(const[k,,c]of MM)mms[k]=fio(c);
  principal();
  ch.subscribeCrosshairMove(p=>{const i=p.logical;hover=p.point&&p.time!==undefined&&dados&&i>=0&&i<vb.length?i:null;op.legenda(hover)});
  ligaDesenho();aplica()}
const SUB=[['rsi','RSI 14'],['macd','MACD 12 26 9'],['atr','ATR 14']];
function aplica(){vol.applyOptions({visible:on.vol});for(const k in mms)mms[k].applyOptions({visible:on.mm});for(const s of bb)s.applyOptions({visible:on.bb});for(const s of can)s.applyOptions({visible:on.can});
  ch.priceScale('right').applyOptions({mode:LC.PriceScaleMode[{log:'Logarithmic',pct:'Percentage'}[on.escala]||'Normal']});
  if(SUB.some(([k])=>!!sub[k]!==on[k])){
    for(const k in sub){for(const s of sub[k])ch.removeSeries(s)}sub={};let p=1;
    const linha=(color,x)=>ch.addSeries(LC.LineSeries,{color,lineWidth:2,...semLinha,crosshairMarkerVisible:false,...x},p),nf=d=>({type:'custom',minMove:.01,formatter:x=>op.fmt(x,d)});
    if(on.rsi){const s=linha('#a87ffb',{lastValueVisible:true,priceFormat:nf(0),autoscaleInfoProvider:()=>({priceRange:{minValue:15,maxValue:85}})});for(const y of[30,50,70])s.createPriceLine({price:y,color:y===50?'#ffffff20':'#787b86',lineWidth:1,lineStyle:LC.LineStyle.Dashed,axisLabelVisible:false,title:''});sub.rsi=[s];p++}
    if(on.macd){const h=ch.addSeries(LC.HistogramSeries,{...semLinha,priceFormat:nf(1)},p);sub.macd=[h,linha(AZ,{priceFormat:nf(1)}),linha('#ff6d00',{priceFormat:nf(1)})];p++}
    if(on.atr){sub.atr=[linha('#ef5350',{lastValueVisible:true,priceFormat:nf(1)})]}
    ch.panes().forEach((x,i)=>{x.setStretchFactor(i?1:4);if(i)ch.priceScale('right',i).applyOptions({scaleMargins:{top:.16,bottom:.08}})})}
  ass='';plano=''}

/* ---------- indicadores só do gráfico ---------- */
const ema=(a,n)=>{const k=2/(n+1);let e=a[0];return a.map(x=>e=x*k+e*(1-k))};
function extras(a){const c=a.v.q.c,b=a.bars,r={};
  if(on.can){r.cx=[];r.cn=[];for(let i=20;i<b.length;i++){let x=-Infinity,n=Infinity;for(let j=i-20;j<i;j++){if(b[j].h>x)x=b[j].h;if(b[j].l<n)n=b[j].l}r.cx[i]=x;r.cn[i]=n}}
  if(on.bb){r.m=[];r.s=[];r.i=[];let s=0,q=0;const z=c[0];c.forEach((x,i)=>{x-=z;s+=x;q+=x*x;if(i>=20){const y=c[i-20]-z;s-=y;q-=y*y}if(i>=19){const m=s/20,d=2*Math.sqrt(Math.max(0,q/20-m*m));r.m[i]=m+z;r.s[i]=m+z+d;r.i[i]=m+z-d}})}
  if(on.vwap&&(a.k==='BTC'||a.mt)&&a.step<864e5){r.w=[];let d=null,pv=0,v=0;b.forEach((x,i)=>{const k=Math.floor(x.t/864e5);if(k!==d){d=k;pv=v=0}pv+=(x.h+x.l+x.c)/3*x.v;v+=x.v;r.w[i]=v?pv/v:undefined})}
  if(on.macd){const e=ema(c,12),l=ema(c,26);r.macd=e.map((x,i)=>x-l[i]);r.sinal=ema(r.macd,9)}
  return r}
const fuso=()=>-new Date().getTimezoneOffset()*60;
function pinta(a,now,preco){
  const o=a.bars,q=a.v?.q,n=o?.length||0;if(!q||q.c.length!==n)return;
  const dia=a.step>=864e5,add=(a.mt?a.fuso:fuso())+(dia?43200:0),T=x=>x.t/1e3+add,k=a.k+a.tf+(a.mt?'MT':a.src),novo=k!==chave;dados=a;
  if(D.k!==a.k){D.k=a.k;D.l=op.lerD(a.k);D.sel=-1;D.novo=D.med=null;D.desf=[];op.mudou()}
  let s=0;for(let i=Math.max(0,n-80);i<n-1;i++)s+=o[i].c+o[i].h-o[i].l;
  const as=[k,n,o[0].t,o[n-1].t,s.toFixed(3)].join(),amp=a.k==='XAU'&&!a.mt,t=on.tipo,simples=t==='linha'||t==='area',H=x=>({time:T(x),value:amp?x.h-x.l:x.v,color:t==='mt5'?'#32cd32aa':x.c>=x.o?'#08998166':'#f2364566'});
  if(as!==ass)monta(a);const b=vb,m=b.length,L=b[m-1];
  const V=(x,i)=>{if(simples)return{time:T(x),value:x.c};let o=x.o,h=x.h,l=x.l,c=x.c;
    if(t==='heikin'){const p=ha[i-1];c=(x.o+x.h+x.l+x.c)/4;o=p?(p[0]+p[1])/2:(x.o+x.c)/2;h=Math.max(h,o,c);l=Math.min(l,o,c);ha[i]=[o,c]}
    const r={time:T(x),open:o,high:h,low:l,close:c};let cor='';
    if(t==='vazias'){cor=cor||(c>=(b[i-1]?.c??o)?UP:DN);r.color=c>=o?FUNDO:cor}else if(cor)r.color=cor;
    if(cor&&t!=='barras')r.borderColor=r.wickColor=cor;return r};
  const P=(arr,i)=>arr?.[ix[i]]===undefined?{time:T(b[i])}:{time:T(b[i]),value:arr[ix[i]]};
  // cada série e seus valores: serve para carregar tudo e para atualizar só a última vela
  const pares=()=>{const r=MM.map(([e,,,w])=>[mms[e],i=>i<w?{time:T(b[i])}:P(q[e],i)]);
    if(on.bb)r.push([bb[0],i=>P(ex.s,i)],[bb[1],i=>P(ex.m,i)],[bb[2],i=>P(ex.i,i)]);
    r.push([vwap,i=>P(ex.w,i)]);if(on.can)r.push([can[0],i=>P(ex.cx,i)],[can[1],i=>P(ex.cn,i)]);
    if(sub.rsi)r.push([sub.rsi[0],i=>i<14?{time:T(b[i])}:P(q.rsi,i)]);
    if(sub.macd)r.push([sub.macd[0],i=>{if(i<34)return{time:T(b[i])};const j=ix[i],h=ex.macd[j]-ex.sinal[j],p=ex.macd[j-1]-ex.sinal[j-1];return{time:T(b[i]),value:h,color:h>=0?(h>=p?'#26a69a':'#b2dfdb'):(h<p?'#ff5252':'#ffcdd2')}}],[sub.macd[1],i=>i<34?{time:T(b[i])}:P(ex.macd,i)],[sub.macd[2],i=>i<34?{time:T(b[i])}:P(ex.sinal,i)]);
    if(sub.atr)r.push([sub.atr[0],i=>i<14?{time:T(b[i])}:P(q.atr,i)]);return r};
  if(as!==ass){ass=as;chave=k;ex=extras(a);ha=[];
    ch.applyOptions({timeScale:{timeVisible:!dia}});
    vela.setData(b.map(V));vol.setData(b.map(H));
    for(const[ser,f]of pares())ser.setData(b.map((_,i)=>f(i)));ultV=null;ultP=0;
    if(novo){hover=null;ch.priceScale('right').applyOptions({autoScale:true});agora()}}
  if(preco!==ultP){ultP=preco;const c=preco;vela.update(V({...L,h:Math.max(L.h,c),l:Math.min(L.l,c),c},m-1));vol.update(H(L));vivoL.applyOptions({price:c,color:t==='mt5'?'#8a97a8':c>=L.o?UP:DN})}
  if(a.v!==ultV){ultV=a.v;ex=extras(a);for(const[ser,f]of pares())ser.update(f(m-1));
    // operações passadas da regra
    // setas da regra com o motivo da entrada; em amarelo, o que o robô fez de verdade na conta
    const M=[],MOT={segue:'segue',volta:'volta',nao:'toque'};if(on.ops){for(const x of a.v.tr.slice(-10)){const e=b[dp[x.i]];if(!e)continue;
        M.push({time:T(e),position:x.d>0?'belowBar':'aboveBar',shape:x.d>0?'arrowUp':'arrowDown',color:x.d>0?'#00c2a0':'#ff5d69',text:(x.d>0?'C':'V')+(pequeno()?'':' '+MOT[x.tipo])});
        const f=!x.open&&b[dp[x.j]];if(f&&!pequeno())M.push({time:T(f),position:x.d>0?'aboveBar':'belowBar',shape:'circle',size:.5,color:x.R>0?'#00c2a0':'#ff5d69',text:(x.R>0?'+':'')+op.fmt(x.R)+'R'})}
      for(const x of op.feitas(a)){let i=m-1;while(i>0&&b[i].t>x.t)i--;if(b[i].t<=x.t)M.push({time:T(b[i]),position:x.d>0?'belowBar':'aboveBar',shape:'square',size:.7,color:'#ffd54a',text:x.n})}}
    marc.setMarkers(M.sort((x,y)=>x.time-y.time))}
  const mt=op.mt5(a),mk=k+mt.join();if(mk!==mtK){mtK=mk;mtL.forEach(l=>{try{vela.removePriceLine(l)}catch{}});mtL=mt.map(([t,p,c])=>vela.createPriceLine({price:p,color:c,lineWidth:1,lineStyle:LC.LineStyle.LargeDashed,axisLabelVisible:true,title:t}))}
  const vivo=a.v.action==='ENTRAR',pl=op.mostra(a)&&(on.niv||vivo)?a.v.plan:null,z=a.an?.zonas,pk=[k,pl&&[pl.e,pl.sl,pl.prot,pl.cond,vivo],on.zonas&&z&&Object.values(z).map(x=>x&&[x.de,x.ate]),n].join('|');
  if(pk!==plano){plano=pk;linhas.forEach(l=>vela.removePriceLine(l));linhas=[];caixas=[];niveis=[];
    if(on.zonas&&z)for(const x of Object.values(z))if(x)caixas.push({de:x.de,ate:x.ate,t:x.t,cor:x.s>0?'#0899811f':'#f236451f',nome:x.s>0?'Compradores':'Vendedores',tinta:x.s>0?'#42bda8':'#f7737f'});
    // só um sinal de verdade força a escala; os níveis de referência não achatam as velas
    if(pl){if(!pl.cond)niveis=[pl.sl,pl.prot];const st=pl.cond?LC.LineStyle.Dotted:LC.LineStyle.Solid;
      for(const[t,p,c]of[...(pl.cond?[]:[[vivo?'A MERCADO':'ENTRADA',pl.e,'#eef1f4']]),['STOP',pl.sl,DN],['PROTEGER O LUCRO',pl.prot,UP]])linhas.push(vela.createPriceLine({price:p,color:c,lineWidth:1,lineStyle:st,axisLabelVisible:true,title:t}));
      if(vivo)caixas.push({i:m-1,de:pl.e,ate:pl.prot,cor:'#0899812e'},{i:m-1,de:pl.sl,ate:pl.e,cor:'#f236452e'})}
    ch.applyOptions({});redesenha()}
}
const agora=()=>{ch.timeScale().applyOptions({barSpacing:EB(),rightOffset:pequeno()?4:8});ch.timeScale().scrollToRealTime();ch.priceScale('right').applyOptions({autoScale:true})};
return{abre,pinta,agora,MM,TIPOS,desenho,
  estado:()=>on,alterna(k){on[k]=!on[k];op.gravar(on);aplica();redesenha()},
  define(k,v){on[k]=v;op.gravar(on);if(k==='tipo')principal();aplica()},cor:()=>on.tipo==='mt5'?'#5f6b7a':'',
  cheio(f){ch.applyOptions({handleScroll:{vertTouchDrag:f}})},
  zoom(f){const t=ch.timeScale(),w=t.options().barSpacing;t.applyOptions({barSpacing:Math.min(60,Math.max(.8,w*f))})},
  // painéis de baixo: nome, topo e valores na vela i
  paineis(i){let y=0,p=0;const P=ch.panes(),r=[],q=dados?.v?.q;if(!q||!ex)return r;for(const[k,nome]of SUB)if(sub[k]){y+=P[p].getHeight()+1;p++;if(!P[p])break;
    r.push({nome,y,v:k==='rsi'?[[q.rsi[i],'#a87ffb',1]]:k==='atr'?[[q.atr[i],'#ef5350',2]]:ex.macd?[[ex.macd[i]-ex.sinal[i],'#26a69a',2],[ex.macd[i],'#5b8cff',2],[ex.sinal[i],'#ff8a3d',2]]:[]})}return r},
  extra:()=>ex||{},
  get hover(){return hover===null?null:ix[hover]},
  // vela sob a mira, ou a última, e a anterior a ela
  barra(){const i=hover??vb.length-1;return[vb[i],vb[i-1],hover===null||hover===vb.length-1]},
  // altura de um valor do RSI, se o painel estiver aberto
  yRsi:v=>{if(!sub.rsi)return null;const y=sub.rsi[0].priceToCoordinate(v);return y===null?null:y+ch.panes()[0].getHeight()+1},
  longe:()=>ch.timeScale().scrollPosition()<-1,
  y:p=>Y(p),x:i=>{const x=ch.timeScale().logicalToCoordinate(dp[Math.max(0,i)]??vb.length-1);return x===null?null:x+el.offsetLeft},
  larg:()=>ch.timeScale().width(),alt:()=>ch.panes()[0].getHeight()};
})();
