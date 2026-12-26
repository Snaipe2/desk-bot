// Desk Bot na internet: login do site e controle do robô instalado no MetaTrader 5.
import postgres from 'npm:postgres@3.4.5';
// ajustes do robô e os limites de cada um
const PADRAO:Record<string,number>={ligado:0,real:0,ouro:1,btc:0,tempo:15,risco:.5,maxops:5,maxperda:3,todas:1,autolote:0,loteouro:.01,lotebtc:.01,tempos:255,momrap:0,aberto:1,contra:1,tend:0,conf:1},LIM:Record<string,number[]>={risco:[.05,5],maxops:[1,50],maxperda:[.1,20],tempo:[1,1440],tempos:[1,255],loteouro:[.01,1],lotebtc:[.01,1]};
function limpaCfg(o:any){const r:Record<string,number>={};for(const k in o||{}){const v=+o[k];if(!(k in PADRAO)||!isFinite(v))continue;const l=LIM[k]||[0,1];r[k]=Math.min(l[1],Math.max(l[0],v))}
  if('tempo'in r&&!TF[r.tempo])delete r.tempo;if('maxops'in r)r.maxops=Math.round(r.maxops);for(const k of['ligado','real','ouro','btc','saida','veto'])if(k in r)r[k]=r[k]>=.5?1:0;return r}
const env=(k:string)=>Deno.env.get(k);
const sql=postgres(env('SUPABASE_DB_URL')!,{prepare:false,max:3,idle_timeout:20});
const enc=new TextEncoder(),hex=(b:ArrayBuffer|Uint8Array)=>[...new Uint8Array(b as ArrayBuffer)].map(x=>x.toString(16).padStart(2,'0')).join('');
const sha=async(s:string)=>hex(await crypto.subtle.digest('SHA-256',enc.encode(s))),sorteia=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const igual=(a:string,b:string)=>{if(a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0};
const CORS={'access-control-allow-origin':'*','access-control-allow-headers':'authorization,content-type','access-control-allow-methods':'POST,OPTIONS','access-control-max-age':'86400'};
const resp=(o:unknown,status=200)=>new Response(JSON.stringify(o),{status,headers:{...CORS,'content-type':'application/json','cache-control':'no-store'}});
class Erro extends Error{status:number;cod?:number;constructor(m:string,status=400,cod?:number){super(m);this.status=status;this.cod=cod}}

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
// velas do MetaTrader do tempo pedido, a partir das que o app já tem
async function velas(v:any){const m=+v?.m;if(![1,5,15,30,60,120,240,1440].includes(m))return null;const o:Record<string,number[][]>={};
  await Promise.all(['XAU','BTC'].map(async k=>{const de=Math.max(0,Math.floor(+v[k]||0));o[k]=(await sql`select coalesce(json_agg(json_build_array(t,o,h,l,c,v) order by t),'[]') r from (select * from public.desk_mt where k=${k} and m=${m} and t>=${de} order by t desc limit 3000) z`)[0].r}));const f=(await sql`select k,max(t)%86400 r from public.desk_mt where m=1440 group by k`);return{m,...o,f:Object.fromEntries(f.map(x=>[x.k,+x.r]))}}
async function ler(v?:any){const r=await lerRobo();if(v)r.velas=await velas(v);return r}
async function lerRobo(){return(await sql`select json_build_object('robo',(select json_build_object('cfg',cfg,'estado',estado,'idade',extract(epoch from now()-visto)) from public.desk_robo where id=1),
  'ops',(select coalesce(json_agg(d),'[]') from (select d from public.desk_ops order by fechada desc limit 20) z),
  'cmds',(select coalesce(json_agg(json_build_object('ok',ok,'msg',msg,'feito',feito is not null,'idade',extract(epoch from now()-criado))),'[]') from (select * from public.desk_cmd order by id desc limit 5) y)) r`)[0].r}
Deno.serve(async(req:Request)=>{
  if(req.method==='OPTIONS')return new Response(null,{headers:CORS});if(req.method!=='POST')return resp({erro:'Use o site do Desk Bot'},405);
  try{const txt=await req.text();if(txt.length>20000)throw new Erro('Pedido grande demais',413);let b:any;try{b=JSON.parse(txt)}catch{throw new Erro('Pedido inválido')}
    if(b?.a==='entrar')return resp(await entrar(b.senha));
    const h=await sessao(req);
    switch(b.a){
      case'ler':return resp(await ler(b.v));
      case'sair':await sql`delete from public.desk_sessao where hash=${h}`;return resp({ok:true});
      case'gravar':{const c=limpaCfg(b.cfg);if(!Object.keys(c).length)throw new Erro('Ajuste inválido');await garante();await sql`update public.desk_robo set cfg=cfg||${sql.json(c as any)} where id=1`;return resp(await ler())}
      case'comando':{if(!['fechar','fechar_tudo'].includes(b.cmd)||!/^\d{0,20}$/.test(b.arg??''))throw new Erro('Comando inválido');await sql`insert into public.desk_cmd(cmd,arg) values(${b.cmd},${b.arg||''})`;return resp({ok:true})}
      case'codigo':{if(!/^[0-9a-f]{64}$/.test(b.hash||''))throw new Erro('Código inválido');await garante();await sql`update public.desk_robo set token_hash=${b.hash} where id=1`;return resp({ok:true})}
    }throw new Erro('Pedido desconhecido',404)}
  catch(e){const s=e instanceof Erro?e.status:500;if(s===500)console.error(e);return resp({erro:e instanceof Erro?e.message:'Falha no servidor'},s)}});
