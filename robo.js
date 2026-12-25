// Robô do MetaTrader 5: o app liga, ajusta e acompanha; quem opera é o robô instalado no MetaTrader.
// A conversa passa por um banco Supabase do próprio usuário. O robô só entra com um código secreto; aqui fica só o resumo (hash) dele.
function Robo({$,mcp,store,esc,fmt,px,toast,log,dm,hm}){
const W=window.DeskWeb,SB='Supabase',PADRAO={ligado:0,real:0,ouro:1,btc:0,tempo:15,risco:.5,maxops:5,maxperda:3,saida:1,veto:1,carteira:1,juntas:3,todas:1};
const TEMPOS=[[1,'1 min'],[5,'5 min'],[15,'15 min'],[30,'30 min'],[60,'1 hora'],[120,'2 horas'],[240,'4 horas'],[1440,'1 dia']],LIM={risco:[.05,5],maxops:[1,50],maxperda:[.1,20],tempo:[1,1440],juntas:[1,20]};
let P=W?{ref:W.ref,chave:W.chave}:store.get('robo',null),D=null,lidoEm=0,fase=W&&!W.dentro()?'senha':P?'lendo':'novo',msg='',codigo='',ocupado=false,prox=0,confirma='',visto=null,aberto=false,html='',pend={},fecha={},rodada=0,campo={};
const nome=k=>k==='XAU'?'Ouro':'BTC',lado=d=>d>0?'Compra':'Venda',tn=m=>(TEMPOS.find(x=>x[0]===+m)||[0,m+' min'])[1];
const din=x=>{const m=D?.robo?.estado?.moeda||'USD',s=m==='USD'?'$':m==='BRL'?'R$ ':m+' ';return(x<0?'−':'')+s+fmt(Math.abs(+x||0))},sin=x=>(x>=0?'+':'')+din(x),cor=x=>x>=0?'up':'dn';
const RUIM={needs_reauth:'Reconecte o Supabase nas configurações do Claude',server_not_connected:'Conecte o Supabase nas configurações do Claude (Conectores)',selection_required:'Escolha o Supabase na janela do Claude',approval_required:'Falta sua autorização para usar o Supabase',consent_required:'Falta sua autorização para usar o Supabase',not_in_manifest:'Supabase não liberado para esta página',blocked_by_policy:'Supabase bloqueado nesta conta'};
async function chama(tool,input){if(!mcp())throw Error('Abra o app dentro do Claude para controlar o robô');let t;
  try{const r=await Promise.race([mcp().callTool(SB,tool,input),new Promise((_,no)=>t=setTimeout(()=>no(Error('Supabase sem resposta')),25e3))]);let p=r.payload;if(typeof p==='string')try{p=JSON.parse(p)}catch{}return p}
  catch(e){const x=Error(RUIM[e.code]||e.message||'Supabase sem resposta');x.fatal=!!RUIM[e.code];throw x}finally{clearTimeout(t)}}
// O resultado vem como texto, com as linhas em JSON entre marcas
async function sql(query,ref=P.ref){const p=await chama('execute_sql',{project_id:ref,query}),s=typeof p==='string'?p:p?.result;if(Array.isArray(p))return p;if(Array.isArray(s))return s;
  const m=/<untrusted-data-[^>]*>\s*\n([\s\S]*?)\n\s*<\/untrusted-data-/.exec(s||'');if(!m)throw Error('Resposta inesperada do Supabase');return JSON.parse(m[1])}
const LER=`select json_build_object('senha',(select count(*) from public.desk_acesso),'robo',(select json_build_object('cfg',cfg,'estado',estado,'idade',extract(epoch from now()-visto)) from public.desk_robo where id=1),'ops',(select coalesce(json_agg(d),'[]') from (select d from public.desk_ops order by fechada desc limit 30) z),'cmds',(select coalesce(json_agg(c),'[]') from (select id,cmd,arg,ok,msg,feito is not null as feito,extract(epoch from now()-criado) as idade from public.desk_cmd order by id desc limit 5) c)) as r`;
async function ler(){const n=++rodada,r=W?await W.api({a:'ler'}):(await sql(LER))[0]?.r;if(n!==rodada)return;D=r;lidoEm=Date.now();fase=r?.robo?'pronto':'codigo';msg='';avisa()}
// Compara com a leitura anterior e avisa o que abriu e fechou
function avisa(){const pos=D.robo?.estado?.pos||[],a=new Map(pos.map(x=>[x.id,x])),ops=new Set(D.ops.map(x=>x.id));
  if(visto){for(const[id,x]of a)if(!visto.a.has(id)){toast('MetaTrader 5',lado(x.lado)+' '+nome(x.k),x.lado>0?'up':'dn','Entrada '+px(x.e)+', lote '+fmt(x.lote));log('SNIPER','MT5 abriu '+lado(x.lado).toLowerCase()+' de '+nome(x.k)+' em '+px(x.e))}
    for(const x of D.ops)if(!visto.o.has(x.id)){toast('MetaTrader 5',sin(x.lucro),cor(x.lucro),x.motivo);log('EXIT','MT5 fechou '+x.s+': '+sin(x.lucro)+', '+x.motivo.toLowerCase())}
    for(const[id,x]of a){const y=visto.a.get(id);if(y&&x.zero&&!y.zero)log('RISK','MT5: stop de '+nome(x.k)+' foi para a entrada')}}
  visto={a,o:ops}}
async function grava(o){for(const k in o){const v=+o[k];if(!(k in PADRAO)||!isFinite(v))return;const l=LIM[k]||[0,1];o[k]=Math.min(l[1],Math.max(l[0],v))}
  Object.assign(pend,o);desenha();try{if(W)await W.api({a:'gravar',cfg:o});else await sql(`update public.desk_robo set cfg=cfg||'${JSON.stringify(o)}'::jsonb where id=1 returning id`);await ler();if('ligado'in o){toast('Robô',o.ligado?'ligado':'desligado',o.ligado?'up':'dn',o.ligado?'Ele segue trabalhando com o app fechado':'Não abre mais nada; o que está aberto segue protegido');log('CHIEF','Robô '+(o.ligado?'ligado':'desligado'))}}
  catch(e){msg='Não gravou: '+e.message}for(const k in o)delete pend[k];desenha()}
async function comando(cmd,arg=''){if(!/^\d*$/.test(arg))return;fecha[arg||'*']=Date.now();desenha();try{if(W)await W.api({a:'comando',cmd,arg},9e4);else await sql(`insert into public.desk_cmd(cmd,arg) values('${cmd==='fechar_tudo'?'fechar_tudo':'fechar'}','${arg}') returning id`);prox=0}catch(e){delete fecha[arg||'*'];msg='O pedido não foi enviado: '+e.message}desenha()}
async function faz(f){if(ocupado)return;ocupado=true;msg='';desenha();try{await f()}catch(e){msg=e.message;if(e.senha)fase='senha';else if(fase==='lendo')fase='erro'}ocupado=false;desenha()}
const configura=()=>faz(async()=>{let l=await chama('list_projects',{});l=Array.isArray(l)?l:l?.projects||[];const p=l.find(x=>x.name==='desk-bot');
  if(!p)throw Error('Crie no Supabase um projeto chamado desk-bot e toque de novo.');
  const ref=p.ref||p.id;if(!/^[a-z0-9]{10,40}$/.test(ref))throw Error('Projeto do Supabase não reconhecido');
  if(!(await sql(`select to_regclass('public.desk_acesso') is not null as ok`,ref))[0].ok)await chama('execute_sql',{project_id:ref,query:await(await fetch('robo/ponte.sql.txt')).text()});
  let k=await chama('get_publishable_keys',{project_id:ref});k=(Array.isArray(k)?k:k?.keys||[]).filter(x=>!x.disabled);const c=k.find(x=>/^sb_publishable_/.test(x.api_key))||k[0];if(!c)throw Error('Projeto sem chave pública');
  P={ref,chave:c.api_key};store.set('robo',P);aberto=true;await ler()});
const gera=()=>faz(async()=>{const b=crypto.getRandomValues(new Uint8Array(20)),hex=u=>[...u].map(x=>x.toString(16).padStart(2,'0')).join(''),tk=hex(b),h=hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(tk))));
  if(W)await W.api({a:'codigo',hash:h});else await sql(`insert into public.desk_robo(id,token_hash,cfg) values(1,'${h}','${JSON.stringify(PADRAO)}'::jsonb) on conflict(id) do update set token_hash=excluded.token_hash returning id`);codigo=P.ref+'|'+P.chave+'|'+tk;await ler()});
// Senha do site: aqui dentro só é gravado o resumo dela (PBKDF2)
const criaSenha=()=>faz(async()=>{const v=campo.nova||'';if(v.length<10)throw Error('Use uma senha com 10 caracteres ou mais');const hx=u=>[...new Uint8Array(u)].map(x=>x.toString(16).padStart(2,'0')).join(''),E=new TextEncoder(),sal=hx(crypto.getRandomValues(new Uint8Array(16))),n=210000;
  const h=hx(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:E.encode(sal),iterations:n},await crypto.subtle.importKey('raw',E.encode(v),'PBKDF2',false,['deriveBits']),256));
  await sql(`insert into public.desk_acesso(id,sal,hash,voltas) values(1,'${sal}','${h}',${n}) on conflict(id) do update set sal=excluded.sal,hash=excluded.hash,voltas=excluded.voltas returning id`);campo.nova='';html='';await ler();toast('Senha do site','gravada','up','Use no site para controlar o robô')});
const entra=()=>faz(async()=>{await W.entra(campo.senha||'');campo.senha='';fase='lendo';await ler()});
async function copia(t,o){let ok=false;try{await navigator.clipboard.writeText(t);ok=true}catch{const a=document.createElement('textarea');a.value=t;a.style.cssText='position:fixed;opacity:0';document.body.append(a);a.select();try{ok=document.execCommand('copy')}catch{}a.remove()}toast('Desk Bot',ok?'copiado':'não copiou',ok?'up':'dn',ok?o:'Selecione o texto e copie à mão')}
const chave=(k,t,s,c)=>`<button role="switch" aria-checked="${!!c[k]}" data-lig="${k}"><span>${t}<small>${s}</small></span></button>`;
const passos=()=>`<ol class="ps">
<li>No computador, abra o MetaTrader 5 numa <b>conta demo</b>.</li>
<li>Tecle F4 para abrir o MetaEditor. Em Novo, crie um Expert Advisor chamado DeskBot, apague tudo, cole o robô e tecle F7.<span><button data-x="robo">Copiar o robô</button></span></li>
<li>No MetaTrader: Ferramentas, Opções, Expert Advisors. Marque "Permitir WebRequest" e adicione este endereço.<span><code>https://${esc(P.ref)}.supabase.co</code><button data-x="url">Copiar endereço</button></span></li>
<li>Arraste o DeskBot para qualquer gráfico e cole o código de conexão no campo Codigo.<span>${codigo?`<code>${esc(codigo)}</code><button data-x="cod">Copiar código</button>`:`<button data-x="gera">${D?.robo?'Gerar código novo':'Gerar código'}</button>`}</span>${codigo?'<small>É uma senha: não mostre a ninguém.</small>':D?.robo?'<small>Um código novo desliga o anterior.</small>':''}</li>
<li>Ligue o botão Algo Trading no MetaTrader. Em segundos, ele aparece aqui.</li>
<li>Para operar com o computador desligado: na janela Navegador, clique com o botão direito na conta, escolha o servidor virtual (VPS) e migre. É um serviço pago da MetaQuotes.</li></ol>`;
const acesso=()=>W?'<button class="lnk" data-x="sai">Sair deste aparelho</button>':`<details data-d="se"><summary>Senha do site</summary><p>${+D?.senha?'A senha já existe. Criar outra derruba quem estiver conectado.':'Crie a senha que libera o controle do robô no site.'}</p><div class="cp"><label>${+D?.senha?'Senha nova':'Senha'}, 10 caracteres ou mais<input data-m="nova" type="password" autocomplete="new-password"></label></div><button class="sec" data-x="senha" ${ocupado?'disabled':''}>Gravar senha</button></details>`;
function desenha(){const el=$('robo');if(!el)return;let h='<div class="hd"><h2>Robô no MetaTrader 5</h2></div>';
  if(fase==='senha')h+=`<p>O gráfico e os sinais são livres. Para ver e controlar o robô, entre com a senha.</p><div class="cp"><label>Senha do site<input data-m="senha" type="password" autocomplete="current-password"></label></div><button class="pri" data-x="entra" ${ocupado?'disabled':''}>${ocupado?'Entrando…':'Entrar'}</button><p class="mut">A senha é criada no Desk Bot dentro do Claude, em Senha do site.</p>`;
  else if(fase==='novo'||fase==='erro')h+=`<p>O robô opera no MetaTrader com a mesma regra do app. Aqui você liga, desliga, ajusta e acompanha.</p><button class="pri" data-x="conf" ${ocupado?'disabled':''}>${ocupado?'Conectando…':fase==='erro'?'Tentar de novo':'Conectar ao MetaTrader 5'}</button>`;
  else if(fase==='lendo')h+='<p class="mut">Lendo a situação do robô…</p>';
  else if(fase==='codigo')h+=`<h3>Instalar no MetaTrader do computador</h3>${passos()}`+acesso();
  else{const c={...PADRAO,...D.robo.cfg,...pend},e=D.robo.estado,id=D.robo.idade===null?null:+D.robo.idade+(Date.now()-lidoEm)/1e3,on=id!==null&&id<45,pos=e?.pos||[];
    const quanto=id===null?'':id<90?fmt(Math.round(id/5)*5,0)+' s':id<5400?fmt(id/60,0)+' min':id<129600?fmt(id/3600,0)+' h':fmt(id/86400,0)+' dias';
    h+=`<button id="roL" role="switch" aria-checked="${!!c.ligado}" data-lig="ligado"><span>${c.ligado?'Ligado':'Desligado'}<small>${c.ligado?on?e.trava?esc(e.trava):pos.length?'Cuidando da operação aberta':'Procurando entradas, mesmo com o app fechado':'Vai trabalhar assim que o MetaTrader responder':'Toque para ligar'}</small></span></button>
<p class="rs ${on?'up':'dn'}"><b>${on?'MetaTrader conectado':id===null?'Robô ainda não conectou':'MetaTrader sem contato há '+quanto}</b> ${e?`<span>conta ${e.real?'REAL':'demo'} final ${esc(e.conta)}, ${esc(e.corretora)}${e.vps?', no servidor virtual':''}</span>`:''}</p>`;
    if(!on&&id!==null)h+=`<p class="mut">Os números abaixo são da última conversa. Abra o MetaTrader ou confira o servidor virtual. Stop e saída 2 continuam valendo na corretora.</p>`;
    if(e&&['1.0','1.1','1.2'].includes(e.versao))h+=`<div class="po"><p><b>Tem robô novo: não pula nenhuma entrada da Carteira.</b></p><p class="mut">No computador, copie, tecle F4 no MetaTrader, abra o seu robô, apague tudo, cole e tecle F7. O código de conexão continua o mesmo.</p><button data-x="robo">Copiar o robô novo</button></div>`;
    if(e?.erro)h+=`<p class="amb">${esc(e.erro)}</p>`;
    if(e)h+=`<dl class="num rn">${[['Saldo',din(e.saldo)],['Patrimônio',din(e.patrimonio)],['Hoje',sin(e.dia),cor(e.dia)],['Entradas hoje',c.carteira&&c.todas?e.ops:e.ops+' de '+c.maxops]].map(([k,v,q])=>`<div><dt>${k}</dt><dd class="${q||''}">${v}</dd></div>`).join('')}</dl>`;
    for(const p of pos){const f=fecha[p.id]||fecha['*'];h+=`<div class="po ${p.lado>0?'buy':'sell'}"><div><b>${lado(p.lado)} ${nome(p.k)}</b> <span class="mut">${fmt(p.lote)} lote, ${tn(p.tempo)}, desde ${dm(p.t*1e3)} ${hm(p.t*1e3)}</span><b class="r num ${cor(p.lucro)}">${sin(p.lucro)}</b></div>
<p class="num">Entrada ${px(p.e)} · Stop ${px(p.sl)}${p.zero?' (sem perda)':''} · Saída 1 ${px(p.tp1)}${p.zero?' ✓':''} · Saída 2 ${px(p.tp)}</p>
<p class="mut">${c.saida?`Alvo perdendo força: ${+p.fraqueza||0} de 3 sinais. Com 3 e no lucro, fecha antes.`:'Fechar antes do alvo está desligado.'}</p>
<button data-fecha="${esc(p.id)}" ${f&&Date.now()-f<3e4?'disabled':''}>${f&&Date.now()-f<3e4?'Fechando…':confirma===p.id?'Confirmar: fechar agora':'Fechar operação'}</button></div>`}
    if(pos.length>1)h+=`<button class="sec" data-fecha="*">${confirma==='*'?'Confirmar: fechar todas':'Fechar todas'}</button>`;
    const ruim=D.cmds.find(x=>x.ok===false&&x.idade<120)||D.cmds.find(x=>!x.feito&&x.idade>120&&x.idade<600);if(ruim)h+=`<p class="dn">Pedido de fechar não foi feito: ${esc(ruim.msg||'o MetaTrader não respondeu em 2 minutos')}</p>`;
    if(e&&!pos.length)h+='<ul class="ra">'+e.at.filter(x=>x.k==='XAU'?c.ouro:c.btc).map(x=>`<li><b>${nome(x.k)}</b> ${x.s?esc(x.s)+', ':''}${x.cond} de 7 condições${x.motivo?'<small>'+esc(x.motivo)+'</small>':''}${x.rm>0?`<small class="${x.rm>c.risco*1.5?'amb':''}">Um stop com o lote mínimo tira ${fmt(x.rm,1)}% da conta</small>`:''}</li>`).join('')+'</ul>';
    h+=`<details data-d="aj"><summary>Ajustes do robô</summary><div class="lg2">${chave('ouro','Operar ouro','XAU/USD',c)}${chave('btc','Operar BTC','No último ano, a regra perdeu em BTC de 5 e 15 min',c)}${chave('saida','Fechar antes do alvo','No lucro, quando 3 sinais mostram que o alvo ficou improvável',c)}${chave('carteira','Entrar igual à Carteira da regra','Em todo sinal novo, mesmo com outra entrada aberta ou com a regra perdendo',c)}${c.carteira?chave('todas','Não pular nenhuma entrada','Sem limite por dia, de perda ou de entradas juntas. Com saldo pequeno, usa o lote mínimo, mesmo arriscando mais do que o definido',c):chave('veto','Parar se a regra estiver perdendo','Usa o histórico recente da sua corretora',c)}${chave('real','Permitir conta real',confirma==='real'?'Toque de novo para confirmar: vale dinheiro de verdade':'Desligado, só opera em conta demo',c)}</div>
<div class="cp"><label>Tempo<select data-c="tempo">${TEMPOS.map(([v,n])=>`<option value="${v}" ${+c.tempo===v?'selected':''}>${n}</option>`).join('')}</select></label><label>Risco por operação (%)<input data-c="risco" inputmode="decimal" value="${fmt(c.risco,2)}"></label>${c.carteira&&c.todas?'':`<label>Máximo de entradas por dia<input data-c="maxops" inputmode="numeric" value="${c.maxops}"></label><label>Parar o dia com perda de (%)<input data-c="maxperda" inputmode="decimal" value="${fmt(c.maxperda,1)}"></label>`}${c.carteira&&!c.todas?`<label>Entradas abertas juntas, por ativo<input data-c="juntas" inputmode="numeric" value="${c.juntas}"></label>`:''}</div></details>`;
    h+=`<details data-d="op"><summary>Operações encerradas (${D.ops.length})</summary>${D.ops.length?'<div class="scroll"><table><tr><th>Fechou</th><th>Operação</th><th>Resultado</th><th>Motivo</th></tr>'+D.ops.map(x=>`<tr><td>${dm(x.fe*1e3)} ${hm(x.fe*1e3)}</td><td>${lado(x.lado)} ${esc(x.s)}</td><td class="${cor(x.lucro)}">${sin(x.lucro)}</td><td>${esc(x.motivo)}</td></tr>`).join('')+'</table></div>':'<p class="mut">Nenhuma ainda.</p>'}</details>`;
    h+=`<details data-d="in"><summary>Robô no computador</summary>${passos()}</details>`+acesso()}
  if(msg)h+=`<p class="dn" role="alert">${esc(msg)}</p>`;
  if(h===html||el.contains(document.activeElement)&&/^(INPUT|SELECT)$/.test(document.activeElement.tagName))return;
  const ab=[...el.querySelectorAll('details[open]')].map(x=>x.dataset.d),at=document.activeElement,fk=el.contains(at)&&['x','lig','fecha'].map(k=>at.dataset[k]!==undefined&&`[data-${k}="${at.dataset[k]}"]`).find(Boolean);
  if(aberto&&D?.robo&&D.robo.idade===null){ab.push('in');aberto=false}
  el.innerHTML=html=h;for(const d of el.querySelectorAll('details'))d.open=ab.includes(d.dataset.d);for(const i of el.querySelectorAll('[data-m]'))i.value=campo[i.dataset.m]||'';if(fk)el.querySelector(fk)?.focus()}
$('robo').onclick=e=>{const b=e.target.closest('button');if(!b)return;const{x,lig,fecha:f}=b.dataset;
  if(x==='entra')return entra();if(x==='senha')return criaSenha();
  if(x==='sai')return faz(async()=>{await W.sai();D=null;visto=null;fase='senha'});
  if(lig){const c={...PADRAO,...D.robo.cfg,...pend};if(lig==='real'&&!c.real&&confirma!=='real'){confirma='real';return desenha()}confirma='';return grava({[lig]:c[lig]?0:1})}
  if(f){if(confirma!==f){confirma=f;setTimeout(()=>{if(confirma===f){confirma='';desenha()}},5e3);return desenha()}confirma='';return comando(f==='*'?'fechar_tudo':'fechar',f==='*'?'':f)}
  if(x==='conf')P&&fase==='erro'?faz(ler):configura();if(x==='gera')gera();if(x==='cod')copia(codigo,'Cole no campo Codigo do robô');if(x==='url')copia('https://'+P.ref+'.supabase.co','Adicione na lista do MetaTrader');
  if(x==='robo')fetch('robo/DeskBot.mq5.txt').then(r=>r.ok?r.text():Promise.reject()).then(t=>copia(t,'Cole no MetaEditor e tecle F7')).catch(()=>{msg='Não consegui abrir o arquivo do robô';desenha()})};
$('robo').addEventListener('input',e=>{const m=e.target.dataset.m;if(m)campo[m]=e.target.value});
$('robo').addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.dataset.m==='senha'){e.preventDefault();e.target.blur();entra()}});
$('robo').addEventListener('change',e=>{const k=e.target.dataset.c;if(!k)return;const v=parseFloat(String(e.target.value).replace(',','.'));e.target.blur();html='';if(isFinite(v))grava({[k]:k==='maxops'||k==='tempo'||k==='juntas'?Math.round(v):v});else desenha()});
let lendo=false;
async function tique(){if(!mcp()||document.hidden||!P||ocupado||lendo||fase==='erro'||fase==='novo'||fase==='senha'||Date.now()<prox){if(fase==='pronto')desenha();return}
  lendo=true;prox=Date.now()+(Object.keys(fecha).length?2500:W?15e3:5e3);try{await ler();for(const k in fecha)if(Date.now()-fecha[k]>3e4||(k!=='*'&&!D.robo?.estado?.pos?.some(x=>x.id===k)))delete fecha[k]}
  catch(e){msg=e.message;if(e.senha)fase='senha';else if(e.fatal||!D)fase='erro';prox=Date.now()+2e4}lendo=false;desenha()}
desenha();setInterval(tique,1000);
// linhas da operação do MetaTrader no gráfico
return{linhas:a=>(D?.robo?.estado?.pos||[]).filter(p=>p.k===a.k&&D.robo.idade<120).flatMap(p=>[['MT5 '+lado(p.lado).toUpperCase(),p.e,'#eef1f4'],['MT5 STOP',p.sl,'#f23645'],...(p.zero?[]:[['MT5 SAÍDA 1',p.tp1,'#089981']]),['MT5 SAÍDA 2',p.tp,'#089981']]).filter(x=>x[1]>0)}}
