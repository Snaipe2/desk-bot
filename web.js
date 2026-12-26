// Desk Bot fora do Claude: preços públicos direto das corretoras e controle do robô com senha.
(()=>{
const SERV='https://whwrbaveqqgjnocasiex.supabase.co/functions/v1/desk',CRO='https://api.crypto.com/exchange/v1/public/',K='deskbot.sessao',KT='deskbot.td';
const g=k=>{try{return localStorage.getItem(k)||''}catch{return''}},s=(k,v)=>{try{v?localStorage.setItem(k,v):localStorage.removeItem(k)}catch{}};
async function pede(u,o={},ms=12e3){let r;try{r=await fetch(u,{...o,signal:AbortSignal.timeout(ms)})}catch{throw Error('sem resposta, tentando de novo')}return r}
async function cr(m,q){const r=await pede(CRO+m+'?'+new URLSearchParams(q)),j=await r.json().catch(()=>null);if(!r.ok||j?.code)throw Error('resposta '+r.status);return j.result.data}
const iso=t=>new Date(t).toISOString(),ord=l=>(l||[]).map(x=>({price:x[0],qty:x[1]}));
const T={
  async get_candlestick(i){return{data:(await cr('get-candlestick',{instrument_name:i.instrument_name,timeframe:i.timeframe,count:300})).map(x=>({timestamp:iso(x.t),open:x.o,high:x.h,low:x.l,close:x.c,volume:x.v}))}},
  async get_book(i){const b=(await cr('get-book',{instrument_name:i.instrument_name,depth:i.depth||50}))[0];return{bids:ord(b?.bids),asks:ord(b?.asks)}},
  async get_ticker(i){const x=(await cr('get-tickers',{instrument_name:i.instrument_name}))[0]||{};return{last:x.a,change:x.c,high:x.h,low:x.l,volume_value:x.vv,open_interest:x.oi}},
  async get_trades(i){return{data:(await cr('get-trades',{instrument_name:i.instrument_name,count:i.count||50})).map(x=>({timestamp:iso(x.t),price:x.p,qty:x.q,side:String(x.s).toLowerCase()}))}},
  async get_time_series(i){const k=g(KT);if(!k)throw Error('falta a sua chave, cole em Fonte');
    const r=await pede('https://api.twelvedata.com/time_series?'+new URLSearchParams({symbol:i.symbol,interval:i.interval,outputsize:i.outputsize,format:'CSV',timezone:i.symbol==='XAU/USD'?'Australia/Sydney':'UTC',apikey:k}),{},4e4),t=await r.text();
    if(t[0]==='{'){let m='sem dados';try{m=JSON.parse(t).message||m}catch{}throw Error(/api ?key/i.test(m)?'chave recusada, confira em Fonte':m)}return{result:t}}};
// Histórico público da Binance, sempre atual
const MS={'1m':6e4,'5m':3e5,'15m':9e5,'30m':18e5,'1h':36e5,'2h':72e5,'4h':144e5,'1D':864e5};
async function velas(k,tf,n,desde){const u=k==='XAU'?'https://fapi.binance.com/fapi/v1/klines?symbol=XAUUSDT':'https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT',st=MS[tf],ini=desde??Date.now()-n*st,p=[];
  for(let t=Math.floor(ini/st)*st;t<=Date.now()&&p.length<12;t+=1e3*st)p.push(t);
  const l=await Promise.all(p.map(async t=>{const r=await pede(`${u}&interval=${tf==='1D'?'1d':tf}&startTime=${t}&limit=1000`,{},2e4);if(!r.ok)throw Error('Binance '+r.status);return r.json()}));
  const m=new Map();for(const x of l.flat())m.set(x[0],{t:x[0],o:+x[1],h:+x[2],l:+x[3],c:+x[4],v:+x[5]});return[...m.values()].filter(b=>b.c>0).sort((a,b)=>a.t-b.t)}
async function api(o,ms=45e3){const t=g(K);let r;try{r=await fetch(SERV,{method:'POST',headers:{'content-type':'application/json',...(t?{authorization:'Bearer '+t}:{})},body:JSON.stringify(o),signal:AbortSignal.timeout(ms)})}catch{throw Error('Sem resposta do servidor')}
  const j=await r.json().catch(()=>({}));if(r.ok)return j;const e=Error(j.erro||'Servidor respondeu '+r.status);if(r.status===401&&o.a!=='entrar'){s(K,'');e.senha=true}throw e}
// Preço em tempo real: cada negócio do BTC e cada mudança de compra/venda do ouro, assim que a corretora manda.
// Se a conexão cair, tenta de novo sozinha; enquanto isso, o app volta a perguntar o preço.
function vivo(cb){let w,vig,esp=1e3,ult=0;
  const liga=()=>{clearInterval(vig);try{w=new WebSocket('wss://stream.crypto.com/exchange/v1/market')}catch{return}const eu=w;let ini=0;ult=Date.now();
    w.onopen=()=>{ini=setTimeout(()=>{if(eu.readyState===1)eu.send(JSON.stringify({id:1,method:'subscribe',params:{channels:['trade.BTC_USDT','ticker.XAUUSD-PERP']},nonce:Date.now()}))},1e3)};
    w.onmessage=e=>{ult=Date.now();let m;try{m=JSON.parse(e.data)}catch{return}
      if(m.method==='public/heartbeat')return eu.send(JSON.stringify({id:m.id,method:'public/respond-heartbeat'}));
      const x=m.result;if(!x?.data?.length)return;esp=1e3;
      if(x.channel==='trade'&&x.instrument_name==='BTC_USDT')cb('BTC',x.data.map(d=>({p:+d.p,t:+d.t})).filter(d=>d.p>0&&d.t>0).sort((a,b)=>a.t-b.t));
      if(x.channel==='ticker'&&x.instrument_name==='XAUUSD-PERP'){const d=x.data.at(-1),b=+d.b,k=+d.k;if(b>0&&k>=b)cb('XAU',[{p:(b+k)/2,t:+d.t||Date.now()}])}};
    w.onclose=()=>{clearTimeout(ini);if(eu!==w)return;clearInterval(vig);setTimeout(liga,esp);esp=Math.min(3e4,esp*2)};
    vig=setInterval(()=>{if(Date.now()-ult>45e3)eu.close()},5e3)};
  liga()}
window.DeskWeb={velas,vivo,api,ref:'whwrbaveqqgjnocasiex',chave:'sb_publishable_dkHz8eA-DWYzDukhRkJlJw_z89zMahG',dentro:()=>!!g(K),async entra(senha){s(K,(await api({a:'entrar',senha})).sessao)},async sai(){try{await api({a:'sair'})}catch{}s(K,'')},td:()=>!!g(KT),poeTd:v=>s(KT,v)};
window.claude={use:async n=>n==='mcp'?{callTool:async(srv,t,i)=>{if(!T[t])throw Error('indisponível');return{payload:await T[t](i)}}}:null};
})();
