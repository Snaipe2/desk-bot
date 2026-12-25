// Desk Bot na internet: login do site, controle do robô e a rodada de cada minuto.
import postgres from 'npm:postgres@3.4.5';
import {rodada,limpaCfg,PADRAO} from './robo.js';
const env=(k:string)=>Deno.env.get(k);
const sql=postgres(env('SUPABASE_DB_URL')!,{prepare:false,max:3,idle_timeout:20});
const TESTE=env('DESK_TESTE'); // endereço da corretora simulada, só nos testes
const enc=new TextEncoder(),hex=(b:ArrayBuffer|Uint8Array)=>[...new Uint8Array(b as ArrayBuffer)].map(x=>x.toString(16).padStart(2,'0')).join('');
const sha=async(s:string)=>hex(await crypto.subtle.digest('SHA-256',enc.encode(s))),sorteia=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const igual=(a:string,b:string)=>{if(a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0};
const dorme=(ms:number)=>new Promise(r=>setTimeout(r,ms));
const CORS={'access-control-allow-origin':'*','access-control-allow-headers':'authorization,content-type','access-control-allow-methods':'POST,OPTIONS','access-control-max-age':'86400'};
const resp=(o:unknown,status=200)=>new Response(JSON.stringify(o),{status,headers:{...CORS,'content-type':'application/json','cache-control':'no-store'}});
class Erro extends Error{status:number;cod?:number;constructor(m:string,status=400,cod?:number){super(m);this.status=status;this.cod=cod}}

// ---------- MetaApi
const PROV='https://mt-provisioning-api-v1.agiliumtrade.agiliumtrade.ai';
const BONS=['ERR_NO_ERROR','TRADE_RETCODE_PLACED','TRADE_RETCODE_DONE','TRADE_RETCODE_DONE_PARTIAL','TRADE_RETCODE_NO_CHANGES'];
async function ma(token:string,url:string,corpo?:unknown,espera=20000){let r:Response;
  try{r=await fetch(url,{method:corpo?'POST':'GET',headers:{'auth-token':token,accept:'application/json',...(corpo?{'content-type':'application/json'}:{})},body:corpo?JSON.stringify(corpo):undefined,signal:AbortSignal.timeout(espera)})}
  catch{throw new Erro('MetaApi sem resposta',502)}
  const t=await r.text();let j:any=null;try{j=t?JSON.parse(t):null}catch{/* vazio */}
  if(r.ok)return j;
  if(r.status===401)throw new Erro('token do MetaApi recusado');if(r.status===403)throw new Erro('o token do MetaApi não tem permissão para isso');
  if(r.status===404)throw new Erro('conta não encontrada no MetaApi',404);if(r.status===429)throw new Erro('limite de consultas do MetaApi, volta em instantes',429);
  if(r.status===504||/not connected|NotSynchronized|TimeoutError/i.test(t))throw new Erro('o MetaApi não está conectado à corretora',502);
  throw new Erro('MetaApi: '+String(j?.message||r.status).slice(0,140),502)}
function corretora(token:string,c:{id:string,regiao:string}){
  const R=/^[a-z0-9-]{2,30}$/.test(c.regiao)?c.regiao:'new-york',b=(TESTE||`https://mt-client-api-v1.${R}.agiliumtrade.ai`)+'/users/current/accounts/'+encodeURIComponent(c.id),m=(TESTE||`https://mt-market-data-client-api-v1.${R}.agiliumtrade.ai`)+'/users/current/accounts/'+encodeURIComponent(c.id),S=encodeURIComponent,iso=(t:number)=>new Date(t).toISOString();
  return{conta:()=>ma(token,b+'/account-information'),posicoes:()=>ma(token,b+'/positions'),simbolos:()=>ma(token,b+'/symbols'),spec:(s:string)=>ma(token,`${b}/symbols/${S(s)}/specification`),
    preco:(s:string)=>ma(token,`${b}/symbols/${S(s)}/current-price?keepSubscription=true`),negocios:(a:number,z:number)=>ma(token,`${b}/history-deals/time/${iso(a)}/${iso(z)}`),
    velas:(s:string,tf:string,ate:number|null,n:number)=>ma(token,`${m}/historical-market-data/symbols/${S(s)}/timeframes/${tf}/candles?limit=${n}${ate?'&startTime='+iso(ate):''}`,undefined,45000).then((x:any)=>x||[]),
    trade:async(o:unknown)=>{const r=await ma(token,b+'/trade',o,40000);if(!BONS.includes(r?.stringCode))throw new Erro('corretora: '+String(r?.message||r?.stringCode||'recusou').slice(0,120),502,r?.numericCode);return r}}}
const segredo=async(n:string)=>(await sql`select decrypted_secret s from vault.decrypted_secrets where name=${n}`)[0]?.s as string|undefined;
async function guarda(n:string,v:string){const x=(await sql`select id from vault.secrets where name=${n}`)[0];if(x)await sql`select vault.update_secret(${x.id}::uuid,${v})`;else await sql`select vault.create_secret(${v},${n})`}

// ---------- uma rodada do robô; só uma por vez
async function ciclo(forca=false):Promise<Record<string,unknown>>{
  const dono=(await sql`update public.desk_nuvem set trava_ate=now()+interval '170 seconds' where id=1 and conta is not null and (trava_ate is null or trava_ate<now()) returning conta,mem`)[0];
  if(!dono)return{ocupado:true};let mem=dono.mem||{};
  try{
    const r=(await sql`select cfg,inst,extract(epoch from now()-inst_visto)::float8 idade,estado from public.desk_robo where id=1`)[0];if(!r)return{semRobo:true};
    const cmds=await sql`select id::int id,cmd,arg from public.desk_cmd where feito is null and criado>now()-interval '2 minutes' order by id`;
    const outro=r.inst&&r.inst!=='nuvem'&&r.idade<40;
    // desligado e sem nada aberto: confere a conta só a cada 5 minutos
    if(!forca&&!outro&&!r.cfg.ligado&&!cmds.length&&!mem.n&&!mem.erro&&Date.now()-(mem.rod||0)<285e3){await sql`update public.desk_robo set visto=now(),inst='nuvem',inst_visto=now() where id=1`;return{descanso:true}}
    const token=await segredo('desk_metaapi');if(!token)throw new Erro('sem token do MetaApi');
    const salva=async(m:unknown)=>{await sql`update public.desk_nuvem set mem=${sql.json(m as any)} where id=1`};
    const D:any={api:corretora(token,dono.conta),cfg:r.cfg,mem,agora:()=>Date.now(),espera:!!outro,cmds:[...(cmds as any)],salva,velas:{
      ler:async(k:string,t:number)=>{const x=(await sql`select bars from public.desk_velas where k=${k} and tempo=${t}`)[0];return x?.bars.map((a:number[])=>({t:a[0],o:a[1],h:a[2],l:a[3],c:a[4]}))},
      gravar:async(k:string,t:number,b:any[])=>{const v=b.map(x=>[x.t,x.o,x.h,x.l,x.c]);await sql`insert into public.desk_velas(k,tempo,bars) values(${k},${t},${sql.json(v)}) on conflict(k,tempo) do update set bars=excluded.bars`}}};
    try{const x=await rodada(D);mem.rod=Date.now();mem.erro='';
      if(!outro){await sql`update public.desk_robo set estado=${sql.json(x.estado as any)},visto=now(),inst='nuvem',inst_visto=now() where id=1`;
        if(x.ops?.length)for(const o of x.ops)await sql`insert into public.desk_ops(id,d,fechada) values(${o.id},${sql.json(o as any)},${o.fe}) on conflict(id) do update set d=excluded.d,fechada=excluded.fechada`;
        for(const f of x.feitos)await sql`update public.desk_cmd set feito=now(),ok=${f.ok},msg=${String(f.msg||'').slice(0,200)} where id=${f.id}`}
      await sql`update public.desk_nuvem set erro=null where id=1`;return{ok:true,abertas:mem.n||0,outro}}
    catch(e){mem.erro=(e as Error).message;await sql`update public.desk_nuvem set erro=${mem.erro.slice(0,200)} where id=1`;return{erro:mem.erro,abertas:mem.n||0}}
  }finally{await sql`update public.desk_nuvem set mem=${sql.json(mem)},trava_ate=null where id=1 and conta=${sql.json(dono.conta)}`}}

// ---------- login
async function deriva(senha:string,sal:string,voltas:number){const k=await crypto.subtle.importKey('raw',enc.encode(senha),'PBKDF2',false,['deriveBits']);return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:enc.encode(sal),iterations:voltas},k,256))}
async function entrar(senha:unknown){
  const a=(await sql`select *,(desde>now()-interval '15 minutes') recente from public.desk_acesso where id=1`)[0];if(!a)throw new Erro('Crie a senha do site no app dentro do Claude',409);
  if(a.recente&&a.falhas>=10)throw new Erro('Muitas tentativas erradas. Espere 15 minutos.',429);
  // conta a tentativa antes de conferir, para tentativas simultâneas não passarem do limite
  const n=(await sql`update public.desk_acesso set falhas=case when desde>now()-interval '15 minutes' then falhas+1 else 1 end,desde=case when desde>now()-interval '15 minutes' then desde else now() end where id=1 returning falhas`)[0].falhas;
  if(n>10)throw new Erro('Muitas tentativas erradas. Espere 15 minutos.',429);
  if(typeof senha!=='string'||senha.length>200||!igual(await deriva(senha,a.sal,a.voltas),a.hash))throw new Erro('Senha errada',401);
  const t=sorteia();await sql`insert into public.desk_sessao(hash) values(${await sha(t)})`;await sql`update public.desk_acesso set falhas=0,desde=null where id=1`;return{sessao:t}}
async function sessao(req:Request){const t=/^Bearer ([0-9a-f]{64})$/.exec(req.headers.get('authorization')||'')?.[1];if(!t)throw new Erro('Entre com a senha',401);
  const h=await sha(t),x=await sql`update public.desk_sessao set visto=now() where hash=${h} and visto>now()-interval '30 days' returning hash`;if(!x.length)throw new Erro('Entre de novo com a senha',401);return h}
async function garante(){await sql`insert into public.desk_robo(id,token_hash,cfg) values(1,${await sha(sorteia())},${sql.json(PADRAO)}) on conflict(id) do nothing`}
async function ler(){return(await sql`select json_build_object('robo',(select json_build_object('cfg',cfg,'estado',estado,'idade',extract(epoch from now()-visto),'inst',case when inst='nuvem' then 'nuvem' end) from public.desk_robo where id=1),
  'ops',(select coalesce(json_agg(d),'[]') from (select d from public.desk_ops order by fechada desc limit 20) z),
  'cmds',(select coalesce(json_agg(json_build_object('ok',ok,'msg',msg,'feito',feito is not null,'idade',extract(epoch from now()-criado))),'[]') from (select * from public.desk_cmd order by id desc limit 5) y),
  'nuvem',(select json_build_object('conta',conta,'erro',erro) from public.desk_nuvem where id=1)) r`)[0].r}
// pedidos ao cadastro do MetaApi: devolve o status para tratar a espera (202) e as recusas explicadas
async function cad(token:string,metodo:string,cam:string,corpo?:unknown,tid?:string){let r:Response;
  try{r=await fetch((TESTE||PROV)+'/users/current/accounts'+cam,{method:metodo,headers:{'auth-token':token,accept:'application/json',...(tid?{'transaction-id':tid}:{}),...(corpo?{'content-type':'application/json'}:{})},body:corpo?JSON.stringify(corpo):undefined,signal:AbortSignal.timeout(60000)})}
  catch{throw new Erro('MetaApi sem resposta, tente de novo em instantes',502)}
  const t=await r.text();let j:any=null;try{j=t?JSON.parse(t):null}catch{/* vazio */}
  if(r.status===401)throw new Erro('token do MetaApi recusado');if(r.status===403){
    // mostra o motivo que o MetaApi mandou, sem nada que pareça token
    const m=String(j?.message||'sem explicação').replace(/[\w.-]{60,}/g,'…').slice(0,400),oque=cam.endsWith('/deploy')?'ligar a conta':metodo==='POST'?'criar a conta':metodo==='PUT'?'gerar a página de login':'ver as contas';
    console.error('MetaApi 403 ao '+oque+': '+m);throw new Erro('O MetaApi não deixou '+oque+'. Motivo deles: '+m)}
  if(r.status===429)throw new Erro('limite de consultas do MetaApi, volta em instantes',429);return{st:r.status,j}}
const pausa=(j:any)=>Math.min(90,Math.max(10,+(/in (\d+) seconds/.exec(j?.message||'')?.[1]||30)));
// página do próprio MetaApi onde o usuário digita login e senha da corretora; aqui eles nunca passam
async function pagina(token:string,id:string){const{st,j}=await cad(token,'PUT','/'+encodeURIComponent(id)+'/configuration-link?ttlInDays=1');const l=String(j?.configurationLink||'');
  if(st>=300||!l.startsWith('https://app.metaapi.cloud/'))throw new Erro('O MetaApi não gerou a página de login: '+String(j?.message||st).slice(0,120),502);return{link:l,id}}
const rascunho=(c:any)=>c.state==='DRAFT'||!c.login;
async function cria(token:unknown,servidor:unknown,tid:unknown){
  if(typeof token!=='string'||token.length<20||token.length>8000||/\s/.test(token))throw new Erro('Token do MetaApi inválido');
  if(typeof servidor!=='string'||!/^[\w .&()-]{3,64}$/.test(servidor.trim()))throw new Erro('Digite o servidor igual aparece no MetaTrader');
  if(typeof tid!=='string'||!/^[0-9a-f]{32}$/.test(tid))throw new Erro('Pedido inválido');const s=servidor.trim();
  // não cria outra se já existe uma esperando login neste servidor
  const l=await cad(token,'GET',''),v=Array.isArray(l.j)?l.j:l.j?.items||[],ja=v.find((x:any)=>+x.version!==4&&rascunho(x)&&x.server===s);if(ja)return pagina(token,ja._id);
  const cor=(await sql`select estado->>'corretora' c from public.desk_robo where id=1`)[0]?.c;
  const{st,j}=await cad(token,'POST','',{name:'Desk Bot',server:s,platform:'mt5',magic:26130000,...(cor?{keywords:[cor]}:{})},tid);
  if(st===202)return{espere:pausa(j)};if(st===201||st===200)return pagina(token,j.id);
  const d=j?.details,cod=typeof d==='string'?d:d?.code;
  if(cod==='E_SRV_NOT_FOUND')return{servidores:[...new Set(Object.values(d?.serversByBrokers||{}).flat().map(String))].slice(0,12)};
  throw new Erro('MetaApi: '+String(j?.message||st).slice(0,160),502)}
// escolhe a conta do MetaApi: a única, a indicada, ou devolve a lista para o usuário escolher
async function conecta(token:unknown,id:unknown){
  if(typeof token!=='string'||token.length<20||token.length>8000||/\s/.test(token))throw new Erro('Token do MetaApi inválido');
  if(id!==undefined&&id!==''&&!(typeof id==='string'&&/^[\w-]{8,64}$/.test(id)))throw new Erro('ID da conta inválido');
  const P=TESTE||PROV;let c:any;
  if(id)c=await ma(token,`${P}/users/current/accounts/${id}`);else{let l=await ma(token,P+'/users/current/accounts');l=Array.isArray(l)?l:l?.items||[];l=l.filter((x:any)=>+x.version!==4);
    if(!l.length)return{criar:true};
    if(l.length>1)return{escolha:l.slice(0,20).map((x:any)=>({id:x._id,nome:String(x.name||'').slice(0,60),servidor:String(x.server||'').slice(0,60),final:String(x.login||'').slice(-4)}))};c=l[0]}
  if(+c.version===4)throw new Erro('Essa conta é MT4. O robô usa MT5.');
  const cid=String(c._id||id);if(rascunho(c))return pagina(token,cid);
  if(['UNDEPLOYED','DEPLOY_FAILED','CREATED'].includes(c.state)){const{st,j}=await cad(token,'POST','/'+encodeURIComponent(cid)+'/deploy');if(st>=300)throw new Erro('O MetaApi não ligou a conta: '+String(j?.message||st).slice(0,140),502);return{espere:20,id:cid}}
  if(c.state&&c.state!=='DEPLOYED')return{espere:15,id:cid};
  const conta={id:c._id||id,regiao:c.region||'new-york',nome:String(c.name||'').slice(0,60),servidor:String(c.server||'').slice(0,60),final:String(c.login||'').slice(-4)};
  await garante();await guarda('desk_metaapi',token);
  await sql.begin(async(q:any)=>{await q`update public.desk_nuvem set conta=${q.json(conta)},mem='{}',erro=null,trava_ate=null where id=1`;await q`delete from public.desk_velas`;
    // conta nova começa sempre desligada e só em demo
    await q`update public.desk_robo set cfg=cfg||'{"ligado":0,"real":0}'::jsonb,estado=case when inst='nuvem' then null else estado end where id=1`});
  const r=await ciclo(true);return{ok:true,erro:r.erro}}

async function cumpre(cmd:string,arg:string){await sql`insert into public.desk_cmd(cmd,arg) values(${cmd},${arg})`;
  if((await sql`select conta is not null c from public.desk_nuvem where id=1`)[0]?.c)for(let i=0;i<4;i++){if(!(await ciclo(true)).ocupado)break;await dorme(2500)}}
Deno.serve(async(req:Request)=>{
  if(req.method==='OPTIONS')return new Response(null,{headers:CORS});if(req.method!=='POST')return resp({erro:'Use o site do Desk Bot'},405);
  try{const txt=await req.text();if(txt.length>20000)throw new Erro('Pedido grande demais',413);let b:any;try{b=JSON.parse(txt)}catch{throw new Erro('Pedido inválido')}
    if(b?.a==='ciclo'){const s=await segredo('desk_cron');if(!s||!igual(req.headers.get('x-desk-cron')||'',s))throw new Erro('Não autorizado',401);
      // espera alguns segundos: a vela acaba de fechar na virada do minuto. Com operação aberta, confere de novo no meio do minuto
      const t=Date.now();await dorme(TESTE?0:4000);const r=await ciclo();if(r.abertas&&!TESTE){await dorme(Math.max(0,34000-(Date.now()-t)));await ciclo()}return resp(r)}
    if(b?.a==='entrar')return resp(await entrar(b.senha));
    const h=await sessao(req);
    switch(b.a){
      case'ler':return resp(await ler());
      case'sair':await sql`delete from public.desk_sessao where hash=${h}`;return resp({ok:true});
      case'gravar':{const c=limpaCfg(b.cfg);if(!Object.keys(c).length)throw new Erro('Ajuste inválido');await garante();await sql`update public.desk_robo set cfg=cfg||${sql.json(c as any)} where id=1`;return resp(await ler())}
      case'comando':{if(!['fechar','fechar_tudo'].includes(b.cmd)||!/^\d{0,20}$/.test(b.arg??''))throw new Erro('Comando inválido');await cumpre(b.cmd,b.arg||'');return resp({ok:true})}
      case'codigo':{if(!/^[0-9a-f]{64}$/.test(b.hash||''))throw new Erro('Código inválido');await garante();await sql`update public.desk_robo set token_hash=${b.hash} where id=1`;return resp({ok:true})}
      case'metaapi_criar':return resp(await cria(b.token,b.servidor,b.tid));
      case'metaapi':return resp(await conecta(b.token,b.id));
      case'desconectar':{const e=(await ler()).robo?.estado;if(e?.nuvem&&e.pos?.length&&!b.mesmo)throw new Erro('Há operação aberta. Feche antes de desconectar.',409);
        await sql`update public.desk_nuvem set conta=null,mem='{}',erro=null where id=1`;await sql`delete from vault.secrets where name='desk_metaapi'`;await sql`delete from public.desk_velas`;await sql`update public.desk_robo set cfg=cfg||'{"ligado":0}'::jsonb,estado=null,visto=null,inst=null,inst_visto=null where id=1 and inst='nuvem'`;return resp({ok:true})}
    }throw new Erro('Pedido desconhecido',404)}
  catch(e){const s=e instanceof Erro?e.status:500;if(s===500)console.error(e);return resp({erro:e instanceof Erro?e.message:'Falha no servidor'},s)}});
