{
const E=Engine,C=E.CFG,$=i=>document.getElementById(i),calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const fmt=(x,d=2)=>Number(x).toLocaleString('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d});
const usd=x=>(x<0?'−':'')+'$'+fmt(Math.abs(x)),sg=x=>(x>=0?'+':'')+usd(x);
const hm=t=>new Date(t).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}),dm=t=>new Date(t).toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'});
const store={get(k,d){try{return JSON.parse(localStorage.getItem('deskbot.'+k))??d}catch{return d}},set(k,v){try{localStorage.setItem('deskbot.'+k,JSON.stringify(v))}catch{}}};
// Tempos de análise: nome, intervalo em cada fonte, duração da vela e as tendências maiores mostradas (em horas)
const M5=1/12,M15=1/4,TFS={
  '1m':{n:'1 min',td:'1min',s:6e4,dir:[M5,M15,1]},'5m':{n:'5 min',td:'5min',s:3e5,dir:[M15,1,4]},'15m':{n:'15 min',td:'15min',s:9e5,dir:[1,4,24]},'30m':{n:'30 min',td:'30min',s:18e5,dir:[1,4,24]},
  '1h':{n:'1 hora',td:'1h',s:36e5,dir:[1,4,24]},'2h':{n:'2 horas',td:'2h',s:72e5,dir:[2,4,24]},'4h':{n:'4 horas',td:'4h',s:144e5,dir:[4,24,168]},'1D':{n:'1 dia',td:'1day',s:864e5,dir:[24,168]}};
const NH={[M5]:'5 min',[M15]:'15 min',1:'1 h',2:'2 h',4:'4 h',24:'diária',168:'semanal'};
// Cada tempo tem os próprios dados: nada de um tempo entra no outro.
const TA={};const W=window.DeskWeb;let FONTE=store.get('fonte',W?'BN':'TD')==='BN'?'BN':'TD';
// objetos novos a cada troca de fonte: uma busca antiga em andamento não mistura velas
function zera(){for(const f in TFS)TA[f]=Object.fromEntries([['BTC','₿','#f3a53c'],['XAU','Au','#f2d060']].map(([k,ic,col])=>[k,{k,ic,col,src:FONTE,tf:f,step:TFS[f].s,bars:null,book:null,trades:null,price:0,at:0,err:''}]))}
zera();
const S={sel:store.get('sel','BTC'),tab:store.get('tab','pos'),bank:store.get('bank',110),risk:store.get('risk',1),busy:false,shown:{},eqP:1,log:[],tf:store.get('tf','15m'),troca:0};
if(!TFS[S.tf])S.tf='15m';
const ativos=()=>TA[S.tf];
if(!ativos()[S.sel])S.sel='BTC';
const cur=()=>ativos()[S.sel];
// casas decimais pelo tamanho do preço: ouro 2, iene 3, euro 5
const px=x=>fmt(x);
const tfn=()=>TFS[S.tf].n;
const mesmoDia=t=>new Date(t).toDateString()===new Date().toDateString();
const das=t=>mesmoDia(t)?'das '+hm(t):'de '+dm(t)+' às '+hm(t),as=t=>mesmoDia(t)?'às '+hm(t):'em '+dm(t)+' às '+hm(t);
// vela diária: a data é a do meio da vela, porque ela abre na noite anterior no Brasil
const rot=(a,t)=>a.step>=864e5?dm(t+432e5):a.step>=72e5?dm(t):hm(t),quando=(a,t)=>a.step>=864e5?new Date(t+432e5).toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit',year:'2-digit'}):dm(t)+' '+hm(t);
// abertura da vela atual, contada a partir da última vela real
const abre=(a,n=Date.now())=>{const t=a.bars.at(-1).t;return t+Math.max(0,Math.floor((n-t)/a.step))*a.step};

/* ---------- agentes ---------- */
const AG=[['CHIEF','#b58be0'],['SCOUT','#45c4dc'],['RUG','#6f9ce8'],['WHALE','#ecc94f'],['SNIPER','#ee6470'],['RISK','#4fce9c'],['EXIT','#a585ea'],['SHILL','#3fc3d6'],['SIGNAL','#f09a55'],['JOURNAL','#7597ee']];
const acol=Object.fromEntries(AG);
$('desk').innerHTML=AG.map(([n,c],i)=>`<div class="ag" id="ag-${n}" style="color:${c};--c:${c};--dl:${-i*.7}s"><div class="sl"><div class="ball"></div></div>${n}<small id="ld-${n}">…</small></div>`).join('');
const flyers=new Map();
const rel=el=>{const a=$('app').getBoundingClientRect(),b=el.getBoundingClientRect();return{x:b.left-a.left+b.width/2,y:b.top-a.top+b.height/2}};
const ease=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
// Voa da mesa até o ponto que vai ler (px dentro de #cv), marca esse ponto, mostra a leitura e volta.
const NS='http://www.w3.org/2000/svg',svgEl=(t,a)=>{const e=document.createElementNS(NS,t);for(const k in a)e.setAttribute(k,a[k]);return e};
function fly(name,tx,ty,label,hold=900,nivel=false){
  if(flyers.has(name))return Promise.resolve();
  if(calm&&!(pro()&&G.estado().ag))return new Promise(r=>setTimeout(r,250));
  return new Promise(done=>{
    const el=document.createElement('div'),c=acol[name];el.style.setProperty('--c',c);
    el.innerHTML='<div class="ball"></div><em></em>';el.lastChild.textContent=label;el.lastChild.style.color=c;$('fly').append(el);
    const ln=svgEl('path',{fill:'none',stroke:c,'stroke-opacity':.35}),mira=svgEl('g',{fill:'none',stroke:c,opacity:0});
    mira.append(svgEl('circle',{'stroke-width':2}),svgEl('path',{'stroke-dasharray':'5 4','stroke-opacity':.8}));$('ties').append(ln,mira);
    $('ag-'+name).classList.add('out');
    flyers.set(name,{el,ln,mira,tx,ty,hold,nivel,t0:performance.now(),done,name});
  });
}
function stepFly(now){
  const cv=$('cv'),box=rel(cv),w=cv.clientWidth,h=cv.clientHeight,x0=box.x-w/2,y0=box.y-h/2,cheio=$('chartBox').classList.contains('cheio'),W=geo?.W||w-70,esq=pro()?$('pro').offsetLeft:0;let k0=0;
  for(const f of flyers.values()){
    // em tela cheia a mesa fica escondida: eles saem da base do gráfico
    const home=cheio?{x:x0+w*(.25+.5*AG.findIndex(a=>a[0]===f.name)/9),y:y0+h+30}:rel($('ag-'+f.name).querySelector('.sl'));
    const alvo={x:x0+Math.min(Math.max(f.tx,esq+8),esq+W-4),y:y0+Math.min(Math.max(f.ty,58),h-34)},acima=alvo.y-y0>130;
    const to={x:Math.min(Math.max(alvo.x-30,x0+esq+62),x0+esq+W-66),y:alvo.y+(acima?-58:34)};
    const T=700,e=now-f.t0;let k,ph;
    if(e<T){k=ease(e/T);ph=0}else if(e<T+f.hold){k=1;ph=1}else if(e<2*T+f.hold){k=1-ease((e-T-f.hold)/T);ph=2}
    else{f.el.remove();f.ln.remove();f.mira.remove();$('ag-'+f.name).classList.remove('out');flyers.delete(f.name);continue}
    // lendo: a bolinha se mexe de leve em volta do ponto
    const lendo=ph===1?Math.sin((e-T)/260)*4:0,bend=Math.sin(k*Math.PI)*46,x=home.x+(to.x-home.x)*k+bend+lendo,y=home.y+(to.y-home.y)*k;
    f.el.style.transform=`translate(${x-18}px,${y-18}px)`;f.el.classList.toggle('on',ph===1);
    f.ln.setAttribute('d',ph===1?`M${x} ${y}L${alvo.x} ${alvo.y}`:`M${home.x} ${home.y}Q${home.x+30} ${(home.y+y)/2} ${x} ${y}`);
    f.mira.setAttribute('opacity',ph===1?1:0);if(ph===1){const[c,p]=f.mira.children;c.setAttribute('cx',alvo.x);c.setAttribute('cy',alvo.y);c.setAttribute('r',6+3*Math.sin((e-T)/170));p.setAttribute('d',f.nivel?`M${x0+esq} ${alvo.y}H${x0+esq+W}`:'')}
    if(ph===1&&f.done){const d=f.done;f.done=null;setTimeout(d,f.hold*.75)}
  }
}

/* ---------- avisos ---------- */
let tq=[],tOn=false;
function toast(t,tail,cls,sub){tq.push([t,tail,cls,sub]);if(!tOn)nextToast()}
function nextToast(){const x=tq.shift();if(!x){tOn=false;return}tOn=true;
  $('tT').textContent=x[0]+' ';const s=document.createElement('span');s.className=x[2]||'';s.textContent=x[1]||'';$('tT').append(s);
  $('tS').textContent=x[3]||'';$('tH').textContent=hm(Date.now());$('toast').classList.add('on');
  setTimeout(()=>{$('toast').classList.remove('on');setTimeout(nextToast,500)},3600)}
function log(a,m){S.log.unshift({t:Date.now(),a,m});S.log.length=Math.min(S.log.length,7);
  $('log').innerHTML=S.log.map(l=>`<li><time>${hm(l.t)}</time><b style="color:${acol[l.a]}">${l.a}</b><span>${esc(l.m)}</span></li>`).join('');
  $('deskMsg').textContent=a+' / '+m;$('deskMsg').style.color=acol[a]}

/* ---------- dados reais (conectores do próprio usuário) ---------- */
let mcp=null;
const CR='Crypto.com',TD='Twelve Data';
const ERR={needs_reauth:'Reconecte nas configurações do Claude',server_not_connected:'Conector não conectado no Claude',selection_required:'Escolha o conector na janela do Claude',not_in_manifest:'Conector não autorizado para esta página',approval_required:'Aprove o uso do conector',blocked_by_policy:'Conector indisponível para esta página',response_too_large:'Histórico grande demais'};
async function call(srv,tool,input,opt){
  // consulta sem resposta é abandonada: antes ela travava a busca daquele ativo
  let t;try{const r=await Promise.race([mcp.callTool(srv,tool,input,opt),new Promise((_,no)=>t=setTimeout(()=>no(new Error('sem resposta, tentando de novo')),input.outputsize>1000?45e3:12e3))]);return r.payload}
  catch(e){const x=new Error(srv+': '+(ERR[e.code]||e.message||'sem resposta'));x.code=e.code;throw x}finally{clearTimeout(t)}
}
/* Fontes: a Crypto.com é pública e sem cota diária, e mantém o app rodando. O Twelve Data tem 800 consultas por dia:
   fica só para o histórico longo e para conferir as velas do ouro depois que fecham. */
const TETO=600; // acima disso, as consultas de rotina param e sobra cota para abrir outros tempos
const hojeUTC=()=>new Date().toISOString().slice(0,10),Q=store.get('cota',{dia:'',n:0,ate:0,dia0:false});
const cota=()=>{if(Q.dia!==hojeUTC()){Q.dia=hojeUTC();Q.n=0}return Q},tdLivre=()=>Date.now()>=Q.ate,podeTD=a=>a.src==='TD'&&tdLivre(),chaveDB=a=>a.k+a.tf+(a.src==='BN'?'-BN':'');
const msgCota=()=>Q.dia0?'a cota de hoje acabou e volta às '+hm(Q.ate):'muitas consultas seguidas, volta em 1 minuto';
function semCota(txt){if(!/credit|limit/i.test(txt))return false;
  Q.dia0=/day|daily/i.test(txt);Q.ate=Q.dia0?Date.parse(hojeUTC()+'T00:00:00Z')+864e5+6e4:Date.now()+65e3;store.set('cota',Q);return true}
// Velas guardadas no aparelho: ao reabrir, só se busca o que falta
const db=new Promise(ok=>{try{const q=indexedDB.open('deskbot',1);q.onupgradeneeded=()=>q.result.createObjectStore('velas');q.onsuccess=()=>ok(q.result);q.onerror=q.onblocked=()=>ok(null)}catch(e){ok(null)}});
async function lerVelas(a){const d=await db;if(!d)return null;return new Promise(ok=>{try{const q=d.transaction('velas').objectStore('velas').get(chaveDB(a));q.onsuccess=()=>ok(q.result?.bars?.length>=900?q.result:null);q.onerror=()=>ok(null)}catch(e){ok(null)}})}
async function salvar(a){if(a.mt||!a.bars||a.bars.length<900||Date.now()-(a.salvo||0)<6e4)return;a.salvo=Date.now();const d=await db;if(d)try{d.transaction('velas','readwrite').objectStore('velas').put({bars:a.bars,real:a.real||0,dif:a.dif??null,sem:!!a.sem},chaveDB(a))}catch(e){}}
async function tdSeries(a,n,opt){
  if(a.src!=='TD')throw new Error('Binance: app fechado por mais tempo do que as velas públicas cobrem. Escolha Twelve Data');
  if(!tdLivre())throw new Error(TD+': '+msgCota());
  cota().n++;store.set('cota',Q);
  const sym=a.k==='XAU'?'XAU/USD':'BTC/USD';
  let p;try{p=await call(TD,'get_time_series',{symbol:sym,interval:TFS[a.tf].td,outputsize:n},opt)}catch(e){if(e.code!=='response_too_large'&&semCota(e.message))throw new Error(TD+': '+msgCota());throw e}
  const txt=typeof p==='string'?p:p?.result;
  const b=typeof txt==='string'?E.parseCSV(txt,a.k,a.step):[];
  if(!b.length)throw new Error(TD+': '+(semCota(String(txt))?msgCota():'sem dados'));
  return b;
}
async function history(a,stale){
  let last;for(const n of[5000,3000,1500]){try{return await tdSeries(a,n,{cache:{staleTime:stale,gcTime:36e5}})}catch(e){last=e;if(e.code!=='response_too_large')throw e}}throw last;
}
const crBars=p=>(p?.data||[]).map(b=>({t:Date.parse(b.timestamp),o:+b.open,h:+b.high,l:+b.low,c:+b.close,v:+b.volume})).filter(b=>b.c>0&&isFinite(b.t)).sort((a,b)=>a.t-b.t);
function patch(a,nb){const f=nb[0].t;
  if(a.bars.at(-1).t<f-a.step)return false; // buraco: recarregar
  a.bars=a.bars.filter(b=>b.t<f).concat(nb).slice(-5200);return true}
// Histórico público da Binance embutido no app: abre qualquer tempo sem gastar cota
async function csv(a){const r=await fetch('dados/'+a.k+a.tf+'.csv');if(!r.ok)return[];
  return(await r.text()).trim().split('\n').map(l=>{const x=l.split(',').map(Number);return{t:x[0]*1e3,o:x[1],h:x[2],l:x[3],c:x[4],v:x[5]}}).filter(x=>x.c>0&&x.t>0)}
// No site próprio, o histórico vem atualizado da Binance. O ouro de 2 h ou mais junta o embutido com as velas de 1 h
async function velasSite(a){if(a.k==='BTC'||a.step<=36e5)return W.velas(a.k,a.tf,4500);
  const b=await csv(a);if(b.length<900)return b;const nb=velasOuro(await W.velas('XAU','1h',0,b.at(-1).t),{bars:b,step:a.step});return nb.length?b.filter(x=>x.t<nb[0].t).concat(nb).slice(-5200):b}
async function semente(a){let b=[];if(W)try{b=await velasSite(a)}catch(e){}
  if(b.length<900)try{b=await csv(a)}catch(e){}
  return b.length>=900?{bars:b,real:b.at(-1).t,dif:null,sem:true}:null}
// O que estiver mais atualizado: velas do aparelho ou histórico embutido
async function guardadas(a){const[g,m]=await Promise.all([lerVelas(a),semente(a)]);
  const r=!g||(m&&m.bars.at(-1).t>g.bars.at(-1).t)?m:g;
  if(r&&a.k==='XAU'&&a.step<864e5){r.bars=r.bars.filter(b=>!(E.semPregao(b.t)&&E.semPregao(b.t+a.step-1)));r.real=Math.min(r.real||0,r.bars.at(-1).t)}return r}
// Velas públicas da Crypto.com desde um horário. Ela só entrega 50 por tempo, então a parte antiga vem de velas maiores
// divididas (x: aproximada). Elas mantêm as médias corretas, mas nunca geram sinal.
const MAIOR=['5m','15m','30m','1h','4h','1D'];
async function velasCR(inst,tf,desde){const pega=async f=>crBars(await call(CR,'get_candlestick',{instrument_name:inst,timeframe:f})),s=TFS[tf].s;
  let l=await pega(tf);if(!l.length)return l;
  for(const f of MAIOR){const S=TFS[f].s;if(l[0].t<=desde)break;if(S<=s)continue;
    const fim=l[0].t,k=S/s,mais=[];
    for(const b of await pega(f))for(let i=0;i<k;i++){const t=b.t+i*s;if(t<desde||t>=fim)continue;
      const o=b.o+(b.c-b.o)*i/k,c=b.o+(b.c-b.o)*(i+1)/k,sobe=b.c>=b.o,ih=sobe?k-1:0,il=sobe?0:k-1;
      mais.push({t,o,c,g:f+b.t,h:i===ih?b.h:Math.max(o,c),l:i===il?b.l:Math.min(o,c),v:b.v/k,x:1,fim:i===k-1})}
    l=mais.concat(l)}
  return l}
async function loadBTC(a){
  const g=a.bars?{bars:a.bars,sem:a.sem}:await guardadas(a);
  // fonte Twelve Data: histórico dela se houver cota; senão, o da Binance
  if((!g||g.sem)&&podeTD(a)&&Date.now()-(a.tdT||0)>18e4){a.tdT=Date.now();try{return await btcTD(a)}catch(e){if(!g)throw e}}
  if(g){const u=g.bars.at(-1).t,nb=await velasCR('BTC_USDT',a.tf,u),x={bars:g.bars,step:a.step};
    if(nb.length&&nb[0].t<=u&&patch(x,nb)){a.bars=x.bars;a.sem=!!g.sem;a.price=nb.at(-1).c;a.at=Date.now();a.err='';return}}
  if(W&&a.bars){const n=await semente(a);if(n&&n.bars.at(-1).t>a.bars.at(-1).t){a.bars=null;Object.assign(a,{bars:n.bars,sem:true});return candBTC(a)}}
  // só chega aqui se o app ficou fechado por mais tempo do que a Crypto.com cobre
  return btcTD(a)}
async function btcTD(a){
  const[h,p]=await Promise.all([history(a,9e5),call(CR,'get_candlestick',{instrument_name:'BTC_USDT',timeframe:a.tf})]);
  const nb=crBars(p);if(nb.length<10)throw new Error(CR+': sem velas');
  const m=new Map(h.map(b=>[b.t,b.c])),d=nb.slice(0,-1).filter(b=>m.has(b.t)).map(b=>b.c-m.get(b.t)).sort((x,y)=>x-y),s=d.length?d[d.length>>1]:0;
  const x={step:a.step,bars:h.map(b=>({t:b.t,o:b.o+s,h:b.h+s,l:b.l+s,c:b.c+s,v:b.v}))};if(!patch(x,nb))throw new Error('Histórico do BTC incompleto');a.bars=x.bars;a.sem=false;
  a.price=nb.at(-1).c;a.at=Date.now();a.err=''}
async function candBTC(a){const nb=crBars(await call(CR,'get_candlestick',{instrument_name:'BTC_USDT',timeframe:a.tf}));if(nb.length&&!patch(a,nb))await loadBTC(a);if(aoVivo('BTC')&&a.bars)poe(a,VIVO.BTC.p,VIVO.BTC.t)}
/* ---------- preço em tempo real ---------- */
const VIVO={BTC:null,XAU:null},aoVivo=k=>!!VIVO[k]&&Date.now()-VIVO[k].h<1e4;
// Põe um preço na vela certa. Devolve true quando abriu vela nova
function poe(a,p,t){const L=a.bars.at(-1),s=abre(a,t);if(t<L.t||s-L.t>a.step)return false;
  a.price=p;a.at=Date.now();a.err='';if(s>L.t){a.bars.push({t:s,o:p,h:p,l:p,c:p,v:0});return true}
  L.c=p;L.h=Math.max(L.h,p);L.l=Math.min(L.l,p);return false}
// o desenho segue o preço a cada quadro; a análise é refeita no máximo uma vez por segundo, ou na hora se abriu vela
// um rompimento aparece na hora; o último preço nunca fica sem análise
function analisaVivo(a,nova){const n=Date.now();if(!a.v)return;const d=E.rompe(a.v.canal,a.price),urge=nova||d&&d!==a.rd;a.rd=d;
  if(a.run||!urge&&n-(a.cv||0)<1e3){a.cvT??=setTimeout(()=>{a.cvT=null;if(a.v)analisaVivo(a,false)},1050);return}
  a.cv=n;compute(a);if(urge&&!S.busy&&a===cur())panels()}
function chegou(k,l){const a=ativos()[k],u=VIVO[k]?.t||0,h=Date.now();l=l.filter(x=>x.t>=u);if(!l.length)return;
  VIVO[k]={...l.at(-1),h};if(passou(k,l.at(-1).p)||!a?.bars)return;let nova=false;
  if(k==='BTC')for(const x of l)nova=poe(a,x.p,x.t)||nova;
  else{if(a.run)return;const n=a.bars.length;if(!precoOuro(a,SC.XAU))return;nova=a.bars.length>n}
  analisaVivo(a,nova)}
// sem a conexão em tempo real (dentro do Claude, ou se ela cair), pergunta o preço do BTC a cada segundo
let rap=0,rapN=0;async function rapido(){const a=cur(),n=Date.now();if(!mcp||document.hidden||rap||n<rapN||a.k!=='BTC'||!a.bars||a.run||aoVivo('BTC'))return;
  rap=1;try{const p=+(await call(CR,'get_ticker',{instrument_name:'BTC_USDT'})).last;if(p>0&&!aoVivo('BTC')&&!passou('BTC',p)&&!a.run)analisaVivo(a,poe(a,p,Date.now()))}catch(e){rapN=Date.now()+1e4}finally{rap=0}}
async function tickBTC(a){
  const[t,b,r]=await Promise.all([call(CR,'get_ticker',{instrument_name:'BTC_USDT'}),call(CR,'get_book',{instrument_name:'BTC_USDT',depth:50}),call(CR,'get_trades',{instrument_name:'BTC_USDT',count:50})]);
  const p=+t.last;if(!(p>0))return;
  a.book=b;a.trades=r.data||[];if(a.mt||aoVivo('BTC')){if(a.mt&&!aoVivo('BTC'))passou('BTC',p);a.err='';return}a.price=p;a.at=Date.now();
  const s=abre(a),L=a.bars.at(-1);
  if(s>L.t)a.bars.push({t:s,o:p,h:p,l:p,c:p,v:0});else{L.c=p;L.h=Math.max(L.h,p);L.l=Math.min(L.l,p)}
  a.err=''}
/* ---------- velas do MetaTrader ----------
   Com o robô conectado, o gráfico e a análise usam as velas da corretora do usuário, sem ajuste nenhum. O robô manda a cada
   5 segundos; entre um envio e outro, a vela de agora acompanha o preço em tempo real, e o envio seguinte a corrige. */
const MT={},ATIVOS=['XAU','BTC'],mt=k=>MT[k+S.tf]??={},RAST={XAU:[],BTC:[]},mtVivo=k=>{const m=mt(k);return m.bars?.length>=900&&m.ok&&Date.now()-m.h<9e4};let mapaMt={h:0};
function pedeVelas(){const o={};for(const k of ATIVOS){const m=mt(k);o[k]=m.bars?.length>=900?m.bars.at(-1).t/1e3:0}return o}
function velasMt(v,idade,mapa,corr,simb){const f=Object.keys(TFS).find(x=>TFS[x].s===v.m*6e4);if(f!==S.tf)return;mapaMt={...mapa,h:Date.now()-idade*1e3};
  for(const k of ATIVOS){const m=mt(k),nb=(v[k]||[]).map(x=>({t:x[0]*1e3,o:x[1],h:x[2],l:x[3],c:x[4],v:x[5]}));
    if(!m.bars){if(nb.length<900)continue;m.bars=nb}
    else if(!nb.length||nb[0].t>m.bars.at(-1).t){m.bars=null;continue} // buraco: pede tudo de novo
    else m.bars=m.bars.filter(b=>b.t<nb[0].t).concat(nb).slice(-5200);
    m.corr=/^exness/i.test(corr)?'Exness':corr||'';m.s=simb?.[k]||'';{const f=v.f?.[k]||0,z=(86400-f)%86400;m.fuso=z>50400?z-86400:z}m.ok=!!(mapa[k]>>Object.keys(TFS).indexOf(f)&1);m.h=Date.now()-idade*1e3;m.n=(m.n||0)+1;
    // diferença entre a corretora e o preço em tempo real, no mesmo instante
    const r=RAST[k].reduce((a,x)=>!a||Math.abs(x.h-m.h)<Math.abs(a.h-m.h)?x:a,null),d=r&&Math.abs(r.h-m.h)<4e3?m.bars.at(-1).c-r.p:null;m.dif=d!==null&&Math.abs(d/r.p)<.01?d:null}}
// Coloca as velas da corretora no gráfico; devolve true enquanto elas mandam
const ABRIU=Date.now();
function usaMt(a){const m=mt(a.k);if(!mtVivo(a.k)){
    // ao abrir o app, dá tempo de o robô responder antes de mostrar outra fonte
    if(!a.bars&&!a.run&&Date.now()-ABRIU<9e3&&robo?.falta()==='espera')return true;
    // acabou de trocar de tempo e o robô tem essas velas: espera por elas em vez de mostrar outra fonte
    const n=Date.now();if(!a.run&&n-S.troca<6e3&&n-mapaMt.h<6e4&&mapaMt[a.k]>>Object.keys(TFS).indexOf(S.tf)&1)return true;
    if(a.mt&&!a.run){a.mt=false;a.bars=a.v=a.an=a.zs=null;a.dif=null;a.sem=false;a.try=a.cand=0;log('CHIEF',a.k+': MetaTrader sem resposta, usando a fonte reserva');panels()}return a.mt}
  if(a.run||a.mt&&a.mtn===m.n)return true;const era=a.mt;a.bars=m.bars.map(b=>({...b}));a.mt=true;a.fuso=m.fuso||0;a.mtn=m.n;a.price=a.bars.at(-1).c;a.at=a.visto=m.h;a.err='';a.stale=false;a.parado=0;a.imovel=false;a.nv=(a.nv||0)+1;
  if(!era){a.v=a.an=a.zs=null;log('SCOUT',a.k+': velas da sua corretora')}
  const r=RAST[a.k].at(-1);if(r&&Date.now()-r.h<3e3)moveMt(a,r.p);compute(a);if(!S.busy&&a===cur())panels();return true}
function moveMt(a,p){const m=mt(a.k);if(m.dif==null||a.k==='XAU'&&E.goldClosed(Date.now()))return false;return poe(a,Math.round((p+m.dif)*100)/100,Date.now())}
// todo preço em tempo real passa por aqui; devolve true se o gráfico está com as velas da corretora
function passou(k,p){const l=RAST[k],h=Date.now();l.push({h,p});while(l.length>2&&h-l[0].h>12e4)l.shift();const a=ativos()[k];if(!a.mt||!a.bars)return false;analisaVivo(a,moveMt(a,p));return true}
/* ---------- varredura ao vivo: futuros da Crypto.com (book, negócios, volume, contratos abertos) ---------- */
const SC={BTC:{i:'BTCUSD-PERP',u:'BTC',c:4},XAU:{i:'XAUUSD-PERP',u:'oz',c:2}};
for(const k in SC)Object.assign(SC[k],{book:null,bt:0,flow:null,ft:0,tk:null,oi:[],vol:{},d1:null,dif:[],last:{},er:{}});
const med=l=>[...l].sort((x,y)=>x-y)[l.length>>1];
const fresco=(t,s)=>Date.now()-t<s*1e3;
// cada leitura no seu ritmo; uma falha não derruba as outras
async function ler(s,nome,cada,fn){const n=Date.now();if(n-(s.last[nome]||0)<cada)return;s.last[nome]=n;try{await fn();delete s.er[nome]}catch(e){s.er[nome]=e.message}}
function precoOuro(a,s){const viv=aoVivo('XAU'),t0=viv?VIVO.XAU.h:s.bt,meio=viv?VIVO.XAU.p:s.book?.meio; // preço do ouro à vista ao vivo: meio do book do futuro + diferença medida contra o Twelve Data
  if(a.mt||a.parado||(a.sem?a.dif==null:!s.dif.length)||!meio||!fresco(t0,10)||!a.td||Date.now()-a.td>6e5||E.goldClosed(Date.now()))return;
  const p=meio+(a.sem?a.dif:med(s.dif));if(Math.abs(p/a.tdp-1)>(Date.now()-a.td<7e4?.005:.02))return;
  const L=a.bars.at(-1),ag=abre(a);a.price=p;a.at=t0;if(ag===L.t){L.c=p;L.h=Math.max(L.h,p);L.l=Math.min(L.l,p)}else if(viv&&ag-L.t===a.step)a.bars.push({t:ag,o:p,h:p,l:p,c:p,v:0});return true}
async function medeOuro(a){const s=SC.XAU;a.td=Date.now();a.tdp=a.bars.at(-1).c;
  if(!fresco(s.bt,10))try{const b=E.lerBook(await call(CR,'get_book',{instrument_name:s.i,depth:50}));if(b){s.book=b;s.bt=Date.now()}}catch(e){}
  if(Date.now()-a.td>15e3||a.fonte!==TD)return;
  if(s.book&&fresco(s.bt,10)&&Date.now()-a.bars.at(-1).t<a.step+6e4){const d=a.tdp-s.book.meio;if(!a.parado&&Math.abs(d/a.tdp)<.01){s.dif=[...s.dif,d].slice(-5);store.set('dif',med(s.dif))}}
  precoOuro(a,s)}
async function varrer(){
  const a=cur(),s=SC[a.k],n=()=>Date.now();if(!a.bars)return;
  await Promise.all([
    ler(s,'book',a.k==='XAU'&&!aoVivo('XAU')?1500:5e3,async()=>{const b=E.lerBook(await call(CR,'get_book',{instrument_name:s.i,depth:50}));if(!b)throw new Error(CR+': book vazio');s.book=b;s.bt=n();if(a.k==='XAU'&&!aoVivo('XAU'))passou('XAU',b.meio)}),
    ler(s,'flow',1e4,async()=>{s.flow=E.lerFluxo((await call(CR,'get_trades',{instrument_name:s.i,count:150}))?.data,n());s.ft=n()}),
    ler(s,'tk',1e4,async()=>{const t=await call(CR,'get_ticker',{instrument_name:s.i});s.tk={last:+t.last,ch:+t.change*100,hi:+t.high,lo:+t.low,usd:+t.volume_value,oi:+t.open_interest};s.oi=[...s.oi,{t:n(),v:s.tk.oi}].filter(x=>n()-x.t<36e5)}),
    ler(s,'vol'+a.tf,6e4,async()=>{const v=crBars(await call(CR,'get_candlestick',{instrument_name:s.i,timeframe:a.tf}));if(v.length>21){const m=v.slice(-22,-2).reduce((t,x)=>t+x.v,0)/20;s.vol[a.tf]={x:m?v.at(-2).v/m:0,q:v.at(-2).v}}}),
    ler(s,'d1',6e5,async()=>{s.d1=crBars(await call(CR,'get_candlestick',{instrument_name:s.i,timeframe:'1D'}))}),
  ]);
  // velas de 5 min como base das tendências menores que o tempo escolhido
  const m=TA['5m'][a.k];if(a.tf!=='5m'&&a.v&&!m.run&&n()-S.troca>25e3&&n()-(m.base||0)>6e5){m.base=n();m.run=true;try{if(a.k==='BTC')await(m.bars?candBTC(m):loadBTC(m));else await(m.bars?tickXAU(m):loadXAU(m));salvar(m)}catch(e){}finally{m.run=false}}
  if(a.k==='XAU'&&a===cur()&&!a.run&&precoOuro(a,s))compute(a);
  if(!S.busy&&a===cur())panels();
}
function tendTF(a,f){const h=TFS[f].s/36e5,p=h>=24?[9,21]:[21,50],m=TA['5m'][a.k].bars;let d=null;
  if(TFS[f].s>=a.step)d=E.direcao(a.bars,h,...p);
  if(d===null&&m&&TFS[f].s>=3e5&&h<24)d=E.direcao(m,h,...p);
  if(d===null&&f==='1D'&&SC[a.k].d1?.length>21)d=E.direcao(SC[a.k].d1,24,...p);return d}
// Leituras do mercado, só para mostrar: dado fresco e com negócio suficiente. Não mexem na entrada
function leitura(a){const s=SC[a.k],b=fresco(s.bt,30)?s.book:null,fl=fresco(s.ft,40)?s.flow:null,fino=!s.tk||s.tk.usd<2e7,vF=fl&&!fino&&fl.parado<5;
  const T=Object.keys(TFS).slice(1).map(f=>[f,tendTF(a,f)]),al=T.filter(x=>x[1]===1).length,ba=T.filter(x=>x[1]===-1).length,v=p=>p>=60?1:p<=40?-1:0;
  return{s,b,fl,fino,vF,T,al,ba,leit:[['Tendência',al>=5?1:ba>=5?-1:0],['Book',b?v(b.pct):null],['Fluxo',vF?v(fl.pct):null]]}}
function drawScan(a){
  const el=$('scan');if(!a.v){el.hidden=true;return}el.hidden=false;
  const x=leitura(a),{s,b,fl}=x,q=n=>n<10**-s.c?'<'+fmt(10**-s.c,s.c):fmt(n,s.c),w=v=>v===null?'<i class="mut">sem dado</i>':v>0?'<i class="up">compradores</i>':v<0?'<i class="dn">vendedores</i>':'<i class="amb">equilíbrio</i>';
  const barra=(p,e,d)=>`<div class="bx" style="background:linear-gradient(90deg,#4fd6a566 ${p}%,#f0637c66 0)"><span>${e}</span><span>${d}</span></div>`;
  const M=n=>n>=1e6?fmt(n/1e6,1)+' mi':fmt(n/1e3,0)+' mil',o0=s.oi[0],t=s.tk,vl=s.vol[a.tf],oiMin=o0?(Date.now()-o0.t)/6e4:0;
  const idade=s.bt?Math.round((Date.now()-s.bt)/1e3):null;
  let h=`<div class="hd"><h2>Varredura ao vivo</h2><span class="r num ${idade===null||idade>30?'dn':'mut'}">${idade===null?'conectando':'book há '+idade+' s'}</span></div>`;
  h+='<div class="vt">'+x.leit.map(([n,v])=>`<div><span>${n}</span>${w(v)}</div>`).join('')+'</div>';
  h+='<h3>Tendência em cada tempo</h3><div class="tt num">'+x.T.map(([f,d])=>`<div class="${d===null?'mut':d>0?'up':d<0?'dn':'amb'}"><b>${f}</b>${d===null?'…':d>0?'alta':d<0?'baixa':'neutra'}</div>`).join('')+'</div>';
  if(b)h+=`<h3>Book de ordens · futuro ${esc(s.i)}</h3>`+barra(b.pct,'Compra '+fmt(b.pct,0)+'%',fmt(100-b.pct,0)+'% Venda')+`<table class="lb"><tr><th>Qtd.</th><th>Compra</th><th>Venda</th><th>Qtd.</th></tr>`+[0,1,2,3,4,5].map(i=>{const c=b.c[i],v=b.v[i];return`<tr><td>${c?q(c.q):''}</td><td class="up">${c?fmt(c.p):''}</td><td class="dn">${v?fmt(v.p):''}</td><td>${v?q(v.q):''}</td></tr>`}).join('')+'</table>'
    +dl([['Maior ordem de compra',q(b.muroC.q)+' em '+fmt(b.muroC.p),'up'],['Maior ordem de venda',q(b.muroV.q)+' em '+fmt(b.muroV.p),'dn'],['Spread',fmt(b.spread)],['Faixa lida','± '+fmt(b.faixa)]]);
  h+='<h3>Fluxo e volume</h3>'+(fl?barra(fl.pct,'Compraram '+fmt(fl.pct,0)+'%',fmt(100-fl.pct,0)+'% Venderam')+`<p class="mut">${fl.n} negócios a mercado nos últimos ${fl.min<1?fmt(fl.min*60,0)+' s':fmt(fl.min,0)+' min'}: ${q(fl.compra)} ${s.u} de compra e ${q(fl.venda)} de venda.${x.vF?'':' Poucos negócios: não use esta leitura.'}</p>`:'<p class="mut">Sem negócios recentes.</p>');
  if(t)h+=dl([['Volume 24 h','US$ '+M(t.usd)],['Volume da última vela',vl?fmt(vl.x,1)+'x a média':'—',vl&&!x.fino&&vl.x>=1.5?'up':''],['Contratos abertos',fmt(t.oi,0)+' '+s.u],['Mudança'+(oiMin>=2?' em '+fmt(oiMin,0)+' min':''),o0&&o0.v&&oiMin>=2?(t.oi>=o0.v?'+':'')+fmt((t.oi/o0.v-1)*100,2)+'%':'—'],['Variação 24 h',(t.ch>=0?'+':'')+fmt(t.ch,2)+'%',t.ch>=0?'up':'dn'],['Mín. e máx. 24 h',fmt(t.lo,0)+' a '+fmt(t.hi,0)]]);
  h+=`<p class="mut">${a.k==='XAU'?'O ouro à vista não tem book nem volume público. Estes dados são do futuro de ouro da Crypto.com, que tem pouco volume. ':'Dados do futuro de BTC da Crypto.com, uma corretora só, não o mercado inteiro. '}Book, fluxo e volume não mudam a entrada: ainda não há histórico para provar que ajudam.</p>`;
  const eC=s.er.book||s.er.flow||s.er.tk||(a.err.startsWith(CR)?a.err:''),eT=a.err&&!a.err.startsWith(CR)?a.err:'';
  h+=`<p class="ap"><span class="${eC||!s.bt?'dn':'up'}">●</span> ${eC?esc(eC):'Crypto.com '+(s.bt?'conectada':'conectando')} ${a.src==='BN'?'<span class="mut">●</span> '+(eT?esc(eT):'Twelve Data desligada'):`<span class="${eT?'dn':tdLivre()?'up':'amb'}">●</span> ${eT?esc(eT):tdLivre()?'Twelve Data conectada':'Twelve Data: '+esc(msgCota())+'. O app segue pela Crypto.com'}`}</p>`;
  if(a.k==='XAU'&&a.fonte&&!a.mt)h+=`<p class="mut">Velas do ouro agora: ${a.sem?'preço do futuro (Binance e Crypto.com), que pode ficar alguns dólares longe do ouro à vista da sua corretora':a.fonte===TD?'preço à vista, Twelve Data':'futuro da Crypto.com ajustado ao preço à vista, até a próxima conferência'}. Consultas ao Twelve Data hoje neste aparelho: ${cota().n}.</p>`;
  el.innerHTML=h}

// ----- ouro: Twelve Data confere (à vista), Crypto.com mantém (futuro ajustado ao preço à vista) -----
const ouroReal=a=>{if(a.sem)a.dif=null;a.sem=false;a.real=a.bars.at(-1).t;a.fonte=TD;a.price=a.bars.at(-1).c;a.at=Date.now();a.err='';
  a.parado=!E.goldClosed(Date.now())&&Date.now()-a.real>Math.max(9e5,a.step*8/3)?Date.now():0;return medeOuro(a)}; // feriado: à vista parado
async function loadXAU(a){
  const g=a.bars?null:await guardadas(a);
  if(g){a.bars=g.bars;a.real=g.real;a.dif=g.dif;a.sem=g.sem;return tickXAU(a,true)}
  a.bars=await history(a,3e4);await ouroReal(a)}
async function tickXAU(a,abrindo){const n=Date.now();
  if(E.goldClosed(n)&&!abrindo){a.at=n;return}
  // no máximo uma conferência por vela e uma a cada 3 minutos
  const vez=abrindo||(cota().n<TETO&&n-(a.tdT||0)>=18e4&&Math.floor(n/a.step)!==Math.floor((a.tdT||0)/a.step))||(a.parado&&n-a.tdT>=9e5)||(a.sem&&n-(a.tdT||0)>=18e4);
  if(vez&&podeTD(a))try{a.tdT=n;
    // pede velas suficientes para trocar por preço à vista tudo o que veio do futuro
    // com o histórico embutido, troca tudo pelo ouro à vista
    if(a.sem)a.bars=await history(a,3e4);
    else{const nb=await tdSeries(a,Math.min(5000,Math.ceil((n-a.real)/a.step)+10));if(!patch(a,nb))a.bars=await history(a,3e4)}
    await ouroReal(a);return}catch(e){a.tdE=e.message}
  if(E.goldClosed(n)){try{await candOuro(a)}catch(e){}a.price=a.bars.at(-1).c;a.at=n;a.err='';return}
  if(a.parado)return;
  try{await candOuro(a)}catch(e){
    // buraco maior que as velas públicas: só o Twelve Data cobre
    if(!e.buraco)throw e;
    if(W&&a.src==='BN'){const g=await semente(a);if(g&&g.bars.at(-1).t>a.bars.at(-1).t){a.bars=g.bars;a.real=g.real;a.dif=null;a.sem=true;return candOuro(a)}}
    if(vez)throw new Error(a.src==='BN'?'Binance: app fechado por mais tempo do que as velas públicas cobrem. Escolha Twelve Data':tdLivre()?a.tdE||msgErroOuro:TD+': '+msgCota());
    a.bars=await history(a,3e4);await ouroReal(a)}
}
const msgErroOuro='Faltam velas do ouro: '+TD+' fora do ar';
// Junta velas públicas menores no mesmo relógio das velas do ouro à vista (2h, 4h e 1D não abrem na hora cheia UTC)
function velasOuro(nb,a){
  const fase=a.bars.at(-1).t%a.step,src=a.step>36e5?36e5:a.step,out=[];
  for(const b of nb){if(E.semPregao(b.t)&&E.semPregao(b.t+src-1))continue;
    let t=Math.floor((b.t-fase)/a.step)*a.step+fase;
    if(a.step===864e5&&new Date(t).getUTCDay()===5)t-=864e5; // a sobra de sexta entra na própria sexta
    const o=out.at(-1);if(o&&o.t===t){o.h=Math.max(o.h,b.h);o.l=Math.min(o.l,b.l);o.c=b.c;o.v+=b.v;if(b.x)o.x=1}else out.push({...b,t,ini:b.t})}
  if(out[0]&&out[0].ini!==out[0].t&&!E.semPregao(out[0].t))out.shift(); // primeira vela incompleta
  return out}
async function candOuro(a){
  const s=SC.XAU,[p,k]=await Promise.all([velasCR(s.i,a.step>36e5?'1h':a.tf,a.bars.at(-1).t-(a.sem&&a.dif==null?Math.max(3*a.step,108e5):0)),call(CR,'get_book',{instrument_name:s.i,depth:50})]);
  const nb=velasOuro(p,a),bk=E.lerBook(k),u=a.bars.at(-1).t;
  if(!nb.length||!bk)throw new Error(CR+': ouro sem dados');
  if(nb[0].t>u){const e=new Error('faltam velas');e.buraco=true;throw e}
  // diferença entre à vista e futuro, medida nas velas que as duas fontes têm
  const m=new Map(a.bars.filter(b=>b.t<=a.real).map(b=>[b.t,b.c])),par=nb.filter(b=>m.has(b.t)&&b.t<Date.now()-a.step),neg=par.filter(b=>b.v>0&&b.t<a.real&&!b.x),
    // histórico embutido: só fechamentos exatos, sem a última vela, que pode estar incompleta
    ex=par.filter(b=>b.t<a.real&&(!b.x||b.fim||a.step>36e5)),exv=ex.filter(b=>b.v>0),l=(a.sem?(exv.length?exv:ex):neg.length>2?neg:par).map(b=>m.get(b.t)-b.c);
  if(a.sem){if(a.dif==null&&l.length)a.dif=med(l)}else if(neg.length>2)a.dif=med(l);else a.dif??=s.dif.length?med(s.dif):l.length?med(l):store.get('dif',null);
  if(a.dif==null||Math.abs(a.dif/bk.meio)>.01)throw new Error('Ouro da '+CR+' sem referência do preço à vista');
  const d=a.dif,old=new Map(a.bars.map(b=>[b.t,b]));
  for(const b of nb){if(b.t<a.real)continue;const x=old.get(b.t),y={t:b.t,o:b.o+d,h:b.h+d,l:b.l+d,c:b.c+d,v:b.v};if(b.x){y.x=1;y.g=b.g}
    // guarda máxima, mínima e abertura já vistas ao vivo
    if(x){y.o=x.o;y.h=Math.max(x.h,y.h);y.l=Math.min(x.l,y.l);if(!b.v)y.c=x.c;y.h=Math.max(y.h,y.c);y.l=Math.min(y.l,y.c);if(!b.x){delete x.x;delete x.g}Object.assign(x,y)}else a.bars.push(y)}
  a.bars=a.bars.slice(-5200);
  if(E.goldClosed(Date.now()))return;
  s.book=bk;s.bt=Date.now();if(!a.sem&&!s.dif.length)s.dif=[d];
  const pr=bk.meio+(a.sem?d:med(s.dif)),ag=abre(a);if(ag>a.bars.at(-1).t)a.bars.push({t:ag,o:pr,h:pr,l:pr,c:pr,v:0});
  const L=a.bars.at(-1);L.c=pr;L.h=Math.max(L.h,pr);L.l=Math.min(L.l,pr);
  a.price=pr;a.at=a.td=Date.now();a.tdp=pr;a.fonte=CR;a.err=''}
// Futuro quase sem negócio gera vela parada, e sinal em cima dela não vale
// Com o mercado parado, o Twelve Data segue mandando velas que variam centavos. Pega feriado que não está no calendário.
function imovel(a){const n=Date.now();if(a.k!=='XAU'||a.fonte!==TD||a.step>9e5||E.goldClosed(n)||E.goldClosed(n-48e5))return false;
  const c=a.bars.filter(b=>b.t>=n-45e5&&!b.x).map(b=>b.c);return c.length>=4&&(Math.max(...c)-Math.min(...c))/c[0]<.0003}
function velasRuins(a){if(a.mt)return[];if((a.imovel=imovel(a)))return['Preço do ouro sem movimento, possível feriado'];if(a.k!=='XAU'||a.fonte!==CR)return[];const l=a.bars.slice(-21,-1);
  return l.filter(b=>!b.x&&b.t>a.real&&b.h===b.l).length>=5?['Ouro com poucos negócios na fonte reserva']:[]}

/* ---------- alarme sonoro: toca sem parar até apertar OK ---------- */
// avisos: 'ops' = só quando o robô abre ou fecha uma operação; 'tudo' = também sinais, zonas e simulação
const AV={v:store.get('avisos','ops')},aviso=(...x)=>{if(AV.v!=='ops')toast(...x)};
const AL={ctx:null,no:null,l:[],ok:store.get('ok',[]),vib:0,tela:null};
const chave=a=>a.k+a.tf+a.v.plan.t+a.v.plan.d,somOn=()=>AL.ctx?.state==='running';
// sirene de 1,2 s em volume máximo, repetida pelo próprio áudio (não depende de temporizador)
function sirene(c){const r=c.sampleRate,b=c.createBuffer(1,r*1.2|0,r),d=b.getChannelData(0);let f=0;
  for(let i=0;i<d.length;i++){const t=i/r,p=t%.2;f+=(((t/.2|0)%2)?2900:2200)/r;d[i]=t<1&&p<.18?(f%1<.5?.95:-.95)*Math.min(1,p/.004,(.18-p)/.004):0}return b}
// o navegador só deixa tocar depois de um toque na página
async function ligaSom(){try{if(navigator.audioSession)navigator.audioSession.type='playback';AL.ctx??=new(window.AudioContext||window.webkitAudioContext)();if(!somOn())await AL.ctx.resume()}catch(e){}
  if(AL.l.length)toca();acordada();drawSom()}
function toca(){const c=AL.ctx;if(!c||AL.no)return;if(!somOn()){c.resume().catch(()=>{});if(!somOn())return}
  AL.no=c.createBufferSource();AL.no.buffer=sirene(c);AL.no.loop=true;AL.no.connect(c.destination);AL.no.start()}
async function acordada(){if(document.hidden||(AL.tela&&!AL.tela.released))return;try{AL.tela=await navigator.wakeLock?.request('screen')}catch(e){AL.tela=null}}
function alarmar(a){if(AV.v==='ops')return;const id=chave(a);if(AL.ok.includes(id)||AL.l.some(x=>x.id===id))return;
  AL.l=AL.l.filter(x=>!x.teste&&x.a!==a);AL.l.push({id,a,h:Date.now(),d:a.v.plan.d,p:a.v.plan});abreAlarme()}
function abreAlarme(){toca();navigator.vibrate?.([600,200,600]);clearInterval(AL.vib);AL.vib=setInterval(()=>navigator.vibrate?.([600,200,600]),1600);
  const n=$('alarme').hidden;$('alarme').hidden=false;drawAlarme();if(n)$('alOk').focus()}
function drawAlarme(){if(!AL.l.length)return;
  const h=AL.l.map(x=>{if(x.teste)return'<div class="ai"><b>Teste do alarme</b><p>É assim que vai tocar quando aparecer uma entrada. Aumente o volume do aparelho se estiver baixo.</p></div>';
    const v=x.a.v,vale=v?.action==='ENTRAR'&&chave(x.a)===x.id;if(vale)x.p=v.plan;const p=x.p;
    return`<div class="ai"><b class="${x.d>0?'up':'dn'}">${esc(C[x.a.k].name)} ${x.a.tf} · ${x.d>0?'COMPRA':'VENDA'} A MERCADO</b>`+(vale?dl([['Entrada',fmt(p.e)],['Stop',fmt(p.sl),'dn'],['Proteger o lucro em',fmt(p.prot),'up']])+`<p>Avisou às ${hm(x.h)}. Vale até a vela fechar, ${hm(p.ate)}.</p>`:`<p class="amb">Avisou às ${hm(x.h)}, mas não entre mais: o preço ou o horário já passou.</p>`)+'</div>'}).join('');
  if(AL.h!==h)$('alL').innerHTML=AL.h=h;
  $('alT').textContent=AL.l[0].teste?'Teste':'Entrada encontrada';$('alS').textContent=AL.no&&somOn()?'':'O navegador bloqueou o som. Toque nesta tela para ouvir.'}
function paraAlarme(){try{AL.no?.stop()}catch(e){}AL.no=null;clearInterval(AL.vib);navigator.vibrate?.(0);
  AL.ok=[...AL.ok,...AL.l.filter(x=>!x.teste).map(x=>x.id)].slice(-40);store.set('ok',AL.ok);AL.l=[];AL.h='';$('alarme').hidden=true;$('somB').focus()}
function drawSom(){const on=somOn();$('som').className=on?'up':'amb';$('somT').textContent=on?AV.v==='ops'?'Som ligado. Toca quando o robô abre ou fecha uma operação.':'Som ligado. Entrada: toca até você apertar OK.'+(ZN.on?' Zona: toque curto.':' Zona: sem som.'):'Som desligado: toque para ligar';$('somB').textContent=on?'Testar':'Ligar som';
  $('somZ').textContent='Som das zonas: '+(ZN.on?'ligado':'desligado');$('somZ').setAttribute('aria-pressed',ZN.on);$('somZ').hidden=AV.v==='ops';$('avB').textContent='Avisos: '+(AV.v==='ops'?'só operações':'tudo')}
$('avB').onclick=()=>{AV.v=AV.v==='ops'?'tudo':'ops';store.set('avisos',AV.v);if(AV.v==='ops'&&AL.l.length)paraAlarme();drawSom()};

/* ---------- aviso de zona: som curto e diferente, uma vez por toque. Zona não é entrada ---------- */
const ZN={on:store.get('somZona',true),ate:0};
function sino(c){const r=c.sampleRate,b=c.createBuffer(1,r*1.9|0,r),d=b.getChannelData(0);
  [[0,784],[.22,1047],[.44,1319],[.95,784],[1.17,1047],[1.39,1319]].forEach(([t0,f])=>{for(let i=t0*r|0,k=0;i<d.length&&k<r*.5;i++,k++){const t=k/r;d[i]+=.6*Math.min(1,t/.005)*Math.exp(-7*t)*(Math.sin(6.2832*f*t)+.35*Math.sin(12.5664*f*t))}});
  for(let i=0;i<d.length;i++)d[i]=Math.max(-.95,Math.min(.95,d[i]));return b}
// a sirene de entrada tem prioridade: com ela tocando, a zona só aparece na tela
function tocaZona(op){const c=AL.ctx;if(!(op||ZN.on&&AV.v!=='ops')||AL.l.length||AL.no||!c)return false;if(!somOn()){c.resume().catch(()=>{});return false}
  if(c.currentTime<ZN.ate)return true;ZN.ate=c.currentTime+1.9;const n=c.createBufferSource();n.buffer=sino(c);n.connect(c.destination);n.start();navigator.vibrate?.([200,100,200]);return true}
function vigiaZona(a){const n=Date.now(),v=a.v,L=a.bars.at(-1),p=a.price;
  if(n-a.at>9e4||a.parado||(a.k==='XAU'&&E.goldClosed(n))){a.zs=null;return}
  const o=a.zs&&n-a.zs.n<6e5?a.zs:null,id=z=>z.s+':'+z.t,Z=new Map((o?.z||[]).map(z=>[id(z),z]));
  const at=Object.values(E.zonas(a.bars,v.q,p)).filter(Boolean);for(const z of at)Z.set(id(z),z);
  // extremos novos desde a última leitura: pega o pavio que entrou na zona e já saiu
  let lo=p,hi=p;if(o)for(let i=a.bars.length-1;i>=0&&a.bars[i].t>=o.t;i--){const b=a.bars[i];if(b.x)continue;if(b.t>o.t||b.l<o.l)lo=Math.min(lo,b.l);if(b.t>o.t||b.h>o.h)hi=Math.max(hi,b.h)}
  a.za??={};
  for(const[k,z]of Z){const T=a.za[k],toca=z.s>0?lo<=z.ate:hi>=z.de;
    if(T){if(!toca&&n-T.h>3e5&&(z.s>0?p-z.ate:z.de-p)>.5*v.atr)delete a.za[k]; // afastou: pode avisar de novo
      continue}
    if(!toca)continue;
    a.za[k]={h:n};const quem=z.s>0?'compradores':'vendedores';a.zt={s:z.s,h:n,de:z.de,ate:z.ate,ja:!o};
    if(!o)continue; // já estava na zona quando o app abriu: mostra, mas não toca
    tocaZona();aviso(C[a.k].name+' '+a.tf,'tocou a zona de '+quem,z.s>0?'up':'dn',px(z.de)+' a '+px(z.ate)+' · ainda não é entrada');log('WHALE',a.k+' tocou zona de '+quem)}
  a.zs={n,t:L.t,l:L.l,h:L.h,z:at}}

/* ---------- painel da busca contínua ---------- */
// canal em texto: quanto falta para cada lado
const canTxt=v=>'Resistência '+px(v.canal.mx)+', suporte '+px(v.canal.mn),nl=d=>d>0?'compra':'venda',tdTxt=v=>'Tendência de '+(v.tend>0?'alta':'baixa'),faltaTxt=v=>v.price>v.canal.mx?'Acima da resistência'+(v.conf?', falta a vela fechar':''):v.price<v.canal.mn?'Abaixo do suporte'+(v.conf?', falta a vela fechar':''):'Falta subir '+px(v.canal.mx-v.price)+' para '+nl(v.cima)+' ou cair '+px(v.price-v.canal.mn)+' para '+nl(v.baixo);
const dur=s=>{s=Math.max(0,Math.round(s));const h=s/3600|0,m=(s%3600)/60|0;return h?h+' h '+m+' min':m?m+' min '+String(s%60).padStart(2,'0')+' s':s+' s'};
function busca(a,n){const fech=a.k==='XAU'&&E.goldClosed(n),v=a.v;
  if(!v)return a.err?['dn','Sem dados: '+a.err]:['amb','Carregando o histórico'];
  if(fech)return['mut','Mercado fechado: '+E.mercado(n).motivo+'. A busca volta '+quandoAbre(E.mercado(n).muda)];
  // parado: preço velho, ou a vela que já fechou não chegou
  if(n-a.visto>(a.k==='BTC'?9e4:66e4)||(abre(a,n)>a.bars.at(-1).t&&n-abre(a,n)>24e4))return['dn','Busca parada'+(a.err?': '+a.err:': a última vela não chegou')+'. Tentando de novo'];
  if(v.action==='ENTRAR')return[v.plan.d>0?'up':'dn',(v.plan.d>0?'COMPRA':'VENDA')+' a mercado agora'];
  if(v.vetos.length)return['amb',v.vetos[0]];
  if(v.action==='DENTRO')return[v.plan.d>0?'up':'dn',(v.plan.d>0?'Compra':'Venda')+' em curso desde '+px(v.plan.e)];
  return['',faltaTxt(v)]}
function zonaTxt(a,n){const z=a.zt;if(!a.v||!z||n-z.h>36e5)return'';return`<small class="zt ${z.s>0?'up':'dn'}">${z.ja?'Já estava na':'Tocou a'} zona de ${z.s>0?'compradores':'vendedores'}${z.ja?' ao abrir':' às '+hm(z.h)}, ${px(z.de)} a ${px(z.ate)}</small>`}
function drawBusca(){const n=Date.now(),l=Object.values(ativos()),r=l.map(a=>[a,busca(a,n)]),c=l.find(a=>a.bars);
  $('buT').textContent=c?'próxima vela em '+dur((abre(c,n)+c.step-n)/1e3):'';
  $('buL').innerHTML=r.map(([a,[cor,t]])=>`<div class="bu"><i class="rd ${cor==='dn'&&a.v?.action!=='ENTRAR'?'off':''}"></i><p><b>${esc(C[a.k].name)} ${a.tf}</b> <span class="${cor}">${esc(t)}</span>${zonaTxt(a,n)}</p><small class="num">${a.visto?'checado há '+dur((n-Math.max(a.visto,a.at||0))/1e3):''}</small></div>`).join('')}

/* ---------- cálculo ---------- */
function compute(a){
  if(!a.bars||a.bars.length<900)return;
  const prev=a.v;a.v=E.verdict(a.bars,a.k,Date.now(),a.price,Date.now()-a.at,a.step,velasRuins(a),robo?.modo()??1,robo?.conf()??true);
  if(a.step>=864e5)for(const x of a.v.bat)x.t+=432e5; // conta no dia da vela
  if(a.tf===S.tf&&a.v.action==='ENTRAR')alarmar(a);
  if(a.tf===S.tf)vigiaZona(a);
  if(!S.busy&&a.tf===S.tf){S.shown[a.k]=true;const nm=C[a.k].name+' '+a.tf,z=a.v.plan;
    if(a.v.action==='ENTRAR'&&!(prev?.action==='ENTRAR'&&prev.plan.d===z.d)){aviso(nm+(z.d>0?' COMPRA':' VENDA'),'a mercado '+fmt(z.e),z.d>0?'up':'dn','Entre agora · stop '+fmt(z.sl)+' · proteger o lucro em '+fmt(z.prot));log('SNIPER',a.k+' entrada liberada')}
    const vistos=new Set(prev?.bat.map(x=>x.T.t+x.tipo));
    if(prev)for(const x of a.v.bat)if(!vistos.has(x.T.t+x.tipo)&&x.t>=Date.now()-2*a.step){const g=valor(x),sl=x.tipo==='sl',nome=nm+' '+(x.T.d>0?'compra':'venda')+' '+das(x.T.t);
      aviso(nome,x.T.why.toLowerCase(),sl?'dn':'up',sg(g)+' somado ao dia');log(sl?'RISK':'EXIT',a.k+' '+x.T.why.toLowerCase()+' '+sg(g))}}
}
// Lucro do mês somado a cada batida de take profit ou stop loss. Cada entrada arrisca o mesmo valor.
const valor=x=>S.bank*S.risk/100*x.R,hoje=()=>{const n=new Date();return+new Date(n.getFullYear(),n.getMonth(),n.getDate())},mes=()=>{const n=new Date();return+new Date(n.getFullYear(),n.getMonth(),1)};
function curve(a){let e=0;const m=mes(),p=[{t:Math.max(m,a.bars[Math.min(C.warm,a.bars.length-1)].t),e}];
  for(const x of a.v.bat)if(x.t>=m){const g=valor(x);e+=g;p.push({t:x.t,e,g,T:x.T})}return p}

/* ---------- desenho ---------- */
function ctx(cv){const w=cv.clientWidth,h=cv.clientHeight,r=devicePixelRatio||1;if(cv.width!==Math.round(w*r)||cv.height!==Math.round(h*r)){cv.width=Math.round(w*r);cv.height=Math.round(h*r)}const g=cv.getContext('2d');g.setTransform(r,0,0,r,0,0);g.clearRect(0,0,w,h);g.font='500 12px Inter,sans-serif';return[g,w,h]}
const view={lo:0,hi:0,p:0};let geo=null;
// Gráfico profissional; se a biblioteca não carregar, vale o desenho simples abaixo
let robo=null;const G=typeof Grafico==='undefined'?null:Grafico;
// menus do gráfico: indicadores e ajustes, cada um com sua explicação curta
const IND=[['mm','Médias 21, 50 e 200'],['bb','Bandas de Bollinger'],['vwap','VWAP do dia'],['vol','Volume'],['rsi','RSI'],['macd','MACD'],['atr','ATR (volatilidade)'],['ses','Sessões: Ásia, Londres e Nova York']],APP=[['can','Lógica: suporte e resistência'],['zonas','Zonas de reação'],['niv','Stop e proteção de referência'],['ops','Entradas da regra e do robô']],AJ=[['dias','Separar os dias'],['mxmn','Máxima e mínima da tela'],['ima','Ímã nos desenhos'],['ag','Agentes passeando no gráfico']],ESC=[['normal','Normal'],['log','Logarítmica'],['pct','Porcentagem']],CORES=['#2962ff','#f3b04b','#089981','#f23645','#e040fb','#d1d4dc'];
let menu='';const ICO={'mt5':'M8 3v4M8 17v4M5 7h6v10H5zM17 6v3M17 15v3M14 9h6v6h-6z','velas': 'M8 3v4M8 17v4M5 7h6v10H5zM17 6v3M17 15v3M14 9h6v6h-6z', 'vazias': 'M8 3v4M8 17v4M5 7h6v10H5zM17 6v3M17 15v3M14 9h6v6h-6z', 'barras': 'M8 4v16M4 8h4M8 16h4M17 6v12M14 10h3M17 14h3', 'heikin': 'M6 5v14M4 8h4v8H4zM12 3v14M10 6h4v8h-4zM18 6v14M16 9h4v8h-4z', 'linha': 'M3 17l6-7 4 4 8-9', 'area': 'M3 17l6-7 4 4 8-9v15H3z'},svg=d=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
// barra de desenho: aberta no computador, fechada no celular para o gráfico ocupar a tela toda
let lapis=store.get('lapis',innerWidth>=700);
if(G)try{$('chart').hidden=true;$('pro').hidden=$('ferr').hidden=$('dBar').hidden=false;G.abre($('pro'),{mt5:a=>[...(a.v&&G.estado().can?[[pequena()?'R':'Resistência',a.v.canal.mx,'#ff9f43'],[pequena()?'S':'Suporte',a.v.canal.mn,'#4da3ff']]:[]),...(robo?.linhas(a)||[])],fmt,fechado:E.goldClosed,nome:a=>C[a.k].name+', '+a.tf,mudou:()=>desenhos(),feitas:a=>robo?.feitas(a)||[],lerD:k=>{const l=store.get('des.'+k,[]);return Array.isArray(l)?l:[]},gravarD:(k,l)=>store.set('des.'+k,l),mostra:a=>S.shown[a.k],legenda:()=>legenda(),ler:()=>store.get('graf',{}),gravar:v=>store.set('graf',v)});ferr()}
catch(e){G.falhou=true;$('chart').hidden=false;$('pro').hidden=$('ferr').hidden=$('dBar').hidden=true}
const pro=()=>G&&!G.falhou;
function ferr(){const on=G.estado(),mudo=k=>k==='vwap'&&(cur().k==='XAU'&&!cur().mt||S.tf==='1D');
  {const t=G.TIPOS.find(x=>x[0]===on.tipo);$('mTipo').innerHTML=svg(ICO[t[0]]);$('mTipo').setAttribute('aria-label','Tipo de gráfico: '+t[1]);$('mTipo').title=t[1]}$('dBar').hidden=!lapis;$('mDes').setAttribute('aria-pressed',lapis);$('cv').classList.toggle('lapis',lapis);for(const[i,m]of[['mTipo','tipo'],['mInd','ind'],['mEsc','aj']])$(i).setAttribute('aria-expanded',menu===m);
  $('gMenu').hidden=!menu;const liga=l=>l.map(([k,n])=>`<button role="switch" aria-checked="${on[k]&&!mudo(k)}" data-g="${k}"${mudo(k)?' disabled':''}><span>${k==='vol'&&cur().k==='XAU'&&!cur().mt?'Amplitude da vela':n}${mudo(k)?'<small>'+(S.tf==='1D'?'Só em tempos menores que 1 dia':'O ouro à vista não tem volume público')+'</small>':''}</span></button>`).join(''),
    um=(c,l)=>l.map(([k,n])=>`<button role="radio" aria-checked="${on[c]===k}" data-c="${c}" data-v="${k}"><span>${n}</span></button>`).join('');
  $('gMenu').innerHTML=menu==='tipo'?G.TIPOS.map(([k,n])=>`<button role="radio" aria-checked="${on.tipo===k}" data-c="tipo" data-v="${k}"><span>${svg(ICO[k])}${n}</span></button>`).join(''):menu==='ind'?'<h3>Indicadores</h3>'+liga(IND)+'<h3>Do Desk Bot</h3>'+liga(APP):menu==='aj'?'<h3>Zoom</h3><div class="zz"><button data-z="0.77">Afastar</button><button data-z="1.3">Aproximar</button></div><h3>Escala de preço</h3>'+um('escala',ESC)+'<h3>Mostrar</h3>'+liga(AJ):'';
  desenhos()}
const DICA={linha:'Arraste, ou toque no começo e no fim',raio:'Arraste, ou toque em dois pontos',ret:'Arraste de um canto ao outro',fib:'Arraste do começo ao fim do movimento',med:'Arraste para medir',h:'Toque no preço',v:'Toque no horário'};
function desenhos(){const d=G.desenho.estado,on=G.estado();
  for(const b of $('dBar').children){if(b.dataset.d!==undefined)b.setAttribute('aria-pressed',b.dataset.d===d.ferr);const a=b.dataset.a;
    if(a==='ima')b.setAttribute('aria-pressed',on.ima);if(a==='oculta')b.setAttribute('aria-pressed',d.oculto);if(a==='desfaz')b.disabled=!d.desf;if(a==='limpa'||a==='oculta')b.disabled=!d.n}
  $('dSel').hidden=!d.ferr&&!d.sel;$('dSel').innerHTML=d.ferr?`<span>${d.meio?'Agora toque no segundo ponto':DICA[d.ferr]}</span><button data-x="larga">Cancelar</button>`:d.sel?CORES.map((c,i)=>`<button class="cor" data-cor="${c}" aria-label="Cor ${i+1}" aria-pressed="${c===d.sel.c}" style="--c:${c}"></button>`).join('')+'<button data-x="apaga">Apagar</button>':''}
const MTF={'1m':'M1','5m':'M5','15m':'M15','30m':'M30','1h':'H1','2h':'H2','4h':'H4','1D':'Daily'};
// Valores da vela sob a mira, ou da última
function legenda(){const a=cur(),v=a.v;if(!v||!pro())return;const i=G.hover??a.bars.length-1,q=v.q,[b,ant,ult]=G.barra();if(!b)return;
  const c=ult?a.price:b.c,va=ant?(c/ant.c-1)*100:0,cor=c>=b.o?'up':'dn',min=b.n>1?b.n*a.step/6e4:0;
  const E0=G.extra(),on=G.estado(),pq=$('cv').clientWidth<500;
  const MF=a.mt&&(mt(a.k).s||a.k),hq=a.mt&&(d=>d.toLocaleString('pt-BR',{timeZone:'UTC',day:'2-digit',month:'2-digit',...(a.step>=864e5?{year:'numeric'}:{hour:'2-digit',minute:'2-digit'})}))(new Date(b.t+a.fuso*1e3));
  const h=(MF?`<div><b class="nm">${esc(MF)}, ${MTF[a.tf]}</b> <span>horário do MetaTrader</span></div>`:'')+`<div>${G.hover===null?'':(hq||quando(a,b.t))+' '}${[['A',b.o],['M',Math.max(b.h,c)],['m',Math.min(b.l,c)],['F',c]].map(([n,x])=>`<span class="o">${n} <b class="${cor}">${px(x)}</b></span>`).join(' ')} ${pq&&G.hover===null?'':`<span class="o"><b class="${va>=0?'up':'dn'}">${va>=0?'+':'−'}${fmt(Math.abs(va))}%</b></span>`}${min?` <span>vela de ${min>=1440?fmt(min/1440,0)+' d':min>=60?fmt(min/60,0)+' h':fmt(min,0)+' min'}</span>`:''}</div>`
    +(G.estado().mm?'<div>'+G.MM.map(([k,n,co])=>q[k][i]===undefined?'':`<span style="color:${co}">${pq?n.slice(2):n} ${px(q[k][i])}</span>`).join(' ')+'</div>':'')
    +(on.bb&&E0.m?.[i]?`<div><span style="color:#7ea2ff">BB 20 2 ${px(E0.s[i])} ${px(E0.m[i])} ${px(E0.i[i])}</span></div>`:'')+(E0.w?.[i]?`<div><span style="color:#e98bfb">VWAP ${px(E0.w[i])}</span></div>`:'');
  const sb=G.paineis(i).map(p=>`<div style="top:${p.y+3}px">${p.nome} ${p.v.map(([v,c,d])=>v===undefined?'':`<b style="color:${c}">${fmt(v,d)}</b>`).join(' ')}</div>`).join('');if(legenda.s!==sb)$('subs').innerHTML=legenda.s=sb;
  if(legenda.h!==h)$('leg').innerHTML=legenda.h=h}
const pequena=()=>$('cv').clientWidth<500;
// a lógica da entrada, escrita acima do gráfico e desenhada nele
function logica(a){const el=$('logica'),v=a.v,on=G.estado(),vis=!!v&&(on.can||on.ops);el.hidden=!vis;if(!vis)return;const b=(d,t)=>`<b class="${d>0?'up':'dn'}">${t}</b>`,
  se=(cor,nome,nv,d)=>`<span><i style="--c:${cor}"></i>${nome} ${px(nv)}: `+(v.volta?`rompeu, ${b(d,nl(d))}`:`${v.conf?'fechou '+(d>0?'acima':'abaixo'):'rompeu'} ${b(d,nl(d))}${v.contra?(v.conf?', tocou e voltou ':', não rompeu ')+b(-d,nl(-d)):''}`)+'</span>',
  h=(v.volta?`<span>${b(v.tend,tdTxt(v))}</span>`:'')+se('#ff9f43','Resistência',v.canal.mx,v.cima)+se('#4da3ff','Suporte',v.canal.mn,v.baixo)+(v.volta?'':(v.conf?'<span>Só entra depois que a vela fecha</span>':'')+'<span>Tocou o outro lado: fecha</span>')+(on.ops?'<span class="mut">Setas: entradas da regra na simulação</span>'+(a.mt?'<span class="mut"><i class="q" style="--c:#ffd54a"></i>Robô na sua conta</span>':''):'');
  if(logica.h!==h)el.innerHTML=logica.h=h}
function drawPro(now){const a=cur();geo=null;logica(a);$('vazio').hidden=!!a.v;
  if(!a.v){$('vazio').textContent=a.err?'Sem dados deste ativo':'Carregando velas…';$('pro').style.visibility='hidden';$('leg').textContent=legenda.h='';$('subs').textContent=legenda.s='';$('conta').hidden=true;return}
  $('pro').style.visibility='';
  fonteTxt(a);const k=a.k+a.tf+a.src;view.k=k;view.p=a.price; // sem animação: o preço pula na hora, como no MetaTrader
  const tx=px(a.price);if($('cPrice').textContent!==tx){$('cPrice').textContent=tx;$('cPrice').className='num '+(a.price>=a.bars.at(-1).o?'up':'dn')}
  G.pinta(a,now,view.p);legenda();
  const N=50,n=a.bars.length,W=G.larg();geo={N,W,x:i=>G.x(n-N+i)??W/2,y:p=>G.y(p)??100};
  // preço e tempo até a vela fechar, numa caixa só no eixo
  const y=G.y(view.p),t=Math.max(0,Math.ceil((abre(a)+a.step-Date.now())/1e3)),z=x=>String(x).padStart(2,'0'),el=$('conta'),fech=a.k==='XAU'&&E.goldClosed(Date.now());
  el.hidden=y===null||y<0||y>G.alt()-8;if(!el.hidden){const s=px(view.p)+(fech?'':'\n'+(t>=3600?(t/3600|0)+':'+z((t%3600)/60|0)+':'+z(t%60):z(t/60|0)+':'+z(t%60)));if(el.textContent!==s)el.textContent=s;el.style.transform=`translateY(${y-9}px)`;el.style.width=$('pro').clientWidth-W-1+'px';el.style.background=G.cor()||(a.price>=a.bars.at(-1).o?'#089981':'#f23645')}
  $('gAgora').hidden=!G.longe();$('gAgora').style.right=$('pro').clientWidth-W+10+'px';
}
let fk='';function ferr2(a){if(fk!==a.k+a.tf){fk=a.k+a.tf;ferr()}}
function telaCheia(f){$('chartBox').classList.toggle('cheio',f);document.body.style.overflow=f?'hidden':'';$('gCheio').setAttribute('aria-pressed',f);$('app').classList.toggle('emCheio',f);$('gCheio').setAttribute('aria-label',f?'Sair da tela cheia':'Tela cheia');$('gCheio').title=f?'Sair da tela cheia':'Tela cheia';$('gCheio').innerHTML=svg(f?'M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5':'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5');G.cheio(f)}
$('ferr').onclick=e=>{const b=e.target.closest('button');if(!b)return;const m={mTipo:'tipo',mInd:'ind',mEsc:'aj'}[b.id];if(m)menu=menu===m?'':m;else{menu='';if(b.id==='mDes'){lapis=!lapis;store.set('lapis',lapis);G.desenho.larga()}}ferr()};
$('gMenu').onclick=e=>{const b=e.target.closest('button');if(!b)return;const{g,c,v,z}=b.dataset;if(z)return G.zoom(+z);if(g)G.alterna(g);else G.define(c,v);if(c==='tipo')menu='';ferr();(menu?$('gMenu').querySelector(g?`[data-g=${g}]`:`[data-v=${v}]`):$('mTipo'))?.focus()};
addEventListener('pointerdown',e=>{if(menu&&!e.target.closest('#gMenu,#ferr')){menu='';ferr()}});
$('dBar').onclick=e=>{const b=e.target.closest('button');if(!b)return;const{d,a}=b.dataset;if(d!==undefined)d?G.desenho.usa(d):G.desenho.larga();else if(a==='ima'){G.alterna('ima');desenhos()}else G.desenho[a]();desenhos()};
$('dSel').onclick=e=>{const b=e.target.closest('button');if(!b)return;b.dataset.cor?G.desenho.cor(b.dataset.cor):G.desenho[b.dataset.x]()};
$('gMais').onclick=()=>G.zoom(1.3);$('gMenos').onclick=()=>G.zoom(1/1.3);$('gAgora').onclick=()=>G.agora();
$('gCheio').onclick=()=>telaCheia(!$('chartBox').classList.contains('cheio'));
addEventListener('keydown',e=>{if(!pro()||/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)||!$('alarme').hidden)return;const f=$('chartBox').classList.contains('cheio');
  if(e.key==='Escape'){if(menu){menu='';ferr()}else if(!G.desenho.larga()&&f)telaCheia(false)}
  else if((e.key==='Delete'||e.key==='Backspace')&&G.desenho.estado.sel){e.preventDefault();G.desenho.apaga()}
  else if(e.key==='z'&&(e.ctrlKey||e.metaKey)&&G.desenho.estado.desf){e.preventDefault();G.desenho.desfaz()}});
function drawChart(now){
  if(pro())return drawPro(now);
  const[g,w,h]=ctx($('chart')),a=cur();geo=null;
  if(!a.v){g.fillStyle='#9aa3ad';g.textAlign='center';g.fillText(a.err?'Sem dados deste ativo':'Carregando velas…',w/2,h/2);g.textAlign='left';return}
  const N=50,b=a.bars.slice(-N),off=a.bars.length-b.length,q=a.v.q,pr=70,W=w-pr,x=i=>8+(i+.5)*(W-22)/N,H=h-24,VH=44,top=14;
  const pl=a.v.plan,show=S.shown[a.k];let lo=Math.min(...b.map(z=>z.l)),hi=Math.max(...b.map(z=>z.h));
  if(show&&pl)for(const p of[pl.sl,pl.prot,pl.e]){lo=Math.min(lo,p);hi=Math.max(hi,p)}
  const pad=(hi-lo)*.06;lo-=pad;hi+=pad;
  if(!view.hi||view.k!==a.k+a.tf||calm){view.lo=lo;view.hi=hi;view.p=a.price;view.k=a.k+a.tf}
  view.lo+=(lo-view.lo)*.12;view.hi+=(hi-view.hi)*.12;view.p+=(a.price-view.p)*.15;
  const y=p=>top+(view.hi-p)/(view.hi-view.lo)*(H-VH-top-6);geo={x,y,N,W};
  g.lineWidth=1;for(let i=0;i<5;i++){const p=view.lo+(view.hi-view.lo)*(i+.5)/5,Y=y(p);g.strokeStyle='#ffffff10';g.beginPath();g.moveTo(0,Y);g.lineTo(W,Y);g.stroke();g.fillStyle='#9aa3ad';if(Math.abs(Y-y(view.p))>16)g.fillText(fmt(p,a.price>9999?0:1),W+6,Y+4)}
  if(a.an?.zonas)for(const z of Object.values(a.an.zonas)){if(!z)continue;const y1=Math.max(top,y(z.ate)),y2=Math.min(H-VH,y(z.de));if(y2-y1<1)continue;g.fillStyle=z.s>0?'#4fd6a530':'#f0637c30';g.fillRect(0,y1,W,Math.max(3,y2-y1))}
  const act=b.map(z=>a.k==='BTC'?z.v:z.h-z.l),mx=Math.max(...act,1e-9),cw=Math.max(2,(W-22)/N*.62);
  b.forEach((z,i)=>{const u=z.c>=z.o,X=x(i),c=i===b.length-1?view.p:z.c;g.fillStyle=u?'#4fd6a566':'#f0637c66';const vh=act[i]/mx*VH;g.fillRect(X-cw/2,H-vh,cw,vh);
    g.fillStyle=g.strokeStyle=u?'#4fd6a5':'#f0637c';g.beginPath();g.moveTo(X,y(z.h));g.lineTo(X,y(z.l));g.stroke();const y1=y(Math.max(z.o,c)),y2=y(Math.min(z.o,c));g.fillRect(X-cw/2,y1,cw,Math.max(1.5,y2-y1))});
  for(const[s,c]of[[q.e21,'#7fe3ee'],[q.e50,'#f3b04b']]){g.strokeStyle=c;g.lineWidth=1.6;g.beginPath();b.forEach((_,i)=>g[i?'lineTo':'moveTo'](x(i),y(s[off+i]??s.at(-1))));g.stroke()}
  g.fillStyle='#9aa3ad';g.textAlign='center';for(let i=w<500?13:9;i<N;i+=w<500?14:9)if(b[i])g.fillText(rot(a,b[i].t),x(i),h-6);g.textAlign='left';
  g.fillText(a.k==="BTC"?"volume":"amplitude",4,h-6);
  g.setLineDash([4,4]);g.lineWidth=1;
  if(show&&pl){const cl={E:'#eef1f4',S:'#f0637c',T:'#4fd6a5'};
    for(const[t,p,c]of[[pl.cond?'PREÇO':a.v.action==='ENTRAR'?'A MERCADO':'ENTRADA',pl.e,cl.E],['STOP',pl.sl,cl.S],['PROTEGER O LUCRO',pl.prot,cl.T]]){const Y=y(p);g.strokeStyle=c;g.beginPath();g.moveTo(0,Y);g.lineTo(W,Y);g.stroke();
      const s=t+' '+px(p),tw=g.measureText(s).width;g.fillStyle='#14171bee';g.fillRect(4,Y-9,tw+10,18);g.fillStyle=c;g.fillText(s,9,Y+4)}}
  const Y=y(view.p),L=b.at(-1).c>=b.at(-1).o?'#4fd6a5':'#f0637c';g.strokeStyle='#ffffff66';g.beginPath();g.moveTo(0,Y);g.lineTo(W,Y);g.stroke();g.setLineDash([]);
  g.fillStyle='#14171b';g.strokeStyle=L;g.beginPath();g.roundRect(W+1,Y-10,pr-3,20,4);g.fill();g.stroke();g.fillStyle=L;g.fillText(fmt(view.p,a.price>9999?1:2),W+5,Y+4);
  const X=x(b.length-1),pu=calm?.4:(now/1400)%1;g.strokeStyle=L;g.globalAlpha=1-pu;g.beginPath();g.arc(X,Y,4+pu*15,0,7);g.stroke();g.globalAlpha=1;
}
function drawEq(){
  const[g,w,h]=ctx($('eqc')),a=cur();if(!a.v)return;const p=curve(a),n=p.length-1,k=S.eqP*n,f=Math.floor(k),L=50;
  const pts=p.slice(0,f+1);if(f<n)pts.push({e:p[f].e+(p[f+1].e-p[f].e)*(k-f)});
  const lo=Math.min(...pts.map(z=>z.e)),hi=Math.max(...pts.map(z=>z.e)),sp=(hi-lo)||1,x=i=>L+i/Math.max(n,1)*(w-L-14),y=e=>h-16-(e-lo)/sp*(h-48);
  for(let i=0;i<4;i++){const e=lo+sp*i/3;g.strokeStyle='#ffffff12';g.beginPath();g.moveTo(L,y(e));g.lineTo(w,y(e));g.stroke();g.fillStyle='#9aa3ad';g.textAlign='right';g.fillText((e>=0?'+':'−')+fmt(Math.abs(e),Math.max(Math.abs(hi),Math.abs(lo))<20?1:0),L-6,y(e)+4)}
  const X=i=>x(i<=f?i:k);g.beginPath();pts.forEach((z,i)=>g[i?'lineTo':'moveTo'](X(i),y(z.e)));g.strokeStyle='#4fd6a5';g.lineWidth=2;g.stroke();
  g.lineTo(X(pts.length-1),h-12);g.lineTo(L,h-12);const gr=g.createLinearGradient(0,20,0,h);gr.addColorStop(0,'#4fd6a555');gr.addColorStop(1,'#4fd6a500');g.fillStyle=gr;g.fill();
  const every=Math.ceil(n/12)||1;g.textAlign='center';g.lineWidth=1.5;pts.forEach((z,i)=>{if(!z.T||(i%every&&i!==f))return;g.beginPath();g.arc(X(i),y(z.e),8,0,7);g.fillStyle='#14171b';g.fill();g.strokeStyle=z.g>0?'#4fd6a5':'#f0637c';g.stroke();g.fillStyle=cur().col;g.font='700 10px Inter';g.fillText(a.ic,X(i),y(z.e)+3.5)});
  const z=pts[f];if(z?.T){g.font='600 13px Inter';g.fillStyle=z.g>0?'#4fd6a5':'#f0637c';g.textAlign='right';g.fillText(sg(z.g),Math.min(X(f)+30,w-4),Math.max(14,y(z.e)-14))}
}

/* ---------- painéis ---------- */
function soma(a,de){const f=a.v.bat.filter(x=>x.t>=de),tp=f.filter(x=>x.tipo!=='sl'),sl=f.filter(x=>x.tipo==='sl'),s=l=>l.reduce((t,x)=>t+valor(x),0);
  return{n:f.length,g:s(tp),p:s(sl),r:s(f),tp:new Set(tp.map(x=>x.T.i)).size,sl:sl.length,ent:new Set(f.map(x=>x.T.i)).size}}
const dl=o=>'<dl class="num">'+o.map(([k,v,c])=>`<div><dt>${k}</dt><dd class="${c||''}">${v}</dd></div>`).join('')+'</dl>';
function drawFonte(a){
  $('fonB').innerHTML=[['TD','Twelve Data'],['BN','Binance']].map(([k,n])=>`<button data-s="${k}" aria-pressed="${k===FONTE}">${n}</button>`).join('');
  if(W&&FONTE==='TD'&&!W.td()){if(!$('tdK'))$('fonT').innerHTML='<label>Chave grátis do twelvedata.com<input id="tdK" autocomplete="off" spellcheck="false"></label><small>Fica só neste aparelho.</small>';return}
  if(a.mt){$('fonT').textContent='Agora: velas do seu MetaTrader'+(mt(a.k).corr?', '+mt(a.k).corr:'')+', sem nenhum ajuste. A fonte acima só entra se o MetaTrader ficar sem resposta.';return}
  $('fonT').textContent='Reserva, enquanto o seu MetaTrader não manda as velas. '+(FONTE==='BN'?'Histórico da Binance, continuado ao vivo pela Crypto.com. Sem cota diária.'+(a.k==='XAU'?' Ouro em preço de futuro.':'')
    :!tdLivre()?'Twelve Data: '+msgCota()+'. Até lá, o app segue sem ele, com a Crypto.com ao vivo.':!a.bars?'Buscando histórico do Twelve Data.'
    :a.sem?'Twelve Data não respondeu ainda. Por enquanto, uso Binance e Crypto.com.':a.k==='XAU'?'Ouro à vista do Twelve Data, com a Crypto.com entre as consultas. Hoje: '+cota().n+' consultas neste aparelho.':'Histórico do Twelve Data, preço ao vivo da Crypto.com. Hoje: '+cota().n+' consultas neste aparelho.')}
// De onde vêm as velas, sempre à vista: verde = corretora do usuário, amarelo = fonte reserva
const FALTA={senha:'Entre com a senha para ver o gráfico do seu MetaTrader',robo:'Conecte o robô para ver o gráfico do seu MetaTrader',fechado:'MetaTrader fechado ou sem internet. Abra para voltar ao gráfico dele',troca:'Troque pelo robô novo para ver o gráfico do seu MetaTrader',espera:'Buscando as velas do seu MetaTrader'};
function fonteTxt(a){const m=mt(a.k),el=$('cFonte'),f=a.mt?'':robo?.falta()||'espera',t=a.mt?(m.corr||'Sua corretora')+' · MetaTrader 5':'Fonte reserva, não é o seu MetaTrader';
  if(el.textContent!==t)el.textContent=t;el.className=a.mt?'real':'reserva';const n=$('naoMt'),x=f?FALTA[f]:'';n.hidden=!x;if(n.textContent!==x)n.textContent=x}
function panels(){
  const a=cur(),v=a.v;drawFonte(a);
  $('pairs').innerHTML=Object.values(ativos()).map(z=>{const s=z.bars?.slice(-30).map(b=>b.c)||[],lo=Math.min(...s),hi=Math.max(...s);
    return`<button data-k="${esc(z.k)}" aria-pressed="${z.k===S.sel}"><i class="coin" style="color:${z.col}">${esc(z.ic)}</i><span><b>${esc(C[z.k].name)}${z.k==='XAU'?`<i class="lz ${E.goldClosed(Date.now())?'off':'on'}" role="img" aria-label="mercado ${E.goldClosed(Date.now())?'fechado':'aberto'}"></i>`:''}</b><small class="num">${z.price?px(z.price,z):z.err?'sem dados':'…'}</small></span>${s.length?`<svg viewBox="0 0 60 26"><polyline fill="none" stroke="${s.at(-1)>=s[0]?'#4fd6a5':'#f0637c'}" stroke-width="1.6" points="${s.map((p,i)=>i*60/29+','+(24-(p-lo)/((hi-lo)||1)*22).toFixed(1)).join(' ')}"/></svg>`:''}</button>`}).join('');
  $('cIcon').textContent=a.ic;$('cIcon').style.color=a.col;$('cName').textContent=$('goN').textContent=C[a.k].name;
  $('go').disabled=S.busy||!v;
  $('tfL').textContent=tfn();$('tfs').innerHTML=Object.keys(TFS).map(f=>`<button data-f="${f}" aria-pressed="${f===S.tf}" aria-label="${TFS[f].n}">${f}</button>`).join('');const bad=a.err;$('conn').textContent=bad?('sem conexão'):v?'10 agentes · ao vivo':'conectando';$('conn').classList.toggle('bad',!!bad);
  if(!v){$('analise').hidden=$('scan').hidden=true;if(bad)verdictMsg('Sem dados reais',bad+(FONTE==='BN'?'.':tdLivre()?W?'. Confira a internet.':'. Abra o app pela sua conta do Claude com os conectores Crypto.com e Twelve Data ligados.':'. O app ficou fechado por mais tempo do que as velas públicas cobrem.'));$('book').innerHTML=$('trades').innerHTML='';return}
  const L=a.bars.at(-1),up=L.c>=L.o;$('cPrice').textContent=px(a.price);$('cPrice').className='num '+(up?'up':'dn');
  $('cState').hidden=a.k==='XAU'&&E.goldClosed(Date.now());$('cState').textContent=a.k==='XAU'&&E.goldClosed(Date.now())?'mercado fechado':v.action==='ENTRAR'?'entrada ao vivo':'procurando entrada';
  if(pro()){ferr2(a);$('ohlc').textContent='';const r=Date.now()-864e5,b0=a.bars.find(b=>b.t>=(a.step>=864e5?L.t:r))||a.bars[0],d=a.price-b0.o;
    $('cVar').textContent=(d>=0?'+':'−')+fmt(Math.abs(d))+' ('+(d>=0?'+':'−')+fmt(Math.abs(d/b0.o*100))+'%) 24 h';$('cVar').className='num '+(d>=0?'up':'dn');
    fonteTxt(a)}else $('ohlc').textContent=`A ${px(L.o)}  M ${px(L.h)}  m ${px(L.l)}`;
  
  const M=soma(a,mes()),ini=curve(a)[0].t,nomeMes=($('pfRange').textContent=tfn()+' · '+dm(ini)+' a '+dm(Date.now()),new Date().toLocaleDateString('pt-BR',{month:'long'}));
  $('pdm').innerHTML=[['Hoje',soma(a,hoje())],['Mês de '+nomeMes+(ini>mes()?' (desde '+dm(ini)+')':''),M]].map(([t,z])=>`<div><span>${t}</span><b class="${!z.n?'':z.r>=0?'up':'dn'}">${z.n?sg(z.r):usd(0)}</b><small>${z.n?`Com lucro (${z.tp}) <i class="up">${sg(z.g)}</i><br>Com perda (${z.sl}) <i class="dn">${usd(z.p)}</i>`:'Nenhuma operação fechada'}</small></div>`).join('');
  $('kp').innerHTML=[['Entradas',M.ent],['Acerto',M.ent?fmt(M.tp/(M.tp+M.sl)*100,0)+'%':'—'],['Risco',usd(S.bank*S.risk/100)],['Retorno',(M.r>=0?'+':'')+fmt(M.r/S.bank*100,1)+'%']].map(([k,x])=>`<div><dt>${k}</dt><dd>${x}</dd></div>`).join('');
  if(a.k==='BTC'){
    $('bT').textContent='Livro de ofertas';$('mT').textContent='Negócios';
    const bk=a.book,row=(l,c)=>{let s=0;const o=l.slice(0,6).map(z=>({p:+z.price,q:+z.qty,s:s+=+z.qty}));const m=s||1;return o.map(z=>`<tr style="background:linear-gradient(270deg,${c==='dn'?'#f0637c30':'#4fd6a530'} ${z.s/m*60}%,transparent 0)"><td class="${c}">${fmt(z.p)}</td><td>${fmt(z.q,4)}</td></tr>`)};
    if(bk)$('book').innerHTML='<tr><th>Preço</th><th>Qtd.</th></tr>'+row(bk.asks||[],'dn').reverse().join('')+`<tr><td colspan="2" style="font-size:17px;font-weight:700" class="${up?'up':'dn'}">${fmt(a.price)} ${up?'↑':'↓'}</td></tr>`+row(bk.bids||[],'up').join('');
    if(a.trades)$('trades').innerHTML='<tr><th>Preço</th><th>Qtd.</th></tr>'+a.trades.slice(0,13).map(z=>`<tr${+z.qty>.05?' style="background:#4fd6a52e"':''}><td class="${z.side==='buy'?'up':'dn'}">${fmt(+z.price)}</td><td>${fmt(+z.qty,4)}</td></tr>`).join('');
  }else{ // ouro à vista não tem livro público: níveis e velas reais no lugar
    $('bT').textContent='Níveis de preço';$('mT').textContent='Últimas velas';const i=a.bars.length-2,D1=a.step>=864e5,d=a.bars.filter(z=>z.t>L.t-(D1?7:1)*864e5),per=D1?'7 dias':'24 h',q=v.q;
    const lv=[['Máx. '+per,Math.max(...d.map(z=>z.h))],['Mín. '+per,Math.min(...d.map(z=>z.l))],['Média 21',q.e21[i]],['Média 50',q.e50[i]],['Média 200',q.e200[i]],['Média 800',q.e800[i]],['Agora',a.price]].sort((x,y)=>y[1]-x[1]);
    $('book').innerHTML='<tr><th>Nível</th><th>Preço</th></tr>'+lv.map(([n,p])=>`<tr${n==='Agora'?' style="font-weight:700;background:#ffffff14"':''}><td>${n}</td><td class="${p>=a.price?'dn':'up'}">${px(p)}</td></tr>`).join('');
    $('trades').innerHTML=`<tr><th>${a.step>=72e5?'Data':'Hora'}</th><th>Fecho</th></tr>`+a.bars.slice(-10).reverse().map(z=>`<tr><td>${a.step===72e5||a.step===144e5?quando(a,z.t):rot(a,z.t)}</td><td class="${z.c>=z.o?'up':'dn'}">${px(z.c)}</td></tr>`).join('');
  }
  $('analise').hidden=false;drawAnalise(a);drawScan(a);mesa(a);
  if(S.shown[a.k])drawVerdict(a);else verdictMsg('Pronto para analisar','Aperte Analisar. Os agentes mostram o que está acontecendo nas velas reais. A entrada sai só pelo toque no suporte ou na resistência.');
  if(!$('tab').contains(document.activeElement))tabs();
}
// Leitura completa do ativo no preço de agora
function drawAnalise(a){
  const v=a.v,k=a.bars.at(-1).t,n=Date.now();
  // refaz com vela nova, preço 0,05 ATR distante ou a cada 15 s
  if(!a.an||a.an.k!==k||Math.abs(a.an.p-a.price)>.05*v.atr||n-a.an.n>15e3)a.an={...E.analise(a.bars,v.q,a.price,TFS[a.tf].dir),k,p:a.price,n};
  const x=a.an,g=x.gat,D=d=>d===null?['—','']:d>0?['Alta','up']:d<0?['Baixa','dn']:['Neutra','amb'];
  const fechado=a.k==='XAU'&&E.goldClosed(Date.now());
  const prox=fechado?'O ouro está fechado ('+E.mercado(Date.now()).motivo+'). Abre '+quandoAbre(E.mercado(Date.now()).muda)+'.':v.action==='ENTRAR'?'Há uma entrada a mercado valendo agora, no quadro acima.'
    :v.action==='DENTRO'?'A última operação ainda está em curso. Um sinal contrário fecha e inverte.'
    :(v.volta?tdTxt(v)+': se passar de '+px(g.mx)+', deve '+(v.cima>0?'continuar, então compra':'voltar, então vende')+'. Se cair abaixo de '+px(g.mn)+', deve '+(v.baixo<0?'continuar, então vende':'voltar, então compra')+'.':(v.conf?'Compra se a vela fechar acima de '+px(g.mx)+'. Vende se fechar abaixo de '+px(g.mn)+'.':'Compra se passar de '+px(g.mx)+'. Vende se cair abaixo de '+px(g.mn)+'.')+(v.contra?' Se tocar e a vela fechar de volta no canal, é o contrário: venda na resistência, compra no suporte.':''))+' O preço está a '+px(Math.max(0,g.mx-a.price))+' da resistência e a '+px(Math.max(0,a.price-g.mn))+' do suporte.';
  const T=(n,d)=>[n,...D(d)];
  const Z=Object.values(x.zonas).filter(Boolean),zt=Z.map(z=>`<li class="${z.s>0?'up':'dn'}"><b>${z.s>0?'Compradores':'Vendedores'} em ${px(z.de)} a ${px(z.ate)}</b><span>Reagiu ${fmt(z.f,1)} ATR ${as(z.t)}. ${z.tocando?'<b class="amb">Preço na zona agora</b>':'Faltam '+px(z.dist)}</span></li>`).join('');
  $('analise').innerHTML='<div class="hd"><h2>Análise ao vivo</h2><span class="r num">'+px(a.price)+'</span></div>'+dl([...TFS[a.tf].dir.map((h,i)=>T('Tendência '+NH[h],x.dir[i])),['Força (ADX)',fmt(v.adx,0)+(v.adx>=25?' forte':v.adx>=20?' média':' fraca')],['RSI',fmt(v.rsi,0)],['Volatilidade',x.vol>1.3?'alta':x.vol<.7?'baixa':'normal'],['Resistência do canal',px(g.mx)],['Suporte do canal',px(g.mn)]])+'<p><b>Próximo sinal:</b> '+esc(prox)+'</p><h3>Zonas de reação forte</h3>'+(zt?'<ul class="zn num">'+zt+'</ul>':'<p>Nenhuma zona forte por perto neste tempo.</p>')+'<p class="mut">As zonas e os indicadores só mostram o que está acontecendo. A entrada sai apenas no suporte e na resistência do canal.</p>';
}
function verdictMsg(t,m){$('verdict').className='';$('verdict').innerHTML=`<h3>${esc(t)}</h3><p class="mut">${esc(m)}</p>`}
function drawVerdict(a){
  const v=a.v,p=v.plan,lado=p.d>0?'COMPRA':'VENDA',sz=S.bank*S.risk/100/p.r;let t,c='',m;
  if(v.action==='ENTRAR'){t=lado+' A MERCADO AGORA';c=p.d>0?'buy':'sell';m=(v.sinal.tipo==='nao'?'A última vela tocou '+(p.d>0?'o suporte':'a resistência')+' e não rompeu, então é '+nl(p.d)+'. ':(v.conf?'Confirmado: a vela fechou além d':'O preço rompeu ')+((p.d>0)===(v.sinal.tipo==='segue')?'a resistência'+(v.conf?'':' de '+px(v.canal.mx)):'o suporte'+(v.conf?'':' de '+px(v.canal.mn)))+'. '+(v.volta?tdTxt(v)+': '+(v.sinal.tipo==='segue'?'deve continuar':'deve voltar')+', então é '+nl(p.d)+'. ':''))+(a.sem&&a.k==='XAU'?'Preço do futuro: na corretora, use as mesmas distâncias a partir do seu preço. ':'')+(v.st.n>=10?'Pode dar stop: neste tempo a regra acertou '+fmt(v.st.wr,0)+'% de '+v.st.n+' operações. ':'')+'Os níveis acompanham o preço ao vivo.'}
  else if(v.action==='VETO'){t='SEM NEGOCIAÇÃO';m=v.vetos.join(', ')+'.'}
  else if(v.action==='DENTRO'){t=lado+' EM CURSO';m='Entrou na vela '+das(p.t)+' em '+px(p.e)+' e está em '+(v.run>=0?'+':'−')+fmt(Math.abs(v.run))+'R na simulação. Fecha no stop ou no sinal contrário.'}
  else{t='AGUARDAR';m=v.vetos.length?v.vetos.join(', ')+'.':faltaTxt(v)+'. Os níveis abaixo são só referência no preço de agora.'}
  $('verdict').className=c;
  $('verdict').innerHTML=`<h3 class="${v.action==='ENTRAR'?(p.d>0?'up':'dn'):'amb'}">${t}</h3><p>${esc(m)}</p><div class="lv num"><div><span>${p.cond?'Preço agora':v.action==='ENTRAR'?'Entrada a mercado':'Entrada'}</span><b>${px(p.e)}</b></div><div><span>Stop</span><b class="dn">${px(p.sl)}</b></div><div><span>Proteger o lucro em</span><b class="up">${px(p.prot)}</b></div><div><span>Saída</span><b>No sinal contrário</b></div></div>
  <ul class="ck">${[[(v.conf?'Fechou acima da resistência, ':'Rompeu a resistência, ')+px(v.canal.mx)+': '+(v.volta?v.cima>0?'deve continuar, compra':'deve voltar, venda':'compra'),v.conf?v.action==='ENTRAR'&&v.sinal.tipo!=='nao'&&p.d===v.cima:a.price>v.canal.mx],[(v.conf?'Fechou abaixo do suporte, ':'Rompeu o suporte, ')+px(v.canal.mn)+': '+(v.volta?v.baixo<0?'deve continuar, venda':'deve voltar, compra':'venda'),v.conf?v.action==='ENTRAR'&&v.sinal.tipo!=='nao'&&p.d===v.baixo&&p.d!==v.cima:a.price<v.canal.mn],...(v.modo?[['Tocou e não rompeu: compra no suporte, venda na resistência',v.action==='ENTRAR'&&v.sinal.tipo==='nao']]:[])].map(([t,o])=>`<li class="${o?'':'no'}">${t}</li>`).join('')}</ul>
  ${`<p class="mut">Tamanho para arriscar ${usd(S.bank*S.risk/100)}: <b class="num">${fmt(sz,a.k==='BTC'?6:4)} ${a.k==='BTC'?'BTC':'oz'}</b>. Quando chegar no preço de proteger, leve o stop para um pouco além da entrada e siga o preço.${a.step<9e5?' Em 1 e 5 min, a regra perdeu muito no teste de um ano.':''}</p>`}`;
}
// Média por operação (R), nº de operações e acerto da regra em cada tempo, em um ano (dez/2025 a nov/2026), com custos: BTC e ouro
const TESTE=[["1m",-0.6,93872,19,-0.47,99073,25],["5m",-0.23,14280,37,-0.18,15158,40],["15m",-0.13,4323,44,-0.06,4378,48],["30m",-0.08,2025,49,-0.04,2148,50],["1h",-0.05,968,50,-0.04,1066,54],["2h",-0.07,444,52,-0.02,493,51],["4h",-0.12,181,45,0.05,165,55]];
const TABS=[['pos','Posição'],['risk','Limites de risco'],['hist','Histórico'],['flow','Teste da regra']];
function tabs(){
  const a=cur(),v=a.v;$('tabs').innerHTML=TABS.map(([k,n])=>`<button role="tab" data-t="${k}" aria-selected="${k===S.tab}">${n}</button>`).join('');if(!v)return;
  const T=v.open;let h='';
  if(S.tab==='pos')h=dl([['Ativo',C[a.k].name],['Posição',T?(T.d>0?'Compra':'Venda')+(T.seguro?' (lucro protegido)':''):'Zerada'],['Entrada',T?fmt(T.e):'—'],['Preço',fmt(a.price)],['Resultado',T?(v.run>=0?'+':'')+fmt(v.run)+'R':'—',T?(v.run>=0?'up':'dn'):''],['Situação',T?'EM CURSO':'PROCURANDO','up']])+'<p>Última entrada da regra, acompanhada em simulação. Não é a sua conta </p>';
  if(S.tab==='risk')h=dl([['Stop','2,5 × ATR','dn'],['Com 0,5R de lucro','stop vai para o lucro'],['Depois disso','stop segue 1R atrás'],['Tocou o outro lado',v.volta?'não fecha':'fecha'],['Sinal contrário','fecha e inverte'],['ATR agora',px(v.atr)]])+`<label>Banca ($)<input id="iB" type="number" inputmode="decimal" min="1" value="${S.bank}"></label><label>Risco por operação (%)<input id="iR" type="number" inputmode="decimal" min="0.1" max="5" step="0.1" value="${S.risk}"></label><p>1R é a distância entre a entrada e o stop. O risco vai de 0,1% a 5%.</p>`;
  if(S.tab==='hist')h='<table><tr><th>Entrada em</th><th>Lado</th><th>Preço</th><th>Fim</th><th>Resultado</th></tr>'+v.tr.filter(x=>!x.open).slice(-15).reverse().map(x=>`<tr><td>${quando(a,x.t)}</td><td>${x.d>0?'Compra':'Venda'}</td><td>${px(x.e)}</td><td>${x.why}</td><td class="${x.R>0?'up':'dn'}">${x.R>0?'+':''}${fmt(x.R)}R</td></tr>`).join('')+'</table>';
  if(S.tab==='flow'){const s=v.st;h=dl([['Operações',s.n],['Acerto',fmt(s.wr,0)+'%'],['Média/op.',(s.exp>=0?'+':'')+fmt(s.exp)+'R',s.exp>0?'up':'dn'],['Fator de lucro',fmt(s.pf)],['Stops seguidos',s.streak],['Custos','incluídos']])+`<p>Os números acima são de ${tfn()}. Abaixo, a regra em cada tempo, no último ano, com custos. Espera a vela fechar: fechou fora, entra a favor; tocou e voltou, contra; tocou o outro lado, fecha. O de 1 dia tem poucas operações para medir.</p><table><tr><th>Tempo</th><th>BTC</th><th>Acerto</th><th>Ouro</th><th>Acerto</th></tr>${TESTE.map(([f,b,bn,bw,x,xn,xw])=>`<tr${f===S.tf?' style="font-weight:700;background:#ffffff14"':''}><td>${f}</td>`+[[b,bn,bw],[x,xn,xw]].map(([m,n,w])=>`<td class="${m>0?'up':'dn'}">${m>0?'+':''}${fmt(m)}R</td><td>${w}% de ${n}</td>`).join('')+'</tr>').join('')}</table><p>Esta regra entra muitas vezes e o custo pesa. No mesmo ano, seguir só o rompimento ou deixar a tendência decidir deu resultado melhor. Os dois estão nos ajustes do robô.</p>`}
  $('tab').innerHTML=h;
}

/* ---------- análise ---------- */
const wait=ms=>new Promise(r=>setTimeout(r,ms));
// O trabalho de cada agente, sempre em cima dos dados de agora:
// [nome, o que achou, vela, preço, é um nível?, resumo para a mesa, cor: 1 alta, -1 baixa, 0 neutro]. Só mostram: nenhum deles libera nem bloqueia entrada.
const noCanal=v=>v.lugar>1?'acima':v.lugar<0?'abaixo':fmt(v.lugar*100,0)+'%';
function leituras(a){const v=a.v,q=v.q,n=a.bars.length,i=n-2,z=a.an||{},b=a.bars,p=v.plan,fech=a.k==='XAU'&&E.goldClosed(Date.now()),s=SC[a.k],lb=!fech&&fresco(s.bt,30)?s.book:null,R=[];
  const add=(...x)=>R.push(x),c=q.c[i],t=c>q.e200[i]&&q.e50[i]>q.e200[i]?1:c<q.e200[i]&&q.e50[i]<q.e200[i]?-1:0;
  add('SCOUT',t?'tendência de '+(t>0?'alta':'baixa'):'sem tendência',n-12,q.e200[n-12],false,t?(t>0?'alta':'baixa'):'lateral',t);
  add('SIGNAL',canTxt(v).toLowerCase(),n-10,v.perto>0?v.canal.mx:v.canal.mn,true,px(v.perto>0?v.canal.mx:v.canal.mn),E.rompe(v.canal,a.price));
  add('SHILL','RSI '+fmt(v.rsi,0)+(v.rsi>=70?', esticado para cima':v.rsi<=30?', esticado para baixo':''),n-1,'rsi',false,'RSI '+fmt(v.rsi,0),v.rsi>=55?1:v.rsi<=45?-1:0);
  const zs=Object.values(z.zonas||{}).filter(Boolean).sort((x,y)=>x.dist-y.dist)[0];
  add('WHALE',zs?(zs.s>0?'compradores':'vendedores')+' em '+px((zs.de+zs.ate)/2):lb?'compra '+fmt(lb.pct,0)+'% do book':'sem zona por perto',n-6,zs?(zs.de+zs.ate)/2:a.price,!!zs,lb?'compra '+fmt(lb.pct,0)+'%':zs?'zona a '+fmt(zs.dist,zs.dist<100?1:0):'sem zona',lb?(lb.pct>=60?1:lb.pct<=40?-1:0):0);
  let g=n-2;for(let j=n-2;j>n-32;j--)if(b[j].h-b[j].l>b[g].h-b[g].l)g=j;
  add('RUG','maior vela: '+px(b[g].h-b[g].l),g,b[g].h,false,z.vol>1.3?'agitado':z.vol<.7?'calmo':'normal',0);
  add('SNIPER',v.action==='ENTRAR'?({nao:'tocou e não rompeu',segue:v.volta?'rompeu, deve continuar':'rompeu',volta:'rompeu, deve voltar'})[v.sinal.tipo]:v.action==='DENTRO'?(p.d>0?'compra':'venda')+' em curso':faltaTxt(v).toLowerCase(),n-1,v.perto>0?v.canal.mx:v.canal.mn,true,v.action==='ENTRAR'?nl(p.d):v.action==='DENTRO'?'em curso':'a '+px(Math.abs((v.perto>0?v.canal.mx:v.canal.mn)-a.price)),v.action==='ENTRAR'||v.action==='DENTRO'?p.d:0);
  add('EXIT','protege o lucro em '+px(p.prot),n-4,p.prot,true,px(p.prot),0);
  add('RISK','stop em '+px(p.sl),n-8,p.sl,true,px(p.sl),0);
  const u=v.tr.filter(x=>!x.open).at(-1);add('JOURNAL',u?'última operação: '+(u.R>0?'+':'')+fmt(u.R)+'R':'sem operações',u?u.i:n-1,u?u.e:a.price,false,u?(u.R>0?'+':'')+fmt(u.R)+'R':'—',0);
  add('CHIEF',fech?'mercado fechado':v.lugar>1||v.lugar<0?'preço '+noCanal(v)+' do canal':'preço em '+noCanal(v)+' do canal',n-1,a.price,false,noCanal(v),0);return R}
const readings=a=>leituras(a).filter(x=>x[0]!=='CHIEF'&&x[0]!=='JOURNAL');
function mesa(a){if(!a.v)return;for(const x of leituras(a)){const e=$('ld-'+x[0]);if(e.textContent!==x[5])e.textContent=x[5];e.className=x[6]>0?'up':x[6]<0?'dn':''}}
function spot(x){if(!geo)return[150,100];const n=cur().bars.length,X=geo.x(Math.max(0,Math.min(geo.N-1,x[2]-n+geo.N)));let y=x[3]==='rsi'?(pro()?G.yRsi(cur().v.rsi):null)??geo.y(cur().price):geo.y(x[3]||0);
  const h=pro()?G.alt():$('cv').clientHeight-24;return[X,x[3]==='rsi'?y:Math.max(58,Math.min(h-12,y))]}
function visit(x,hold){const[X,Y]=spot(x);return fly(x[0],X,Y,x[1],hold,x[4])}
async function analyze(){
  const a=cur();if(S.busy||!a.v)return;S.busy=true;S.shown[a.k]=false;$('go').disabled=true;$('card').hidden=$('shield').hidden=true;
  if(!$('chartBox').classList.contains('cheio'))$('chartBox').scrollIntoView({behavior:calm?'auto':'smooth',block:'start'});
  const card=(t,m)=>{$('card').hidden=false;$('card').innerHTML=`<b class="amb">${esc(t)}</b>${esc(m)}`};
  try{
    card('ANALISANDO','Buscando preço atual');log('CHIEF','Análise de '+a.k);
    try{if(a.mt){if(a.k==='BTC')await tickBTC(a).catch(()=>{})}else if(a.k==='BTC'){await candBTC(a);await tickBTC(a)}else if(Date.now()-a.at>2e4)await tickXAU(a);a.stale=false}
    catch(e){a.err=e.message;S.busy=false;card('SEM PREÇO ATUAL',e.message);verdictMsg('Análise cancelada','Não consegui o preço atual, então não vou dar entrada. '+e.message);$('go').disabled=false;log('RISK','Sem preço atual');setTimeout(()=>$('card').hidden=true,5000);return}
    compute(a);const rs=readings(a);
    for(let i=0;i<rs.length;i++){if(S.sel!==a.k)break;card('ANALISANDO',(i+1)+' de '+rs.length);log(rs[i][0],rs[i][1]);await Promise.race([visit(rs[i],700),wait(1500)])}
    compute(a);const v=a.v,p=v.plan,L=p.d>0?'COMPRA':'VENDA';S.shown[a.k]=true;
    const go=v.action==='ENTRAR';$('shield').hidden=go||S.sel!==a.k;
    $('card').innerHTML=`<b class="${go?(p.d>0?'up':'dn'):'amb'}">${go?L+' A MERCADO':v.action==='DENTRO'?L+' EM CURSO':v.action==='VETO'?'SEM NEGOCIAÇÃO':'AGUARDAR'}</b>${canTxt(v)}`;
    log('CHIEF',go?a.k+' '+L.toLowerCase()+' liberada':a.k+' sem entrada agora');
    aviso(C[a.k].name,go?L+' a mercado '+px(p.e):v.action==='DENTRO'?L.toLowerCase()+' em curso':v.action==='VETO'?v.vetos[0].toLowerCase():'aguardar',go?(p.d>0?'up':'dn'):'amb',go?'Stop '+px(p.sl)+' · proteger o lucro em '+px(p.prot):canTxt(v));
    setTimeout(()=>{$('card').hidden=$('shield').hidden=true},6000);
  }finally{S.busy=false;panels()}
}

/* ---------- laços ---------- */
function replayEq(){S.eqP=calm?1:0;S.eqT=performance.now()}
function frame(now){if(!document.hidden){if(S.eqP<1)S.eqP=Math.min(1,Math.max(0,now-S.eqT)/5000);drawChart(now);drawEq();stepFly(now)}requestAnimationFrame(frame)}
async function guard(a,fn){if(a.run)return;a.run=true;try{await fn();a.visto=Date.now();a.nv=(a.nv||0)+1;compute(a);salvar(a)}catch(e){a.err=e.message;if(a.v)compute(a)}finally{a.run=false;if(!S.busy)panels()}}
function loop(){
  const n=Date.now();$('clock').textContent=new Date().toLocaleTimeString('pt-BR');
  drawSom();drawMercado();drawBusca();drawAlarme();if(AL.l.length&&!AL.no)toca();
  if(!mcp)return;
  for(const a of Object.values(ativos())){const b=a.k==='BTC',on=a.k===S.sel;
    if(usaMt(a)){if(b&&on&&!document.hidden&&n-(a.lv||0)>5e3){a.lv=n;tickBTC(a).catch(()=>{})}continue}
    if(a.run)continue;
    // vela nova: busca logo depois do fechamento, mesmo sem o ativo selecionado; com sinal ativo, o preço vem mais rápido
    const ini=a.bars?abre(a,n):0,fase=n-ini,ja=a.v?.action==='ENTRAR',virou=fase<18e4&&fase>3e3,nova=virou&&fase>1e4&&!b&&a.bars&&a.bars.at(-1).t<ini&&!E.goldClosed(n)&&(on||a.step>=3e5);
    if(!a.v&&!on&&n-S.troca<15e3)continue; // primeiro o ativo escolhido, para poupar consultas
    const gap=document.hidden&&!nova&&!ja?(b?2e4:3e4):!a.bars?6e4:b?(ja?3e3:on?5e3:2e4):nova||ja?15e3:3e4;if(n-(a.try||0)<gap)continue;a.try=n;
    guard(a,!a.bars?()=>(b?loadBTC:loadXAU)(a):b?async()=>{if(n-(a.cand||0)>3e4||(virou&&(a.cand||0)<ini+3e3)){a.cand=n;await candBTC(a)}await tickBTC(a)}:()=>tickXAU(a))}
}
W?.vivo?.(chegou);setInterval(rapido,1e3);
let vRun=false;setInterval(async()=>{if(!mcp||document.hidden||vRun)return;vRun=true;try{await varrer()}catch(e){}finally{vRun=false}},1000);
// Ronda contínua: até dois agentes por vez no gráfico, cada um lendo a sua parte. No fim, CHIEF junta tudo.
let vez=0;function idle(){const a=cur();
  if(!document.hidden&&!S.busy&&a?.v&&flyers.size<2&&!(pro()&&(!G.estado().ag||G.desenho.estado.ferr))){
    const R=leituras(a),x=R[vez%R.length];vez++;visit(x,1700);$('deskMsg').textContent=x[0]+' / '+x[1];$('deskMsg').style.color=acol[x[0]];
    if(x[0]==='CHIEF')log('CHIEF',a.k==='XAU'&&E.goldClosed(Date.now())?'Ouro fechado: revisão das últimas velas':a.k+': '+faltaTxt(a.v).toLowerCase())}
  // gráfico limpo: os agentes trabalham na mesa, sem cobrir as velas
  else if(!document.hidden&&!S.busy&&a?.v&&pro()&&!G.estado().ag){const R=leituras(a),x=R[vez%R.length],el=$('ag-'+x[0]);vez++;for(const o of $('desk').querySelectorAll('.le'))o.classList.remove('le');el.classList.add('le');$('deskMsg').textContent=x[0]+' / '+x[1];$('deskMsg').style.color=acol[x[0]]}
  setTimeout(idle,1500)}
/* ---------- mercado aberto ou fechado ---------- */
const falta=ms=>{const m=Math.max(1,Math.ceil(ms/6e4)),d=m/1440|0,h=(m%1440)/60|0;return d?d+' d '+h+' h':h?h+' h '+m%60+' min':m+' min'};
const quandoAbre=t=>{const h=hm(t),d=new Date(t),am=new Date(Date.now()+864e5);return mesmoDia(t)?'hoje às '+h:d.toDateString()===am.toDateString()?'amanhã às '+h:d.toLocaleDateString('pt-BR',{weekday:'long'})+', '+dm(t)+', às '+h};
let mAnt=null;
function drawMercado(){const n=Date.now(),a=cur(),m=E.mercado(n),x=ativos().XAU,par=m.aberto&&(x.imovel||x.parado);
  const M=a.k==='BTC'?['on','Mercado aberto','funciona 24 horas, todos os dias']:par?['pausa','Preço parado','pelo calendário está aberto, mas o ouro não se move: pode ser feriado']:m.aberto?['on','Mercado aberto','fecha '+quandoAbre(m.muda)+', em '+falta(m.muda-n)]:['off','Mercado fechado',m.motivo+'. Abre '+quandoAbre(m.muda)+', em '+falta(m.muda-n)],k=M.join();
  if($('merc').dataset.k!==k){$('merc').dataset.k=k;$('merc').className=M[0];$('merc').innerHTML=`<b>${M[1]}</b> <span>${esc(M[2])}</span>`}
  if(mAnt!==null&&mAnt!==m.aberto){aviso('XAU/USD',m.aberto?'mercado aberto':'mercado fechado',m.aberto?'up':'dn',m.aberto?'O ouro voltou a negociar':m.motivo+'. Abre '+quandoAbre(m.muda));log('CHIEF',m.aberto?'Ouro: mercado abriu':'Ouro: mercado fechou');if(x.v)compute(x);panels()}mAnt=m.aberto}
$('somB').onclick=async()=>{const on=somOn();await ligaSom();if(on&&AV.v==='ops'){ZN.ate=0;tocaZona(true);return toast('Teste','aviso de operação','up','É assim quando o robô abre ou fecha')}if(on&&!AL.l.length){AL.l=[{id:'teste',teste:true}];abreAlarme()}};
$('somZ').onclick=async()=>{ZN.on=!ZN.on;store.set('somZona',ZN.on);if(ZN.on){await ligaSom();ZN.ate=0;tocaZona()}drawSom()};
$('alOk').onclick=e=>{e.stopPropagation();paraAlarme()};
for(const t of['click','keydown'])addEventListener(t,e=>{if(!e.target.closest?.('#somB,#somZ,#alOk')&&!somOn())ligaSom()},true);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){if(AL.ctx){AL.ctx.resume().catch(()=>{});acordada()}loop()}});
$('naoMt').onclick=()=>{$('robo').scrollIntoView({behavior:calm?'auto':'smooth',block:'start'});$('robo').querySelector('[data-m=senha]')?.focus({preventScroll:true})};
$('go').onclick=analyze;$('again').onclick=replayEq;
$('pairs').onclick=e=>{const b=e.target.closest('button');if(!b||S.busy)return;S.sel=b.dataset.k;store.set('sel',S.sel);$('card').hidden=$('shield').hidden=true;replayEq();panels();tabs();drawMercado();$('pairs').querySelector(`[data-k="${CSS.escape(S.sel)}"]`).focus()};
$('fonT').addEventListener('change',e=>{const v=e.target.value.trim();if(e.target.id!=='tdK'||!/^\w{16,64}$/.test(v))return;W.poeTd(v);for(const f in TFS)for(const k in TA[f])TA[f][k].tdT=0;$('fonT').textContent='';panels();loop()});
$('fonB').onclick=e=>{const b=e.target.closest('button');if(!b||S.busy||b.dataset.s===FONTE)return;FONTE=b.dataset.s;store.set('fonte',FONTE);S.troca=Date.now();zera();
  $('card').hidden=$('shield').hidden=true;log('CHIEF','Fonte: '+b.textContent);verdictMsg('Trocando para '+b.textContent,'Buscando as velas desta fonte.');$('pdm').innerHTML=$('kp').innerHTML=$('tab').innerHTML='';$('cPrice').textContent='—';$('cVar').textContent=$('cFonte').textContent='';$('ohlc').textContent='';
  replayEq();panels();tabs();drawMercado();$('fonB').querySelector(`[data-s=${FONTE}]`).focus();loop()};
// Troca o tempo: recalcula tudo com preço novo antes de mostrar qualquer entrada
// troca o tempo do gráfico; devolve false se a análise estiver no meio
function trocaTf(f,foco){if(S.busy||!TFS[f])return false;if(f===S.tf)return true;S.tf=f;S.troca=Date.now();store.set('tf',S.tf);
  for(const a of Object.values(ativos()))if(!a.run){a.v=a.an=a.zs=a.zt=null;a.try=a.cand=0}
  $('card').hidden=$('shield').hidden=true;log('CHIEF','Tempo '+tfn());if(!cur().v)verdictMsg('Carregando '+tfn(),'Buscando as velas reais deste tempo.');$('pdm').innerHTML=$('kp').innerHTML=$('tab').innerHTML='';$('cPrice').textContent='—';$('cVar').textContent=$('cFonte').textContent='';$('ohlc').textContent='';
  robo?.jaLe();replayEq();panels();tabs();drawMercado();if(foco)$('tfs').querySelector(`[data-f="${S.tf}"]`).focus();loop();return true}
$('tfs').onclick=e=>{const b=e.target.closest('button');if(b&&b.dataset.f!==S.tf&&trocaTf(b.dataset.f,true))robo?.mudouTempo()};
$('tabs').onclick=e=>{const b=e.target.closest('button');if(!b)return;S.tab=b.dataset.t;store.set('tab',S.tab);tabs();$('tabs').querySelector(`[data-t=${S.tab}]`).focus()};
$('tab').addEventListener('change',e=>{const x=+e.target.value;if(e.target.id==='iB'&&x>=1)S.bank=x;if(e.target.id==='iR'&&x>0)S.risk=Math.min(5,Math.max(.1,x));e.target.value=e.target.id==='iB'?S.bank:S.risk;store.set('bank',S.bank);store.set('risk',S.risk);panels()});
panels();tabs();drawMercado();replayEq();requestAnimationFrame(frame);setInterval(loop,1000);setTimeout(idle,1500);
robo=Robo({$,mcp:()=>mcp,store,esc,fmt,px,toast,log,dm,hm,som:()=>tocaZona(true),tempo:()=>S.tf,trocaTf,pedeVelas,velas:velasMt});
(async()=>{mcp=await window.claude?.use?.('mcp')??null;
  if(!mcp){for(const a of Object.values(ativos()))a.err='Esta visualização não tem acesso aos conectores';panels();return}
  loop();const w=setInterval(()=>{if(cur().v){clearInterval(w);replayEq();log('SCOUT','Preços reais conectados')}},300)})();
}
