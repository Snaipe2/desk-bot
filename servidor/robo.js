// Robô na nuvem: a mesma regra do app, com ordens pelo MetaApi. Sem rede nem banco aqui: tudo entra por D, para poder testar.
import Engine from './motor.js';
const {CFG,indicators,checks,signal}=Engine;
export const PADRAO={ligado:0,real:0,ouro:1,btc:0,tempo:15,risco:.5,maxops:5,maxperda:3,saida:1,veto:1};
export const LIM={risco:[.05,5],maxops:[1,50],maxperda:[.1,20],tempo:[1,1440]};
export const TF={1:'1m',5:'5m',15:'15m',30:'30m',60:'1h',120:'2h',240:'4h',1440:'1d'};
// Cada entrada vira duas ordens: A sai na saída 1, P na saída 2. S é a ordem única, quando o lote não dá para dividir.
const MAG={A:26130000,P:26140000,S:26150000},EA=26120000,BARRAS=5000,PAG=1000;
export function perna(p){for(const k in MAG)if(p.magic>=MAG[k]&&p.magic<=MAG[k]+1440)return{k,tempo:p.magic-MAG[k]};
  const m=/^Desk([APS])(\d{1,4})/.exec(p.comment||p.brokerComment||'');return m?{k:m[1],tempo:+m[2]}:null}
const doEA=p=>p.magic>=EA&&p.magic<=EA+1440;
export function fraqueza(q,i,d){return(d*(q.c[i]-q.e21[i])<0?1:0)+(d*q.hist[i]<0&&d*(q.hist[i]-q.hist[i-1])<0?1:0)+(d*(q.pd[i]-q.md[i])<0?1:0)}
// Resultado da regra no histórico da corretora, uma operação por vez, com a saída antecipada
export function historico(b,q,k,saida){let n=0,soma=0,ganhos=0;const custo=CFG[k].cost;
  for(let i=CFG.warm;i<b.length-1;i++){const d=signal(b,q,i);if(!d)continue;
    const e=b[i+1].o,r=CFG.sl*q.atr[i],taxa=custo*e/r;let stop=e-d*r,meia=false,R=null,j=i+1;
    for(;j<b.length;j++){const foi=p=>d>0?b[j].h>=p:b[j].l<=p;
      if(d>0?b[j].l<=stop:b[j].h>=stop){R=(meia?.5:-1)-taxa;break}
      if(!meia&&foi(e+d*r)){meia=true;stop=e;if(!foi(e+d*2*r))continue}
      if(meia&&foi(e+d*2*r)){R=1.5-taxa;break}
      if(saida&&j+1<b.length&&d*(b[j].c-e)/r>taxa+.1&&fraqueza(q,j,d)===3){const x=d*(b[j+1].o-e)/r;R=(meia?.5+x/2:x)-taxa;j++;break}}
    if(R===null)break;n++;soma+=R;if(R>0)ganhos++;i=j}
  return{n,ganhos,media:n?soma/n:0}}
export function limpaCfg(o){const r={};for(const k in o||{}){const v=+o[k];if(!(k in PADRAO)||!isFinite(v))continue;const l=LIM[k]||[0,1];r[k]=Math.min(l[1],Math.max(l[0],v))}
  if('tempo'in r&&!TF[r.tempo])delete r.tempo;if('maxops'in r)r.maxops=Math.round(r.maxops);for(const k of['ligado','real','ouro','btc','saida','veto'])if(k in r)r[k]=r[k]>=.5?1:0;return r}
const arred=(v,g)=>+(+v).toFixed(g),piso=(v,p)=>+(Math.floor(v/p+1e-7)*p).toFixed(8);
const num=(x,g=1)=>x.toFixed(g).replace('.',',');

/* D: {api, cfg, mem, agora(), velas:{ler(k,tempo),gravar(k,tempo,bars)}, salva(mem), cmds:[{id,cmd,arg}], espera}
   Devolve {estado, ops|null, feitos}. mem guarda o que precisa sobreviver entre uma rodada e outra. */
export async function rodada(D){
  const{api,mem:M}=D,cfg={...PADRAO,...limpaCfg(D.cfg)},T=D.agora,erros=[],feitos=[];
  M.simb??={};M.spec??={};M.usado??={};M.saidaEm??={};M.fechei??={};M.a1??={};M.at??={};
  const falha=(o,e)=>erros.push(o+': '+(e?.message||e));
  const conta=async max=>{if(!M.info||T()-M.infoT>=max){M.info=await api.conta();M.infoT=T()}return M.info};
  await conta(3e5);
  let pos=await api.posicoes();
  // ---------- nomes dos ativos na corretora
  if(!M.simb.em||T()-M.simb.em>864e5&&!pos.length){const l=await api.simbolos(),acha=(...n)=>{for(const x of n){const c=l.filter(s=>s.toUpperCase().startsWith(x)&&!/^[A-Z]/.test(s.toUpperCase().slice(x.length).replace(/^(M|C|I|R|Z|PRO|ECN|MICRO)$/,''))).sort((a,b)=>a.length-b.length);if(c.length)return c.slice(0,4)}return[]};
    const novo={em:T()};for(const[k,c]of[['XAU',acha('XAUUSD','GOLD')],['BTC',acha('BTCUSD','XBTUSD')]])for(const s of c){let sp;try{sp=await api.spec(s)}catch{continue}
      if(sp.tradeMode&&sp.tradeMode!=='SYMBOL_TRADE_MODE_FULL')continue;M.spec[k]={s,digits:sp.digits,point:sp.point||10**-sp.digits,tick:sp.tickSize||10**-sp.digits,min:sp.minVolume,max:sp.maxVolume,passo:sp.volumeStep||.01,contrato:sp.contractSize,stops:sp.stopsLevel||0,lucroEm:sp.profitCurrency};novo[k]=s;break}
    M.simb=novo}
  const deS=s=>['XAU','BTC'].find(k=>M.simb[k]===s)||(/BTC|XBT/i.test(s)?'BTC':'XAU');
  const nossas=()=>pos.map(p=>({p,l:perna(p)})).filter(x=>x.l);
  // Uma operação = as pernas do mesmo ativo
  const grupos=()=>{const g={};for(const{p,l}of nossas()){const k=deS(p.symbol),x=g[k]??={k,s:p.symbol,tempo:l.tempo,d:p.type==='POSITION_TYPE_BUY'?1:-1,pernas:[]};x.pernas.push({p,q:l.k});if(l.k!=='A'){x.z=p;x.q=l.k;x.tempo=l.tempo}else x.a=p}
    return Object.values(g).map(x=>{const b=x.z||x.a;x.id=b.id;x.e=b.openPrice;x.sl=b.stopLoss||0;x.tp=b.takeProfit||0;x.r=Math.abs(x.tp-x.e)/(x.z?2:1);x.preco=b.currentPrice;x.t=Date.parse(b.time);
      x.lucro=x.pernas.reduce((s,y)=>s+y.p.profit,0);x.lote=x.pernas.reduce((s,y)=>s+y.p.volume,0);const pt=M.spec[x.k]?.point||.01;x.zero=x.sl>0&&x.d*(x.sl-x.e)>=-2*pt;x.anda=x.d*(x.preco-x.e);return x})};
  async function fecha(g,porque){let ok=true,msg='';for(const y of g.pernas){try{M.fechei[y.p.id]=porque;await api.trade({actionType:'POSITION_CLOSE_ID',positionId:y.p.id});y.foi=1}catch(e){if(e.cod===4753)y.foi=1;else{ok=false;msg=e.message;delete M.fechei[y.p.id]}}}
    M.dealsT=0;pos=pos.filter(p=>!g.pernas.some(y=>y.foi&&y.p.id===p.id));return{ok,msg}}
  // ---------- pedidos do app
  for(const c of D.espera?[]:D.cmds||[]){const alvo=grupos().filter(g=>c.cmd==='fechar_tudo'||g.pernas.some(y=>y.p.id===c.arg));let r={ok:true,msg:''};
    if(!alvo.length)r={ok:c.cmd==='fechar_tudo',msg:c.cmd==='fechar_tudo'?'':'posição não existe mais'};
    for(const g of alvo){const x=await fecha(g,'app');if(!x.ok)r=x}feitos.push({id:c.id,...r})}
  // ---------- negócios encerrados: limites do dia e lista de operações
  let ops=null,mudou=false;
  async function negocios(max){const ids=nossas().map(x=>x.p.id).sort().join();if(M.deals&&ids===M.ids&&T()-M.dealsT<max)return;
    const l=await api.negocios(T()-30*864e5,T()+864e5);M.ids=ids;M.dealsT=T();mudou=true;
    const off=M.desloc||0,hoje=Math.floor((T()+off)/864e5)*864e5-off,meu=new Map();
    for(const x of l)if(x.entryType==='DEAL_ENTRY_IN'){const p=perna(x);if(p)meu.set(x.positionId,{...p,id:x.positionId,s:x.symbol,d:x.type==='DEAL_TYPE_BUY'?1:-1,e:x.price,v:x.volume,t:Date.parse(x.time),fora:0,saiu:0,soma:0,fe:0,rz:''})}
    let dia=0,n=0;const ab=nossas().map(x=>x.p.id);
    for(const x of l){const o=meu.get(x.positionId);if(!o)continue;const v=(x.profit||0)+(x.swap||0)+(x.commission||0),t=Date.parse(x.time);o.soma+=v;if(t>=hoje)dia+=v;
      if(x.entryType==='DEAL_ENTRY_IN'){if(t>=hoje&&o.k!=='P')n++;continue}o.fora+=x.volume;o.saiu+=x.volume*x.price;if(t>=o.fe){o.fe=t;o.rz=x.reason||''}}
    const L=[...meu.values()],feito=o=>o.fora>=o.v-1e-7&&!ab.includes(o.id),usadas=new Set();ops=[];
    for(const o of L.filter(o=>o.k!=='A').concat(L.filter(o=>o.k==='A'))){if(usadas.has(o.id))continue;const g=[o];usadas.add(o.id);
      if(o.k==='P'){const a=L.find(x=>x.k==='A'&&!usadas.has(x.id)&&x.s===o.s&&x.d===o.d&&Math.abs(x.t-o.t)<12e4);if(a){g.push(a);usadas.add(a.id)}}
      if(!g.every(feito))continue;const lucro=g.reduce((s,x)=>s+x.soma,0),fora=g.reduce((s,x)=>s+x.fora,0),z=g.reduce((a,x)=>x.fe>a.fe?x:a),pq=g.map(x=>M.fechei[x.id]).find(Boolean);
      const motivo=pq==='antes'?'Antes do alvo, com lucro':pq==='app'?'Fechada pelo app':pq==='entrada'?'Saída 1 e zero a zero':z.rz==='DEAL_REASON_TP'?z.k==='A'?'Saída 1':'Saída 2':z.rz==='DEAL_REASON_SL'?lucro>=0?'Saída 1 e zero a zero':'Stop':z.rz==='DEAL_REASON_SO'?'Encerrada por falta de margem':'Fechada no MetaTrader';
      ops.push({id:o.id,s:o.s,lado:o.d,tempo:o.tempo,lote:arred(g.reduce((s,x)=>s+x.v,0),2),e:o.e,x:arred(g.reduce((s,x)=>s+x.saiu,0)/fora,2),ab:Math.floor(o.t/1e3),fe:Math.floor(z.fe/1e3),lucro:arred(lucro,2),motivo})}
    ops.sort((a,b)=>b.fe-a.fe);ops=ops.slice(0,20);M.deals={hoje,dia,n,a:L.filter(o=>o.k==='A'&&o.fora>=o.v-1e-7).slice(-20).map(o=>({s:o.s,d:o.d,t:o.t,rz:o.rz,soma:o.soma})),ultimo:Object.fromEntries(L.map(o=>[o.s,o.t]))};
    const f=Object.keys(M.fechei);for(const k of f.slice(0,Math.max(0,f.length-60)))delete M.fechei[k]}
  try{await negocios(9e5)}catch(e){falha('histórico de operações',e)}
  // ---------- velas da corretora
  const calc={};
  async function calcula(k,tempo){const c=k+tempo;if(c in calc)return calc[c];const s=M.simb[k],st=tempo*6e4;if(!s)return calc[c]=null;
    let b=await D.velas.ler(k,tempo)||[];const conv=l=>l.map(x=>({t:Date.parse(x.time),o:x.open,h:x.high,l:x.low,c:x.close})).filter(x=>x.c>0&&isFinite(x.t)).sort((a,z)=>a.t-z.t);
    const junta=n=>{if(!n.length)return;const i=n[0].t,f=n.at(-1).t;b=b.filter(x=>x.t<i).concat(n,b.filter(x=>x.t>f)).slice(-BARRAS)};
    const novas=await api.velas(s,TF[tempo],null,b.length?Math.min(PAG,Math.ceil((T()-b.at(-1).t)/st)+3):PAG),z=novas.at(-1);
    if(z?.brokerTime){const o=Date.parse(z.brokerTime.replace(' ','T')+'Z')-Date.parse(z.time);if(isFinite(o))M.desloc=Math.round(o/9e5)*9e5}
    const n=conv(novas);if(b.length&&n.length&&n[0].t>b.at(-1).t+st*1.5&&n.length>=PAG)b=[];const antes=b.length;junta(n);
    // histórico antigo, em páginas; o que não couber agora continua na próxima rodada
    if(!M.at[c+'fim'])for(let i=0;i<5&&b.length&&b.length<BARRAS;i++){let m;try{m=conv(await api.velas(s,TF[tempo],b[0].t-1,PAG))}catch(e){if(b.length<CFG.warm+100)throw e;break}const p=b[0].t;junta(m.filter(x=>x.t<p));if(m.length<PAG/2||b[0].t>=p){M.at[c+'fim']=1;break}}
    if(b.length!==antes||n.length)await D.velas.gravar(k,tempo,b);
    if(b.length<CFG.warm+100)return calc[c]=null;
    // a última vela tem que ser a que está em formação
    if(b.at(-1).t+st<=T()){const u=b.at(-1);b=b.concat({t:u.t+st,o:u.c,h:u.c,l:u.c,c:u.c,nova:1})}
    const q=indicators(b);return calc[c]={b,q}}
  // ---------- cuidar do que está aberto
  if(!D.espera)for(const g of grupos()){try{
    if(!g.z||!(g.tp>0)||!(g.r>0)){/* só a primeira metade: stop e alvo já estão na corretora */}
    else if(!g.zero){let veio=g.anda>=g.r;
      if(!veio&&g.q==='P'&&!g.a){if(!M.a1[g.id]){await negocios(2e4);const a=M.deals?.a.find(x=>x.s===g.s&&x.d===g.d&&Math.abs(x.t-g.t)<12e4);if(a)M.a1[g.id]=a.rz==='DEAL_REASON_TP'?'tp':'outro'}veio=M.a1[g.id]==='tp'}
      if(veio){const sp=M.spec[g.k],folga=((sp?.stops||0)+2)*(sp?.point||.01);
        // o preço já voltou para a entrada: a regra manda sair no zero a zero
        if(g.anda<=folga){const r=await fecha(g,'entrada');if(!r.ok)falha('sair na entrada',r.msg);continue}
        await api.trade({actionType:'POSITION_MODIFY',positionId:g.z.id,stopLoss:arred(g.e,sp?.digits??2),takeProfit:g.tp});g.z.stopLoss=arred(g.e,sp?.digits??2);g.zero=true}}
    if(!cfg.saida||!(g.r>0))continue;
    const m=await calcula(g.k,g.tempo);if(!m)continue;const i=m.b.length-2,st=g.tempo*6e4,v=m.b[i].t;if(M.saidaEm[g.id]===v||v+st<=g.t)continue;
    const ganho=g.d*(m.b[i].c-g.e)/g.r,taxa=CFG[g.k].cost*g.e/g.r;
    if(ganho>taxa+.1&&g.anda/g.r>taxa&&g.lucro>0&&fraqueza(m.q,i,g.d)===3){const r=await fecha(g,'antes');if(!r.ok){falha('fechar antes do alvo',r.msg);continue}}
    M.saidaEm[g.id]=v}catch(e){falha('cuidar da operação',e)}}
  const vivas=new Set(nossas().map(x=>x.p.id));for(const o of[M.saidaEm,M.a1])for(const k in o)if(!vivas.has(k))delete o[k];
  // ---------- pode entrar?
  const real=M.info.type!=='ACCOUNT_TRADE_MODE_DEMO'&&M.info.type!=='ACCOUNT_TRADE_MODE_CONTEST';
  const dia=()=>{const off=M.desloc||0,hoje=Math.floor((T()+off)/864e5)*864e5-off,m=M.deals?.hoje===hoje?M.deals:{dia:0,n:0};return{n:m.n,l:m.dia+nossas().reduce((s,x)=>s+(x.p.unrealizedProfit??x.p.profit)+(x.p.unrealizedSwap||0),0)}};
  function trava(){if(D.espera)return'o MetaTrader do computador já está com o robô';if(!cfg.ligado)return'robô desligado no app';if(real&&!cfg.real)return'conta real não liberada no app';
    if(M.info.investorMode)return'o MetaApi está com a senha de investidor, que não opera';if(!M.info.tradeAllowed)return'a corretora não permite robô nesta conta';
    if(M.info.marginMode!=='ACCOUNT_MARGIN_MODE_RETAIL_HEDGING')return'a conta é do tipo netting; abra uma do tipo hedge';if(!M.deals)return'sem histórico da conta para conferir os limites do dia';
    const d=dia();if(d.n>=cfg.maxops)return'limite de operações do dia atingido';if(d.l<=-M.info.balance*cfg.maxperda/100)return'limite de perda do dia atingido';return''}
  const at=[];
  async function procura(k){const s=M.simb[k]||'',A={k,s,tempo:cfg.tempo,cond:0,lado:0,acao:'AGUARDAR',motivo:'',n:0,media:0},diz=(m,a)=>{A.motivo=m;if(a)A.acao=a;return A};
    if(!cfg[k==='XAU'?'ouro':'btc'])return diz('desligado no app','FORA');if(!s)return diz('ativo não encontrado na corretora');
    if(grupos().some(g=>g.k===k)){A.acao='EM OPERACAO';return A}
    const m=await calcula(k,cfg.tempo);if(!m)return diz('carregando histórico da corretora');
    const{b,q}=m,n=b.length-1,st=cfg.tempo*6e4,hv=k+cfg.tempo+cfg.saida+b[n].t;if(M.at[k]?.hv!==hv)M.at[k]={hv,...historico(b,q,k,!!cfg.saida)};A.n=M.at[k].n;A.media=arred(M.at[k].media,3);
    A.lado=q.e50[n-1]>q.e200[n-1]?1:-1;A.cond=Object.values(checks(b,q,n-1,A.lado)).filter(Boolean).length;
    let d=0,i=n-1;for(;i>=n-2;i--)if((d=signal(b,q,i)))break;if(!d)return diz('faltam condições');
    A.lado=d;A.cond=7;const vela=b[i+1].t,r=CFG.sl*q.atr[i];if(T()-vela>=2*st)return diz('o preço já se afastou da entrada','ATRASADO');
    if(M.usado[k]===vela||(M.deals?.ultimo[s]||0)>=vela)return diz('sinal já usado');
    if(pos.some(p=>p.symbol===s&&doEA(p)))return diz('o robô do computador tem operação aberta','VETO');
    let tv=trava();if(tv)return diz(tv,'VETO');
    if(cfg.veto&&A.n>=10&&M.at[k].media<=0)return diz('regra no prejuízo no histórico recente','VETO');
    const c=await api.preco(s);if(!(c.bid>0&&c.ask>0))return diz('sem cotação','VETO');
    if(T()-Date.parse(c.time)>6e4)return diz('mercado fechado ou cotação parada','VETO');
    const p=d>0?c.ask:c.bid,sp=M.spec[k],base=b[i+1].nova?b[i].c:b[i+1].o;
    if(Math.abs(p-base)/r>CFG.late)return diz('o preço já se afastou da entrada','ATRASADO');
    if(c.ask-c.bid>.15*r)return diz('spread alto demais','VETO');if(r<=sp.stops*sp.point)return diz('stop perto demais para a corretora','VETO');
    await conta(0);await negocios(6e4);tv=trava();if(tv)return diz(tv,'VETO');
    const perda=r/sp.tick*c.lossTickValue; // perda de 1 lote no stop, na moeda da conta
    if(!(perda>0))return diz('não consegui calcular o risco','VETO');
    if(sp.lucroEm===M.info.currency&&Math.abs(perda/(r*sp.contrato)-1)>.05)return diz('o valor do ponto da corretora não confere','VETO');
    const tot=Math.min(piso(M.info.equity*cfg.risco/100/perda,sp.passo),sp.max);
    if(tot<sp.min)return diz('saldo baixo: o lote mínimo arrisca '+num(perda*sp.min/M.info.equity*100)+'% da conta','VETO');
    const meia=piso(tot/2,sp.passo),par=meia>=sp.min,f=x=>arred(x,sp.digits),ordem=(q,v,alvo)=>api.trade({actionType:d>0?'ORDER_TYPE_BUY':'ORDER_TYPE_SELL',symbol:s,volume:v,stopLoss:f(p-d*r),takeProfit:f(p+d*alvo*r),slippage:50,magic:MAG[q]+cfg.tempo,comment:'Desk'+q+cfg.tempo});
    // marca o sinal como usado ANTES de enviar: uma resposta perdida nunca vira ordem repetida
    M.usado[k]=vela;await D.salva(M);
    try{await ordem(par?'A':'S',par?meia:tot,par?1:2)}catch(e){falha('entrada',e);M.dealsT=0;return diz(e.message,'VETO')}
    A.acao='EM OPERACAO';M.dealsT=0;
    if(par)try{await ordem('P',piso(tot-meia,sp.passo),2)}catch(e){falha('segunda metade da entrada',e)}
    try{pos=await api.posicoes()}catch{}return A}
  for(const k of['XAU','BTC'])try{at.push(await procura(k))}catch(e){falha(k==='XAU'?'ouro':'BTC',e);at.push({k,s:M.simb[k]||'',tempo:cfg.tempo,cond:0,lado:0,acao:'AGUARDAR',motivo:'sem dados da corretora agora',n:0,media:0})}
  if(!M.dealsT)try{await negocios(0)}catch(e){falha('histórico de operações',e)}
  const d=dia(),I=M.info,G=grupos();M.n=G.length;
  const estado={nuvem:1,versao:'1.0',conta:String(I.login??'').slice(-4),real,corretora:I.broker||I.server||'',moeda:I.currency,saldo:arred(I.balance,2),patrimonio:arred(I.equity,2),vps:false,trava:trava(),erro:erros.join('; ').slice(0,300),ops:d.n,dia:arred(d.l,2),at,
    pos:G.map(g=>{const m=calc[g.k+g.tempo],gd=M.spec[g.k]?.digits??2;return{id:g.id,k:g.k,s:g.s,lado:g.d,tempo:g.tempo,lote:arred(g.lote,2),e:arred(g.e,gd),sl:g.sl,tp:arred(g.e+g.d*2*g.r,gd),tp1:arred(g.e+g.d*g.r,gd),preco:g.preco,lucro:arred(g.lucro,2),t:Math.floor(g.t/1e3),zero:g.zero,fraqueza:m?fraqueza(m.q,m.b.length-2,g.d):0}})};
  return{estado,ops:mudou?ops:null,feitos}}
