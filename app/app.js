/* ===================================================================
   Zélia Ponto — PWA. Fuso America/Bahia explícito. Backend: n8n (zelia-*).
   empresa_id vem sempre da sessão (Redis) — o app só manda o token.
   =================================================================== */
const WEBHOOK_BASE = "https://giantfalcon-n8n.cloudfy.live/webhook";
const EP = {
  login:       WEBHOOK_BASE + "/zelia-login",
  trocarSenha: WEBHOOK_BASE + "/zelia-trocar-senha",
  registrar:   WEBHOOK_BASE + "/zelia-registrar",
  status:      WEBHOOK_BASE + "/zelia-status",
  faceTemplate:WEBHOOK_BASE + "/zelia-face-template",
  historico:   WEBHOOK_BASE + "/zelia-historico",
};
const BAHIA_OFFSET = "-03:00", FOTO_MAX_LADO = 1280, FOTO_QUALIDADE = 0.7, SYNC_INTERVAL_MS = 60000;
const LABELS = { entrada:"Entrada", saida:"Saída", pausa:"Almoço", retorno:"Retorno" };
const CONF   = { entrada:"Entrada registrada", saida:"Saída registrada", pausa:"Almoço registrado", retorno:"Retorno registrado" };
const SEQ    = { "":"entrada", entrada:"pausa", pausa:"retorno", retorno:"saida", saida:"entrada" };

const LS_TOKEN="zelia_token", LS_NOME="zelia_nome", LS_EMPRESA="zelia_empresa", LS_CPF="zelia_cpf", LS_DEVICE="zelia_device";
function togglePw(btn){
  const inp=btn.parentNode.querySelector("input");
  const show=inp.type==="password";
  inp.type=show?"text":"password";
  btn.querySelector(".eye-on").style.display=show?"none":"";
  btn.querySelector(".eye-off").style.display=show?"":"none";
  btn.setAttribute("aria-label",show?"Ocultar senha":"Mostrar senha");
}
let stream=null, tipoPendente=null, enviando=false, mesAtual=null;
let PERMITE_SEM_LOC=(()=>{try{return localStorage.getItem("zelia_semloc")==="1";}catch(e){return false;}})(); // regra do DONO (offline usa a última conhecida)
let BIO_ATIVA=false, ROSTO_OK=false, FACE_TEMPLATE=null, HUMAN_INST=null, recog=false, FACE_THRESH=0.50;

/* ---- home (trilha + botão adaptativo + GPS) ---- */
const ORDER = ["entrada","pausa","retorno","saida"];
const BTN_LABEL = { entrada:"Bater entrada", pausa:"Sair pro almoço", retorno:"Voltar do almoço", saida:"Bater saída" };
/* ícones de linha (SVG inline, stroke currentColor) — redesign Figma, nada de emoji */
const SVG = {
  camera:'<svg viewBox="0 0 24 24"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h3.5l1.7-2.6a1 1 0 0 1 .84-.46h5.92a1 1 0 0 1 .84.46L17.5 6H21a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>',
  pin:'<svg viewBox="0 0 24 24"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/></svg>',
  check:'<svg viewBox="0 0 24 24"><path d="M20 6L9 17l-5-5"/></svg>',
  clock:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7.5V12l3 1.8"/></svg>',
  login:'<svg viewBox="0 0 24 24"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><path d="M10 17l5-5-5-5"/><path d="M15 12H3"/></svg>',
  utensils:'<svg viewBox="0 0 24 24"><path d="M5 3v6a2 2 0 0 0 4 0V3"/><path d="M7 9v12"/><path d="M17 3c-1.6 0-3 2-3 5s1.4 4 3 4"/><path d="M17 3v18"/></svg>',
  back:'<svg viewBox="0 0 24 24"><path d="M9 10L4 15l5 5"/><path d="M20 4v6a5 5 0 0 1-5 5H4"/></svg>',
  logout:'<svg viewBox="0 0 24 24"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/></svg>',
  doc:'<svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8M8 17h5"/></svg>',
  menu:'<svg viewBox="0 0 24 24"><path d="M3 6h18M3 12h18M3 18h18"/></svg>',
  alert:'<svg viewBox="0 0 24 24"><path d="M10.3 3.7L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.7a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/></svg>',
  scale:'<svg viewBox="0 0 24 24"><path d="M12 3v18M6 21h12M5 7h14l-2.5-3h-9z"/><path d="M5 7l-3 6a3 3 0 0 0 6 0zM19 7l-3 6a3 3 0 0 0 6 0z"/></svg>',
  filter:'<svg viewBox="0 0 24 24"><path d="M4 6h16M7 12h10M10 18h4"/></svg>',
  calendar:'<svg viewBox="0 0 24 24"><rect x="3" y="4.5" width="18" height="16.5" rx="2"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/></svg>',
  bell:'<svg viewBox="0 0 24 24"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg>',
  list:'<svg viewBox="0 0 24 24"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>',
  cloud:'<svg viewBox="0 0 24 24"><path d="M17.5 19a4.5 4.5 0 0 0 .5-9 6 6 0 0 0-11.6-1.5A4.5 4.5 0 0 0 7 19z"/><path d="M12 12v6M9.5 15.5L12 18l2.5-2.5"/></svg>',
  sliders:'<svg viewBox="0 0 24 24"><path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/></svg>',
  chevron:'<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',
  chevL:'<svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>',
  chevD:'<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>',
  idcard:'<svg viewBox="0 0 24 24"><rect x="3" y="4.5" width="18" height="15" rx="2"/><circle cx="8.5" cy="11" r="2.2"/><path d="M5 15.6c.5-1.4 1.8-2.1 3.5-2.1s3 .7 3.5 2.1"/><path d="M14.5 9.5h4M14.5 13h4"/></svg>',
  lock:'<svg viewBox="0 0 24 24"><rect x="4.5" y="10.5" width="15" height="10" rx="2"/><path d="M8 10.5V7a4 4 0 0 1 8 0v3.5"/></svg>',
  unlock:'<svg viewBox="0 0 24 24"><rect x="4.5" y="10.5" width="15" height="10" rx="2"/><path d="M8 10.5V7a4 4 0 0 1 7.5-2"/><circle cx="12" cy="15.5" r="1.3"/></svg>',
  wpp:'<svg viewBox="0 0 24 24"><path d="M21 11.5a8.5 8.5 0 0 1-12.6 7.5L3 21l2.1-5.3A8.5 8.5 0 1 1 21 11.5z"/><path d="M8.5 9.5c0 3.3 2.7 6 6 6 .6 0 .9-.6.6-1.1l-.9-1.2a.7.7 0 0 0-.8-.2l-.9.4a4 4 0 0 1-1.9-1.9l.4-.9a.7.7 0 0 0-.2-.8l-1.2-.9c-.5-.3-1.1 0-1.1.6z"/></svg>',
  download:'<svg viewBox="0 0 24 24"><path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 21h16"/></svg>',
  info:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>',
  facescan:'<svg viewBox="0 0 24 24"><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><path d="M9 10h.01M15 10h.01M9.5 14.5a3.5 3.5 0 0 0 5 0"/></svg>',
  sun:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  speaker:'<svg viewBox="0 0 24 24"><path d="M11 5L6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a9 9 0 0 1 0 14"/></svg>',
  access:'<svg viewBox="0 0 24 24"><circle cx="12" cy="4.5" r="1.6"/><path d="M12 7v6M8 9h8M9.5 21l2.5-5 2.5 5"/></svg>',
  headset:'<svg viewBox="0 0 24 24"><path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="2.5" y="14" width="4" height="6" rx="1.5"/><rect x="17.5" y="14" width="4" height="6" rx="1.5"/><path d="M20 20a4 4 0 0 1-4 3h-2"/></svg>',
  upload:'<svg viewBox="0 0 24 24"><path d="M12 15V4M8 8l4-4 4 4"/><path d="M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/></svg>',
  refresh:'<svg viewBox="0 0 24 24"><path d="M23 4v6h-6"/><path d="M1 20v-6h6"/><path d="M3.5 9a9 9 0 0 1 14.9-3.4L23 10M1 14l4.6 4.4A9 9 0 0 0 20.5 15"/></svg>',
  plus:'<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
};
const REG_LABELS = { entrada:"Entrada", pausa:"Saída almoço", retorno:"Volta almoço", saida:"Saída" };  // rótulos explícitos no espelho (Figma 05)
const MESES = ["janeiro","fevereiro","março","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"];
function ic(name,cls){ return '<span class="ic'+(cls?' '+cls:'')+'">'+(SVG[name]||'')+'</span>'; }
const TRILHA_ICON = { entrada:ic('login'), pausa:ic('utensils'), retorno:ic('back'), saida:ic('logout') };
let BATIDAS_HOJE = { entrada:null, pausa:null, retorno:null, saida:null };
let PROX_TIPO = "entrada", SEL_TIPO = "entrada", DIA_COMPLETO = false;
let RECESSO_HOJE = false;   // dono marcou hoje como recesso (empresa fechada) → trava a batida
let PERFIL = { cargo:null, local:null, empresa:null };  // best-effort (se o status trouxer)
let GPS_STATUS = "buscando";        // buscando | ok | falha
let GPS_CACHE = null;               // {latitude,longitude,accuracy,ts,fetchedAt} — reusa no capturar se fresco
const GPS_MAX_AGE_MS = 30000;       // uma posição com <30s é considerada fresca o bastante pra bater

/* ---------- helpers ---------- */
function go(id){ document.querySelectorAll(".screen").forEach(s=>s.classList.remove("active")); document.getElementById(id).classList.add("active"); }
let toastTimer; function toast(m){ const t=document.getElementById("toast"); t.textContent=m; t.classList.add("show"); clearTimeout(toastTimer); toastTimer=setTimeout(()=>t.classList.remove("show"),3200); }
function primeiroNome(n){ return (n||"").trim().split(/\s+/)[0]||n||""; }
function getToken(){ return localStorage.getItem(LS_TOKEN)||""; }
function getDeviceId(){ let id=localStorage.getItem(LS_DEVICE); if(!id){ id=uuid(); localStorage.setItem(LS_DEVICE,id);} return id; }
function uuid(){ if(crypto.randomUUID) return crypto.randomUUID();
  return "10000000-1000-4000-8000-100000000000".replace(/[018]/g,c=>(c^crypto.getRandomValues(new Uint8Array(1))[0]&15>>c/4).toString(16)); }
function isoBahia(d){ const p=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Bahia",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:false}).formatToParts(d).reduce((o,x)=>(o[x.type]=x.value,o),{}); const hh=p.hour==="24"?"00":p.hour; return `${p.year}-${p.month}-${p.day}T${hh}:${p.minute}:${p.second}${BAHIA_OFFSET}`; }
function horaBahia(d){ return new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Bahia",hour:"2-digit",minute:"2-digit"}).format(d); }
function diaBahia(d){ return isoBahia(d).slice(0,10); }
function mesBahia(d){ return isoBahia(d).slice(0,7); }
function tickClock(){ const el=document.getElementById('clock-now'); if(el) el.textContent=new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Bahia',hour:'2-digit',minute:'2-digit'}).format(new Date());
  const home=document.getElementById('s-home'); if(home&&home.classList.contains('active')) renderWorked(); }
function fmtHM(min){ min=Math.abs(Math.round(min||0)); const h=Math.floor(min/60), m=min%60; return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`; }
function fmtHoras(min){ min=Math.max(0,Math.round(min||0)); return Math.floor(min/60)+'h'+String(min%60).padStart(2,'0'); }
function dataExtenso(d){ const s=new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Bahia',weekday:'long',day:'numeric',month:'long'}).format(d).replace('-feira',''); return s.charAt(0).toUpperCase()+s.slice(1); }
function iniciais(n){ const p=(n||'').trim().split(/\s+/).filter(Boolean); if(!p.length) return '•'; return (p[0][0]+(p.length>1?p[p.length-1][0]:'')).toUpperCase(); }
function pintarAvatars(){ const ini=iniciais(localStorage.getItem(LS_NOME)); document.querySelectorAll('.av').forEach(a=>{ a.textContent=ini; }); }
function minHora(hhmm){ const [h,m]=(hhmm||'0:0').split(':').map(Number); return (h||0)*60+(m||0); }
function workedAoVivo(b){ const agora=minHora(new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Bahia',hour:'2-digit',minute:'2-digit'}).format(new Date())); let w=0;
  if(b.entrada){ const fim=b.pausa?minHora(b.pausa):(b.saida?minHora(b.saida):agora); w+=Math.max(0,fim-minHora(b.entrada)); }
  if(b.retorno){ const fim=b.saida?minHora(b.saida):agora; w+=Math.max(0,fim-minHora(b.retorno)); }
  return w; }
function soDigitos(v){ return (v||'').replace(/\D/g,''); }

/* ---------- IndexedDB fila offline (guarda payload SEM token) ---------- */
const DB_NAME="zelia_db",DB_VER=1,STORE="fila";
function idb(){ return new Promise((res,rej)=>{ const r=indexedDB.open(DB_NAME,DB_VER); r.onupgradeneeded=()=>{const db=r.result; if(!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE,{keyPath:"local_id"});}; r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error); }); }
async function filaAdd(i){ const db=await idb(); return new Promise((res,rej)=>{const tx=db.transaction(STORE,"readwrite"); tx.objectStore(STORE).put(i); tx.oncomplete=res; tx.onerror=()=>rej(tx.error);}); }
async function filaAll(){ const db=await idb(); return new Promise((res,rej)=>{const tx=db.transaction(STORE,"readonly"); const rq=tx.objectStore(STORE).getAll(); rq.onsuccess=()=>res(rq.result||[]); rq.onerror=()=>rej(rq.error);}); }
async function filaDel(id){ const db=await idb(); return new Promise((res,rej)=>{const tx=db.transaction(STORE,"readwrite"); tx.objectStore(STORE).delete(id); tx.oncomplete=res; tx.onerror=()=>rej(tx.error);}); }
async function filaCount(){ return (await filaAll()).length; }

/* =================== LOGIN =================== */
async function fazerLogin(empresa_id){
  const cpf=soDigitos(document.getElementById("in-cpf").value);
  const senha=document.getElementById("in-senha").value;
  const err=document.getElementById("login-err"); err.textContent="";
  if(cpf.length!==11){ err.textContent="Digite um CPF válido (11 números)."; return; }
  if(!senha){ err.textContent="Digite sua senha."; return; }
  go("s-loading");
  try{
    const r=await fetch(EP.login,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({cpf,senha,empresa_id})});
    const d=await r.json();
    if(d.escolher_empresa){ localStorage.setItem(LS_CPF,cpf); renderEmpresas(d.empresas); go("s-empresa"); return; }
    if(!d.ok){ go("s-login"); document.getElementById("login-err").textContent=d.mensagem||"CPF ou senha incorretos"; return; }
    localStorage.setItem(LS_TOKEN,d.token); localStorage.setItem(LS_NOME,d.nome||""); localStorage.setItem(LS_CPF,cpf);
    if(d.senha_provisoria){
      const nm=d.nome||localStorage.getItem(LS_NOME)||"";
      document.getElementById("trocar-ini").textContent=iniciais(nm);
      document.getElementById("trocar-nome").textContent=nm||"Você";
      const emp=d.empresa_nome||d.empresa||""; const es=document.getElementById("trocar-emp");
      if(es){ es.textContent=emp; es.style.display=emp?"":"none"; }
      go("s-trocar"); return;
    }
    irHome();
  }catch(e){ go("s-login"); document.getElementById("login-err").textContent="Sem conexão. Tente de novo."; }
}
function irEsqueci(){ const e=document.getElementById("login-err"); if(e) e.textContent=""; go("s-esqueci"); }
function enviarCodigo(){ const cpf=soDigitos((document.getElementById("in-rec-cpf")||{}).value||"");
  if(cpf.length!==11){ toast("Digite um CPF válido (11 números)."); return; }
  // recuperação por WhatsApp ainda não tem backend — orienta sem enganar
  toast("Por enquanto, fale com seu gestor pra resetar sua senha 🙂"); }
/* injeta os ícones de linha das telas de entrar (campos, voltar, hints) */
function pintarIconesAuth(){
  document.querySelectorAll('.inp').forEach(w=>{ const inp=w.querySelector('input'), icn=w.querySelector('.inp-ic');
    if(inp&&icn) icn.innerHTML = (inp.type==='password') ? SVG.lock : SVG.idcard; });
  document.querySelectorAll('.bk2').forEach(b=>{ b.innerHTML=SVG.chevL; });
  document.querySelectorAll('.uc-ok').forEach(e=>{ e.innerHTML=SVG.check; });
  document.querySelectorAll('.fhint-ok .ic.wpp').forEach(e=>{ e.innerHTML=SVG.wpp; });
  document.querySelectorAll('.fhint-ok .ic:not(.wpp)').forEach(e=>{ if(!e.innerHTML.trim()) e.innerHTML=SVG.check; });
  const c=document.querySelector('.auth-circle'); if(c) c.innerHTML=SVG.unlock;
  document.querySelectorAll('.monthsel .msbtn').forEach((b,i)=>{ b.innerHTML = (i%2===0)?SVG.chevL:SVG.chevron; });
}
function renderEmpresas(empresas){
  const box=document.getElementById("lista-empresas"); box.innerHTML="";
  (empresas||[]).forEach(e=>{ const b=document.createElement("button"); b.className="item"; b.textContent=e.nome;
    b.onclick=()=>fazerLogin(e.id); box.appendChild(b); });
}
async function fazerTrocaSenha(){
  const nova=(document.getElementById("in-nova").value||"").trim();
  const nova2=(document.getElementById("in-nova2")?document.getElementById("in-nova2").value:nova||"").trim();
  const cpf=soDigitos(localStorage.getItem(LS_CPF)||"");
  const err=document.getElementById("trocar-err"); err.textContent="";
  if(nova.length<6){ err.textContent="Mínimo de 6 caracteres."; return; }
  if(nova==="123"){ err.textContent='Não pode ser "123".'; return; }
  if(soDigitos(nova)===cpf){ err.textContent="Não pode ser seu CPF."; return; }
  if(nova!==nova2){ err.textContent="As senhas não são iguais."; return; }
  go("s-loading");
  try{
    const r=await fetch(EP.trocarSenha,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({token:getToken(),nova_senha:nova})});
    const d=await r.json();
    if(d.ok){ irHome(); } else { go("s-trocar"); document.getElementById("trocar-err").textContent="Não foi possível trocar. "+(d.motivo||""); }
  }catch(e){ go("s-trocar"); document.getElementById("trocar-err").textContent="Sem conexão."; }
}
function sair(){ fecharSair(); localStorage.removeItem(LS_TOKEN); localStorage.removeItem(LS_NOME); go("s-login"); }

/* =================== HOME =================== */
async function irHome(){ go("s-home"); await refreshHome(); sincronizarFila(); }
async function refreshHome(){
  const nome=primeiroNome(localStorage.getItem(LS_NOME));
  document.getElementById("greet-nome").textContent="Oi, "+(nome||"você")+" 👋";
  document.getElementById("greet-data").textContent=dataExtenso(new Date());
  pintarAvatars();
  tickClock(); atualizarRede(); await atualizarPendentes();
  await carregarEstadoHome();     // flags do dono + batidas de hoje + trilha/status/botão
  iniciarGPSHome();               // dispara a busca de GPS e trava o botão até confirmar
}
/* Rede: navigator.onLine é FURADO no WKWebView do iOS (diz "offline" mesmo com net ok),
   e isso bloqueava carregar as flags do dono (facial não ligava) e mandava a batida pra fila.
   Correção: a VERDADE é o resultado das requisições. REDE_OK começa otimista e só vira false
   quando um fetch REALMENTE falha por rede; o evento "online" do SO religa. No Android (TWA)
   o navigator.onLine funciona certo e isso não muda o comportamento (lá o fetch também responde). */
let REDE_OK = true;
function online(){ return REDE_OK; }
function atualizarRede(){ const on=REDE_OK; const d=document.getElementById("net-dot"), t=document.getElementById("net-txt");
  if(d) d.className="dot "+(on?"on":"off"); if(t) t.textContent = on?"":"⚠️ Sem conexão"; }
async function atualizarPendentes(){
  const n=await filaCount(); const h=document.getElementById("pend-hint");
  if(!h) return;
  if(n>0){ h.style.display="block"; h.textContent="📴 "+n+" registro(s) aguardando envio — enviaremos quando houver conexão."; } else h.style.display="none";
}
/* lê flags do dono (status) + monta as batidas de hoje (histórico + fila offline) */
async function carregarEstadoHome(){
  if(getToken()){
    try{ const r=await fetch(EP.status+"?token="+encodeURIComponent(getToken())); REDE_OK=true;
      if(r.status===401){ sair(); return; }
      if(r.ok){ const d=await r.json()||{};
        PERMITE_SEM_LOC = d.permitir_sem_localizacao !== false; try{localStorage.setItem("zelia_semloc", PERMITE_SEM_LOC?"1":"0");}catch(e){}
        BIO_ATIVA = d.biometria_ativa===true; ROSTO_OK = d.rosto_cadastrado===true;
        RECESSO_HOJE = d.em_recesso===true;
        PERFIL.cargo = d.cargo || d.funcao || PERFIL.cargo;          // best-effort (se o backend mandar)
        PERFIL.local = d.nome_local || d.local_nome || PERFIL.local;
        PERFIL.empresa = d.empresa_nome || d.empresa || PERFIL.empresa;
        const cta=document.getElementById("face-cta"); if(cta) cta.style.display = (BIO_ATIVA && !ROSTO_OK) ? "block" : "none";
      } }catch(e){ REDE_OK=false; }
  }
  atualizarRede();   /* reflete o resultado real da conexão na barra de rede */
  BATIDAS_HOJE = await baterTimesHoje();
  DIA_COMPLETO = ORDER.every(t=>BATIDAS_HOJE[t]);
  const ultimo = [...ORDER].reverse().find(t=>BATIDAS_HOJE[t]) || null;
  PROX_TIPO = DIA_COMPLETO ? "entrada" : (SEQ[ultimo]||"entrada");
  SEL_TIPO = PROX_TIPO;                 // sugestão padrão; o funcionário pode trocar tocando na trilha
  renderTrilha(); renderStatusPill(ultimo); renderWorked();
  const rb=document.getElementById("recesso-banner"); if(rb) rb.style.display = RECESSO_HOJE ? "block" : "none";
  atualizarBotao();
}
/* funcionário toca numa etapa da trilha pra escolher qual batida está fazendo */
function selecionarTipo(t){
  if(BATIDAS_HOJE[t]){ toast(LABELS[t]+" já foi registrado hoje."); return; }  // slot já batido: não re-bate
  SEL_TIPO=t; renderTrilha(); atualizarBotao();
}
/* horários das batidas de hoje: histórico do mês (online) + fila offline */
async function baterTimesHoje(){
  const hoje=diaBahia(new Date());
  const b={entrada:null,pausa:null,retorno:null,saida:null};
  if(getToken()){
    try{ const r=await fetch(EP.historico+"?token="+encodeURIComponent(getToken())+"&mes="+mesBahia(new Date())); REDE_OK=true;
      if(r.status===401){ sair(); return b; }
      if(r.ok){ const d=await r.json(); const dia=(d.dias||[]).find(x=>x.data===hoje);
        if(dia){ (dia.registros||[]).forEach(rr=>{ if(b[rr.tipo]==null && rr.hora) b[rr.tipo]=rr.hora; }); } } }catch(e){}
  }
  const q=(await filaAll()).filter(x=>diaBahia(new Date(x.registrado_em))===hoje);
  q.forEach(x=>{ if(b[x.tipo]==null) b[x.tipo]=horaBahia(new Date(x.registrado_em)); });
  return b;
}
function renderTrilha(){
  // índice da batida mais avançada já feita — slots vazios ANTES dele = "faltou"
  let lastDone=-1; ORDER.forEach((t,i)=>{ if(BATIDAS_HOJE[t]) lastDone=i; });
  const selIdx = ORDER.indexOf(SEL_TIPO);
  const reached = DIA_COMPLETO ? 3 : Math.max(lastDone, selIdx, 0);
  const fill=document.getElementById("track-fill"); if(fill) fill.style.width=(reached*25)+"%";
  ORDER.forEach((t,i)=>{
    const stop=document.getElementById("stop-"+t); if(!stop) return;
    const c=stop.querySelector(".c"), tm=stop.querySelector(".tm");
    const done=!!BATIDAS_HOJE[t];
    const sel = !done && !DIA_COMPLETO && t===SEL_TIPO;   // a da vez (selecionada)
    const miss = !done && i<lastDone;                      // pulou: vira pendência
    stop.className="stop"+(done?" done":sel?" now sel":miss?" miss":"");
    if(done){ c.innerHTML=ic('check'); tm.className="tm"; tm.textContent=BATIDAS_HOJE[t]; }
    else if(sel){ c.innerHTML=TRILHA_ICON[t]; tm.className="tm"; tm.textContent="agora"; }
    else if(miss){ c.innerHTML="!"; tm.className="tm miss"; tm.textContent="faltou"; }
    else { c.innerHTML=TRILHA_ICON[t]; tm.className="tm e"; tm.textContent="--:--"; }
  });
}
function renderStatusPill(ultimo){
  const el=document.getElementById("clock-status"); if(!el) return;
  const h=t=>BATIDAS_HOJE[t]||"";
  // pendências = slots pulados (vazios ANTES da batida mais avançada) → visibilidade
  let lastDone=-1; ORDER.forEach((t,i)=>{ if(BATIDAS_HOJE[t]) lastDone=i; });
  let miss=0; ORDER.forEach((t,i)=>{ if(!BATIDAS_HOJE[t] && i<lastDone) miss++; });
  const pend = miss>0 ? ` · ${miss} pendência${miss>1?'s':''}` : "";
  const cls = miss>0 ? "wait" : "go";   // pendência pinta de âmbar (atenção)
  const set=(icon,txt,c)=>{ el.className="status "+c; el.innerHTML=ic(icon)+'<span>'+txt+'</span>'; };
  if(BATIDAS_HOJE.saida){ set('logout', miss>0 ? ("Saída às "+h("saida")+pend) : ("Dia encerrado às "+h("saida")), cls); return; }
  if(!ultimo){ set('clock',"Hora de bater a entrada","wait"); return; }
  if(ultimo==="entrada"){ set('check',"Entrada às "+h("entrada")+" — bom trabalho"+pend, cls); return; }
  if(ultimo==="pausa"){ set('utensils',"Você saiu pro almoço às "+h("pausa")+pend, cls); return; }
  if(ultimo==="retorno"){ set('login',"De volta desde "+h("retorno")+pend, cls); return; }
  set('clock',"Hora de bater o ponto"+pend,"wait");
}
function renderWorked(){ const el=document.getElementById("worked"); if(el) el.textContent=fmtHoras(workedAoVivo(BATIDAS_HOJE))+" trabalhadas"; }
/* GPS: busca ao abrir a home; botão TRAVA até confirmar */
function iniciarGPSHome(){ GPS_STATUS="buscando"; atualizarBotao();
  if(!navigator.geolocation){ GPS_STATUS="falha"; atualizarBotao(); return; }
  navigator.geolocation.getCurrentPosition(
    p=>{ GPS_CACHE={latitude:p.coords.latitude,longitude:p.coords.longitude,accuracy:p.coords.accuracy,ts:p.timestamp,fetchedAt:Date.now()}; GPS_STATUS="ok"; atualizarBotao(); },
    ()=>{ GPS_STATUS="falha"; atualizarBotao(); },
    {enableHighAccuracy:true,timeout:15000,maximumAge:0});
}
function atualizarBotao(){
  const btn=document.getElementById("big-btn"), core=document.getElementById("big-core"),
        cam=document.getElementById("big-cam"), lb=document.getElementById("big-lb"), loc=document.getElementById("loc-txt");
  if(!btn) return;
  if(RECESSO_HOJE){ btn.classList.add("off"); btn.dataset.ready="0"; core.className="core locked";
    cam.innerHTML="🌴"; lb.textContent="Recesso"; loc.innerHTML='🌴 <span class="ok">Hoje é recesso — empresa fechada</span>'; return; }
  if(GPS_STATUS==="buscando"){ btn.classList.add("off"); btn.dataset.ready="0"; core.className="core locked";
    cam.innerHTML=ic('pin'); lb.textContent="Localizando…"; loc.innerHTML=ic('pin')+' Buscando sua localização…'; return; }
  if(GPS_STATUS==="falha" && !PERMITE_SEM_LOC){ btn.classList.add("off"); btn.dataset.ready="retry"; core.className="core locked";
    cam.innerHTML=ic('pin'); lb.textContent="Ativar GPS"; loc.innerHTML=ic('pin')+' <span class="warn">Ative a localização e toque pra tentar de novo</span>'; return; }
  // GPS ok, ou falhou mas o dono permite bater sem localização
  btn.classList.remove("off"); btn.dataset.ready="1"; core.className="core";
  cam.innerHTML=ic('camera'); lb.textContent=BTN_LABEL[SEL_TIPO]||"Bater ponto";
  const loja=(PERFIL.local||PERFIL.empresa||"").trim();
  if(GPS_STATUS==="ok") loc.innerHTML=ic('pin')+' '+(loja?('<span>'+loja+' · </span>'):'')+'<span class="ok">GPS confirmado</span> '+ic('check','chk');
  else loc.innerHTML=ic('pin')+' <span class="warn">Sem GPS — você ainda pode bater</span>';
}
function tocarPonto(){
  if(RECESSO_HOJE){ toast("Hoje é recesso 🌴 — a empresa está fechada, não precisa bater."); return; }
  const btn=document.getElementById("big-btn"); const st=btn&&btn.dataset.ready;
  if(st==="retry"){ iniciarGPSHome(); return; }   // tentar localizar de novo
  if(st!=="1") return;                             // travado: ignora o toque
  iniciarRegistro(SEL_TIPO);                       // bate o tipo SELECIONADO (sugestão ou escolha na trilha)
}
function irRegistros(){ mesAtual=mesBahia(new Date()); pintarAvatars(); carregarRegistros(); go("s-registros"); }
function irInicio(){ voltarHome(); }
function irMais(){ pintarAvatars(); go("s-mais"); renderMais(); }
function irConfig(){ go("s-config"); renderConfig(); }
/* card do rosto só aparece com a flag do dono ligada (biometria_ativa). Flag off = oculto (testadores não veem) */
function renderConfig(){
  const fc=document.getElementById("cfg-facecard"); if(!fc) return;
  if(!BIO_ATIVA){ fc.style.display="none"; return; }   // flag desligada → rosto oculto
  fc.style.display="";
  const badge=document.getElementById("cfg-face-badge"), txt=document.getElementById("cfg-face-txt"), cta=document.getElementById("cfg-face-cta");
  if(ROSTO_OK){ if(badge) badge.style.display="";
    if(txt) txt.textContent="Seu rosto já está cadastrado. Você pode atualizar quando quiser.";
    if(cta) cta.innerHTML=ic('refresh')+" Atualizar meu rosto";
  } else { if(badge) badge.style.display="none";
    if(txt) txt.textContent="Cadastre seu rosto uma vez e bata o ponto só olhando — rápido e seguro.";
    if(cta) cta.innerHTML=ic('plus')+" Cadastrar meu rosto"; }
}
function emBreve(nome){ toast(nome+" chega em breve 🙂"); }
async function verOffline(){ const n=await filaCount();
  if(n>0){ toast(n+" ponto(s) aguardando — tentando enviar agora…"); sincronizarFila(); }
  else toast("Tudo sincronizado ✅ Nenhum ponto pendente."); }
/* batidas de hoje a partir de uma lista de registros (reuso em Registros e Mais) */
function diaBatidas(regs){ const b={entrada:null,pausa:null,retorno:null,saida:null};
  (regs||[]).forEach(r=>{ if(b[r.tipo]==null && r.hora) b[r.tipo]=r.hora; }); return b; }
/* pendências de um dia = slots vazios ANTES da batida mais avançada (mesmo conceito da trilha da home) */
function pendDia(b){ let last=-1; ORDER.forEach((t,i)=>{ if(b[t]) last=i; }); let m=0; ORDER.forEach((t,i)=>{ if(!b[t] && i<last) m++; }); return m; }
async function renderMais(){
  document.getElementById("mais-ini").textContent=iniciais(localStorage.getItem(LS_NOME));
  document.getElementById("mais-nome").textContent=localStorage.getItem(LS_NOME)||"Funcionário";
  const sub=[PERFIL.local,PERFIL.cargo].filter(Boolean).join(" · ") || PERFIL.empresa || "";
  const es=document.getElementById("mais-sub"); if(es){ es.textContent=sub; es.style.display=sub?"":"none"; }
  // selo de pendências do mês em "Solicitações"
  let pend=0;
  try{ if(getToken()){ const r=await fetch(EP.historico+"?token="+encodeURIComponent(getToken())+"&mes="+mesBahia(new Date()));
    if(r.ok){ const d=await r.json(); (d.dias||[]).forEach(x=>{ pend+=pendDia(diaBatidas(x.registros)); }); } } }catch(e){}
  const ps=document.getElementById("mais-solic-pend"); if(ps){ if(pend>0){ ps.style.display=""; ps.textContent=pend+" pend."; } else ps.style.display="none"; }
  // badge de pontos offline
  const n=await filaCount(); const off=document.getElementById("mais-off-badge");
  if(off){ if(n>0){ off.style.display=""; off.textContent=String(n); } else off.style.display="none"; }
}

/* =================== CONSULTA: 13 Notificações · 21 Detalhe do dia · 14 Espelho do mês =================== */
function irNotif(){ const e=document.getElementById("notif-ic"); if(e) e.innerHTML=SVG.bell; pintarIconesAuth(); go("s-notif"); }
function abrirDia(data){
  const d=((ultimoHistorico&&ultimoHistorico.dias)||[]).find(x=>x.data===data); if(!d) return;
  const [Y,M,D]=data.split("-"); const dt=new Date(Y, M-1, D);
  document.getElementById("dia-data").textContent=parseInt(D,10)+" de "+(MESES[parseInt(M,10)-1]||"");
  const dow=new Intl.DateTimeFormat("pt-BR",{weekday:"long"}).format(dt);
  document.getElementById("dia-dow").textContent=dow.charAt(0).toUpperCase()+dow.slice(1);
  const b=diaBatidas(d.registros);
  const trab=(typeof d.trabalhado_min==="number")?d.trabalhado_min:workedAoVivo(b);
  document.getElementById("dia-trab").textContent=fmtHoras(trab);
  const pd=pendDia(b);
  document.getElementById("dia-badge").innerHTML = pd>0 ? '<span class="warn">'+ic('alert')+' '+pd+' pendência'+(pd>1?'s':'')+'</span>'
    : (ORDER.every(t=>b[t]) ? '<span class="ok">'+ic('check')+' Dia completo</span>' : '');
  const box=document.getElementById("dia-batidas"); box.innerHTML="";
  ORDER.forEach(t=>{ const done=!!b[t]; const el=document.createElement("div"); el.className="bcard"+(done?"":" miss");
    el.innerHTML='<span class="bc-ic ic">'+(done?SVG.check:SVG.clock)+'</span>'+
      '<div class="bc-txt"><b>'+REG_LABELS[t]+'</b><small>'+(done?("às "+b[t]):"Não registrado")+'</small></div>'+
      (done ? '<a class="bc-cmp" onclick="toast(\'Comprovante chega em breve 🙂\')">Comprovante '+ic('chevron')+'</a>'
            : '<button class="bc-adj" onclick="toast(\'Ajuste (Solicitações) chega em breve 🙂\')">Ajustar</button>');
    box.appendChild(el); });
  go("s-dia");
}
let espMesAtual=null;
async function irEspelho(){ espMesAtual=mesBahia(new Date()); const e=document.getElementById("esp-dl"); if(e) e.innerHTML=SVG.download; pintarIconesAuth(); go("s-espelho"); await carregarEspelho(); }
function espMes(delta){ const [y,m]=espMesAtual.split("-").map(Number); const dd=new Date(Date.UTC(y,m-1+delta,1));
  const novo=`${dd.getUTCFullYear()}-${String(dd.getUTCMonth()+1).padStart(2,'0')}`; if(novo>mesBahia(new Date())) return; espMesAtual=novo; carregarEspelho(); }
async function carregarEspelho(){
  const [y,m]=espMesAtual.split("-").map(Number);
  document.getElementById("esp-mes").textContent=(MESES[m-1]||"").replace(/^./,c=>c.toUpperCase())+" de "+y;
  document.getElementById("esp-sub").textContent=[localStorage.getItem(LS_NOME),(PERFIL.local||PERFIL.empresa)].filter(Boolean).join(" · ");
  const tb=document.getElementById("esp-table"); tb.innerHTML='<p class="hint" style="text-align:center;padding:16px">Carregando…</p>';
  try{ const r=await fetch(EP.historico+"?token="+encodeURIComponent(getToken())+"&mes="+espMesAtual);
    if(r.status===401){ sair(); return; } const d=await r.json(); renderEspelho(d);
  }catch(e){ tb.innerHTML='<p class="hint" style="text-align:center;padding:16px">Sem conexão.</p>'; }
}
function renderEspelho(d){
  const dias=(d.dias||[]); let extras=0,banco=0,faltas=0;
  dias.forEach(x=>{ if(typeof x.saldo_min==="number"){ banco+=x.saldo_min; if(x.saldo_min>0) extras+=x.saldo_min; } if(x.status==="falta") faltas++; });
  document.getElementById("esp-trab").textContent=fmtHoras((d.resumo_mes||{}).trabalhado_min||0);
  document.getElementById("esp-extra").textContent="+"+fmtHoras(extras);
  document.getElementById("esp-faltas").textContent=String(faltas);
  document.getElementById("esp-banco").textContent=(banco>=0?"+":"-")+fmtHoras(Math.abs(banco));
  const vis=dias.filter(x=>(x.registros&&x.registros.length)||x.status==="falta");
  const tb=document.getElementById("esp-table");
  if(!vis.length){ tb.innerHTML='<p class="hint" style="text-align:center;padding:16px">Sem registros neste mês.</p>'; return; }
  vis.sort((a,b)=>a.data<b.data?-1:1);
  let rows='<div class="et-head"><span>Dia</span><span>Jornada</span><span>Total</span></div>';
  vis.forEach(x=>{ const [Y,M,D]=x.data.split("-"); const dt=new Date(Y,M-1,D);
    const dw=new Intl.DateTimeFormat("pt-BR",{weekday:"short"}).format(dt).replace(".","");
    const dia=dw.charAt(0).toUpperCase()+dw.slice(1)+", "+D;
    const b=diaBatidas(x.registros); const falta=x.status==="falta"&&!ORDER.some(t=>b[t]);
    const jornada=falta?"falta":((b.entrada||"--:--")+"–"+(b.saida||"--:--"));
    const total=(typeof x.trabalhado_min==="number"&&!falta)?fmtHoras(x.trabalhado_min):"—";
    rows+='<div class="et-row'+(falta?" falta":"")+'"><span>'+dia+'</span><span class="et-j">'+jornada+'</span><span class="et-t">'+total+'</span></div>';
  });
  tb.innerHTML=rows;
}

/* =================== PEDIDOS + CONTA: 11/18/24 Solicitações · 12 Offline · 25 Sair =================== */
let segSolic="ajuste";
function irSolic(){ pintarIcones2(); go("s-solic"); }
function irNovaSolic(){ selSeg("ajuste");
  const dd=document.getElementById("ns-data"); if(dd) dd.value=diaBahia(new Date());
  const hh=document.getElementById("ns-hora"); if(hh) hh.value="";
  const mt=document.getElementById("ns-motivo"); if(mt) mt.value="";
  pintarIcones2(); go("s-novasolic"); }
function selSeg(t){ segSolic=t;
  const a=document.getElementById("seg-ajuste"), b=document.getElementById("seg-abono");
  if(a) a.classList.toggle("on", t==="ajuste"); if(b) b.classList.toggle("on", t==="abono"); }
function enviarSolic(){ const motivo=(document.getElementById("ns-motivo").value||"").trim();
  if(!motivo){ toast("Conte rapidinho o que aconteceu 🙂"); return; }
  document.getElementById("solok-proto").textContent="Protocolo nº 2026-"+String(Math.floor(1000+Math.random()*9000));
  pintarIcones2(); go("s-solic-ok"); }
function irOffline(){ pintarIcones2(); renderOffline(); go("s-offline"); }
async function renderOffline(){ const box=document.getElementById("off-list"); if(!box) return;
  const itens=(await filaAll()).sort((a,b)=>a.registrado_em<b.registrado_em?-1:1);
  if(!itens.length){ box.innerHTML='<div class="offempty"><span class="ic">'+SVG.check+'</span> Tudo sincronizado! Nenhum ponto na fila.</div>'; return; }
  box.innerHTML=itens.map(it=>{ const [Y,M,D]=diaBahia(new Date(it.registrado_em)).split("-");
    return '<div class="offcard"><span class="oc-ic ic">'+SVG.clock+'</span><div class="oc-txt"><b>'+(LABELS[it.tipo]||it.tipo)+' · '+D+'/'+M+'/'+Y+'</b><small>às '+horaBahia(new Date(it.registrado_em))+' · aguardando envio</small></div><span class="oc-dot"></span></div>';
  }).join(""); }
async function sincronizarAgora(){ if(!online()){ toast("Ainda sem internet — assim que voltar, vai sozinho 🙂"); return; }
  toast("Sincronizando…"); await sincronizarFila(); renderOffline(); }
function confirmarSair(){ const d=document.getElementById("dlg-sair"); if(d){ const i=document.getElementById("sair-ic"); if(i) i.innerHTML=SVG.logout; d.style.display="flex"; } }
function fecharSair(){ const d=document.getElementById("dlg-sair"); if(d) d.style.display="none"; }
function pintarIcones2(){ const set=(id,name)=>{const e=document.getElementById(id); if(e) e.innerHTML=SVG[name];};
  set("solic-ic","doc"); set("solic-plus2","plus"); set("ns-cal","calendar"); set("ns-clk","clock"); set("ns-up","upload");
  set("solok-ic","check"); set("off-info","info"); set("off-sync","refresh");
  document.querySelectorAll(".plusbtn").forEach(b=>{ b.innerHTML=SVG.plus; }); }

/* =================== CÂMERA + REGISTRO =================== */
async function iniciarRegistro(tipo){
  if(BIO_ATIVA && ROSTO_OK){ return iniciarRegistroFacial(tipo); }   // olha e bate (reconhecimento)
  tipoPendente=tipo; document.getElementById("cam-titulo").textContent="Registrar "+LABELS[tipo]; go("s-camera");
  try{ stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:"user",width:{ideal:1280},height:{ideal:1280}},audio:false});
    const v=document.getElementById("cam-video"); v.srcObject=stream; v.style.display="block"; document.getElementById("cam-capturar").style.display="block";
  }catch(e){ document.getElementById("cam-video").style.display="none"; document.getElementById("cam-capturar").style.display="none"; document.getElementById("cam-fallback").click(); }
}
function pararCamera(){ if(stream){ stream.getTracks().forEach(t=>t.stop()); stream=null; } try{ pararVoz(); }catch(e){} }
function cancelarCamera(){ pararCamera(); tipoPendente=null; voltarHome(); }
function flipCam(){ const t=tipoPendente||SEL_TIPO||"entrada"; pararCamera(); iniciarRegistro(t); }   // reinicia a câmera (refresh seguro)
function pegarGPS(){
  // reaproveita a posição que a home já confirmou, se for recente (<30s) — senão busca de novo
  if(GPS_CACHE && (Date.now()-GPS_CACHE.fetchedAt)<GPS_MAX_AGE_MS) return Promise.resolve(GPS_CACHE);
  return new Promise(res=>{ if(!navigator.geolocation) return res(null);
    navigator.geolocation.getCurrentPosition(
      p=>{ GPS_CACHE={latitude:p.coords.latitude,longitude:p.coords.longitude,accuracy:p.coords.accuracy,ts:p.timestamp,fetchedAt:Date.now()}; res(GPS_CACHE); },
      ()=>res(null),{enableHighAccuracy:true,timeout:15000,maximumAge:0}); }); }
function comprimir(el){ const w0=el.videoWidth||el.naturalWidth,h0=el.videoHeight||el.naturalHeight; const s=Math.min(1,FOTO_MAX_LADO/Math.max(w0,h0)); const w=Math.round(w0*s),h=Math.round(h0*s); const c=document.getElementById("work-canvas"); c.width=w; c.height=h; c.getContext("2d").drawImage(el,0,0,w,h); return c.toDataURL("image/jpeg",FOTO_QUALIDADE).split(",")[1]; }
async function capturar(){ if(enviando) return; const v=document.getElementById("cam-video"); if(!v.videoWidth){ toast("Aguarde a câmera abrir…"); return; }
  const agora=new Date(); const foto=comprimir(v); const gps=await pegarGPS();
  if(!gps && !PERMITE_SEM_LOC){ bloqueioSemGps(); return; }   // dono EXIGE localização e o GPS não veio → não bate (funcionário não escolhe)
  pararCamera(); await enviarRegistro({tipo:tipoPendente,agora,foto,gps}); }
// dono EXIGE localização e o GPS não veio: avisa e deixa tentar de novo (sem botão de escape)
function bloqueioSemGps(){ toast("Ative a localização do celular pra bater o ponto"); const h=document.getElementById("cam-hint"); if(h) h.textContent="📍 Ative a localização do celular pra registrar o ponto e toque de novo."; }
async function capturarInput(ev){ const file=ev.target.files&&ev.target.files[0]; if(!file){ voltarHome(); return; }
  const agora=new Date(); const img=new Image(); const gps=await pegarGPS();
  if(!gps && !PERMITE_SEM_LOC){ bloqueioSemGps(); voltarHome(); return; }
  img.onload=async()=>{ const foto=comprimir(img); await enviarRegistro({tipo:tipoPendente,agora,foto,gps}); URL.revokeObjectURL(img.src); }; img.src=URL.createObjectURL(file); }

/* ---------- FACIAL: olha e bate (reconhecimento no device) ---------- */
function loadHuman(){
  return new Promise(function(res,rej){
    if(HUMAN_INST) return res(HUMAN_INST);
    function make(){
      try{
        HUMAN_INST=new Human.Human({ modelBasePath:"https://cdn.jsdelivr.net/npm/@vladmandic/human@3/models/", backend:"humangl", cacheModels:true, warmup:"none",
          face:{enabled:true, detector:{maxDetected:1,rotation:false}, mesh:{enabled:false}, iris:{enabled:false}, description:{enabled:true}, antispoof:{enabled:true}, liveness:{enabled:true}, emotion:{enabled:false}},
          body:{enabled:false},hand:{enabled:false},object:{enabled:false},gesture:{enabled:false},filter:{enabled:false} });
        HUMAN_INST.load().then(function(){return HUMAN_INST.warmup();}).then(function(){res(HUMAN_INST);}).catch(rej);
      }catch(e){ rej(e); }
    }
    if(typeof Human!=="undefined") return make();
    var s=document.createElement("script"); s.src="https://cdn.jsdelivr.net/npm/@vladmandic/human@3/dist/human.js";
    s.onload=make; s.onerror=function(){rej(new Error("human CDN"));}; document.head.appendChild(s);
  });
}
function l2v(v){ var s=0,i; for(i=0;i<v.length;i++) s+=v[i]*v[i]; s=Math.sqrt(s)||1; var o=new Array(v.length); for(i=0;i<v.length;i++) o[i]=v[i]/s; return o; }
function cosSim(a,b){ var s=0,i,n=Math.min(a.length,b.length); for(i=0;i<n;i++) s+=a[i]*b[i]; return s; } // já L2-normalizados
async function fetchTemplate(){
  if(FACE_TEMPLATE) return FACE_TEMPLATE;
  var r=await fetch(EP.faceTemplate,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({token:getToken()})});
  var d=await r.json();
  if(!d.ok || !d.template) throw new Error("sem template");
  var arr=(typeof d.template==="string")?JSON.parse(d.template):d.template;
  FACE_TEMPLATE=l2v(arr.map(Number));
  return FACE_TEMPLATE;
}
var _vozOK=("speechSynthesis" in window), _ultimaFala="";
function falar(t){ if(!_vozOK||!t||t===_ultimaFala) return; _ultimaFala=t; try{ speechSynthesis.cancel(); var u=new SpeechSynthesisUtterance(t); u.lang="pt-BR"; u.rate=1.0; u.pitch=1.05; speechSynthesis.speak(u); }catch(e){} }
function pararVoz(){ try{ _ultimaFala=""; _vozOK&&speechSynthesis.cancel(); }catch(e){} }
async function iniciarRegistroFacial(tipo){
  tipoPendente=tipo; recog=false;
  try{ if(_vozOK){ speechSynthesis.cancel(); speechSynthesis.speak(new SpeechSynthesisUtterance(" ")); } }catch(e){}  // destrava a voz no gesto (iOS)
  _ultimaFala=""; falar("Olhe para a câmera pra bater o ponto.");
  document.getElementById("cam-titulo").textContent="Ponto Facial";
  document.getElementById("cam-hint").textContent="Olhe para a câmera 🙂";
  document.getElementById("cam-capturar").style.display="none";
  var fb=document.getElementById("cam-selfie-fb"); if(fb) fb.style.display="none";
  go("s-camera");
  try{ stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:"user",width:{ideal:640},height:{ideal:480}},audio:false});
    var v=document.getElementById("cam-video"); v.srcObject=stream; v.style.display="block";
  }catch(e){ document.getElementById("cam-hint").textContent="Não consegui abrir a câmera."; mostrarSelfieFallback(); return; }
  try{ await loadHuman(); await fetchTemplate(); }
  catch(e){ document.getElementById("cam-hint").textContent="Reconhecimento indisponível agora."; mostrarSelfieFallback(); return; }
  reconhecerLoop();
}
function mostrarSelfieFallback(){ var fb=document.getElementById("cam-selfie-fb"); if(fb) fb.style.display="block"; }
async function reconhecerLoop(){
  var t0=Date.now(), okFrames=0;
  async function step(){
    if(recog || !stream) return;
    var v=document.getElementById("cam-video");
    if(!v.videoWidth){ requestAnimationFrame(step); return; }
    try{
      var r=await HUMAN_INST.detect(v);
      var f=r.face && r.face[0], hint=document.getElementById("cam-hint");
      if(f && f.embedding && f.embedding.length){
        var live=(typeof f.live==="number"?f.live:1), real=(typeof f.real==="number"?f.real:1);
        var sim=cosSim(l2v(Array.from(f.embedding)), FACE_TEMPLATE);
        var vivo = live>0.6 && real>0.5;
        // distância pelo tamanho do rosto (largura relativa ao vídeo) — guia "chegue perto / afaste"
        var wr = (f.boxRaw && f.boxRaw[2]) || ((f.box && f.box[2] && v.videoWidth) ? f.box[2]/v.videoWidth : 0);
        var br=f.boxRaw||null, cx=br?(br[0]+br[2]/2):0.5, cy=br?(br[1]+br[3]/2):0.5;
        var fora = br && (cx<0.30||cx>0.70||cy<0.25||cy>0.75);
        if(wr && wr < 0.18){ okFrames=0; hint.textContent="Chegue um pouco mais perto 🙂"; falar("Chegue um pouco mais perto."); }
        else if(wr && wr > 0.85){ okFrames=0; hint.textContent="Afaste um pouquinho"; falar("Afaste um pouquinho."); }
        else if(sim>=FACE_THRESH && vivo){ okFrames++; hint.textContent="Reconhecendo você…"; if(okFrames>=2){ recog=true; return baterReconhecido(v); } }
        else if(sim>=FACE_THRESH && !vivo){ okFrames=0; hint.textContent="Olhe direto para a câmera"; falar("Olhe direto para a câmera."); }
        else if(fora){ okFrames=0; hint.textContent="Centralize o rosto na tela 🙂"; falar("Centralize o rosto na tela."); }
        else { okFrames=0; hint.textContent="Reconhecendo você…"; }
      } else { okFrames=0; document.getElementById("cam-hint").textContent="Mostre o rosto para bater o ponto"; falar("Mostre o rosto pra bater o ponto."); }
    }catch(e){}
    if(Date.now()-t0>8000 && !recog) mostrarSelfieFallback();
    requestAnimationFrame(step);
  }
  step();
}
async function baterReconhecido(v){
  try{ if(navigator.vibrate) navigator.vibrate(80); }catch(e){}
  document.getElementById("cam-hint").textContent="✅ Reconhecido! Batendo ponto…"; falar("Reconheci você! Batendo o seu ponto.");
  // LGPD: batida por rosto NÃO sobe imagem — o reconhecimento (on-device) já provou quem é.
  var agora=new Date(); var gps=await pegarGPS();
  if(!gps && !PERMITE_SEM_LOC){ pararCamera(); bloqueioSemGps(); voltarHome(); return; }   // dono EXIGE localização
  pararCamera();
  await enviarRegistro({tipo:tipoPendente, agora:agora, foto:null, gps:gps, metodo:'facial'});
}
function baterComSelfie(){
  recog=true; // encerra o loop de reconhecimento
  document.getElementById("cam-titulo").textContent="Registrar "+LABELS[tipoPendente];
  document.getElementById("cam-hint").textContent="Enquadre o rosto e toque em registrar.";
  document.getElementById("cam-capturar").style.display="block";
  var fb=document.getElementById("cam-selfie-fb"); if(fb) fb.style.display="none";
}

function montarPayload({tipo,agora,foto,gps,metodo}){
  return { tipo, registrado_em:isoBahia(agora), gps_timestamp:gps?isoBahia(new Date(gps.ts)):null,
    latitude:gps?gps.latitude:null, longitude:gps?gps.longitude:null, accuracy_metros:gps?gps.accuracy:null,
    foto_base64:foto, metodo:metodo||'selfie', device_id:getDeviceId(), local_id:uuid() }; // local_id = chave local da fila (não vai pro banco)
}
async function enviarRegistro(dados){
  enviando=true; go("s-enviando"); document.getElementById("enviando-msg").textContent="Registrando "+LABELS[dados.tipo].toLowerCase()+"…";
  const payload=montarPayload(dados);
  try{
    const r=await fetch(EP.registrar,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...payload, token:getToken()})});
    REDE_OK=true;
    const d=await r.json().catch(()=>({}));
    enviando=false;
    if(r.status===401){ toast("Sessão expirada — entre de novo."); sair(); return; }
    if(d.ok){ mostrarResultado("ok", payload.tipo, d); return; }
    // recusa do servidor (travar / sequência / tipo): mostra mensagem, NÃO enfileira
    mostrarResultado("recusa", payload.tipo, d);
  }catch(e){ REDE_OK=false; await guardarOffline(payload); enviando=false; } // só falha de rede (offline real) vai pra fila
}
async function guardarOffline(p){ await filaAdd({...p, origem:"offline"}); mostrarResultado("offline", p.tipo, null); registrarSync(); }
let okTimer=null, ULTIMO_RESULTADO=null;
function mostrarResultado(estado, tipo, resp){
  const hora=horaBahia(new Date());
  if(estado==="ok"){
    ULTIMO_RESULTADO={tipo, hora, resp};   // guarda p/ o comprovante (tela 19)
    document.getElementById("res-titulo").textContent="Ponto registrado!";
    const verbo=(tipo==='saida'||tipo==='pausa')?'registrada':'confirmada';
    document.getElementById("res-time").textContent=(LABELS[tipo]||"Ponto")+" "+verbo+" às "+hora;
    const t=[];
    if(resp&&resp.metodo==='facial') t.push(['check','Rosto reconhecido',false]);   // só com facial ligado
    if(resp&&resp.dentro_raio===true) t.push(['check','GPS confirmado',false]);
    else if(resp&&resp.sem_localizacao===true) t.push(['pin','Sem GPS',false]);
    else if(resp&&resp.dentro_raio===false) t.push(['alert','Fora da área',true]);
    document.getElementById("res-tags").innerHTML=t.map(x=>'<span class="ok-tag'+(x[2]?' warn':'')+'">'+ic(x[0])+'<span>'+x[1]+'</span></span>').join("");
    go("s-resultado");
    clearTimeout(okTimer); okTimer=setTimeout(()=>{ if(document.getElementById('s-resultado').classList.contains('active')) voltarHome(); }, 2800);
    return;
  }
  if(estado==="offline"){
    const m=document.getElementById("conx-msg");
    if(m) m.textContent="Tudo certo — a batida ficou salva no celular e vai sozinha assim que a conexão voltar.";
    go("s-conexao"); return;
  }
  // recusa do servidor (fora do perímetro / sequência / tipo)
  document.getElementById("erro-titulo").textContent="Erro ao Registrar";
  document.getElementById("erro-msg").textContent=(resp&&resp.mensagem)||"Ops!! Não foi possível registrar o ponto.";
  go("s-erro");
}
function erroRetry(){ const t=tipoPendente||SEL_TIPO||PROX_TIPO||"entrada"; iniciarRegistro(t); }
function tentarReconectar(){ if(online()){ sincronizarFila(); toast("Conectado! Enviando o que estava salvo…"); voltarHome(); } else toast("Ainda sem internet — tente de novo em instantes."); }
async function voltarHome(){ tipoPendente=null; go("s-home"); await refreshHome(); }

/* =================== SYNC (injeta token atual) =================== */
let sincronizando=false;
async function sincronizarFila(){ if(sincronizando||!online()||!getToken()) return; sincronizando=true;
  try{ const itens=(await filaAll()).sort((a,b)=>a.registrado_em<b.registrado_em?-1:1);
    for(const it of itens){
      const {local_id, origem, ...campos}=it;
      try{ const r=await fetch(EP.registrar,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...campos, origem:"offline", token:getToken()})});
        if(r.status===401){ toast("Sessão expirada — entre de novo para enviar os registros salvos."); break; } // fila segura os registros
        const d=await r.json().catch(()=>({}));
        if(d.ok){ await filaDel(local_id); } else { break; } // recusa do servidor: para e tenta na próxima
      }catch(e){ break; } // sem rede
    }
  } finally { sincronizando=false; await atualizarPendentes(); }
}
function registrarSync(){ if("serviceWorker" in navigator && "SyncManager" in window) navigator.serviceWorker.ready.then(reg=>reg.sync.register("zelia-sync").catch(()=>{})).catch(()=>{}); }

/* =================== MEUS REGISTROS =================== */
function mudarMes(delta){
  const [y,m]=mesAtual.split("-").map(Number); const d=new Date(Date.UTC(y,m-1+delta,1));
  const novo=`${d.getUTCFullYear()}-${String(d.getUTCMonth()+1).padStart(2,'0')}`;
  if(novo>mesBahia(new Date())) return; // não navega pro futuro
  mesAtual=novo; carregarRegistros();
}
async function carregarRegistros(){
  const [y,m]=mesAtual.split("-").map(Number);
  const ml=new Intl.DateTimeFormat("pt-BR",{month:"long",year:"numeric"}).format(new Date(y,m-1,1));
  document.getElementById("mes-label").textContent=ml.charAt(0).toUpperCase()+ml.slice(1);
  document.getElementById("dias-lista").innerHTML='<p class="hint" style="text-align:center;padding:20px">Carregando…</p>';
  try{
    const r=await fetch(EP.historico+"?token="+encodeURIComponent(getToken())+"&mes="+mesAtual);
    if(r.status===401){ sair(); return; }
    const d=await r.json();
    renderRegistros(d);
  }catch(e){ document.getElementById("dias-lista").innerHTML='<p class="hint" style="text-align:center;padding:20px">Sem conexão.</p>'; }
}
let ultimoHistorico=null, ordemReg="recentes";
function toggleOrdem(){ ordemReg=(ordemReg==="recentes")?"antigos":"recentes";
  const l=document.getElementById("ordem-label"); if(l) l.textContent=(ordemReg==="recentes")?"Recentes":"Antigos";
  if(ultimoHistorico) renderRegistros(ultimoHistorico); }
function renderRegistros(d){
  ultimoHistorico=d;
  const dias=(d.dias||[]).slice();
  // indicadores do mês: banco de horas (saldo líquido), horas extras, pendências
  let extras=0, banco=0, pend=0;
  dias.forEach(x=>{ if(typeof x.saldo_min==="number"){ banco+=x.saldo_min; if(x.saldo_min>0) extras+=x.saldo_min; } pend+=pendDia(diaBatidas(x.registros)); });
  const sb=document.getElementById("st-banco"); if(sb) sb.textContent=(banco>=0?"+":"-")+fmtHoras(Math.abs(banco));
  const se=document.getElementById("st-extra2"); if(se) se.textContent="+"+fmtHoras(extras);
  const sp=document.getElementById("st-pend"); if(sp) sp.textContent=String(pend);
  const box=document.getElementById("dias-lista");
  // só dias com batida OU falta (esconde fim de semana / dias vazios)
  const vis=dias.filter(x=> (x.registros&&x.registros.length) || x.status==="falta");
  if(!vis.length){ box.innerHTML='<div class="emptywrap"><div class="empty-circle ic">'+SVG.list+'</div>'+
    '<h2 class="empty-h">Nenhum registro ainda</h2><p class="empty-p">Quando você bater o seu ponto, ele aparece aqui — por dia, com os horários.</p>'+
    '<button class="btn-verde-full" style="max-width:280px;margin-top:20px" onclick="voltarHome()"><span class="ic">'+SVG.camera+'</span> Bater meu 1º ponto</button></div>'; return; }
  vis.sort((a,b)=> ordemReg==="recentes" ? (a.data<b.data?1:-1) : (a.data<b.data?-1:1));
  box.innerHTML="";
  vis.forEach(x=>{
    const [Y,M,D]=x.data.split("-");
    const dataLbl=parseInt(D,10)+" de "+(MESES[parseInt(M,10)-1]||"");   // "29 de setembro"
    const cal='<span class="ic cal">'+SVG.calendar+'</span>';
    const b=diaBatidas(x.registros); const temAlgo=ORDER.some(t=>b[t]);
    if(!temAlgo && x.status==="falta"){
      const el=document.createElement("div"); el.className="daycard"; el.onclick=()=>abrirDia(x.data);
      el.innerHTML=`<div class="dh">${cal} ${dataLbl} <span class="falta">Falta</span></div><div class="nreg">Nenhuma batida registrada neste dia.</div>`;
      box.appendChild(el); return;
    }
    const pd=pendDia(b); const completo=ORDER.every(t=>b[t]);
    let badge=""; if(completo) badge='<span class="ok">'+ic('check')+' Dia completo</span>';
      else if(pd>0) badge=`<span class="warn">${ic('alert')} ${pd} pendência${pd>1?"s":""}</span>`;
    let last=-1; ORDER.forEach((t,i)=>{ if(b[t]) last=i; });
    const linhas=ORDER.map((t,i)=>{ const done=!!b[t]; const miss=!done && i<last;
      const val=done?b[t]:(miss?"faltou":"--:--");
      return `<div class="p ${miss?"miss":(!done?"fut":"")}"><span class="lb">${REG_LABELS[t]}</span><span class="tm">${val}</span></div>`; }).join("");
    const el=document.createElement("div"); el.className="daycard tap"; el.onclick=()=>abrirDia(x.data);
    el.innerHTML=`<div class="dh">${cal} ${dataLbl} ${badge}</div><div class="tl">${linhas}</div>`;
    box.appendChild(el);
  });
}

/* =================== BOOT =================== */
async function boot(){
  if("serviceWorker" in navigator){
    try{
      const reg=await navigator.serviceWorker.register("sw.js");
      reg.update().catch(()=>{});                                                             // checa update ao abrir
      document.addEventListener("visibilitychange", ()=>{ if(document.visibilityState==="visible") reg.update().catch(()=>{}); }); // e ao voltar pro 1º plano
      let recarregou=false;                                                                    // quando um SW novo assume, recarrega 1x sozinho
      navigator.serviceWorker.addEventListener("controllerchange", ()=>{ if(recarregou) return; recarregou=true; location.reload(); });
    }catch(e){}
    navigator.serviceWorker.addEventListener("message", e=>{ if(e.data&&e.data.type==="zelia-sync") sincronizarFila(); }); }
  window.addEventListener("online", ()=>{ REDE_OK=true; atualizarRede(); sincronizarFila(); });
  window.addEventListener("offline", atualizarRede);
  setInterval(()=>{ if(online()) sincronizarFila(); }, SYNC_INTERVAL_MS);
  setInterval(tickClock, 1000);
  pintarIconesAuth();   // ícones de linha das telas de entrar
  document.getElementById("in-cpf").addEventListener("input", e=>{ e.target.value=soDigitos(e.target.value).slice(0,11); });
  if(getToken()){ irHome(); } else { go("s-login"); }
}
document.addEventListener("DOMContentLoaded", boot);
