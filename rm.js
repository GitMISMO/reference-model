(function(){
'use strict';
/* ============================================================================
   REFERENCE MODEL EXPLORER, resources.mismo.org/reference-model/
   The MISMO Reference Model made visual: what it is, every container and data point in every Version 3 release,
   how it reads, how it grew, what the next release adds, and a Proposals space for new or revised data points.

   Where things live (the PRIVATE repository GitMISMO/reference-model-data, through the save relay, project key
   "reference-model", after the shared resources.mismo.org sign-in):
     model/model-index.json and model/model-<n>.json    the model in parts under 800 KB each, built by that repository's Rebuild Model job from MISMO's own release files
                         (data dictionary, version comparison report, XML schema) kept beside it in sources/.
                         Read-only here (readable, never writable, in projects.json).
     data/proposals.json proposed new data points and revisions: {docs:{<id>:{...}}}. Saved by this page.
     data/errors.json    page errors (no names): {errors:{<key>:{message, where, count, first, last}}}.

   BEFORE UPLOADING A NEW COPY: download the current file from GitHub first and change that copy.
   Storage keys: tools:reference-model:<name>. Never localStorage.clear().
   Opened anywhere other than resources.mismo.org, or with ?preview=1, it runs as a PREVIEW on a small made-up model
   (preview-model.json) and saves nothing.
   ========================================================================== */
const RELAY_URL='https://rgvdi67cg27o5kcmiytcqbqnrm0hmztx.lambda-url.us-east-1.on.aws';
const PROJECT='reference-model',TOOL='Reference Model Explorer';
const PREVIEW=!!window.MP_PREVIEW;
const BUILD=window.MP_BUILD||'dev';
const LSK=n=>'tools:reference-model:'+n;
function lsGet(n,d){try{const v=localStorage.getItem(LSK(n));return v==null?d:JSON.parse(v)}catch(e){return d}}
function lsSet(n,v){try{if(v==null)localStorage.removeItem(LSK(n));else localStorage.setItem(LSK(n),JSON.stringify(v))}catch(e){}}
function RS(){return window.ResourcesSession||null}
function me(){if(PREVIEW)return {email:'preview@mismo.org',name:'Preview User'};const s=RS()&&RS().current();return s?{email:String(s.email||'').toLowerCase(),name:s.name||s.email}:{email:'',name:''}}
function canEditRM(){return PREVIEW||!!(RS()&&RS().canEdit(PROJECT))}
/* who can edit or withdraw anyone's proposal; everyone else edits only their own */
const ADMINS=['jcritchley@mismo.org','jcritchley@mba.org','vrios@mismo.org','vrios@mba.org'];
function isAdmin(){return PREVIEW||ADMINS.includes(me().email)}
const HEALTH={modelAt:0,modelErr:'',modelBytes:0,propAt:0,propErr:'',propBytes:0,lastSave:0,lastSaveErr:'',since:{}};
function since(k,on){if(on){if(!HEALTH.since[k])HEALTH.since[k]=Date.now();return HEALTH.since[k]}delete HEALTH.since[k];return 0}
function bytes(o){try{return new TextEncoder().encode(JSON.stringify(o)).length}catch(e){return 0}}
const STORE_LIMIT=716800,READ_AMBER=3*1048576,READ_RED=4*1048576;
/* GitHub's hourly limit (CN-014, CN-117): a rate-limit answer pauses every relay call from this page for 5 minutes, or
   until the reset time it gives. Nothing is taken back; a save waits and goes again. */
const PAUSE={until:0,hits:0};
function isRateLimit(e){return !!e&&(e.status===429||e.code==='RATE_LIMITED'||/rate limit exceeded/i.test(String(e.message||'')+' '+String(e.body&&e.body.message||'')))}
function pauseFor(e){const now=Date.now();let t=(e&&e.resetAt)||0;if(!(t>now+1000)||t>now+65*60000)t=now+5*60000;PAUSE.until=Math.max(PAUSE.until,t);PAUSE.hits++}
const paused=()=>PAUSE.until>Date.now();
function rerr(code,msg,status){const e=new Error(msg||code);e.code=code;e.status=status||0;return e}
function call(path,method,body){
 const tok=RS()&&RS().token();
 if(!tok)return Promise.reject(rerr('SIGNED_OUT','Your sign-in has ended.',401));
 if(paused())return Promise.reject(Object.assign(rerr('RATE_LIMITED','Waiting a few minutes.',429),{resetAt:PAUSE.until,local:true}));
 const headers={Authorization:'Bearer '+tok};if(body)headers['Content-Type']='application/json';
 return fetch(RELAY_URL+'/'+PROJECT+path,{method,cache:'no-store',headers,body:body?JSON.stringify(body):undefined}).then(r=>r.json().catch(()=>({})).then(b=>{
  if(r.ok)return b;const e=rerr((b&&b.error)||('HTTP_'+r.status),b&&b.message,r.status);e.body=b;
  if(isRateLimit(e)){const h=r.headers&&r.headers.get('Retry-After');e.resetAt=(b&&(b.resetAt||b.reset))?(typeof(b.resetAt||b.reset)==='number'?((b.resetAt||b.reset)<1e12?(b.resetAt||b.reset)*1000:(b.resetAt||b.reset)):Date.parse(b.resetAt||b.reset)):(h&&!isNaN(+h)?Date.now()+h*1000:0);pauseFor(e)}
  throw e}),()=>{throw rerr('OFFLINE','Could not reach resources.mismo.org',0)})}
const hm=t=>new Date(t).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'});

const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>Number(n).toLocaleString('en-US');
let CUR=10,DRF=11,PREV=10,HASDR=true,CL='',NL='',CEND='',CDATE='',CPAST=false;
let D,N,M,K,A,P,KM={},nc,vb=10;
const KX=i=>(A[i]!=null?KM[i]:K[i])||[];


const isC=i=>i<nc;
const on=(m,d)=>d===true?((m>>CUR&1)||(m>>DRF&1)):d===false?(m>>CUR&1):(m>>(typeof d==='number'?d:vb)&1);
const isNewV=m=>vb>0&&(m>>vb&1)&&!(m>>(vb-1)&1);
const vl=v=>String(v).replace(/\.0$/,'');const VL=b=>vl(D.v[b])+(b===DRF&&HASDR?' Draft':'');const DL=()=>NL+(HASDR?' draft':'');
const defFor=i=>{const w=D.dv&&D.dv[D.v[vb].replace(/\.0$/,'')];return (w&&w[i])||D.def[i]||lastWording(i).t};
/* an item retired before the newest release: the wording from the last release that had it */
function lastWording(i){if(!D.dv)return {t:'',v:''};const ks=Object.keys(D.dv).sort((a,b)=>vcmp(b,a));for(const k of ks){const t=D.dv[k][i];if(t)return {t,v:k}}return {t:'',v:''}}
function vcmp(a,b){const x=a.split('.').map(Number),y=b.split('.').map(Number);for(let k=0;k<3;k++){const d=(x[k]||0)-(y[k]||0);if(d)return d}return 0}
const isNew=m=>(m>>DRF&1)&&!(m>>PREV&1);
const kidsOf=(i,d)=>KX(i).filter(e=>on(e[1],d)&&on(M[e[0]],d));
const sinceV=m=>{for(let b=0;b<12;b++)if(m>>b&1)return D.v[b].replace(/\.0$/,'');return ''};
const kind=i=>{const t=D.dt[i]||'';if(/Enum$/.test(t))return 'Enumerated';return t.replace(/^MISMO/,'').replace(/_Base$/,'').replace(/([a-z])([A-Z])/g,'$1 $2')||'Other'};
const SV={NoteAmount:'350000.00',NoteRatePercent:'6.2500',BaseLoanAmount:'340000.00',LoanIdentifier:'0012345678',FirstName:'Pat',LastName:'Rivera',CityName:'Denver',StateCode:'CO',PostalCode:'80202',AddressLineText:'123 Elm Street',PropertyEstimatedValueAmount:'437500.00',CurrentIncomeMonthlyTotalAmount:'9250.00',InitialPrincipalAndInterestPaymentAmount:'2155.01',LoanMaturityPeriodCount:'360',BorrowerBirthDate:'1985-04-12',ContactPointEmailValue:'pat@example.com',FullName:'Sample Mortgage Company LLC'};
function sample(i){const n=N[i];if(SV[n])return SV[n];const k=kind(i);
 if(k==='Enumerated'){const e=D.enums[n];if(e){const f=e.find(x=>on(x[1])&&x[0]!=='Other')||e[0];return f[0]}return 'Other'}
 return {Amount:'125000.00',Count:'2',Date:'2026-12-12',Datetime:'2026-12-12T08:00:00Z',Indicator:'true',Percent:'6.2500',Identifier:'A1B2C3',String:'Sample text',Code:'01',Year:'2026',Numeric:'1',Value:'Sample','Area Measure':'1850','Linear Measure':'40',Month:'--12',Day:'---12','Volume Measure':'1850','Weight Measure':'1850','Sound Measure':'60','Ordinal Number':'1',Time:'08:00:00','URL':'https://example.com','URI':'urn:example','Sequence Number':'1','Rate':'0.5'}[k]||'Sample'}

/* ---------- load ---------- */
/* The model comes in parts (Dec 15, 2026: one 2.5 MB file was over the 1 MB storage line, and a model near 4.4 MB would
   pass the relay's 6 MB answer limit once base64'd): model/model-index.json {built, parts} and model/model-<n>.json
   {built, part, of, text}, each under 800 KB, written by the Rebuild Model job; the texts joined are the model's JSON.
   Every part must carry the index's built stamp, so a rebuild landing mid-read is caught. model/model.json is read only
   if there is no index (before the first split rebuild). */
async function readFile(p){const b=await call('/file/'+p,'GET');return b&&b.content?JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b.content),c=>c.charCodeAt(0)))):null}
async function readModel(){
 let ix=null;try{ix=await readFile('model/model-index.json')}catch(e){if(!(e&&(e.status===404||/NOT_FOUND/.test(e.code||''))))throw e}
 if(!ix||!ix.parts)return readFile('model/model.json');
 const ps=await Promise.all(Array.from({length:ix.parts},(_,i)=>readFile('model/model-'+(i+1)+'.json')));
 if(ps.some((p,i)=>!p||p.built!==ix.built||p.part!==i+1))throw rerr('MODEL_CHANGING','The model is being rebuilt right now. Reload in a minute.');
 return JSON.parse(ps.map(p=>p.text).join(''))}
async function load(){
 if(PREVIEW){const r=await fetch('preview-model.json',{cache:'no-store'});const d=await r.json();HEALTH.modelAt=Date.now();HEALTH.modelBytes=bytes(d);return d}
 $('#lmsg').textContent='Reading every container and data point';$('#lbar').style.width='35%';
 for(let tries=0;;tries++){
  try{const d=await readModel();if(!d||!d.names)throw rerr('NO_MODEL','The model file is empty.');
   HEALTH.modelAt=Date.now();HEALTH.modelErr='';HEALTH.modelBytes=bytes(d);$('#lbar').style.width='100%';return d}
  catch(e){
   if(isRateLimit(e)&&tries<3){$('#lmsg').textContent='The Explorer is busy for a few minutes and will open by itself at about '+hm(PAUSE.until)+'. Nothing is lost.';await new Promise(r=>setTimeout(r,Math.max(1000,PAUSE.until-Date.now()+2000)));continue}
   if(e&&e.code==='NO_ACCESS'&&RS())RS().signIn({reason:'no-access',toolName:TOOL,gated:true});
   HEALTH.modelErr=e.code||e.message;throw e}}
}

/* which release is current and which is in comment: sources/releases.json, through model.json (D.rel). A release not
   listed there counts as published. Everything that names a release reads these, so a new release needs no page change. */
function fdate(d){const [y,m,dd]=d.split('-').map(Number);return ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][m-1]+' '+dd+', '+y}
function relSetup(){const R=D.rel||{},st=v=>(R[vl(v)]||{}).status||'published',L=D.v.length-1;
 DRF=L;let c=L;while(c>0&&st(D.v[c])!=='published')c--;CUR=c;HASDR=CUR!==DRF;PREV=HASDR?CUR:L-1;
 CL=vl(D.v[CUR]);NL=vl(D.v[DRF]);const rn=R[NL]||{},rc=R[CL]||{};CEND=rn.commentEnds?fdate(rn.commentEnds):'';CDATE=rc.date?fdate(rc.date):'';
 CPAST=!!(HASDR&&rn.commentEnds&&Date.now()>Date.parse(rn.commentEnds+'T23:59:59-05:00'));vb=CUR;
 document.querySelectorAll('.rvN').forEach(e=>e.textContent=NL);document.querySelectorAll('.rvC').forEach(e=>e.textContent=CL);document.querySelectorAll('.rvP').forEach(e=>e.textContent=vl(D.v[PREV]));
 const nb=document.querySelector('[data-hq="draft"]');if(nb)nb.title='What '+NL+' Adds';
 const pub=document.getElementById('pubLink');if(pub){pub.href='https://www.mismo.org/standards-resources/mismo-product/mismo-version-'+CL+'-reference-model';pub.innerHTML='Public '+esc(CL)+' Page&nbsp;→'}
 const dw=document.getElementById('dwarn');if(dw){dw.hidden=!HASDR;dw.textContent=HASDR?NL+' is a draft in public comment'+(CEND?(CPAST?'; its comment period ended '+CEND+'.':' through '+CEND+'.'):'.')+' Its schema is marked for MISMO members and workgroup participants only, and no implementation until it\'s final.':''}
 const sp=document.getElementById('stripeNote');if(sp)sp.textContent=HASDR?' The striped bar is the '+NL+' draft.':'';
 const dt=document.getElementById('draftLede');if(dt)dt.textContent=HASDR?'Everything here is new in the '+NL+' draft, compared with '+CL+'.':'Everything here is new in '+NL+', compared with '+vl(D.v[PREV])+'.';}
/* counts behind the Proposals tips, from the newest release (computed, so they follow new releases) */
let OSC=null;function OS(){if(OSC)return OSC;let lists=0,withOther=0,withDesc=0;for(const t in D.enums){const on=D.enums[t].filter(e=>e[1]>>DRF&1);if(!on.length||IX[t]==null||isC(IX[t]))continue;lists++;if(on.some(e=>e[0]==='Other')){withOther++;const d=IX[t+'OtherDescription'];if(d!=null&&(M[d]>>DRF&1))withDesc++}}return OSC={lists,withOther,withDesc}}
const relStatus=b=>{const r=(D.rel||{})[vl(D.v[b])];if(!r)return '';if(r.status==='published')return (r.label||'Published')+(r.date?', '+fdate(r.date):'');return (r.label||'Draft')+(r.commentEnds?(b===DRF&&CPAST?', comment ended ':' until ')+fdate(r.commentEnds):'')};
const commentLine=()=>HASDR?(CEND?(CPAST?'comment period ended '+CEND:'in public comment until '+CEND):'in public comment'):'';
function prep(){
 relSetup();
 N=D.names;M=D.mask;nc=D.nc;K={};A={};P={};
 for(const k in D.kids)K[+k]=D.kids[k];
 for(const k in D.alias)A[+k]=D.alias[k];
 /* KX(i): the children a container shows, release by release. A container that reuses another's shape (an alias) shows
    that shape's children only in the releases it reused it (D.am), and its own children in releases where it had its
    own (ESCROW_PAID_TO and FEE_PAID_TO until 3.2, PLEDGED_ASSET in 3.0). */
 KM={};for(const k in A){const x=+k,own=K[x]||[],am=D.am?D.am[x]:undefined;if(am===undefined){KM[x]=K[A[x]]||[];continue}
  let ownAny=0;own.forEach(e=>ownAny|=e[1]);const mp=new Map(own.map(e=>[e[0],e[1]]));
  for(const [c,m] of (K[A[x]]||[])){const v=m&am&~ownAny;if(v)mp.set(c,(mp.get(c)||0)|v)}
  KM[x]=[...mp.entries()].map(([c,m])=>[c,m])}
 for(const k in K)for(const [c,m] of K[k])(P[c]=P[c]||[]).push([+k,m]);

 // reverse: alias nodes are parents of their type's kids too (for "used in")
}
const IX={};
let prev,depth;
function bfs(){prev=new Int32Array(N.length).fill(-1);depth=new Int16Array(N.length).fill(-1);const s=IX.MESSAGE;depth[s]=0;const q=[s];
 const pri=['LOANS','PARTIES','COLLATERALS','ASSETS'],pk=(a,b)=>{const x=pri.indexOf(N[a[0]]),y=pri.indexOf(N[b[0]]);return (x<0?9:x)-(y<0?9:y)};
 for(let h=0;h<q.length;h++){const x=q[h];let L=KX(x);if(N[x]==='DEAL')L=L.slice().sort(pk);for(const [c,m] of L){if(!(on(m,true)))continue;if(depth[c]<0){depth[c]=depth[x]+1;prev[c]=x;q.push(c)}}}}
function pathTo(i){const p=[];for(let x=i;x>=0;x=prev[x])p.unshift(x);return p}

/* ---------- XML helpers ---------- */
function hl(s,cls){return esc(s).replace(/(&lt;\/?)([A-Za-z_:0-9]+)/g,(m,a,b)=>a+'<span class="'+(/^[A-Z0-9_]+$/.test(b)?'tg':'dpn')+'">'+b+'</span>')
 .replace(/ ([A-Za-z:]+)=&quot;(.*?)&quot;/g,' <span class="at">$1</span>=<span class="va">&quot;$2&quot;</span>')
 .replace(/&gt;([^&<]+)&lt;/g,'&gt;<span class="va">$1</span>&lt;')}
function shapeLines(i,pc,d){const g=D.chc[A[i]??i]||[],pick=new Map();
 const ks=kidsOf(i,d).filter(([c])=>{const n=N[c];if(n==='REFERENCE')return false;for(let gi=0;gi<g.length;gi++){const o=g[gi].findIndex(x=>x.split('|').includes(n));if(o<0)continue;if(pick.has(gi)&&pick.get(gi)!==o)return false;pick.set(gi,o)}return true}).slice(0,6);
 const L=xmlFor(pc,null),k=pc.length;
 if(!ks.length){const o=L[k-1];L.splice(k-1,2,[o[0],o[1].replace(/>$/,'/>')]);return L}
 L.splice(k,0,...ks.map(([c])=>isC(c)?[k,'<'+N[c]+'/>']:[k,'<'+N[c]+'>'+sample(c)+'</'+N[c]+'>']));return L}
function xmlFor(path,leaf){ // path: indices of containers; leaf: dp index or null
 const L=[];path.forEach((x,d)=>{const ns=(d===0&&x===IX.MESSAGE)?' xmlns="http://www.mismo.org/residential/2009/schemas"':'';const at=(D.att[A[x]??x]||D.att[x]||[]).includes('SequenceNumber')?' SequenceNumber="1"':'';L.push([d,'<'+N[x]+ns+at+'>'])});
 if(leaf!=null)L.push([path.length,'<'+N[leaf]+'>'+sample(leaf)+'</'+N[leaf]+'>']);
 for(let d=path.length-1;d>=0;d--)L.push([d,'</'+N[path[d]]+'>']);
 return L}
const linesHTML=L=>L.map(([d,t])=>'<div style="padding-left:'+(d*14)+'px">'+hl(t)+'</div>').join('');
const linesText=L=>L.map(([d,t])=>'  '.repeat(d)+t).join('\n');
function copyBtn(el,txt){el.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(txt);el.textContent='Copied'}catch(e){el.textContent='Copy blocked'}setTimeout(()=>el.textContent='Copy',1600)})}

/* ---------- KPI ---------- */
const kpi=(l,v,s)=>'<div class="kpi"><span>'+esc(l)+'</span><b>'+esc(v)+'</b><small>'+esc(s||'')+'</small></div>';
function count(b,cont){let n=0;for(let i=cont?0:nc;i<(cont?nc:N.length);i++)if(M[i]>>b&1&&i!==IX.MESSAGE)n++;return n}   /* MISMO's dictionaries don't count MESSAGE, the root, as a container */
function enumCount(b){let n=0;for(const t in D.enums)for(const e of D.enums[t])if(e[1]>>b&1)n++;return n}

/* =================== EXPLORE =================== */
let stack=[],sel=null,raf=0,parts=[],t0=0,hov=-1,lastW=0;
const svg=$('#orb');
function setStack(s,selIdx){stack=s;sel=selIdx??s[s.length-1];draw();crumbs();insp();kpiEx()}
function crumbs(){$('#crumbs').innerHTML=stack.map((x,i)=>(i?'<i>/</i>':'')+'<button type="button" data-c="'+i+'"'+(i===stack.length-1?' aria-current="true"':'')+'>'+esc(N[x])+'</button>').join('')}
$('#crumbs').addEventListener('click',e=>{const b=e.target.closest('[data-c]');if(!b)return;const i=+b.dataset.c;setStack(stack.slice(0,i+1))});

function go(i){ // navigate to node i from current view
 const f=stack[stack.length-1];
 if(isC(i)&&kidsOf(i).length){setStack(stack.concat(i))}
 else{sel=i;markSel();insp()}
}
/* shorten a label to fit px, measured with the real font (capitals and bold run wider than a fixed estimate) */
let FITC=null;function fit(t,px,fs,bold){t=String(t);try{FITC=FITC||document.createElement('canvas').getContext('2d');FITC.font=(bold?'600 ':'')+fs+'px "IBM Plex Sans", -apple-system, "Segoe UI", sans-serif';if(FITC.measureText(t).width<=px)return t;let n=t.length-1;while(n>2&&FITC.measureText(t.slice(0,n)+'…').width>px)n--;return t.slice(0,n)+'…'}catch(e){const max=Math.max(3,Math.floor(px/(fs*.66)));return t.length>max?t.slice(0,max-1)+'…':t}}
function draw(){
 cancelAnimationFrame(raf);parts=[];
 const W=$('#orbw').clientWidth;lastW=W;if(!W)return;
 const H=Math.round(Math.max(360,Math.min(W*.94,880)));
 const R=Math.min(W,H)/2-4,cx=W/2,cy=H/2;
 svg.setAttribute('viewBox','0 0 '+W+' '+H);svg.style.height=H+'px';
 const f=stack[stack.length-1];
 let ks=kidsOf(f);ks.sort((a,b)=>(isC(b[0])-isC(a[0]))||N[a[0]].localeCompare(N[b[0]]));
 const n=ks.length;
 const g2=ks.map(e=>isC(e[0])?kidsOf(e[0]):[]);
 const G=g2.reduce((s,a)=>s+a.length,0);
 const two=n<=30&&R>=230&&G>0&&G<=700;
 const core=R*(two?.13:.17),R1=two?R*.53:R*.56,R2=R*.66;
 let s='<defs><radialGradient id="cg" cx="40%" cy="35%"><stop offset="0" stop-color="#3987e5"/><stop offset="1" stop-color="#0d314c"/></radialGradient><filter id="gl" x="-1" y="-1" width="3" height="3"><feGaussianBlur stdDeviation="3.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>';
 // stars
 let seed=f*9301+49297;const rnd=()=>(seed=(seed*9301+49297)%233280)/233280;
 for(let i=0;i<70;i++)s+='<circle class="tw" cx="'+(rnd()*W).toFixed(1)+'" cy="'+(rnd()*H).toFixed(1)+'" r="'+(rnd()*1.2+.3).toFixed(2)+'" fill="#a9d8f3" style="animation-delay:'+(rnd()*4).toFixed(2)+'s"/>';
 s+='<circle cx="'+cx+'" cy="'+cy+'" r="'+R1+'" fill="none" stroke="rgba(116,191,235,.16)"/>';
 s+='<circle class="spin" style="transform-origin:'+cx+'px '+cy+'px" cx="'+cx+'" cy="'+cy+'" r="'+(two?R2:R1+14)+'" fill="none" stroke="rgba(116,191,235,.22)" stroke-dasharray="2 7"/>';
 // angles
 const W0=ks.map((e,i)=>two?Math.max(1,g2[i].length):1),T0=W0.reduce((a,b)=>a+b,0)||1;const W8=W0.map(w=>.6/n+.4*w/T0),TW=1;
 let acc=0;const ang=W8.map(w=>{const a=-Math.PI/2+(acc+w/2)/TW*2*Math.PI;acc+=w;return a});
 const spans=W8.map(w=>w/TW*2*Math.PI);
 const P1=ang.map(a=>[cx+R1*Math.cos(a),cy+R1*Math.sin(a)]);
 let links='',l2='',n2='',n1='';
 const spacing1=2*Math.PI*R1/Math.max(n,1);
 const fs1=two?Math.max(9,Math.min(12,spacing1*.55)):Math.max(7.5,Math.min(12,spacing1*.78));
 const showL1=spacing1>=6.5;
 const showG=two&&G<=700,showL2=two&&R>=260;
 ks.forEach(([c,m],i)=>{
  const [x,y]=P1[i],a=ang[i],cont=isC(c),nw=isNewV(m)||isNewV(M[c]);
  const col=nw?'#ff9a6b':cont?'#74bfeb':'#3987e5';
  const d=i*Math.min(22,900/n);
  links+='<path data-b="'+i+'" class="draw" pathLength="1" style="animation-delay:'+d+'ms" d="M'+cx+','+cy+'L'+x.toFixed(1)+','+y.toFixed(1)+'" stroke="'+(nw?'rgba(255,154,107,.5)':'rgba(116,191,235,.32)')+'" stroke-width="1" fill="none"/>';
  parts.push({a:[cx,cy],c:[(cx+x)/2,(cy+y)/2],b:[x,y],sp:.25+((i*37)%17)/40,t:((i*53)%100)/100,b0:i});
  if(showG&&g2[i].length){
   const m2=g2[i].length,st=a-spans[i]/2;
   const sp2=spans[i]*R2/m2,lab2=showL2&&sp2>=8.5;
   g2[i].forEach(([c2,mm],j)=>{
    const a2=st+spans[i]*(j+.5)/m2,x2=cx+R2*Math.cos(a2),y2=cy+R2*Math.sin(a2),cc=isC(c2),nw2=isNewV(mm)||isNewV(M[c2]);
    const qx=cx+(R1+R2)/2*Math.cos(a),qy=cy+(R1+R2)/2*Math.sin(a);
    l2+='<path data-b="'+i+'" class="draw" pathLength="1" style="animation-delay:'+(d+250)+'ms" d="M'+x.toFixed(1)+','+y.toFixed(1)+'Q'+qx.toFixed(1)+','+qy.toFixed(1)+' '+x2.toFixed(1)+','+y2.toFixed(1)+'" stroke="'+(nw2?'rgba(255,154,107,.45)':'rgba(116,191,235,.16)')+'" fill="none"/>';
    if(m2<=40&&G<=260)parts.push({a:[x,y],c:[qx,qy],b:[x2,y2],sp:.35+((j*29)%13)/35,t:((j*41+i*7)%100)/100,b0:i,s:1});
    let deg=a2*180/Math.PI,flip=Math.cos(a2)<0;if(flip)deg+=180;
    const f2=Math.max(7.5,Math.min(10.5,sp2*.8));const lab=lab2?'<text transform="rotate('+deg.toFixed(2)+')" x="'+(flip?-7:7)+'" dy=".35em" text-anchor="'+(flip?'end':'start')+'" font-size="'+f2.toFixed(1)+'" fill="'+(nw2?'#ffc2a6':cc?'#a9d8f3':'#8fb6dd')+'" fill-opacity=".9">'+esc(fit(N[c2],R*.34-12,f2))+'</text>':'';
    n2+='<g data-b="'+i+'" class="pop" style="--dx:'+(cx-.2*x2).toFixed(1)+'px;--dy:'+(cy-.2*y2).toFixed(1)+'px;animation-delay:'+(d+320)+'ms"><g class="nd" data-i="'+c2+'" data-p="'+c+'" role="button" tabindex="-1" aria-label="'+esc(N[c2])+'" transform="translate('+x2.toFixed(1)+','+y2.toFixed(1)+')"><title>'+esc(N[c2])+'</title><circle r="7" fill="transparent"/><circle r="'+(cc?2.8:2)+'" fill="'+(nw2?'#ff9a6b':cc?'#a9d8f3':'#3987e5')+'"/>'+lab+'</g></g>';
   });
  }
  let deg=a*180/Math.PI,flip=Math.cos(a)<-1e-6;if(flip)deg+=180;
  let lab='';
  if(showL1){
   if(two){const room=R1-core-34,f1=Math.max(8.5,Math.min(fs1,room/(N[c].length*.62)));lab='<text transform="rotate('+deg.toFixed(2)+')" x="'+(flip?13:-13)+'" dy=".35em" text-anchor="'+(flip?'start':'end')+'" font-size="'+f1.toFixed(1)+'" font-weight="600" fill="'+(nw?'#ffc2a6':'#e9f4fb')+'">'+esc(fit(N[c],room,f1))+'</text>'}
   else{const room=R-R1-14;lab='<text transform="rotate('+deg.toFixed(2)+')" x="'+(flip?-10:10)+'" dy=".35em" text-anchor="'+(flip?'end':'start')+'" font-size="'+fs1.toFixed(1)+'" font-weight="'+(cont?600:400)+'" fill="'+(nw?'#ffc2a6':cont?'#e9f4fb':'#bcdaf7')+'">'+esc(fit(N[c],room,fs1))+'</text>'}
  }
  const r=cont?(two?7.5:Math.max(3.2,Math.min(6.5,spacing1*.32))):(two?5:Math.max(2.4,Math.min(4.5,spacing1*.26)));
  const nk=cont?kidsOf(c).length:0;
  n1+='<g data-b="'+i+'" class="pop" style="--dx:'+(cx-.2*x).toFixed(1)+'px;--dy:'+(cy-.2*y).toFixed(1)+'px;animation-delay:'+(d+80)+'ms"><g class="nd" data-i="'+c+'" role="button" tabindex="0" aria-label="'+esc(N[c])+(cont?', container with '+nk+' items':', data point')+'" transform="translate('+x.toFixed(1)+','+y.toFixed(1)+')"><title>'+esc(N[c])+'</title><circle r="'+Math.max(10,r+5)+'" fill="transparent"/>'+(c===sel?'<circle class="selring" r="'+(r+2)+'" fill="none" stroke="#fff"/>':'')+'<circle class="h" r="'+r.toFixed(1)+'" fill="'+col+'" filter="url(#gl)"'+(cont&&nk?' stroke="#fff" stroke-opacity=".55" stroke-width="1.2"':'')+'/>'+lab+'</g></g>';
 });
 s+='<g>'+l2+links+'</g><g id="pt"></g><g>'+n2+n1+'</g>';
 // core
 const cn=N[f],cfs=Math.max(9,Math.min(17,core*1.5/(cn.length*.62)));
 const nC=ks.filter(e=>isC(e[0])).length,nD=n-nC;
 const up=stack.length>1,par=up?N[stack[stack.length-2]]:'';
 s+='<g class="nd core'+(up?'':' top')+'" data-i="'+f+'" data-core="1" '+(up?'role="button" tabindex="0" aria-label="'+esc(cn)+', step back out to '+esc(par)+'"':'aria-label="'+esc(cn)+', the top of the model"')+' transform="translate('+cx+','+cy+')"><title>'+(up?'Step back out to '+esc(par):'The top of the model. Click a branch to step in.')+'</title><circle r="'+(core+10)+'" fill="rgba(116,191,235,.08)"/><circle r="'+core+'" fill="url(#cg)" stroke="#74bfeb" stroke-width="1.6" filter="url(#gl)"/><text text-anchor="middle" dy="'+(stack.length>1?'-.1em':'.35em')+'" font-size="'+cfs.toFixed(1)+'" font-weight="700" fill="#fff">'+esc(cn)+'</text>'+(stack.length>1?'<text text-anchor="middle" dy="1.5em" font-size="'+Math.max(9,cfs*.62).toFixed(1)+'" fill="#a9d8f3">↑ step back</text>':'')+'</g>';
 svg.innerHTML=s;
 svg.classList.remove('hl');
 // particles
 const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
 if(parts.length>160)parts=parts.filter((p,i)=>!p.s||i%3===0).slice(0,160);
 const pg=svg.querySelector('#pt');
 pg.innerHTML=parts.map(p=>'<circle r="'+(p.s?1.3:1.9)+'" fill="#fff" data-b="'+p.b0+'"/>').join('');
 const els=[...pg.children];t0=performance.now();
 if(reduce){pg.innerHTML='';return}
 let last=t0;
 const step=now=>{const dt=Math.min(.05,(now-last)/1000);last=now;const fade=Math.min(1,Math.max(0,(now-t0-700)/600));
  for(let k=0;k<parts.length;k++){const p=parts[k];p.t+=p.sp*dt*.6;if(p.t>1)p.t-=1;const t=p.t,u=1-t;
   const x=u*u*p.a[0]+2*u*t*p.c[0]+t*t*p.b[0],y=u*u*p.a[1]+2*u*t*p.c[1]+t*t*p.b[1];
   const e=els[k];e.setAttribute('cx',x.toFixed(1));e.setAttribute('cy',y.toFixed(1));e.setAttribute('opacity',(Math.sin(Math.PI*t)*.85*fade).toFixed(2))}
  raf=requestAnimationFrame(step)};
 raf=requestAnimationFrame(step);
}
function markSel(){svg.querySelectorAll('.selring').forEach(e=>e.remove());const g=svg.querySelector('.nd[data-i="'+sel+'"]:not([data-core]):not([data-p])');if(g){const r=+g.querySelector('circle.h')?.getAttribute('r')||5;g.insertAdjacentHTML('afterbegin','<circle class="selring" r="'+(r+2)+'" fill="none" stroke="#fff"/>')}}
svg.addEventListener('click',e=>{const g=e.target.closest('.nd');if(!g)return;const i=+g.dataset.i;
 if(g.dataset.core){if(stack.length>1){const old=stack[stack.length-1];setStack(stack.slice(0,-1),old)}else{sel=i;insp();/* at the top there's nowhere to step back to: show where to click instead */svg.classList.remove('nudge');void svg.getBoundingClientRect();svg.classList.add('nudge');clearTimeout(svg._nt);svg._nt=setTimeout(()=>svg.classList.remove('nudge'),1700)}return}
 if(g.dataset.p){const p=+g.dataset.p;if(isC(i)&&kidsOf(i).length)setStack(stack.concat(p,i));else{stack=stack.concat(p);sel=i;draw();crumbs();insp()}return}
 go(i)});
svg.addEventListener('keydown',e=>{if(e.key!=='Enter'&&e.key!==' ')return;const g=e.target.closest('.nd');if(g){e.preventDefault();g.dispatchEvent(new MouseEvent('click',{bubbles:true}))}});
svg.addEventListener('pointerover',e=>{const g=e.target.closest('[data-b]');if(!g||g.querySelector('[data-p]'))return;const b=g.dataset.b;if(b===hov)return;hov=b;svg.classList.add('hl');svg.querySelectorAll('.on').forEach(x=>x.classList.remove('on'));svg.querySelectorAll('[data-b="'+b+'"]').forEach(x=>x.classList.add('on'))});
svg.addEventListener('pointerleave',()=>{hov=-1;svg.classList.remove('hl')});
svg.addEventListener('pointerout',e=>{if(!e.relatedTarget||!e.relatedTarget.closest||!e.relatedTarget.closest('[data-b]')){hov=-1;svg.classList.remove('hl')}});

function insp(){
 const i=sel,cont=isC(i),m=M[i],f=stack[stack.length-1];
 const pathIdx=stack.includes(i)?stack.slice(0,stack.indexOf(i)+1):stack.concat(i);
 const tags=[cont?'<span class="tag t-ct">Container</span>':'<span class="tag t-dp">Data Point</span>'];
 if(!cont&&kind(i)==='Enumerated')tags.push('<span class="tag t-en">Enumerated</span>');
 if(!cont)tags.push('<span class="tag t-v">'+esc(kind(i))+'</span>');
 if(sinceV(m))tags.push('<span class="tag t-v">Since '+esc(sinceV(m))+'</span>');else if(i===IX.MESSAGE)tags.push('<span class="tag t-v">Root</span>');
 if(isNewV(m))tags.push('<span class="tag t-new">New in '+esc(VL(vb))+'</span>');
 if(m&&!(m>>DRF&1))tags.push('<span class="tag t-v">Retired after '+esc(lastV(m))+'</span>');
 if(A[i]!=null)tags.push('<span class="tag t-v">Uses '+esc(N[A[i]])+'</span>');
 let h='<div class="itags">'+tags.join('')+'</div><h2>'+esc(N[i])+'</h2>';
 if(pathIdx.length>1)h+='<div class="xp">'+pathIdx.map((x,k)=>k===pathIdx.length-1?'<b>'+esc(N[x])+'</b>':esc(N[x])).join(' / ')+'</div>';
 const lw=!D.def[i]?lastWording(i):null;const def=(defFor(i)+(lw&&lw.t&&defFor(i)===lw.t&&!(D.dv[D.v[vb].replace(/\.0$/,'')]||{})[i]?(M[i]>>DRF&1?' (From the '+lw.v+' dictionary; later dictionaries don\'t define it.)':' (As worded in '+lw.v+', the last release that had it.)'):''))||(m&&!(m>>DRF&1)?'This item was retired before any release whose dictionary is loaded here.':'')||(i===IX.MESSAGE?'The root of every MISMO XML document. It carries deal sets, document sets, relationships and system signatures.':'');
 h+=def?'<p class="def" style="margin-top:10px">'+esc(def)+'</p>':'';
 const parents=(P[i]||[]).filter(e=>on(e[1]));
 const uniqP=[...new Set(parents.map(e=>e[0]))].sort((a,b)=>N[a].localeCompare(N[b]));
 if(cont){const ks=kidsOf(i),kc=ks.filter(e=>isC(e[0])),kd=ks.filter(e=>!isC(e[0]));
  h+='<div class="facts"><div><b>'+fmt(kc.length)+'</b><span>Containers inside</span></div><div><b>'+fmt(kd.length)+'</b><span>Data points inside</span></div>'+(i===IX.MESSAGE?'<div><b>Root</b><span>Every message starts here</span></div><div><b>'+fmt(count(vb,false))+'</b><span>Data points below it</span></div>':'<div><b>'+fmt(D.xc[i]||0)+'</b><span>Places it appears</span></div><div><b>'+fmt(uniqP.length)+'</b><span>Parent containers</span></div>')+'</div>';
  const at=D.att[A[i]??i]||D.att[i];if(at&&at.length)h+='<h3>Attributes</h3><div class="chips">'+at.map(a=>'<span>'+esc(a)+'</span>').join('')+'</div>';
  const az=(a,b)=>N[a[0]].localeCompare(N[b[0]]);if(ks.length)h+='<h3>Inside '+esc(N[i])+'</h3><div class="chips">'+kc.slice().sort(az).concat(kd.slice().sort(az)).map(([c,mm])=>'<button type="button" data-go="'+c+'" class="'+(isC(c)?'':'dp')+(isNewV(mm)||isNewV(M[c])?' nw':'')+'">'+esc(N[c])+'</button>').join('')+'</div>';
 }else{
  const e=(D.enums[N[i]]||[]).filter(x=>on(x[1]));
  h+='<div class="facts"><div><b>'+esc(kind(i))+'</b><span>Data type</span></div><div><b>'+fmt(D.xc[i]||0)+'</b><span>Places it appears</span></div>'+(e.length?'<div><b>'+fmt(e.length)+'</b><span>Allowed values</span></div>':'')+'<div><b>'+fmt(uniqP.length)+'</b><span>Containers that hold it</span></div></div>';
  if(e.length)h+='<h3>Allowed Values</h3><div class="chips">'+e.map(x=>'<span class="ev'+(isNewV(x[1])?' nw':'')+'">'+esc(x[0])+'</span>').join('')+'</div>';
 }
 if(uniqP.length&&i!==IX.MESSAGE)h+='<h3>Found Inside</h3><div class="chips">'+uniqP.slice(0,60).map(p=>'<button type="button" data-up="'+p+'">'+esc(N[p])+'</button>').join('')+(uniqP.length>60?'<span>+'+(uniqP.length-60)+' more</span>':'')+'</div>';
 const pc=cont?pathIdx:pathIdx.slice(0,-1);
 const L=cont?shapeLines(i,pc):xmlFor(pc,i);
 if(vb<10)h+='<p class="def" style="font-size:13px;margin:14px 0 0;color:#a6c5d9">XML here follows the '+NL+' schema\'s rules. Older schemas weren\'t checked.</p>';
 h+='<div class="cbar"><h3>XML Shape'+(cont&&kidsOf(i).length>6?' · Sample of '+kidsOf(i).length:'')+'</h3><button type="button" class="copy" id="cp">Copy</button></div><div class="code">'+linesHTML(L)+'</div>';
 const el=$('#insp');el.innerHTML=h;copyBtn($('#cp'),linesText(L));
}
$('#insp').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
 if(b.dataset.go){go(+b.dataset.go)}
 else if(b.dataset.up){const p=+b.dataset.up;const pp=pathToV(p,vb);if(pp[0]===IX.MESSAGE)setStack(pp,sel)}});
const PV={};function bfsV(b){if(PV[b])return PV[b];const pr=new Int32Array(N.length).fill(-1),dp=new Int16Array(N.length).fill(-1);const s=IX.MESSAGE;dp[s]=0;const q=[s];
 const pri=['LOANS','PARTIES','COLLATERALS','ASSETS'],pk=(a,c)=>{const x=pri.indexOf(N[a[0]]),y=pri.indexOf(N[c[0]]);return (x<0?9:x)-(y<0?9:y)};
 for(let h=0;h<q.length;h++){const x=q[h];let L=KX(x);if(N[x]==='DEAL')L=L.slice().sort(pk);for(const [c,m] of L){if(!(m>>b&1)||!(M[c]>>b&1))continue;if(dp[c]<0){dp[c]=dp[x]+1;pr[c]=x;q.push(c)}}}
 let md=0;for(let i=nc;i<N.length;i++)if(M[i]>>b&1&&dp[i]+1>md)md=dp[i]+1;return PV[b]={pr,dp,md}}
function pathToV(i,b){const {pr}=bfsV(b);const p=[];for(let x=i;x>=0;x=pr[x])p.unshift(x);return p[0]===IX.MESSAGE?p:[]}
const maxDepthV=b=>bfsV(b).md;
const lastV=m=>{for(let b=11;b>=0;b--)if(m>>b&1)return D.v[b].replace(/\.0$/,'');return ''};
function vstrip(){const cn=b=>count(b,false);$('#vstrip').innerHTML=D.v.map((v,b)=>'<button type="button" data-vb="'+b+'" aria-pressed="'+(b===vb)+'"'+(b===DRF&&HASDR?' class="dr"':'')+' title="'+fmt(cn(b))+' data points"><span>'+v.replace(/\.0$/,'')+'</span><small>'+(b===CUR?'Current':b===DRF&&HASDR?'Draft':fmt(cn(b)))+'</small></button>').join('');
 const on1=$('#vstrip [aria-pressed=true]');if(on1)on1.scrollIntoView({block:'nearest',inline:'nearest'})}
function setVersion(b){vb=b;let st=[stack[0]];for(let k=1;k<stack.length;k++){const x=stack[k],pa=stack[k-1];const e=KX(pa).find(e=>e[0]===x);if(e&&(e[1]>>b&1)&&(M[x]>>b&1))st.push(x);else break}
 let s2=sel;if(!(M[s2]>>b&1)||(!st.includes(s2)&&!kidsOf(st[st.length-1]).some(e=>e[0]===s2)))s2=st[st.length-1];vstrip();setStack(st,s2)}
$('#vstrip').addEventListener('click',e=>{const b=e.target.closest('[data-vb]');if(b)setVersion(+b.dataset.vb)});
function kpiEx(){if(!stack.length)return;const f=stack[stack.length-1],ks=kidsOf(f),nC=ks.filter(e=>isC(e[0])).length,r=reach(f);
 $('#ek').innerHTML=kpi('You Are In',N[f],'level '+stack.length+' of up to '+maxDepthV(vb))+kpi('Directly Inside',fmt(nC)+' · '+fmt(ks.length-nC),'containers · data points')+kpi('Data Points Below',fmt(r),'everything nested under '+N[f])+kpi('Showing',VL(vb),vb===CUR?'the current published release':vb===DRF&&HASDR?commentLine():(D.dv&&D.dv[D.v[vb].replace(/\.0$/,'')]?'definitions as worded in that release':'definitions in the newest release\'s wording'))}
const RC={};function reach(f,d){const k=f+'|'+(d===undefined?vb:d);if(RC[k]!=null)return RC[k];const seen=new Uint8Array(N.length),q=[f];seen[f]=1;let n=0;for(let h=0;h<q.length;h++){for(const [c,m] of KX(q[h])){if(seen[c]||!on(m,d)||!on(M[c],d))continue;seen[c]=1;if(isC(c))q.push(c);else n++}}return RC[k]=n}
let maxDepth=0;

/* search */
let hitList=[],hitOn=0;
const q=$('#q'),hits=$('#hits');
function search(t,limit,onlyDp){t=t.trim().toLowerCase().replace(/[\s_]+/g,'');if(t.length<2)return[];const a=[],b=[];
 for(let i=onlyDp?nc:0;i<N.length;i++){if(!on(M[i],true)||depth[i]<0)continue;const n=N[i].toLowerCase().replace(/_/g,'');const k=n.indexOf(t);if(k===0)a.push(i);else if(k>0)b.push(i);if(a.length>=limit)break}
 return a.sort((x,y)=>N[x].length-N[y].length).concat(b.sort((x,y)=>N[x].length-N[y].length)).slice(0,limit)}
q.addEventListener('input',()=>{hitList=searchAny(q.value,40);hitOn=0;renderHits()});
function searchAny(t,limit){t=t.trim().toLowerCase().replace(/[\s_]+/g,'');if(t.length<2)return[];const a=[],b=[];for(let i=0;i<N.length;i++){if(!M[i])continue;const n=N[i].toLowerCase().replace(/_/g,'');const k=n.indexOf(t);if(k===0)a.push(i);else if(k>0)b.push(i)}
 return a.sort((x,y)=>N[x].length-N[y].length).concat(b.sort((x,y)=>N[x].length-N[y].length)).slice(0,limit)}
function renderHits(){if(!hitList.length){hits.hidden=true;return}hits.hidden=false;hits.innerHTML=hitList.map((i,k)=>'<button type="button" data-h="'+i+'" class="'+(k===hitOn?'on':'')+'">'+esc(N[i])+'<small>'+(isC(i)?'Container':'Data point')+(!(M[i]>>vb&1)?' · not in '+esc(VL(vb)):'')+'</small></button>').join('')}
function pick(i){hits.hidden=true;q.value='';if(!(M[i]>>vb&1)){let b=DRF;while(b>0&&!(M[i]>>b&1))b--;vb=b;vstrip()}let p=pathToV(i,vb);if(!p.length)return;if(isC(i)&&kidsOf(i).length)setStack(p);else setStack(p.slice(0,-1),i);$('#orbw').scrollIntoView({behavior:'smooth',block:'nearest'})}
hits.addEventListener('click',e=>{const b=e.target.closest('[data-h]');if(b)pick(+b.dataset.h)});
q.addEventListener('keydown',e=>{if(hits.hidden)return;if(e.key==='ArrowDown'){hitOn=Math.min(hitList.length-1,hitOn+1);renderHits();e.preventDefault()}else if(e.key==='ArrowUp'){hitOn=Math.max(0,hitOn-1);renderHits();e.preventDefault()}else if(e.key==='Enter'){pick(hitList[hitOn]);e.preventDefault()}else if(e.key==='Escape'){hits.hidden=true}});
document.addEventListener('click',e=>{if(!e.target.closest('.findbox'))hits.hidden=true});
const ro=new ResizeObserver(()=>{const w=$('#orbw').clientWidth;if(w&&Math.abs(w-lastW)>8)draw()});

/* =================== FIND =================== */
const PICKS=['AddressLineText','BorrowerBirthDate','CityName','CurrentIncomeMonthlyTotalAmount','FirstName','LienPriorityType','LoanIdentifier','LoanPurposeType','MortgageType','NoteAmount','NoteRatePercent','PartyRoleType','PropertyEstimatedValueAmount'];
let fSel=null;
function fList(){const t=$('#fq').value;let L=t.trim().length>=2?search(t,200,true):PICKS.map(n=>IX[n]).filter(i=>i!=null);
 $('#fcount').textContent=t.trim().length>=2?(L.length>=200?'First 200 matches':fmt(L.length)+' matches'):'Popular data points, or search all '+fmt(count(DRF,false))+' ('+DL()+' included)';
 $('#fres').innerHTML=L.map(i=>{const p=pathTo(i);return '<button type="button" data-f="'+i+'"'+(i===fSel?' aria-current="true"':'')+'>'+esc(N[i])+'<small>'+esc(N[p[p.length-2]]||'')+(isNew(M[i])?' · '+DL():'')+'</small></button>'}).join('')}
$('#fq').addEventListener('input',fList);
$('#fres').addEventListener('click',e=>{const b=e.target.closest('[data-f]');if(b){fSel=+b.dataset.f;fList();fDet()}});
function fDet(){const i=fSel,p=pathTo(i),m=M[i];
 const e=(D.enums[N[i]]||[]).filter(x=>on(x[1],true));
 const pe=(P[i]||[]).filter(x=>on(x[1],true));const pnew=new Set(pe.filter(x=>isNew(x[1])).map(x=>x[0]));const parents=[...new Set(pe.map(x=>x[0]))].sort((a,b)=>N[a].localeCompare(N[b]));
 let h='<div class="ftags"><span class="tag">'+esc(kind(i))+'</span><span class="tag">Since '+esc(sinceV(m))+'</span>'+(e.length?'<span class="tag en">'+fmt(e.length)+' allowed values</span>':'')+'<span class="tag">'+fmt(D.xc[i])+' places in the schema</span>'+(isNew(m)?'<span class="tag nw">New in '+esc(NL)+(HASDR?' Draft':'')+'</span>':'')+'</div>';
 h+='<h2>'+esc(N[i])+'</h2><p class="def">'+esc(D.def[i]||'')+'</p>';
 h+='<h3>Shortest Path From MESSAGE · '+(p.length)+' Levels</h3>'+((D.xc[i]||0)>1?'<p class="sv" style="margin:-4px 0 8px">'+esc(N[i])+' can appear in '+fmt(D.xc[i])+' places. This is the shortest route to it.</p>':'')+'<div class="nest">';
 let inner='<div class="nb leaf" style="--i:'+(p.length-1)+'"><span>'+esc(N[i])+'</span><b>'+esc(sample(i))+'</b></div>';
 for(let k=p.length-2;k>=0;k--)inner='<div class="nb" style="--i:'+k+'"><span>'+esc(N[p[k]])+'</span>'+inner+'</div>';
 h+=inner+'</div>';
 const L=xmlFor(p.slice(0,-1),i);
 h+='<div class="lbar2"><h3>XML</h3><button class="btn" type="button" id="fcp">Copy</button></div><div class="lcode">'+linesHTML(L)+'</div><div class="sv">Sample value for illustration. This XML validates against the '+NL+' schema.</div>';
 if(e.length)h+='<h3>Allowed Values</h3><div class="lchips">'+e.map(x=>'<span class="'+(isNew(x[1])?'nw':'')+'">'+esc(x[0])+'</span>').join('')+'</div>';
 if(parents.length>1)h+='<h3>Also Held By '+fmt(parents.length)+' Containers</h3><div class="lchips">'+parents.map(x=>'<span'+(pnew.has(x)?' class="nw" title="New in '+DL()+'"':'')+'>'+esc(N[x])+'</span>').join('')+'</div>';
 h+='<div style="margin-top:18px"><button class="btn" type="button" id="fex">See It in the Explorer&nbsp;→</button></div>';
 $('#fdet').innerHTML=h;copyBtn($('#fcp'),linesText(L));
 $('#fex').addEventListener('click',()=>{goPage('explore');setTimeout(()=>pick(i),50)});
 $('#fk').innerHTML=kpi('Data Points to Search',fmt(count(DRF,false)),HASDR?CL+' plus the '+NL+' draft':'in '+NL)+kpi('This Path',p.length+' levels','MESSAGE down to '+N[i])+kpi('Places It Appears',fmt(D.xc[i]),'distinct paths in the schema')+kpi('Containers That Hold It',fmt(parents.length),'parents in the model');
}

/* =================== READS =================== */
const XS=[
 [0,'<LOAN SequenceNumber="1" LoanRoleType="SubjectLoan" xlink:label="LOAN_1">','A Container With Attributes','LOAN is a container: capitals, holding other things. LoanRoleType says which loan this is: SubjectLoan, RelatedLoan or HistoricalLoan. SequenceNumber orders it among its siblings, and xlink:label gives it a name a RELATIONSHIP can point to.'],
 [1,'<LOAN_IDENTIFIERS>','The Plural Holds the Singular','A plural container exists only to hold one or more of its singular. LOAN_IDENTIFIERS holds every LOAN_IDENTIFIER for this loan.'],
 [2,'<LOAN_IDENTIFIER SequenceNumber="1">','Each Repeat Is Numbered','When a container can repeat, SequenceNumber keeps the order. The dictionary says it must be unique for each sibling.'],
 [3,'<LoanIdentifier>0012345678</LoanIdentifier>','A Data Point','Data points are UpperCamelCase and hold values. The last word, Identifier, is the class word: it tells you this value names something uniquely.'],
 [3,'<LoanIdentifierType>LenderLoan</LoanIdentifierType>','A Type From a List','A data point ending in Type takes one value from a published list. LenderLoan is one of the allowed values for LoanIdentifierType.'],
 [2,'</LOAN_IDENTIFIER>','Closing Tags','Every container closes where it opened. Order and nesting are fixed by the schema.'],
 [1,'</LOAN_IDENTIFIERS>','Closing Tags','Every container closes where it opened. Order and nesting are fixed by the schema.'],
 [1,'<TERMS_OF_LOAN>','A Container Without Repeats','TERMS_OF_LOAN appears once per loan, so it has no plural wrapper and no SequenceNumber. It holds the core terms of the note.'],
 [2,'<LienPriorityType>FirstLien</LienPriorityType>','Enumerated Value','FirstLien is a published value of LienPriorityType. Trading partners never have to agree on spelling.'],
 [2,'<LoanPurposeType>Purchase</LoanPurposeType>','Enumerated Value','Purchase is one of LoanPurposeType\'s allowed values.'],
 [2,'<MortgageType>Conventional</MortgageType>','When the List Doesn\'t Fit','If none of the values fit, the value is Other and MortgageTypeOtherDescription carries the text. 699 of the 700 lists that offer Other have that partner.'],
 [2,'<NoteAmount>350000.00</NoteAmount>','Amount','The Amount class word means money: digits and a decimal point only, with no currency symbol or commas.'],
 [2,'<NoteRatePercent>6.2500</NoteRatePercent>','Percent','The Percent class word is scaled by 100, so 6.2500 means 6.25 percent, not 0.0625.'],
 [1,'</TERMS_OF_LOAN>','Closing Tags','Every container closes where it opened.'],
 [0,'</LOAN>','Closing Tags','LOAN sits six levels below MESSAGE: MESSAGE / DEAL_SETS / DEAL_SET / DEALS / DEAL / LOANS / LOAN.']];
let xOn=3;
function reads(){
 $('#xl').innerHTML=XS.map((x,k)=>'<button type="button" data-x="'+k+'"'+(k===xOn?' aria-current="true"':'')+' style="padding-left:'+(14+x[0]*18)+'px">'+hl(x[1])+'</button>').join('');
 const x=XS[xOn];const nm=(x[1].match(/^<\/?([A-Za-z_]+)/)||[])[1],ei=IX[nm];
 let fx='';if(ei!=null){const e=(D.enums[nm]||[]).filter(v=>on(v[1]));fx='<div class="xfact"><b>'+esc(nm)+'</b> in the dictionary'+(sinceV(M[ei])?' · since '+esc(sinceV(M[ei])):'')+(isC(ei)?'':' · '+esc(kind(ei)))+'<p>'+esc(D.def[ei]||'')+'</p><p style="margin-top:8px;font-size:13px;color:var(--ink-3)">Shortest path: '+esc(pathTo(ei).map(x=>N[x]).join(' / '))+' · appears in '+fmt(D.xc[ei]||0)+' places</p>'+(e.length?'<div class="lchips" style="margin-top:8px">'+e.slice(0,18).map(v=>'<span'+(x[1].includes('>'+v[0]+'<')?' style="border-color:var(--c4);font-weight:600"':'')+'>'+esc(v[0])+'</span>').join('')+(e.length>18?'<span>+'+(e.length-18)+' more</span>':'')+'</div>':'')+'</div>'}
 $('#xnote').innerHTML='<b class="k">Line '+(xOn+1)+' of '+XS.length+'</b><h3>'+esc(x[2])+'</h3><p>'+esc(x[3])+'</p>'+fx+'<div class="keys"><div><i style="background:var(--mid)"></i>Container</div><div><i style="background:var(--c1)"></i>Data point</div><div><i style="background:var(--c2)"></i>Attribute</div><div><i style="background:var(--c4)"></i>Value</div></div>'}
$('#xl').addEventListener('click',e=>{const b=e.target.closest('[data-x]');if(b){xOn=+b.dataset.x;reads()}});
const RULES0=[
 ['Containers Are Capitals','Containers like <code>TERMS_OF_LOAN</code> are UPPER_SNAKE_CASE and hold other things. Data points like <code>NoteAmount</code> are UpperCamelCase and hold values.'],
 ['Plural Holds Singular','<code>LOANS</code> holds one or more <code>LOAN</code>. Repeats carry a <code>SequenceNumber</code> unique among siblings.'],
 ['Details Live in _DETAIL','Facts about a thing sit in its detail container: <code>LOAN_DETAIL</code>, <code>PROPERTY_DETAIL</code>, <code>BORROWER_DETAIL</code>.'],
 ['The Last Word Is the Kind','Every data point ends in a class word: Amount, Count, Date, Identifier, Indicator, Percent, Type and so on.'],
 ['Types Come From Lists','A Type takes a published value. When none fits, use <code>Other</code> and the matching <code>TypeOtherDescription</code>.'],
 ['Relationships Connect','An asset isn\'t nested inside its borrower. A <code>RELATIONSHIP</code> links them with <code>xlink:from</code>, <code>xlink:to</code> and an arcrole.'],
 ['Extend Without Breaking','<code>EXTENSION</code> points hold extra data trading partners agree on, without changing the schema.'],
 ['Versions Travel With the Data','<code>MISMOReferenceModelIdentifier</code> and <code>MISMOLogicalDataDictionaryIdentifier</code> record which release a message follows.']];
function readsStatic(){
 const RULES=rulesFor();$('#rules').innerHTML=RULES.map(r=>'<div class="card"><h3>'+esc(r[0])+'</h3><p>'+r[1]+'</p></div>').join('');
 const c={};for(let i=nc;i<N.length;i++)if(M[i]>>CUR&1){const k=kind(i);c[k]=(c[k]||0)+1}
 const L=Object.entries(c).sort((a,b)=>a[0].localeCompare(b[0]));const mx=Math.max(...L.map(x=>x[1]));
 $('#dtbars').innerHTML=L.map(([k,v],j)=>'<div class="bar"><span>'+esc(k)+'</span><div class="tr"><i style="width:'+(v/mx*100)+'%;animation-delay:'+(j*30)+'ms'+(k==='Enumerated'?';background:var(--c4)':'')+'"></i></div><b>'+fmt(v)+'</b></div>').join('');
 const tot=L.reduce((s,x)=>s+x[1],0),en=c.Enumerated||0,str=c.String||0;
 $('#rk').innerHTML=kpi('Data Types in Use',L.length,'kinds of value in '+CL)+kpi('Enumerated',Math.round(en/tot*100)+'%',fmt(en)+' data points pick from a list')+kpi('Free Text',Math.round(str/tot*100)+'%',fmt(str)+' String data points')+kpi('Named Relationships',D.arcs.length,'arcroles linking containers');
 arcs();
}
function arcs(){const s=$('#arcsvg'),W=s.clientWidth||520;if(!W)return;
 const F=[...new Set(D.arcs.map(a=>a[2]))].sort(),T=[...new Set(D.arcs.map(a=>a[3]))].sort();
 const rows=Math.max(F.length,T.length),H=Math.max(300,rows*18+20,($('#dtbars').offsetHeight||0)-70);s.setAttribute('viewBox','0 0 '+W+' '+H);s.style.height=H+'px';
 const fy=k=>10+(k+.5)*(H-20)/F.length,ty=k=>10+(k+.5)*(H-20)/T.length;
 const lx=Math.min(250,W*.36),rx=W-Math.min(230,W*.38);const AL=x=>/^DocumentData/.test(x)?'Any data point':x;
 let h='';D.arcs.forEach((a,j)=>{const y1=fy(F.indexOf(a[2])),y2=ty(T.indexOf(a[3]));h+='<path data-a="'+j+'" d="M'+lx+','+y1+'C'+(lx+(rx-lx)*.5)+','+y1+' '+(lx+(rx-lx)*.5)+','+y2+' '+rx+','+y2+'" fill="none" stroke="var(--c1)" stroke-opacity=".38" stroke-width="1.4"/>'});
 h+=F.map((f,k)=>'<circle cx="'+lx+'" cy="'+fy(k)+'" r="4" fill="var(--c2)"/><text x="'+(lx-8)+'" y="'+fy(k)+'" dy=".35em" text-anchor="end" fill="var(--ink)" font-weight="600">'+esc(fit(AL(f),lx-14,11.5,true))+'</text>').join('');
 h+=T.map((t,k)=>'<circle cx="'+rx+'" cy="'+ty(k)+'" r="3" fill="var(--c1)"/><text x="'+(rx+8)+'" y="'+ty(k)+'" dy=".35em" fill="var(--ink-2)">'+esc(fit(t,W-rx-12,11.5))+'</text>').join('');
 s.innerHTML='<g>'+h+'</g>';
 s.onpointermove=e=>{const p=e.target.closest('[data-a]');s.querySelectorAll('path').forEach(x=>{x.setAttribute('stroke-opacity',p?(x===p?1:.12):.38);x.setAttribute('stroke-width',x===p?2.6:1.4)});if(p){const a=D.arcs[+p.dataset.a];$('#arcl').innerHTML='<b>'+esc(a[0])+'</b> · '+esc(a[1])}};
 $('#arcl').textContent=D.arcs.length+' arcroles from '+F.length+' kinds of container to '+T.length+' kinds of target.';
}

/* =================== RELEASES =================== */
function rulesFor(){const C=[],P=[];for(let i=0;i<N.length;i++)if(M[i]>>CUR&1)(isC(i)?C:P).push(N[i]);
 const up=C.filter(n=>/^[A-Z0-9_]+$/.test(n)).length,cam=P.filter(n=>/^[A-Z][A-Za-z0-9]*$/.test(n)).length,det=C.filter(n=>/_DETAIL$/.test(n)).length;
 const CW=['Amount','Code','Count','Date','Datetime','Day','Description','Identifier','Indicator','Measure','Month','Name','Number','Percent','Rate','Text','Time','Type','URI','URL','Value','Year'];
 const cw=P.filter(n=>CW.some(w=>n.endsWith(w))).length;
 const ty=P.filter(n=>D.enums[n]),oth=ty.filter(n=>D.enums[n].some(v=>v[0]==='Other'&&on(v[1]))),pr=oth.filter(n=>IX[n+'OtherDescription']!=null).length;
 const wb=x=>x.replace(/<code>([^<]+)<\/code>/g,(m,c)=>'<code>'+c.replace(/([a-z])([A-Z])/g,'$1<wbr>$2').replace(/_/g,'_<wbr>')+'</code>');
 return [['Containers Are Capitals','All '+fmt(up)+' containers, like <code>TERMS_OF_LOAN</code>, are UPPER_SNAKE_CASE and hold other things. '+fmt(cam)+' of '+fmt(P.length)+' data points, like <code>NoteAmount</code>, are UpperCamelCase and hold values.'],
 ['Plural Holds Singular','<code>LOANS</code> holds one or more <code>LOAN</code>. Repeats carry a <code>SequenceNumber</code>, which must be unique for each sibling.'],
 ['Details Live in _DETAIL','Facts about a thing sit in its detail container. '+fmt(det)+' containers end in _DETAIL, like <code>LOAN_DETAIL</code> and <code>PROPERTY_DETAIL</code>.'],
 ['The Last Word Is the Kind',fmt(cw)+' of '+fmt(P.length)+' data points end in a class word, such as Amount, Date, Identifier, Indicator, Percent or Type.'],
 ['Types Come From Lists',fmt(ty.length)+' data points pick from a published list. '+fmt(oth.length)+' lists include <code>Other</code>, and '+fmt(pr)+' of those have a matching <code>TypeOtherDescription</code>.'],
 ['Relationships Connect','An asset isn\'t nested inside its borrower. A <code>RELATIONSHIP</code> links them with <code>xlink:from</code>, <code>xlink:to</code> and one of '+D.arcs.length+' named arcroles.'],
 ['Extend Without Breaking','1,616 containers carry an <code>EXTENSION</code> with a <code>MISMO</code> slot and an <code>OTHER</code> slot, so partners can add data without changing the schema.'],
 ['Versions Travel With the Data','<code>MISMOReferenceModelIdentifier</code> and <code>MISMOLogicalDataDictionaryIdentifier</code> on MESSAGE record which release a message follows.']].map(r=>[r[0],wb(r[1])])}
const RN={'3.6.0':['Candidate Recommendation, May 2023',['Updated Uniform Appraisal Dataset (UAD) support for the GSEs','Added, changed and fixed data points, enumerations and containers','The foundation for most MISMO standards in use today']],
 '3.6.1':['Candidate Recommendation, May 2025',['Credit requests that tell buying power apart from credit eligibility','Appraisal Procurement Dataset and reconsideration of value tracking','Electronic Security Instrument and HELOC Agreement specifications (SMART Doc®)','Reverse mortgage, housing counseling and new fee types']],
 '3.6.2':['Minor release, additive only',['MISMO Loan Boarding Data Segment','More Credit Score Model Names and Credit Report Types','AVM confidence score, housing counseling and VA Form 26-1820 support','MISMO Unique IDs included; backward compatible with 3.6.1']],
 '3.6.3':['Candidate Recommendation, June 2, 2026',['Servicing, property data and VA workflow enhancements','Nothing removed from 3.6.2; every 3.6.2 link is still present','Members get the full package in the Resource Library']],
 '3.6.4':['',['Title and settlement pricing requests and quotes','Closing, recording and title policy quotes','Property visit instructions, MI service and VA loan additions']]};
function releases(){
 const V=D.v,mk=(lbl,fn,unit)=>{const vals=V.map((v,b)=>fn(b)),mx=Math.max(...vals);
  return '<div class="card vb"><h3>'+lbl+'</h3><div class="tot">'+fmt(vals[0])+' in 3.0 → '+fmt(vals[CUR])+' in '+CL+'</div><div class="cols">'+vals.map((x,b)=>'<div title="'+V[b]+': '+fmt(x)+' '+unit+'"><i class="'+(b===DRF&&HASDR?'dr':b===CUR?'cu':'')+'" style="height:'+(x/mx*100)+'%;animation-delay:'+(b*45)+'ms"></i></div>').join('')+'</div><div class="xlab">'+V.map(v=>'<span>'+v.replace(/\.0$/,'')+'</span>').join('')+'</div></div>'};
 $('#growth').innerHTML=mk('Containers',b=>count(b,true),'containers')+mk('Data Points',b=>count(b,false),'data points')+mk('Enumerated Values',enumCount,'values');
 const add=(b,cont)=>{let n=0;for(let i=cont?0:nc;i<(cont?nc:N.length);i++)if(M[i]>>b&1&&!(M[i]>>(b-1)&1))n++;return n};
 const addE=b=>{let n=0;for(const t in D.enums)for(const e of D.enums[t])if(e[1]>>b&1&&!(e[1]>>(b-1)&1))n++;return n};
 $('#tl').innerHTML=V.slice(-5).map(v=>{const b=V.indexOf(v),r=RN[vl(v)]||RN[v]||['',[]],rs=relStatus(b);return '<div class="card rc'+(b===DRF&&HASDR?' dr':b===CUR?' cu':'')+'"><h3>Version '+v.replace(/\.0$/,'')+'</h3><div class="st">'+esc(rs||r[0])+'</div><div class="adds">'+[[add(b,true),'container'],[add(b,false),'data point'],[addE(b),'value']].map(([x,w])=>'<span>+'+fmt(x)+' '+w+(x===1?'':'s')+'</span>').join('')+'</div><ul>'+r[1].map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul></div>'}).join('');
 const d0=count(0,false),d1=count(CUR,false);
 $('#vk').innerHTML=kpi('Version 3 Releases',String(D.v.length),'3.0 through '+(HASDR?'the '+NL+' draft':NL))+kpi('Data Point Growth','+'+Math.round((d1/d0-1)*100)+'%',fmt(d0)+' in 3.0 to '+fmt(d1)+' in '+CL)+kpi('Retired Over Time',fmt(D.dep[0]+D.dep[1]),fmt(D.dep[0])+' containers · '+fmt(D.dep[1])+' data points')+kpi('Current Release',CL,CDATE?'published '+CDATE:'the newest published release');
}

/* =================== DRAFT =================== */
/* plain words for a container name: TITLE_AND_SETTLEMENT_PRICING -> Title and Settlement Pricing (short codes like MI, CPL, VA stay capitals) */
const SMALLW=new Set(['and','of','to','by','in','for','the','a','or','on','at','with']);
function plain(n){n=String(n);if(!n.includes('_')&&/[a-z]/.test(n))return n.replace(/([a-z0-9])([A-Z])/g,'$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g,'$1 $2');return n.split('_').filter(Boolean).map((w,k)=>{const l=w.toLowerCase();if(k>0&&SMALLW.has(l))return l;if(w.length<=3&&!/^(fee|tax|use|map|new|bid|lot|age|day|sub)$/i.test(w))return w.toUpperCase();return l[0].toUpperCase()+l.slice(1)}).join(' ')}
/* a long code name that can break at its underscores and capitals instead of mid-word */
const brk=n=>esc(n).replace(/_/g,'_<wbr>').replace(/([a-z])([A-Z])/g,'$1<wbr>$2');
let DSEL=null,DWHAT=a=>'';
function draftView(){
 const nC=[],nD=[];for(let i=0;i<N.length;i++)if(isNew(M[i]))(isC(i)?nC:nD).push(i);
 let nE=0;const byT=[];for(const t in D.enums){const v=D.enums[t].filter(e=>isNew(e[1]));if(v.length){nE+=v.length;byT.push([t,v,D.enums[t].some(e=>e[1]>>PREV&1)])}}
 $('#dk').innerHTML=kpi('New Containers','+'+nC.length,'in '+(HASDR?'the ':'')+DL())+kpi('New Data Points','+'+nD.length,'in '+(HASDR?'the ':'')+DL())+kpi('New Allowed Values','+'+nE,'across '+byT.length+' lists')+(HASDR?kpi('Comment Period',CEND||'Open',CPAST?'ended; waiting to be published':'comments to info@mismo.org'):kpi('Compared With',vl(D.v[PREV]),'the release before it'));
 // attachment points: existing containers that gain a new child; what hangs below each, counted
 const tally=(i,seen)=>{let c=0,d=0;if(seen.has(i))return [0,0];seen.add(i);if(!isC(i))return isNew(M[i])?[0,1]:[0,0];if(isNew(M[i]))c++;if(isNew(M[i])&&A[i]==null)for(const [k,m] of KX(i)){if(!on(m,DRF)||!on(M[k],DRF))continue;const [a,b]=tally(k,seen);c+=a;d+=b}return [c,d]};
 const AN=[];for(const k in K){const p=+k;if(isNew(M[p]))continue;const nw=KX(p).filter(e=>isNew(e[1])&&on(M[e[0]],DRF));if(!nw.length)continue;let c=0,d=0;const seen=new Set();for(const e of nw){const [a,b]=tally(e[0],seen);c+=a;d+=b;if(!isNew(M[e[0]])&&isC(e[0]))c+=0}AN.push({p,kids:nw.map(e=>e[0]),c,d,t:c+d})}
 AN.sort((a,b)=>b.t-a.t||N[a.p].localeCompare(N[b.p]));
 if(DSEL==null||!AN.some(a=>a.p===DSEL))DSEL=AN.length?AN[0].p:null;
 const mx=Math.max(1,...AN.map(a=>a.t)),area=p=>{const pp=pathTo(p);const dl=pp.indexOf(IX.DEAL);const top=dl>=0&&pp[dl+1]!=null?pp[dl+1]:pp[1];return top!=null?(FR[N[top]]||[plain(N[top])])[0]:'Message'};
 const what=a=>{const cs=a.kids.filter(k=>isC(k));return cs.length?cs.map(k=>plain(N[k])).join(', ')+(cs.length<a.kids.length?' and '+(a.kids.length-cs.length)+' data point'+(a.kids.length-cs.length===1?'':'s'):''):(a.kids.length===1?'A new data point':'New data points')+' in '+plain(N[a.p])};DWHAT=what;
 $('#dgrow').innerHTML=AN.map(a=>'<button type="button" class="gr'+(a.p===DSEL?' on':'')+'" data-an="'+a.p+'" aria-pressed="'+(a.p===DSEL)+'"><span class="ga">'+esc(area(a.p))+'</span><span class="gw"><b>'+esc(what(a))+'</b><small>added to '+brk(N[a.p])+'</small></span><span class="gb"><i class="c" style="width:'+(a.c/mx*100)+'%"></i><i class="d" style="width:'+(a.d/mx*100)+'%"></i></span><span class="gn">'+(a.c?'+'+a.c+' container'+(a.c===1?'':'s'):'')+(a.c&&a.d?' · ':'')+(a.d?'+'+a.d+' data point'+(a.d===1?'':'s'):'')+'</span></button>').join('');
 draftDetail(AN.find(a=>a.p===DSEL));
 // allowed values: cards that pack together (no empty wells)
 byT.sort((a,b)=>b[1].length-a[1].length||a[0].localeCompare(b[0]));
 $('#dev').innerHTML=byT.map(([t,v,ex])=>'<div class="card evc"><h4>'+brk(t)+'</h4><div class="lchips">'+v.map(e=>'<span class="nw">'+esc(e[0])+'</span>').join('')+'</div><div class="sv">'+(ex?'Adds '+v.length+' to a list that already existed.':'A new list of '+v.length+'.')+'</div></div>').join('');
}
function draftDetail(a){const el=$('#ddet');if(!a){el.innerHTML='<div class="card"><p>Nothing new compared with '+esc(vl(D.v[PREV]))+'.</p></div>';return}
 const pp=pathTo(a.p);
 const dps=i=>KX(i).filter(e=>on(e[1],DRF)&&on(M[e[0]],DRF)&&!isC(e[0])).map(e=>e[0]).sort((x,y)=>N[x].localeCompare(N[y]));
 const cks=i=>A[i]!=null?[]:KX(i).filter(e=>on(e[1],DRF)&&on(M[e[0]],DRF)&&isC(e[0])).map(e=>e[0]);
 const size=(i,seen=new Set())=>{if(seen.has(i))return 0;seen.add(i);let n=1;if(isNew(M[i]))for(const c of cks(i))n+=size(c,seen);return n+(isNew(M[i])?dps(i).length:0)};
 // one card per branch; a very large branch is split into a card per sub-branch so it spreads across the page
 const cards=[];const card=(i,trail)=>{const nw=isNew(M[i]);if(nw&&A[i]==null&&size(i)>24&&cks(i).length>1){const own=dps(i);if(own.length)cards.push({i,trail,only:true});for(const c of cks(i))card(c,trail.concat(i));return}cards.push({i,trail})};
 for(const k of a.kids)if(isC(k))card(k,[]);
 const dk=a.kids.filter(k=>!isC(k));if(dk.length)cards.unshift({dlist:dk});
 const line=(i,d,seen)=>{if(seen.has(i))return '';seen.add(i);const nw=isNew(M[i]);let h='<div class="dl" style="--d:'+d+'">'+(isC(i)?'<button type="button" class="dc'+(nw?' nw':'')+'" data-ex="'+i+'" title="Open in Explorer">'+brk(N[i])+'</button>'+(A[i]!=null?'<small> uses '+esc(N[A[i]])+'</small>':'')+(!nw?'<small> already in '+esc(vl(D.v[PREV]))+', reused here</small>':''):'<button type="button" class="dd'+(nw?' nw':'')+'" data-fd="'+i+'" title="Open in Find a Data Point">'+brk(N[i])+'</button>')+'</div>';
  if(isC(i)&&nw&&A[i]==null){for(const c of cks(i))h+=line(c,d+1,seen);for(const x of dps(i))h+='<div class="dl" style="--d:'+(d+1)+'"><button type="button" class="dd'+(isNew(M[x])?' nw':'')+'" data-fd="'+x+'" title="Open in Find a Data Point">'+brk(N[x])+'</button></div>'}
  return h};
 $('#ddet').innerHTML='<div class="dhead"><div class="dpath">'+pp.map(x=>'<span>'+esc(N[x])+'</span>').join('<i>›</i>')+'</div><h3>'+esc(DWHAT(a))+'</h3><p>'+(a.c?'+'+a.c+' container'+(a.c===1?'':'s'):'')+(a.c&&a.d?' and ':'')+(a.d?'+'+a.d+' data point'+(a.d===1?'':'s'):'')+', added to '+brk(N[a.p])+'. Orange is new in '+esc(NL)+'. Click a container to see it in Explorer, or a data point to open it in Find.</p><button type="button" class="btn" data-ex="'+a.p+'" title="Open '+esc(N[a.p])+' in Explorer">Open in Explorer&nbsp;→</button></div>'+
  '<div class="dcards'+(cards.length<3?' few n'+cards.length:'')+'">'+cards.map(c=>{if(c.dlist)return '<div class="card dcard"><h4>'+(c.dlist.length===1?'A New Data Point':'New Data Points')+' in '+esc(plain(N[a.p]))+'</h4><div class="dtr">'+c.dlist.map(x=>'<div class="dl dlx" style="--d:0"><button type="button" class="dd nw" data-fd="'+x+'" title="Open in Find a Data Point">'+brk(N[x])+'</button>'+(cards.length<3&&D.def[x]?'<span class="ddef">'+esc(D.def[x])+'</span>':'')+'</div>').join('')+'</div></div>';const nm=c.i;return '<div class="card dcard">'+(c.trail.length>1?'<div class="dtrail">'+c.trail.slice(1).map(x=>esc(plain(N[x]))).join(' › ')+'</div>':'')+'<h4>'+esc(plain(N[nm]))+'</h4><div class="dtr">'+(c.only?dps(nm).map(x=>'<div class="dl" style="--d:0"><button type="button" class="dd nw" data-fd="'+x+'">'+brk(N[x])+'</button></div>').join(''):line(nm,0,new Set()))+'</div></div>'}).join('')+'</div>'}
$('#dgrow').addEventListener('click',e=>{const b=e.target.closest('[data-an]');if(!b)return;DSEL=+b.dataset.an;$('#dgrow').querySelectorAll('.gr').forEach(x=>{const on2=+x.dataset.an===DSEL;x.classList.toggle('on',on2);x.setAttribute('aria-pressed',on2)});draftView();const d=$('#ddet');if(d.getBoundingClientRect().top>innerHeight*.7)d.scrollIntoView({behavior:'smooth',block:'start'})});
$('#ddet').addEventListener('click',e=>{const x=e.target.closest('[data-ex]'),f=e.target.closest('[data-fd]');
 if(x){const i=+x.dataset.ex;goPage('explore');if(!(M[i]>>vb&1)){vb=DRF;vstrip()}const p=pathToV(i,vb);if(p.length){if(isC(i)&&kidsOf(i).length)setStack(p);else setStack(p.slice(0,-1),i)}return}
 if(f){const i=+f.dataset.fd;goPage('find');fSel=i;fList();fDet()}});   /* select after opening Find: its first opening picks NoteAmount */

/* =================== INSIDE =================== */
const LAY=[['Schemas','What software validates against',[['XML Schema','The .xsd files that define every container, data point and attribute.','1.50 MB','Everyone'],['JSON Schema','The same model as JSON Schema files.','1.61 MB','Members'],['YAML (OpenAPI)','YAML files that follow the OpenAPI specification, for API builders.','2.22 MB','Members']]],
 ['Dictionaries','What every name means',[['Logical Data Dictionary','Definitions, data types, enumerations, arcroles and acronyms in one workbook.','2.87 MB','Everyone'],['Enhanced Logical Data Dictionary','The dictionary with MISMO Unique IDs.','51.91 MB','Members'],['Unique ID Matrix','A matrix of MISMO Unique IDs across the model.','37.42 MB','Members']]],
 ['Change Tracking','What changed, release to release',[['Version Comparison Report','Every container, data point and enumerated value marked by the releases it appears in, from 3.0 to 3.6.4.','1.67 MB','Members']]]];
function inside(){
 $('#layers').innerHTML=LAY.map(l=>'<div class="layer"><div class="lname"><b>'+l[0]+'</b><span>'+l[1]+'</span></div><div class="ltiles">'+l[2].map(f=>'<div class="card ft"><h3>'+f[0]+'</h3><p>'+f[1]+'</p><div class="meta"><span class="tag m">Members</span><span>'+f[2]+'</span></div></div>').join('')+'</div></div>').join('');
 const LD=D.ldd||{},T=[['Acronyms','Acronyms'],['Arcroles','Arcroles'],['Attributes','Attributes'],['Containers','Containers'],['Data Points','DataPoints'],['Data Types','DataTypes'],['Enumerations','Enumerations'],['Usages','Usages']].map(([l,k])=>[l,LD[k]||0]);const mx=Math.max(1,...T.map(t=>t[1]));
 $('#lddbars').innerHTML=T.map(([k,v],j)=>'<div class="bar"><span>'+k+'</span><div class="tr"><i style="width:'+Math.max(.6,v/mx*100)+'%;animation-delay:'+(j*30)+'ms"></i></div><b>'+fmt(v)+'</b></div>').join('');
 const C=D.check||{},of=(n,bad)=>fmt(n-(bad||0))+' of '+fmt(n);
 const V=C.links?[[of(C.links,(C.linksMissingFromSchema||[]).length+(C.linksOnlyInSchema||[]).length),'Parent and child links match','Every container-to-child link in the comparison report is in the schema, and the schema has none the report lacks.'],[of(C.definitionsChecked,C.definitionMismatches),'Definitions match word for word','Dictionary definitions are identical to the schema\'s own documentation.'],[of(C.xmlExamplesValid+C.xmlExamplesInvalid,C.xmlExamplesInvalid),'XML examples validate','Every data point\'s example, written the way this page writes it, passes the schema.'],[of(C.allowedValueListsChecked,(C.allowedValueMismatches||[]).length),'Allowed-value lists match','Each list\'s values are the same in the report and the schema.'],[of(C.dataTypesChecked,(C.dataTypeMismatches||[]).length),'Data types match','Each data point has the same data type in the dictionary and the schema.'],[fmt(C.containers)+' · '+fmt(C.dataPoints),'Totals match the dictionary','Containers and data points in the newest release, the same as the dictionary\'s row counts.']]:[['Preview','Checks run on the real model','The preview\'s made-up model has no check results.'],['—','',''],['—','',''],['—','',''],['—','',''],['—','','']];
 $('#vgrid').innerHTML=V.map(v=>'<div class="vk"><b>'+v[0]+'</b><span>'+v[1]+'</span><small>'+v[2]+'</small></div>').join('');
 {const O=C.olderReleases||{},ks=Object.keys(O).sort(vcmp);$('#relw').innerHTML=ks.length?ks.map(k=>{const o=O[k],sch=o.checkedAgainstSchema;const bad=sch?sch-o.schemaAgrees:0;
  return '<div class="rw'+(bad?' warn':'')+'"><b>'+esc(k)+'</b><span>'+fmt(o.definitions)+' definitions, '+fmt(o.wordedDifferently)+' worded differently from '+esc(NL)+'</span><small>'+(/^schema/.test(o.source)?'From its schema (no dictionary in its package)':'From '+esc(o.source))+(sch?' · '+(bad?fmt(o.schemaAgrees)+' of '+fmt(sch)+' match its schema; '+fmt(bad)+' differ in MISMO\'s own files':'all '+fmt(sch)+' match its schema'):'')+'</small></div>'}).join('')+'<div class="rw"><b>'+esc(VL(D.v.length-1))+'</b><span>'+fmt(C.definitionsChecked||0)+' definitions, the wording shown everywhere else</span><small>'+(HASDR?'The draft in comment':'The newest release')+' · '+(C.definitionMismatches?fmt(C.definitionsChecked-C.definitionMismatches)+' of '+fmt(C.definitionsChecked)+' match its schema':'all '+fmt(C.definitionsChecked||0)+' match its schema')+'</small></div>':'<div class="rw warn"><b>Only '+esc(NL)+'</b><span>No earlier release\'s files are loaded yet.</span></div>'}
 $('#ik').innerHTML=kpi('Files in the Package','7','Version 3.6.4, Resource Library')+kpi('Formats','3','XML, JSON and YAML schemas')+kpi('Who Can Use It','Members',HASDR?'draft '+commentLine().replace(/^in public /,'in '):'full package; schema and dictionary are public')+kpi('Dictionary Terms',fmt((LD.DataPoints||0)+(LD.Containers||0)),'data points and containers defined');
}

/* =================== BUILT ON =================== */
const GR=[['GSE Data Exchanges','Uniform Mortgage Data Program',[['ULAD','Uniform Loan Application Dataset: the data behind the redesigned loan application.'],['UAD','Uniform Appraisal Dataset: appraisal data, updated in the 3.6 release.'],['UCD','Uniform Closing Dataset: the data on the Closing Disclosure.'],['ULDD','Uniform Loan Delivery Dataset: loan data delivered to the GSEs.']]],
 ['MISMO Datasets','Specifications that pick from the model',[['Adverse Action Notice Dataset','Data for adverse action notices.'],['Appraisal Procurement Dataset','Electronic ordering of valuations, added in 3.6.1.'],['BWIC Template and Mapping','Bids-wanted-in-competition template mapped to the model.'],['Closing Instructions','Closing instruction data.'],['Loan Boarding Data Segment','Boarding loans onto a servicing system, added in 3.6.2.'],['Mortgage Compliance Dataset','The fixed-format Loan Examination File, rebuilt on the model.']]],
 ['Documents and APIs','Where the data becomes paper or a call',[['SMART Doc® Security Instrument','V3 specification that ties a security instrument to its data.'],['SMART Doc® HELOC Agreement','V3 specification for home equity line agreements.'],['MISMO API Toolkit','Standards for API-based consumer transactions.']]]];
function built(){
 $('#groups').innerHTML=GR.map(g=>'<div class="grp"><div class="gl"><b>'+g[0]+'</b><span>'+g[1]+'</span></div><div class="gt">'+g[2].map(t=>'<div class="card"><h3>'+esc(t[0])+'</h3><p>'+esc(t[1])+'</p></div>').join('')+'</div></div>').join('');
 $('#bk').innerHTML=kpi('GSE Datasets','4','ULAD · UAD · UCD · ULDD')+kpi('MISMO Datasets','6','shown here')+kpi('Document & API Standards','3','SMART Doc® and API Toolkit')+kpi('Shared Vocabulary',fmt(count(CUR,false)),'data points they all draw from');
}

/* =================== PICTURE =================== */
const FR={ABOUT_VERSIONS:['Version Info','spec, software and data versions'],ASSET_SUMMARY:['Asset Summary','totals by type of asset'],ASSETS:['Assets','checking, savings, retirement, gifts'],COLLATERALS:['The Property','address, value, project, site'],COMBINED_LTVS:['Combined LTVs','loan-to-value across liens'],COMMUNICATION_EVENTS:['Communications','communication events'],DEAL_COMMENTS:['Comments','notes on the deal'],DEAL_DETAIL:['Deal Facts','facts about the whole deal'],EXPENSES:['Expenses','alimony, child support, child care'],HOUSEHOLD:['Household','household size and makeup'],LIABILITIES:['Debts','revolving, installment, mortgages, liens'],LIABILITY_SUMMARY:['Debt Summary','totals by type of liability'],LITIGATIONS:['Lawsuits','litigation tied to the deal'],LOANS:['The Loan','terms, payments, escrow, servicing'],PARTIES:['People and Companies','borrowers, lenders, agents, appraisers'],REFERENCE:['References','pointers to data kept elsewhere'],RELATIONSHIPS:['Relationships','links between elements'],SERVICES:['Services','credit, appraisal, title, flood, MI'],SUPPORTING_RECORD_SETS:['Supporting Records','supporting record sets']};
const JOUR=[['MESSAGE','The Envelope','Every file starts here'],['DEAL_SETS','All the Deal Sets','Holds one or more deal sets'],['DEAL_SET','One Deal Set','A group of loan deals, sometimes called a pool'],['DEALS','The Deals','Holds the deals being delivered'],['DEAL','One Deal','One transaction, which can hold several loans']];
let tmW=0,TMD=null;
function picture(){
 {const na=IX.NoteAmount,P=['MESSAGE','DEAL','LOANS','LOAN','TERMS_OF_LOAN'];
  $('#plain').innerHTML='<div class="pl" style="--i:0"><span class="k">1 · A Shared Dictionary</span><h3>Every Fact Has One Name</h3><p>'+fmt(count(CUR,false))+' data points, each with a single name, a definition and a data type.</p><div class="dict"><b>NoteAmount</b><i>Amount</i><span>'+esc(D.def[na])+'</span></div>'+(()=>{const lp=IX.LoanPurposeType,v=(D.enums.LoanPurposeType||[]).filter(x=>on(x[1])).map(x=>x[0]);return '<div class="dict"><b>LoanPurposeType</b><i>Picks From a List</i><span>'+esc(D.def[lp])+'</span><div class="vals">'+v.map(x=>'<em>'+esc(x)+'</em>').join('')+'</div></div>'})()+'</div>'
  +'<div class="pl" style="--i:1"><span class="k">2 · A Shared Shape</span><h3>Every Fact Has One Home</h3><p>Data points sit inside containers, so a note amount is always found in the same place.</p><div class="dol">'+P.map((n,k)=>'<div style="--d:'+k+'">'+n).join('')+'<div class="lf" style="--d:5"><span>NoteAmount</span><em>350000.00</em></div>'+'</div>'.repeat(P.length)+'</div></div>'
  +'<div class="pl" style="--i:2"><span class="k">3 · So Every System Agrees</span><h3>Send Once, Read Everywhere</h3><p>A lender\'s system sends a MISMO file, and everyone downstream reads the same value the same way.</p><div class="flowv"><div class="snd">Lender\'s System<small>NoteAmount 350000.00</small></div><div class="arw"></div><div class="rcv"><div>Investor<b>350000.00</b></div><div>Servicer<b>350000.00</b></div><div>GSE<b>350000.00</b></div><div>Vendor<b>350000.00</b></div></div></div></div>';}
 $('#jour').insertAdjacentHTML('beforeend',JOUR.map((j,k)=>'<div class="js'+(k===4?' last':'')+'" style="--i:'+k+'"><b>'+j[0]+'</b><strong>'+j[1]+'</strong><span>'+j[2]+'</span></div>').join(''));
 const dl=IX.DEAL;TMD=kidsOf(dl,false).filter(e=>isC(e[0])).map(([c])=>{const r=reach(c,false);const ex=kidsOf(c,false).map(e=>e[0]);return {c,v:Math.max(r,1),r}}).sort((a,b)=>b.v-a.v);
 ALLA=TMD.slice();
 $('#pk').innerHTML=kpi('Data Points',fmt(count(CUR,false)),'individual facts in '+CL)+kpi('Containers',fmt(count(CUR,true)),'groups that hold them')+kpi('Allowed Values',fmt(enumCount(CUR)),'in published lists')+kpi('Areas of a Deal',ALLA.length,'from the loan to the lawsuits');
 tmap();
}
function squarify(items,x,y,w,h){const out=[];const tot=items.reduce((s,a)=>s+a.v,0),sc=w*h/tot;let rest=items.map(a=>Object.assign({},a,{a:a.v*sc}));
 const worst=(r,sh)=>{const s=r.reduce((t,a)=>t+a.a,0),mx=Math.max(...r.map(a=>a.a)),mn=Math.min(...r.map(a=>a.a));return Math.max(sh*sh*mx/(s*s),s*s/(sh*sh*mn))};
 while(rest.length){const sh=Math.min(w,h);let row=[rest[0]],i=1;while(i<rest.length&&worst(row.concat(rest[i]),sh)<=worst(row,sh)){row.push(rest[i]);i++}
  const s=row.reduce((t,a)=>t+a.a,0);
  if(w>=h){const cw=s/h;let yy=y;row.forEach(a=>{const hh=a.a/cw;out.push(Object.assign(a,{x,y:yy,w:cw,h:hh}));yy+=hh});x+=cw;w-=cw}
  else{const rh=s/w;let xx=x;row.forEach(a=>{const ww=a.a/rh;out.push(Object.assign(a,{x:xx,y,w:ww,h:rh}));xx+=ww});y+=rh;h-=rh}
  rest=rest.slice(i)}
 return out}
function smallRow(sm){sm=sm.slice().sort((a,b)=>b.r-a.r);const mx=sm.length?Math.max(1,sm[0].r):1;
 $('#tmsm').innerHTML=sm.map((o,k)=>{const f=FR[N[o.c]]||[N[o.c],''];return '<button type="button" data-t="'+o.c+'" style="animation-delay:'+(k*35)+'ms" title="'+esc(N[o.c]+(f[1]?' · '+f[1]:''))+'"><b>'+esc(f[0])+'</b><span>'+(o.r?fmt(o.r)+(o.r===1?' data point':' data points'):'Links only, no data points')+'</span><i style="width:'+Math.max(2,o.r/mx*100)+'%"></i><small>'+esc(N[o.c])+'</small></button>'}).join('');
 $('#smh').textContent='The '+sm.length+' Smaller Areas';
 const n=sm.length,cand=innerWidth>=1100?[7,6,5,4,3]:innerWidth>=600?[3,2]:[2,1],c=cand.find(c=>n%c===0)||cand[0];$('#tmsm').style.gridTemplateColumns='repeat('+c+',minmax(0,1fr))'}
let ALLA=[];
function tmap(){const el=$('#tm'),W=el.clientWidth,H=el.clientHeight;tmW=W;if(!W||!ALLA.length)return;
 const tot=ALLA.reduce((a,b)=>a+b.v,0);let big=ALLA.filter(t=>t.v>=tot*.04),sm=ALLA.filter(t=>t.v<tot*.04);let rs;
 for(;;){rs=squarify(big,0,0,W,H);const tiny=rs.filter(t=>t.w<110||t.h<70);if(!tiny.length||big.length<=3)break;const lo=big[big.length-1];big=big.slice(0,-1);sm=sm.concat(lo)}
 smallRow(sm);
 const n=rs.length;
 el.innerHTML=rs.map((t,k)=>{if(t.c<0){return '<div class="tile" style="left:'+(t.x/W*100)+'%;top:'+(t.y/H*100)+'%;width:'+(t.w/W*100)+'%;height:'+(t.h/H*100)+'%;animation-delay:'+(k*45)+'ms"><div class="oth"><b>Other Areas</b><span class="n">'+t.list.length+' smaller areas · click one</span><div class="ol">'+t.list.map(o=>'<button type="button" data-t="'+o.c+'" title="'+esc(N[o.c])+'">'+esc((FR[N[o.c]]||[N[o.c]])[0])+' <em>'+fmt(o.r)+'</em></button>').join('')+'</div></div></div>'}
  const f=FR[N[t.c]]||[N[t.c],''];const sh=Math.min(1,k/7);const bg='color-mix(in srgb,#74bfeb '+Math.round(6+sh*80)+'%,#0d314c)';const ink=sh>.55?'#06202f':'#fff';
  const sz=t.w<120||t.h<80?(t.w<70||t.h<44?'xs':'sm'):'';
  const subs=subAreas(t.c),mx=subs.length?subs[0][1]:1,rows=Math.max(0,Math.min(subs.length,Math.floor((t.h-104)/31)));
  const mini=t.w>200&&rows>1?'<span class="mini">'+subs.slice(0,rows).map(([c,v])=>'<div><span><em>'+esc(N[c])+'</em><i style="width:'+(v/mx*100)+'%"></i></span><b>'+fmt(v)+'</b></div>').join('')+'</span>':'';
  return '<div class="tile '+sz+'" style="left:'+(t.x/W*100)+'%;top:'+(t.y/H*100)+'%;width:'+(t.w/W*100)+'%;height:'+(t.h/H*100)+'%;animation-delay:'+(k*45)+'ms"><button type="button" data-t="'+t.c+'" style="background:'+bg+';color:'+ink+'" title="'+esc(f[0]+' · '+N[t.c]+' · '+fmt(t.r)+' data points')+'"><b>'+esc(f[0])+'</b><span class="n">'+fmt(t.r)+' data points</span><span class="tn">'+esc(N[t.c])+(f[1]?' · '+esc(f[1]):'')+'</span>'+mini+'</button></div>'}).join('')}
function subAreas(c){let x=c;const nm=N[c],sg=nm.replace(/IES$/,'Y').replace(/S$/,'');const k1=kidsOf(c,false).find(e=>N[e[0]]===sg);if(k1)x=k1[0];
 return kidsOf(x,false).filter(e=>isC(e[0])).map(e=>[e[0],reach(e[0],false)]).filter(e=>e[1]>0).sort((a,b)=>b[1]-a[1])}
const tgo=e=>{const b=e.target.closest('[data-t]');if(!b)return;const c=+b.dataset.t;goPage('explore');setTimeout(()=>{const p=pathTo(c);if(kidsOf(c).length)setStack(p);else setStack(p.slice(0,-1),c)},60)};$('#tm').addEventListener('click',tgo);$('#tmsm').addEventListener('click',tgo);


/* =================== PROPOSALS =================== */
const CWT={Amount:'Amount',Code:'Code',Count:'Count',Date:'Date',Datetime:'Datetime',Day:'Day',Description:'String',Identifier:'Identifier',Indicator:'Indicator',Month:'Month',Name:'String',Number:'Numeric',Percent:'Percent',Rate:'Rate',Text:'String',Time:'Time',Type:'Enumerated',URL:'URL',URI:'URI',Value:'Value',Year:'Year'};
const TIPS={Indicator:'552 of 796 Indicator definitions start "When true,"',Amount:'Most Amount definitions start "The dollar amount" or "The total"',Date:'331 of 494 Date definitions start "The date"',Type:'406 of 970 Type definitions start "A value from a MISMO prescribed list"',Count:'Count definitions usually start "The number of"',Description:'918 of 1,133 Description definitions start "A free-form text field"',Identifier:'Identifier definitions usually start "A unique" or "Identifies the"'};
let pMode='new',pEdit=null,pVals=[],pTargetI=null,PROPS=[],PDOCS={},PSHA=null,pCanWrite=true,pFilter='all';
const words=n=>n.replace(/([a-z0-9])([A-Z])/g,'$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g,'$1 $2').toLowerCase().split(/\s+/).filter(Boolean);
const cwOf=n=>Object.keys(CWT).sort((a,b)=>b.length-a.length).find(w=>n.endsWith(w))||'';
function typeOptions(){const T=['Amount','Code','Count','Date','Datetime','Day','Enumerated','Identifier','Indicator','Month','Numeric','Percent','Rate','String','Time','URI','URL','Value','Year'];
 $('#pType').innerHTML='<option value="">Choose a data type</option>'+T.map(t=>'<option>'+t+'</option>').join('')}
function similar(n){const w=new Set(words(n));if(w.size<2)return[];const out=[];
 for(let i=nc;i<N.length;i++){if(!on(M[i],true))continue;const x=words(N[i]);let c=0;for(const y of x)if(w.has(y))c++;const sc=c/(w.size+x.length-c);if(sc>=.5&&N[i]!==n)out.push([sc,i])}
 return out.sort((a,b)=>b[0]-a[0]).slice(0,5).map(x=>x[1])}
function pState(){return {kind:pMode,target:pMode==='rev'&&pTargetI!=null?N[pTargetI]:'',name:$('#pName').value.trim(),container:$('#pCont').value.trim().toUpperCase(),dtype:$('#pType').value,definition:$('#pDef').value.trim(),values:pVals.filter(v=>v.v.trim()).map(v=>({v:v.v.trim(),gone:!!v.gone,orig:!!v.orig})),workgroup:$('#pWg').value.trim(),forWhom:$('#pBy').value.trim(),reason:$('#pWhy').value.trim()}}
function checks(p){const C=[],n=p.name,cw=cwOf(n);
 const add=(st,t)=>C.push([st,t]);
 if(p.kind==='rev'){if(!p.target)add('bad','Pick the data point you want to revise.');else add('ok',p.target+' exists in the model.')}
 if(!n)add('bad','Give it a name.');
 else{
  if(/^[A-Z][A-Za-z0-9]*$/.test(n))add('ok','The name is UpperCamelCase.');else add('bad','Use UpperCamelCase: letters and digits only, starting with a capital.');
  if(cw)add('ok','It ends in the class word '+cw+'.');else add('bad','End the name in a class word such as Amount, Count, Date, Identifier, Indicator, Percent or Type.');
  const ex=IX[n];
  if(p.kind==='new'){if(ex!=null&&!isC(ex))add('bad',n+' is already in the model.');else add('ok','No data point has this exact name.')}
  else if(p.target&&n!==p.target){if(ex!=null&&!isC(ex))add('bad','The new name '+n+' is already in the model.');else add('warn','Renaming a data point isn\'t backward compatible. Every 3.6 release so far has been additive.')}
  const sim=similar(n).filter(i=>N[i]!==p.target);if(sim.length)add('warn','Similar data points already exist: '+sim.map(i=>'<button type="button" data-ex="'+i+'">'+esc(N[i])+'</button>').join(', ')+'. Check one of these doesn\'t already cover it.');
 }
 const ci=IX[p.container];
 if(!p.container)add('bad','Choose the container it belongs in.');else if(ci==null||!isC(ci)||!on(M[ci],true))add('bad',esc(p.container)+' isn\'t a container in '+(HASDR?CL+' or '+NL:NL)+'.');else add('ok',esc(p.container)+' is a container in the model.');
 if(!p.dtype)add('bad','Choose a data type.');else if(cw&&CWT[cw]&&CWT[cw]!==p.dtype)add('warn','A name ending in '+cw+' is usually '+(CWT[cw]==='Enumerated'?'an enumerated list':'the '+CWT[cw]+' data type')+'.');else add('ok','The data type fits the class word.');
 if(p.definition.length<25)add('bad','Write a full definition.');else add('ok','There\'s a definition.');
 if(cw&&TIPS[cw])add('tip','Tip from the dictionary: '+TIPS[cw]+'.');
 if(p.dtype==='Enumerated'){const live=p.values.filter(v=>!v.gone);
  if(live.length<2)add('bad','List at least two allowed values.');else add('ok',live.length+' allowed values.');
  const badv=live.filter(v=>!/^[A-Z][A-Za-z0-9]*$/.test(v.v));if(badv.length)add('warn','Allowed values are usually UpperCamelCase, like FirstLien: '+badv.map(v=>esc(v.v)).join(', ')+'.');
  if(live.some(v=>v.v==='Other'))add('tip','Include '+esc(n||'the name')+'OtherDescription too. '+fmt(OS().withDesc)+' of the '+fmt(OS().withOther)+' lists with Other have one.');else add('tip',fmt(OS().withOther)+' of '+fmt(OS().lists)+' lists include Other, for values not on the list.');
  if(p.values.some(v=>v.gone))add('warn','Removing allowed values isn\'t backward compatible.');}
 if(p.kind==='rev'&&pTargetI!=null){const od=D.def[pTargetI]||'';if(p.definition&&p.definition!==od)add('tip','The definition changes from the '+NL+' wording.')}
 if(!p.reason)add('warn','Add the business need, so reviewers know why.');
 return C}
function pXmlLines(p){const ci=IX[p.container];if(ci==null||!isC(ci))return[];const path=pathTo(ci);if(!path.length||path[0]!==IX.MESSAGE)return[];
 const L=xmlFor(path,null),k=path.length,ty=p.dtype,cw=cwOf(p.name);
 const sv=ty==='Enumerated'?((p.values.find(v=>!v.gone)||{}).v||'Other'):({Amount:'125000.00',Count:'2',Date:'2026-12-12',Datetime:'2026-12-12T08:00:00Z',Indicator:'true',Percent:'6.2500',Identifier:'A1B2C3',String:'Sample text',Code:'01',Year:'2026',Month:'--12',Day:'---12',Numeric:'1',Value:'Sample',Rate:'0.5',Time:'08:00:00',URL:'https://example.com',URI:'urn:example'}[ty]||'Sample');
 L.splice(k,0,[k,'<'+(p.name||'NewDataPoint')+'>'+sv+'</'+(p.name||'NewDataPoint')+'>']);return L}
function pRender(){const p=pState();const C=checks(p);
 $('#pChecks').innerHTML=C.map(([st,t])=>'<div class="'+st+'"><i>'+({ok:'✓',warn:'!',bad:'×',tip:'i'}[st])+'</i><span>'+t+'</span></div>').join('');
 const L=pXmlLines(p);$('#pXml').innerHTML=L.length?linesHTML(L):'<div style="white-space:normal;color:var(--ink-3)">Choose a container to see the path.</div>';
 $('#pSave').disabled=!pCanWrite||C.some(c=>c[0]==='bad');
 if(!pCanWrite)$('#pMsg').textContent='You can read proposals here but not save them. Ask Jonna for Edit access.';else if(C.some(c=>c[0]==='bad'))$('#pMsg').textContent='Fix the items marked × to save.';else if(!pEdit)$('#pMsg').textContent='';}
function pValsRender(){$('#pVals').innerHTML=pVals.map((v,k)=>'<div class="vrow"><input data-v="'+k+'" value="'+esc(v.v)+'" placeholder="For example, FirstLien" aria-label="Allowed value '+(k+1)+'"'+(v.gone?' class="gone" readonly':'')+'><button type="button" data-rm="'+k+'" aria-label="'+(v.orig?(v.gone?'Keep':'Remove')+' this value':'Delete this value')+'" title="'+(v.orig?(v.gone?'Keep':'Remove'):'Delete')+'">'+(v.gone?'↺':'×')+'</button></div>').join('')}
$('#pVals').addEventListener('input',e=>{const k=e.target.dataset.v;if(k!=null){pVals[+k].v=e.target.value;pRender()}});
$('#pVals').addEventListener('click',e=>{const b=e.target.closest('[data-rm]');if(!b)return;const k=+b.dataset.rm;if(pVals[k].orig)pVals[k].gone=!pVals[k].gone;else pVals.splice(k,1);pValsRender();pRender()});
$('#pAddVal').addEventListener('click',()=>{pVals.push({v:''});pValsRender();const ins=$('#pVals').querySelectorAll('input');ins[ins.length-1].focus()});
function setMode(m){pMode=m;$('#pmNew').setAttribute('aria-pressed',m==='new');$('#pmRev').setAttribute('aria-pressed',m==='rev');$('#fTarget').hidden=m!=='rev';pRender()}
$('#pmNew').addEventListener('click',()=>{if(pEdit)return;setMode('new')});$('#pmRev').addEventListener('click',()=>{if(pEdit)return;setMode('rev')});
$('#pType').addEventListener('change',()=>{$('#fVals').hidden=$('#pType').value!=='Enumerated';if(!$('#fVals').hidden&&!pVals.length){pVals=[{v:''},{v:''}];pValsRender()}pRender()});
['pName','pDef','pWg','pBy','pWhy'].forEach(id=>$('#'+id).addEventListener('input',()=>{if(id==='pName'){const cw=cwOf($('#pName').value.trim());if(cw&&!$('#pType').value){$('#pType').value=CWT[cw];$('#pType').dispatchEvent(new Event('change'))}}pRender()}));
function dropFor(inp,drop,onlyC,pickFn){inp.addEventListener('input',()=>{const L=search(inp.value,12,!onlyC).filter(i=>onlyC?isC(i):!isC(i));if(!L.length||inp.value.trim().length<2){drop.hidden=true;pRender();return}
 drop.hidden=false;drop.innerHTML=L.map(i=>'<button type="button" data-d="'+i+'">'+esc(N[i])+'<small>'+esc(N[(pathTo(i).slice(-2)[0])]||'')+'</small></button>').join('');pRender()});
 drop.addEventListener('click',e=>{const b=e.target.closest('[data-d]');if(!b)return;drop.hidden=true;pickFn(+b.dataset.d)});
 document.addEventListener('click',e=>{if(!e.target.closest('.fld'))drop.hidden=true})}
dropFor($('#pCont'),$('#dCont'),true,i=>{$('#pCont').value=N[i];pRender()});
dropFor($('#pTarget'),$('#dTarget'),false,i=>{pTargetI=i;$('#pTarget').value=N[i];$('#pName').value=N[i];const par=pathTo(i);$('#pCont').value=N[par[par.length-2]]||'';
 const k=kind(i);$('#pType').value=k==='Enumerated'?'Enumerated':(['Amount','Code','Count','Date','Datetime','Day','Identifier','Indicator','Month','Numeric','Percent','Rate','String','Time','URI','URL','Value','Year'].includes(k)?k:'');
 $('#pDef').value=D.def[i]||'';const e=(D.enums[N[i]]||[]).filter(x=>on(x[1],true));pVals=e.map(x=>({v:x[0],orig:true}));$('#fVals').hidden=$('#pType').value!=='Enumerated';pValsRender();pRender()});
$('#pChecks').addEventListener('click',e=>{const b=e.target.closest('[data-ex]');if(b){goPage('explore');setTimeout(()=>pick(+b.dataset.ex),60)}});
function pClear(){pEdit=null;pTargetI=null;pVals=[];['pTarget','pName','pCont','pDef','pWg','pBy','pWhy'].forEach(id=>$('#'+id).value='');$('#pType').value='';$('#fVals').hidden=true;pValsRender();$('#pfh').textContent='Propose a Change';$('#pMsg').textContent='';setMode('new')}
$('#pClear').addEventListener('click',pClear);
$('#pCopy').addEventListener('click',async()=>{const b=$('#pCopy');try{await navigator.clipboard.writeText(linesText(pXmlLines(pState())));b.textContent='Copied'}catch(e){b.textContent='Copy blocked'}setTimeout(()=>b.textContent='Copy',1600)});
/* Proposals live in data/proposals.json as {docs:{<id>:{...}}}. A save reads the file as it is now and lays this one
   proposal over it, so someone else's proposal saved meanwhile is kept. Saves record who made them. Withdrawing sets a
   proposal aside (archived) so it can be brought back; nothing is deleted. */
function propList(){return Object.keys(PDOCS).map(k=>Object.assign({id:k},PDOCS[k]))}
function readProps(){
 if(PREVIEW){PROPS=propList();HEALTH.propAt=Date.now();pRenderList();return Promise.resolve()}
 return call('/data/proposals','GET').then(b=>{PDOCS=(b&&b.data&&b.data.docs)||{};PSHA=(b&&b.sha)||null;HEALTH.propAt=Date.now();HEALTH.propErr='';since('prop',false);HEALTH.propBytes=bytes({docs:PDOCS});PROPS=propList();pRenderList();if(pOpenId)pOpen(pOpenId)},
  e=>{if(e&&e.status===404){PDOCS={};PROPS=[];HEALTH.propAt=Date.now();HEALTH.propErr='';pRenderList();return}if(!isRateLimit(e)){HEALTH.propErr=e.code||e.message;since('prop',true)}})}
function saveDoc(id,doc){
 if(PREVIEW){if(doc===null)delete PDOCS[id];else PDOCS[id]=doc;PROPS=propList();pRenderList();return Promise.resolve()}
 lsSet('unsaved:'+me().email,{id,doc});
 return call('/data/proposals','GET').catch(e=>{if(e&&e.status===404)return {data:{docs:{}},sha:null};throw e}).then(b=>{
  const docs=Object.assign({},(b&&b.data&&b.data.docs)||{});if(doc===null)delete docs[id];else docs[id]=doc;
  return call('/data/proposals','PUT',{content:{docs},sha:(b&&b.sha)||null})}).then(res=>{
  PDOCS=(res&&res.data&&res.data.docs)||Object.assign({},PDOCS,{[id]:doc});PSHA=(res&&res.sha)||PSHA;HEALTH.lastSave=Date.now();HEALTH.lastSaveErr='';HEALTH.propBytes=bytes({docs:PDOCS});
  lsSet('unsaved:'+me().email,null);PROPS=propList();pRenderList()},e=>{HEALTH.lastSaveErr=e.code||e.message;throw e})}
function saveWithRetry(id,doc,msg){
 return saveDoc(id,doc).catch(e=>{
  if(isRateLimit(e)){$('#pMsg').textContent='Kept here; saves at '+hm(PAUSE.until)+'.';return new Promise(r=>setTimeout(r,Math.max(1000,PAUSE.until-Date.now()+2000))).then(()=>saveWithRetry(id,doc,msg))}
  if(e&&(e.code==='TOKEN_EXPIRED'||e.code==='SIGNED_OUT'||e.status===401)&&RS())return RS().signIn({reason:'expired'}).then(()=>saveWithRetry(id,doc,msg));
  if(e&&e.code==='VIEW_ONLY'){pCanWrite=false;pRender();throw e}
  throw e})}
$('#pSave').addEventListener('click',()=>{if(!pCanWrite)return;const p=pState(),C=checks(p);if(C.some(c=>c[0]==='bad'))return;const b=$('#pSave');b.disabled=true;$('#pMsg').textContent='Saving…';
 const now=Date.now(),u=me(),old=pEdit?PDOCS[pEdit]:null,id=pEdit||('p'+now.toString(36)+Math.random().toString(36).slice(2,7));
 const body=Object.assign({},p,{status:old?old.status||'Proposed':'Proposed',createdBy:old?old.createdBy||u.email:u.email,createdByName:old?old.createdByName||u.name:u.name,createdAt:old?old.createdAt||now:now,updatedAt:now,updatedBy:u.email,updatedByName:u.name,archived:false,checksPassed:C.filter(c=>c[0]==='ok').length,checksToReview:C.filter(c=>c[0]==='warn').length,
  log:((old&&old.log)||[]).concat({at:now,by:u.name,what:old?'Changed it':'Proposed it'}).slice(-40)});
 saveWithRetry(id,body).then(()=>{$('#pMsg').textContent=pEdit?'Saved your changes.':'Saved. It\'s listed below.';pEdit=null;setTimeout(pClear,1800)},err=>{$('#pMsg').textContent=err&&err.code==='VIEW_ONLY'?'Your access is view only, so this wasn\'t saved.':'It didn\'t save. Your proposal is still in the form; try again in a moment.';b.disabled=false})});
function pWhen(t){try{return new Date(t).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})}catch(e){return ''}}
function pRenderList(){const all=PROPS.slice().sort((a,b)=>String(a.name).localeCompare(String(b.name)));const live=all.filter(x=>!x.archived),gone=all.filter(x=>x.archived);
 const nNew=live.filter(x=>x.kind==='new').length,nRev=live.length-nNew,ppl=new Set(live.map(x=>x.createdBy).filter(Boolean)).size;
 $('#prk').innerHTML=kpi('Proposals',fmt(live.length),'open now')+kpi('New Data Points',fmt(nNew),'proposed additions')+kpi('Revisions',fmt(nRev),'changes to existing ones')+kpi('Contributors',fmt(ppl),'people who have proposed');
 const F=[['all','All'],['new','New Data Points'],['rev','Revisions']];if(gone.length)F.push(['gone','Withdrawn ('+gone.length+')']);if(pFilter==='gone'&&!gone.length)pFilter='all';
 $('#pFil').innerHTML=F.map(([k,l])=>'<button type="button" data-pf="'+k+'" aria-pressed="'+(pFilter===k)+'">'+l+'</button>').join('');
 const L=pFilter==='gone'?gone:live.filter(x=>pFilter==='all'||x.kind===pFilter);
 if(!L.length){$('#pList').innerHTML='<div class="how"><div><b>Draft It</b><span>Pick New Data Point or Revise a Data Point and fill in the fields above.</span></div><div><b>Pass the Checks</b><span>Fix anything marked ×. Items marked ! are worth a second look.</span></div><div><b>Save to Share</b><span>Saved proposals appear here for everyone with access. They don\'t change the model; MISMO\'s workgroup process does.</span></div></div>';return}
 $('#pList').innerHTML='<div class="plist">'+L.map(x=>'<button type="button" class="pc" data-pid="'+esc(x.id)+'"><div class="tags"><span class="tag">'+(x.kind==='new'?'New Data Point':'Revision')+'</span>'+(x.archived?'<span class="tag">Withdrawn</span>':x.checksToReview?'<span class="tag w">'+x.checksToReview+' to review</span>':'<span class="tag ok">Checks passed</span>')+'</div><b>'+esc(x.name)+'</b><span class="meta">'+esc(x.container||'')+(x.workgroup?' · '+esc(x.workgroup):'')+'</span><span class="meta">'+esc(x.createdByName||'Someone')+' · '+pWhen(x.updatedAt||x.createdAt)+'</span></button>').join('')+'</div>'}
$('#pFil').addEventListener('click',e=>{const b=e.target.closest('[data-pf]');if(b){pFilter=b.dataset.pf;pRenderList()}});
$('#pList').addEventListener('click',e=>{const b=e.target.closest('[data-pid]');if(b)pOpen(b.dataset.pid)});
let pOpenId=null;
function pOpen(id){const x=PROPS.find(y=>y.id===id);if(!x)return;pOpenId=id;
 const mine=x.createdBy&&x.createdBy===me().email,admin=isAdmin(),can=(mine||admin)&&pCanWrite;
 $('#rTitle').textContent=(x.kind==='new'?'New Data Point':'Revision')+' · '+(x.name||'');
 let h='<div class="itags ftags"><span class="tag">'+(x.kind==='new'?'New Data Point':'Revision of '+esc(x.target))+'</span><span class="tag">'+(x.archived?'Withdrawn':esc(x.status||'Proposed'))+'</span></div><h2>'+esc(x.name)+'</h2><p>'+esc(x.definition)+'</p>';
 h+='<div class="rfacts"><div><span>Container</span><b>'+esc(x.container)+'</b></div><div><span>Data Type</span><b>'+esc(x.dtype)+'</b></div><div><span>Workgroup</span><b>'+esc(x.workgroup||'Not given')+'</b></div><div><span>Proposed By</span><b>'+esc(x.createdByName||'Someone')+'</b><span>'+pWhen(x.createdAt)+'</span></div></div>';
 if(x.kind==='rev'&&IX[x.target]!=null){const od=D.def[IX[x.target]]||'';if(od!==x.definition)h+='<h3>Definition Change</h3><p class="diff"><del>'+esc(od)+'</del><br><ins>'+esc(x.definition)+'</ins></p>'}
 if((x.values||[]).length)h+='<h3>Allowed Values</h3><div class="lchips">'+x.values.map(v=>'<span'+(v.gone?' style="text-decoration:line-through"':(!v.orig&&x.kind==='rev'?' class="nw"':''))+'>'+esc(v.v)+'</span>').join('')+'</div>';
 if(x.reason)h+='<h3>Business Need</h3><p>'+esc(x.reason)+'</p>';
 if(x.forWhom)h+='<h3>Submitted For</h3><p>'+esc(x.forWhom)+'</p>';
 const P2=Object.assign({},x,{values:x.values||[]});h+='<h3>Automatic Checks Today</h3><div class="cl">'+checks(P2).map(([st,t])=>'<div class="'+st+'"><i>'+({ok:'✓',warn:'!',bad:'×',tip:'i'}[st])+'</i><span>'+t+'</span></div>').join('')+'</div>';
 const L=pXmlLines(P2);if(L.length)h+='<h3>Where It Would Sit</h3><div class="lcode">'+linesHTML(L)+'</div>';
 if((x.log||[]).length)h+='<h3>History</h3><div class="lchips">'+x.log.slice().reverse().map(l=>'<span>'+esc(pWhen(l.at)+' · '+l.by+' · '+l.what)+'</span>').join('')+'</div>';
 if(can)h+='<div class="pact" style="margin-top:18px">'+(x.archived?'<button type="button" class="btn pri" id="rBack">Bring It Back</button>':'<button type="button" class="btn pri" id="rEdit">Edit</button><button type="button" class="btn" id="rDel">Withdraw</button>')+'</div>';
 $('#rBody').innerHTML=h;const r=$('#rpane');r.classList.add('open');r.setAttribute('aria-hidden','false');
 if(can){if(x.archived)$('#rBack').addEventListener('click',()=>pArchive(x,false));else{$('#rEdit').addEventListener('click',()=>pLoad(x));$('#rDel').addEventListener('click',()=>pConfirmDel(x))}}
 if(window.MismoBack)MismoBack.check()}
function pClose(){const r=$('#rpane');if(!r.classList.contains('open'))return;r.classList.remove('open');r.setAttribute('aria-hidden','true');pOpenId=null;if(window.MismoBack)MismoBack.check()}
$('#rClose').addEventListener('click',pClose);
$('#rWide').addEventListener('click',()=>{const r=$('#rpane');r.classList.toggle('wide');$('#rWide').textContent=r.classList.contains('wide')?'Normal Size':'Expand'});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('.rdlg')&&$('#rpane').classList.contains('open'))pClose()});
function pLoad(x){pClose();goPage('proposals');pEdit=x.id;setMode(x.kind);pTargetI=x.target?IX[x.target]??null:null;$('#pTarget').value=x.target||'';$('#pName').value=x.name||'';$('#pCont').value=x.container||'';$('#pType').value=x.dtype||'';$('#pDef').value=x.definition||'';$('#pWg').value=x.workgroup||'';$('#pBy').value=x.forWhom||'';$('#pWhy').value=x.reason||'';
 pVals=(x.values||[]).map(v=>({v:v.v,gone:v.gone,orig:v.orig}));$('#fVals').hidden=x.dtype!=='Enumerated';pValsRender();$('#pfh').textContent='Edit Proposal: '+(x.name||'');$('#pMsg').textContent='Editing a saved proposal.';pRender();$('#v-proposals').scrollIntoView({behavior:'smooth'})}
function pArchive(x,on){const u=me(),now=Date.now();const doc=Object.assign({},PDOCS[x.id]||x,{archived:on,archivedAt:on?now:null,archivedBy:on?u.email:null,log:((PDOCS[x.id]||x).log||[]).concat({at:now,by:u.name,what:on?'Withdrew it':'Brought it back'}).slice(-40)});delete doc.id;
 return saveWithRetry(x.id,doc).then(()=>{pClose()},()=>{})}
function pConfirmDel(x){const d=document.createElement('div');d.className='rdlg';d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');d.innerHTML='<div><p>Withdraw the proposal for <b>'+esc(x.name)+'</b>? It moves to Withdrawn, where it can be brought back.</p><div class="pact"><button type="button" class="btn pri" data-y="1">Withdraw</button><button type="button" class="btn" data-n="1">Keep It</button></div></div>';
 $('#app').appendChild(d);d.querySelector('[data-n]').focus();d.addEventListener('click',e=>{if(e.target.dataset.y){pArchive(x,true);d.remove()}else if(e.target.dataset.n||e.target===d)d.remove();if(window.MismoBack)MismoBack.check()});if(window.MismoBack)MismoBack.check()}
if(window.MismoBack){MismoBack.layer({isOpen:()=>$('#rpane').classList.contains('open'),close:pClose});MismoBack.layer({isOpen:()=>!!$('.rdlg'),close:()=>{const d=$('.rdlg');if(d)d.remove()}})}
let propTimer=0;
function proposals(){typeOptions();pValsRender();pCanWrite=canEditRM();pRender();pRenderList();readProps();
 const kept=!PREVIEW&&lsGet('unsaved:'+me().email,null);if(kept&&kept.doc&&!PDOCS[kept.id]){$('#pMsg').textContent='A proposal you saved earlier didn\'t finish saving. Sending it now…';saveWithRetry(kept.id,kept.doc).then(()=>{$('#pMsg').textContent='Saved the proposal from earlier.'},()=>{})}
 clearInterval(propTimer);propTimer=setInterval(()=>{if(!document.hidden&&CUR_V==='proposals')readProps()},15*60000)}

/* Page errors go to data/errors.json (no names, emails or proposal text: only the message, where, how often). Never a pop-up. */
const ERRS={queue:{},sent:0,t:0};
function noteError(msg,where){if(PREVIEW)return;const k=(String(msg)+'|'+String(where)).slice(0,160);const q=ERRS.queue[k]||(ERRS.queue[k]={message:String(msg).slice(0,300),where:String(where||'').slice(0,200),count:0,first:Date.now(),last:0});q.count++;q.last=Date.now();clearTimeout(ERRS.t);ERRS.t=setTimeout(sendErrors,8000)}
function sendErrors(){const q=ERRS.queue;if(!Object.keys(q).length)return;if(!(RS()&&RS().token())||paused()||Date.now()-ERRS.sent<60000){ERRS.t=setTimeout(sendErrors,60000);return}ERRS.queue={};ERRS.sent=Date.now();
 call('/data/errors','GET').catch(e=>{if(e&&e.status===404)return {data:{errors:{}},sha:null};throw e}).then(b=>{const out=Object.assign({},(b&&b.data&&b.data.errors)||{}),cut=Date.now()-7*86400000;
  Object.keys(out).forEach(k=>{if((out[k].last||0)<cut)delete out[k]});Object.keys(q).forEach(k=>{const o=out[k];out[k]=o?Object.assign(o,{count:(o.count||0)+q[k].count,last:q[k].last}):q[k]});
  const keys=Object.keys(out).sort((a,b)=>out[b].last-out[a].last).slice(0,40),slim={};keys.forEach(k=>slim[k]=out[k]);return call('/data/errors','PUT',{content:{errors:slim},sha:(b&&b.sha)||null})}).catch(()=>{})}
window.addEventListener('error',e=>noteError(e.message,(e.filename||'').split('/').pop()+':'+e.lineno));
window.addEventListener('unhandledrejection',e=>noteError(e.reason&&(e.reason.message||e.reason.code)||'rejection','promise'));

/* =================== SYSTEM HEALTH =================== */
function healthLine(st,title,detail){return '<div class="hline '+st+'"><i>'+({ok:'✓',warn:'!',bad:'×'}[st])+'</i><div><b>'+esc(title)+'</b><span>'+detail+'</span></div></div>'}
function renderHealth(){const now=Date.now(),L=[];
 L.push(HEALTH.modelErr?healthLine('bad','The Model','Couldn\'t be read ('+esc(HEALTH.modelErr)+'). Reload the page; if it stays, check model/model-index.json and its parts in GitMISMO/reference-model-data.'):healthLine('ok','The Model','Read '+(HEALTH.modelAt?hm(HEALTH.modelAt):'—')+' · '+fmt(Math.round(HEALTH.modelBytes/1024))+' kB · releases '+esc(D.v[0])+' to '+esc(D.v[D.v.length-1])+(D.built?' · built '+esc(D.built):'')));
 const mb=HEALTH.modelBytes;L.push(mb>READ_RED?healthLine('bad','Model Size',fmt(Math.round(mb/1024))+' kB is over the 4 MB read line. Split the model file.'):mb>READ_AMBER?healthLine('warn','Model Size',fmt(Math.round(mb/1024))+' kB is over the 3 MB read line.'):healthLine('ok','Model Size',fmt(Math.round(mb/1024))+' kB, under the 3 MB read line.'));
 const pb=HEALTH.propBytes;L.push(pb>STORE_LIMIT?healthLine('bad','Proposals Storage',fmt(Math.round(pb/1024))+' kB is over 70% of the 1 MB save limit. Withdrawn proposals can move to a yearly file.'):healthLine('ok','Proposals Storage',fmt(Math.round(pb/1024))+' kB of the 700 kB line ('+Math.round(pb/STORE_LIMIT*100)+'%).'));
 L.push(HEALTH.propErr?healthLine('bad','Reading Proposals','Couldn\'t read data/proposals.json since '+hm(since('prop',true))+' ('+esc(HEALTH.propErr)+'). It tries again every 15 minutes.'):healthLine('ok','Reading Proposals',HEALTH.propAt?'Last read '+hm(HEALTH.propAt)+'; read again every 15 minutes while Proposals is open.':'Read when Proposals opens.'));
 L.push(HEALTH.lastSaveErr?healthLine('bad','Saving','The last save didn\'t go through ('+esc(HEALTH.lastSaveErr)+'). The proposal is kept in the browser and goes again on the next visit.'):healthLine('ok','Saving',HEALTH.lastSave?'Last saved '+hm(HEALTH.lastSave)+'.':'Nothing saved this visit.'));
 L.push(paused()?healthLine('warn','GitHub\'s Hourly Limit','Reading and saving are paused until about '+hm(PAUSE.until)+'. Nothing is lost; it all goes again by itself.'):healthLine('ok','GitHub\'s Hourly Limit','Not reached.'));
 L.push(!HASDR?healthLine('ok','Release Status',esc(CL)+' is the newest release and is published.'):CPAST?healthLine('warn','Release Status',esc(NL)+'\'s comment period ended '+esc(CEND)+'. When it\'s published, set its status to published (with the date) in sources/releases.json, and add the final files if they changed.'):healthLine('ok','Release Status',esc(NL)+' is in public comment'+(CEND?' until '+esc(CEND):'')+'; '+esc(CL)+' is the current release.'));
 L.push(healthLine('ok','Incoming Connections','None. The model comes from MISMO\'s release files through this app\'s own Rebuild Model job; no other system sends it anything.'));
 L.push(healthLine('ok','Background Jobs','Rebuild Model (when release files are added) and Storage Check (daily), both in GitMISMO/reference-model-data. Failures go to the Failure Watcher.'));
 $('#hlist').innerHTML=L.join('');
 const bad=L.filter(x=>x.includes('hline bad')).length,warn=L.filter(x=>x.includes('hline warn')).length;
 $('#hk').innerHTML=kpi('Checks Passing',fmt(L.length-bad-warn)+' of '+L.length,bad||warn?'see the lines marked below':'everything is working')+kpi('Model Size',fmt(Math.round(HEALTH.modelBytes/1024))+' kB','read line 3 MB')+kpi('Proposals File',Math.round(HEALTH.propBytes/STORE_LIMIT*100)+'%','of the 700 kB line')+kpi('Version',esc(BUILD.split(' · ')[1]||BUILD),esc(BUILD.split(' · ')[0]||''))}

/* =================== HELP =================== */
const HELP=[
 ['The Big Picture','What the Reference Model is, in plain terms: one name for every fact, one home for every fact, so every system reads a loan the same way. The map shows where the data lives inside a deal, sized by how many data points each area holds. Click a block to step into it.'],
 ['Explore the Model','Every container and data point, as a map. Click a container to step inside, click the center to step back, or search. The row of releases rebuilds the map for any Version 3 release from 3.0 to the newest ({NEWD}); orange marks what that release added. The panel on the right shows the definition, data type, allowed values, where it\'s found and the XML.'],
 ['Find a Data Point','Type a name and see its shortest path from MESSAGE as nested boxes, its definition, its allowed values and XML you can copy.'],
 ['How It Reads','A real loan snippet you can click line by line, the eight naming rules (with numbers counted from the model), the mix of data types and the named relationships.'],
 ['Releases','How the model grew from 3.0, with what each 3.6 release added.'],
 ['What {NEW} Adds','{NEWDESC}'],
 ['What\'s in the Package','The files MISMO publishes with a release, and how this app was checked against them.'],
 ['Built on It','The GSE exchanges, MISMO datasets and document standards that use the model.'],
 ['Proposals','Draft a new data point or a change to one, with automatic checks against the model\'s own rules. Saving shares it with everyone who has access; it doesn\'t change the model. Withdraw sets a proposal aside, and it can be brought back.'],
 ['System Health','Whether the model and proposals can be read and saved, how full the files are, and the background jobs.']];
function renderHelp(){const fill=t=>t.replace('{NEWD}',DL()).replace('{NEW}',NL).replace('{NEWDESC}',HASDR?'The draft release in public comment: new branches, data points and allowed values. Members and workgroup participants only until it\'s final.':'What the newest release added: new branches, data points and allowed values.');$('#helpbody').innerHTML=HELP.map(h=>'<div class="card"><h3>'+esc(fill(h[0]))+'</h3><p>'+esc(fill(h[1]))+'</p></div>').join('')+
 '<div class="card hwide"><h3>How It Connects</h3><p><b>Reads:</b> the model (model/model-index.json and its parts, model/model-1.json and on) in the private repository GitMISMO/reference-model-data, through the save relay (project key reference-model), after the resources.mismo.org sign-in. <b>Saves:</b> data/proposals.json and data/errors.json in the same repository. <b>Rebuilds:</b> the Rebuild Model job in that repository turns MISMO\'s release files in sources/ (data dictionary, version comparison report, XML schema) into the model\'s parts (model/model-1.json and on, under 800 KB each) and checks it against the schema. <b>Sends:</b> nothing; no emails. <b>Team HQ</b> reads this page\'s title, description, theme color and figure boxes for its tile.</p></div>'+
 '<div class="card hwide"><h3>Where the Numbers Come From</h3><p>Every name, definition, data type, allowed value and release mark comes from MISMO\'s own Logical Data Dictionary and Version Comparison Report, checked against the XML Schema: every parent-and-child link, definition, data type and list of allowed values matches, and every XML example on the page validates. Definitions are the latest release\'s wording. Sample values in XML examples are illustrative.</p><p style="margin-top:8px;color:var(--ink-3)">Version '+esc(BUILD)+'</p></div>'}

/* =================== RAIL SEARCH =================== */
window.__rmSearch=function(q){const out=[];if(!D)return out;const t=String(q||'').trim();if(t.length<2)return out;
 searchAny(t,12).forEach(i=>out.push({group:isC(i)?'Containers':'Data Points',name:N[i],where:isC(i)?'':(N[(pathToV(i,(M[i]>>vb&1)?vb:11).slice(-2)[0])]||''),go:()=>{goPage('explore');setTimeout(()=>pick(i),60)}}));
 PROPS.filter(x=>String(x.name||'').toLowerCase().includes(t.toLowerCase())).slice(0,6).forEach(x=>out.push({group:'Proposals',name:x.name,where:x.container,go:()=>{goPage('proposals');pOpen(x.id)}}));
 return out};

/* =================== PAGES =================== */
const VIEWS=['picture','explore','find','reads','releases','draft','inside','built-on','proposals','health','help'];
const done={};let CUR_V='picture';
/* links inside the pages (<a href="#explore">) and the browser's own back and forward: go to that page
   (Dec 12: the three links at the foot of The Big Picture did nothing, because only the left menu switched pages) */
document.addEventListener('click',e=>{const a=e.target.closest('a[href^="#"]');if(!a||!$('#app').contains(a))return;const h=a.getAttribute('href').slice(1);if(!VIEWS.includes(h))return;e.preventDefault();goPage(h);try{window.scrollTo({top:0})}catch(x){}const m=$('#app');if(m&&m.scrollTo)m.scrollTo({top:0})});
window.addEventListener('hashchange',()=>{const h=location.hash.slice(1);if(VIEWS.includes(h)&&h!==CUR_V)goPage(h)});
function goPage(h){if(!VIEWS.includes(h))h='picture';CUR_V=h;if(!D){return}
 VIEWS.forEach(v=>{const s=$('#v-'+v);if(s)s.hidden=v!==h});
 $('#app').classList.toggle('ondark',h==='picture'||h==='explore');   /* the footnote matches the dark pages (Dec 12: it showed as a pale band under Explore) */
 if(window.__railMark)window.__railMark(h);
 const hh=h==='picture'?'':'#'+h;if(location.hash!==hh&&!(h==='picture'&&!location.hash))history.replaceState(null,'',location.pathname+location.search+hh);
 if(h==='explore'){if(!done.e){done.e=1;vstrip();setStack([IX.MESSAGE]);ro.observe($('#orbw'))}else if(Math.abs($('#orbw').clientWidth-lastW)>8)draw()}
 if(h==='picture'){if(!done.p){done.p=1;picture();new ResizeObserver(()=>{const w=$('#tm').clientWidth;if(w&&Math.abs(w-tmW)>8)tmap()}).observe($('#tm'))}}
 if(h==='find'&&!done.f){done.f=1;fSel=IX.NoteAmount;fList();fDet()}
 if(h==='reads'&&!done.r){done.r=1;reads();readsStatic()}
 if(h==='releases'&&!done.v){done.v=1;releases()}
 if(h==='draft'&&!done.d){done.d=1;draftView()}
 if(h==='inside'&&!done.i){done.i=1;inside()}
 if(h==='built-on'&&!done.b){done.b=1;built()}
 if(h==='proposals'&&!done.pr){done.pr=1;proposals()}
 if(h==='health')renderHealth();
 if(h==='help'&&!done.h){done.h=1;renderHelp()}
 window.scrollTo(0,0)}
window.go=goPage;window.__rmCur=()=>CUR_V;

function boot(){
 const start=()=>load().then(d=>{D=d;prep();window.__rm={xmlFor:(p,l)=>xmlFor(p,l),linesText:L=>linesText(L),pathTo:i=>pathTo(i),kidsOf:(i,d)=>kidsOf(i,d),sample:i=>sample(i),get IX(){return IX},get D(){return D},isC:i=>isC(i),shape:(i,p)=>shapeLines(i,p,true)};N.forEach((n,i)=>{if(IX[n]==null)IX[n]=i});bfs();
 for(let i=nc;i<N.length;i++)if(M[i]>>CUR&1&&depth[i]+1>maxDepth)maxDepth=depth[i]+1;
 $('#load').remove();$('#foot').hidden=false;if(PREVIEW)$('#pband').hidden=false;goPage(location.hash.slice(1)||'picture')}).catch(err=>{$('#lmsg').textContent='The model couldn\'t be read just now. Reload the page to try again.';noteError(err&&(err.message||err.code),'load')});
 if(PREVIEW){start();return}
 const rs=RS();if(!rs){$('#lmsg').textContent='The sign-in didn\'t load. Reload the page.';return}
 rs.requireAccess(PROJECT,{toolName:TOOL}).then(()=>{
  // Staff only (Jonna, Dec 12, 2026: "make sure only staff has access to it"): even if someone outside MISMO or MBA
  // is given access in People & Access by mistake, the page won't open for them.
  if(!isStaff(me().email)){$('#lmsg').textContent='The Reference Model Explorer is for MISMO staff only for now.';return}
  start()})}
function isStaff(e){return /@(mismo|mba)\.org$/i.test(String(e||'').trim())}
window.__rmIsStaff=isStaff;
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();
