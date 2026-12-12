/* Presenze & Ticket Pro · Home, lavori per cliente o reseller, Report aziende, Altro e Impostazioni.
   I file della cartella js/ si caricano in ordine (vedi index.html) e condividono le stesse variabili. */

/* interruttori della ditta (settings/rules, li cambiano Proprietario e Admin): RSL/reseller acceso se non spento, GPS spento se non acceso */
const rulesOf=()=>S.settings.rules||{},rslOn=()=>rulesOf().rsl!==false,gpsOn=()=>rulesOf().gps===true;

/* ---------- clienti per le tendine: diretti, reseller e clienti finali (campo rsl = nome del reseller) ---------- */
let CL=null,CLp=null,CLk='';
const byNome=(x,y)=>String(x.nome).localeCompare(String(y.nome),'it',{sensitivity:'base'}),cleanN=n=>String(n||'').replace(/\s+/g,' ').trim();
function clLoad(force){const k=(S.staff[uid]?role:'?');if(k!==CLk){CL=null;CLp=null;CLk=k}/* rilegge quando si conosce il ruolo */if(CL&&!force)return Promise.resolve(CL);if(CLp&&!force)return CLp;
 return CLp=(async()=>{let a=[];try{if(isA()){const v=(await db.doc('prev/clienti').get()).data()?.v;a=Array.isArray(v)?v:[]}else a=window.ptpCli?await ptpCli.nomi()||[]:[]}catch(e){a=CL||[]}
  const m=new Map();a.forEach(c=>{const k=cliKey(c?.nome);if(k)m.set(k,{nome:cleanN(c.nome),tipo:c.tipo||'',rsl:cleanN(c.rsl),email:c.email||''})});
  const h=isA()?new Map(((await cliHid())||[]).map(x=>[x.k,+x.at||0])):new Map();
  // clienti scritti nei ticket e non ancora nell'archivio (come nella pagina Clienti)
  Object.values(S.tix).forEach(t=>{const r=cleanN(t.rsl?.nome);if(r&&!m.has(cliKey(r))&&!h.has(cliKey(r)))m.set(cliKey(r),{nome:r,tipo:'reseller',rsl:''});
   const k=cliKey(t.cliente?.nome);if(!k||isInt(k)||m.has(k)||(h.has(k)&&(t.created||0)<=h.get(k)))return;m.set(k,{nome:cleanN(t.cliente.nome),tipo:'',rsl:r,email:t.cliente.email||''})});
  CL=[...m.values()].sort(byNome);CLp=null;return CL})()}
const clReset=()=>{CL=null;CLp=null},
 clRsl=()=>(CL||[]).filter(c=>c.tipo==='reseller'),
 clDir=()=>{const rk=new Set(clRsl().map(c=>cliKey(c.nome)));return(CL||[]).filter(c=>c.tipo!=='reseller'&&!(c.rsl&&rk.has(cliKey(c.rsl))))},
 clFin=r=>(CL||[]).filter(c=>c.tipo!=='reseller'&&c.rsl&&cliKey(c.rsl)===cliKey(r));
/* ticket aperti: del cliente diretto (cli), del cliente finale di un reseller (cli, rsl) o del solo reseller (cli vuoto, rsl) */
const tOpen=()=>Object.values(S.tix).filter(t=>t.status!=='Fatto'),
 tixFor=(cli,rsl)=>tOpen().filter(t=>{const tk=cliKey(t.cliente?.nome),tr=cliKey(t.rsl?.nome);
  if(!rsl)return!!cli&&tk===cliKey(cli)&&!tr;if(!cli)return tr===cliKey(rsl)&&!tk;return tk===cliKey(cli)&&(!tr||tr===cliKey(rsl))}),
 rslCnt=r=>{const f=new Set(clFin(r).map(c=>cliKey(c.nome))),rk=cliKey(r);return tOpen().filter(t=>cliKey(t.rsl?.nome)===rk||(!t.rsl&&f.has(cliKey(t.cliente?.nome)))).length},
 cntB=n=>E('span',{class:'cnt'+(n?'':' z')},n?n+' ticket':'0');
/* cliente nuovo creato al volo: Proprietario e Admin lo scrivono nell'archivio, i dipendenti con la funzione cliente_nuovo (solo nome) */
async function cliNew(nome,tipo,rsl){nome=cleanN(nome);if(!nome)return null;
 if(isInt(nome)){toast('È la tua ditta: per i lavori interni usa «🏠 Lavoro interno» nel ticket');return null}
 try{if(isA()){const r=db.doc('prev/clienti'),v=(await r.get()).data()?.v,a=Array.isArray(v)?v.slice():[];
   if(!a.some(x=>cliKey(x?.nome)===cliKey(nome))){a.push({nome,tipo:tipo||'',...(rsl?{rsl}:{})});await r.set({v:a})}}
  else if(window.ptpCli)await ptpCli.nuovo(nome,tipo||'',rsl||'')}catch(e){err(e);return null}
 CL=(CL||[]).filter(c=>cliKey(c.nome)!==cliKey(nome)).concat({nome,tipo:tipo||'',rsl:rsl||'',email:''}).sort(byNome);S.cli=null;
 toast('«'+nome+'» aggiunto'+(rsl?' sotto '+rsl:'')+' ✅');return nome}

/* tendina cercabile (sopra a tutto, anche sopra al modulo del ticket), con «+ Crea» per il nome nuovo */
function pickOne(title,items,cb,o){o=o||{};const q=E('input',{type:'search',placeholder:'🔎 Cerca'+(o.create?' o scrivi un nome nuovo':''),autocomplete:'off'}),box=E('div',{class:'pkl'});
 const ov=E('div',{class:'ov',id:'ovp',onclick:e=>{if(e.target===ov)ov.remove()}},E('div',{class:'md'},E('h3',{},title),q,box,E('div',{class:'row end',style:'margin-top:10px'},E('button',{class:'btn gh',onclick:()=>ov.remove()},'Chiudi'))));
 const go=v=>{ov.remove();cb(v)},draw=()=>{const raw=cleanN(q.value),w=cmpN(raw),L=items.filter(i=>!w||cmpN(i.nome).includes(w));
  box.replaceChildren(...(o.extra&&!w?[E('button',{class:'opt',onclick:()=>go(o.extra[0])},E('span',{},o.extra[1]))]:[]),
   ...L.map(i=>E('button',{class:'opt',onclick:()=>go(i.nome)},E('span',{},i.nome),i.n!=null?cntB(i.n):null)),
   o.create?(raw&&!items.some(i=>cliKey(i.nome)===cliKey(raw))?E('button',{class:'opt new',onclick:async()=>{ov.remove();const n=await o.create(raw);if(n)cb(n)}},'+ Crea «'+raw+'»'+(o.where?' '+o.where:'')):E('p',{class:'mu'},L.length||!w?'Non c\'è? Scrivi il nome e premi «+ Crea».':'Nessun risultato')):L.length?null:E('p',{class:'mu'},'Nessun risultato'))};
 q.addEventListener('input',draw);draw();$('#ovp')?.remove();document.body.append(ov);if(matchMedia('(min-width:900px)').matches)q.focus()}

/* scelta cliente diretto / reseller + cliente finale (+ ticket aperto): uguale nella Home e nel ticket.
   st = {mode:'dir'|'rsl', cli, rsl, fin ('-' = senza cliente finale), tix, bad} */
const selNew=()=>({mode:'dir',cli:'',rsl:'',fin:'',tix:'',bad:0}),
 selTix=st=>st.mode!=='rsl'?(st.cli?tixFor(st.cli):null):st.rsl&&st.fin?tixFor(st.fin==='-'?'':st.fin,st.rsl):null;
function selBox(st,o){o=o||{};const el=E('div',{class:'selb'});
 const auto=()=>{const n=st.mode!=='rsl'?st.cli:st.fin!=='-'?st.fin:'';if(n&&o.onPick)o.onPick(n);if(!o.tix)return;const L=selTix(st)||[];st.tix=L.length===1?L[0].id:'';if(L.length===1)toast('Collegato al ticket «'+L[0].title+'»')},
  mode=m=>()=>{Object.assign(st,selNew(),{mode:m});draw()},
  dd=(lab,val,n,bad,fn)=>E('label',{class:'f'},E('span',{},lab),E('button',{type:'button',class:'dd'+(bad?' bad':''),onclick:()=>clLoad().then(fn)},val?E('span',{class:'ddv'},val):E('span',{class:'ph'},CL?'Scegli…':'Carico…'),val&&n!=null?cntB(n):null));
 function draw(){if(o.noRsl)st.mode='dir';const d=st.mode!=='rsl',r=st.rsl,p=o.noRsl?[]:[E('div',{class:'seg'},E('button',{type:'button',class:d?'on':'',onclick:mode('dir')},'Cliente diretto'),E('button',{type:'button',class:d?'':'on',onclick:mode('rsl')},'Tramite reseller'))];
  if(d)p.push(dd('Cliente',st.cli,st.cli?tixFor(st.cli).length:null,st.bad&&!st.cli,()=>pickOne('Cliente',clDir().map(c=>({nome:c.nome,n:tixFor(c.nome).length})),v=>{st.cli=v;auto();draw()},{create:n=>isInt(n)&&o.onPick?(o.onPick(n),null):cliNew(n,'',''),where:'come cliente diretto'})));
  else{p.push(dd('Reseller',r,r?rslCnt(r):null,st.bad&&!r,()=>pickOne('Reseller',clRsl().map(c=>({nome:c.nome,n:rslCnt(c.nome)})),v=>{st.rsl=v;st.fin='';st.tix='';draw()},{create:n=>cliNew(n,'reseller',''),where:'come reseller'})));
   if(r)p.push(dd('Cliente finale',st.fin==='-'?'Senza cliente finale':st.fin,st.fin?tixFor(st.fin==='-'?'':st.fin,r).length:null,st.bad&&!st.fin,()=>pickOne('Cliente finale',clFin(r).map(c=>({nome:c.nome,n:tixFor(c.nome,r).length})),v=>{st.fin=v;st.bad=0;auto();draw()},{extra:['-','Senza cliente finale (solo '+r+')'],create:n=>cliNew(n,'',r),where:'sotto '+r})))}
  if(o.tix){const L=selTix(st);if(L){const s=E('select',{onchange:()=>{st.tix=s.value}},E('option',{value:''},'Senza ticket'),...L.map(t=>E('option',{value:t.id,selected:st.tix===t.id},t.title)));p.push(fld('Ticket',s))}}
  el.replaceChildren(...p)}
 el.draw=draw;draw();if(!CL)clLoad().then(()=>{if(el.isConnected)draw()});return el}
function selOk(st,el){const d=st.mode!=='rsl',m=d&&!st.cli?'Scegli il cliente':!d&&!st.rsl?'Scegli il reseller':!d&&!st.fin?'Scegli il cliente finale, oppure «Senza cliente finale»':'';
 if(m){st.bad=1;el?.draw?.();toast(m);return false}return true}

/* ---------- lavori (docs coll 'work'): tempi scritti dal server con do = start / pause / resume / stop ---------- */
const myWork=()=>Object.values(S.work||{}).filter(w=>w.uid===uid&&!w.end).sort((a,b)=>(b.start||b.t0||0)-(a.start||a.t0||0))[0],
 wMs=w=>(+w.ms||0)+(w.on?Math.max(0,Date.now()-CLK_SK-w.on):0)+(!w.start&&w.t0?Math.max(0,Date.now()-w.t0):0),
 wMin=w=>Math.round(wMs(w)/60000),
 wPayer=w=>w.rsl||w.cli||'',wWho=w=>w.rsl?(w.fin||'senza cliente finale'):'',
 hmOf=t=>t?hm(new Date(t)):'--:--';
function gpsGet(){return new Promise(res=>{if(!navigator.geolocation)return res(null);
 navigator.geolocation.getCurrentPosition(p=>res({lat:+p.coords.latitude.toFixed(6),lng:+p.coords.longitude.toFixed(6),acc:Math.round(p.coords.accuracy||0)}),()=>res(null),{enableHighAccuracy:true,timeout:10000,maximumAge:60000})})}
const gpsTxt=g=>g?'📍 '+g.lat.toFixed(4)+', '+g.lng.toFixed(4)+(g.acc?' (±'+g.acc+' m)':''):'',
 gpsUrl=g=>'https://www.google.com/maps/search/?api=1&query='+g.lat+','+g.lng;
/* il ticket collegato segue il lavoro col suo cronometro (Avvio / Pausa / Fine del ticket) */
function tixClk(t,a){if(!t||!(isA()||t.uid===uid||(t.assignees||[]).includes(uid)))return Promise.resolve();const c=t.clk?.[uid];
 if((a==='start'&&c?.on)||(a!=='start'&&!c?.on))return Promise.resolve();return db.doc('tix/'+t.id).update({clk_do:a}).catch(()=>{})}
let wBusy=false;
async function workStart(st,el){if(wBusy||!selOk(st,el))return;wBusy=true;try{
 const d=st.mode!=='rsl',t=st.tix?S.tix[st.tix]:null,gp=gpsOn()&&S.gpsUse!==false?await gpsGet():null;
 if(gpsOn()&&S.gpsUse!==false&&!gp)toast('Posizione non disponibile: il lavoro parte lo stesso');
 const doc={uid,date:today(),t0:Date.now(),...(d?{cli:st.cli}:{rsl:st.rsl,fin:st.fin==='-'?'':st.fin}),...(t?{tix:t.id,tixT:t.title}:{}),...(gp?{gps:gp}:{}),do:'start'};
 if(!await run(db.collection('work').add(doc)))return;
 tixClk(t,'start');S.hs=null;if(gp)setTimeout(()=>toast('Lavoro iniziato · posizione salvata 📍'),300)}finally{wBusy=false}}
const workDo=(w,a)=>{const t=w.tix&&S.tix[w.tix];run(db.doc('work/'+w.id).update({do:a}));tixClk(t,a==='resume'?'start':'pause')};
/* Ferma: due domande obbligatorie (ticket chiuso o lasciato aperto, materiale sì/no) */
function workStop(w){const t=w.tix?S.tix[w.tix]:null,a={t:t?null:'-',m:null},body=E('div',{}),ok=E('button',{class:'btn'},'Conferma'),
 mat=E('textarea',{rows:3,placeholder:'Es. 2 cavi di rete 5 m, 1 access point'}),
 ch=(k,v,l)=>E('button',{type:'button',class:a[k]===v?'on':'',onclick:()=>{a[k]=v;draw()}},l);
 function draw(){body.replaceChildren(
  t?E('div',{class:'q'},E('b',{},'Ticket «'+t.title+'»'),E('div',{class:'ch'},ch('t','close','✅ Chiudi ticket'),ch('t','open','⏸ Resta aperto'))):null,
  E('div',{class:'q'},E('b',{},'Hai usato materiale?'),E('div',{class:'ch'},ch('m','si','Sì'),ch('m','no','No'))),
  a.m==='si'?fld('Materiale usato',mat):null);ok.disabled=!(a.t&&a.m)}
 ok.onclick=async()=>{const txt=mat.value.trim();if(a.m==='si'&&!txt)return toast('Scrivi il materiale usato');ok.disabled=true;
  const used=a.m==='si',min=Math.max(1,wMin(w));close();
  if(!await run(db.doc('work/'+w.id).update({do:'stop',mat:used?{used:true,txt}:{used:false},...(t?{tixDone:a.t==='close'}:{})})))return;
  if(t)try{const f={...t,...((await db.doc('tix/'+t.id).get()).data()||{}),id:t.id},r=f.rep||{},m=[...(r.mat||[]),...(used?[{d:txt}]:[])];
   if(a.t==='close')await db.doc('tix/'+t.id).update({status:'Fatto',doneAt:Date.now(),rep:{...r,mat:m,min:Math.max(+r.min||0,clkMin(f),min),...(m.length?{}:{noMat:true}),by:uid,at:Date.now()}});
   else{await tixClk(f,'pause');if(used)await db.doc('tix/'+t.id).update({rep:{...r,mat:m}})}}catch(e){err(e)}
  toast((a.t==='close'?'Ticket chiuso · ':t?'Il ticket resta aperto · ':'')+(used?'materiale salvato ✅':'nessun materiale ✅'))};
 modal('Cosa vuoi fare?',body,[cancel(),ok]);draw()}

/* ---------- HOME ---------- */
function vHome(){const n=new Date(),d=S.days[uid+'_'+today()],nh=reqsOn(uid,today()).filter(q=>!hrly(q)),ab=nh.filter(q=>q.status==='approved')[0],lv=ab||nh[0],hp=hpOn(uid,today()),hn=holName(today());
 const timb=E('div',{class:'card hero'},E('div',{class:'top'},E('span',{class:'mu'},n.toLocaleDateString('it-IT',{weekday:'long',day:'numeric',month:'long'})),E('b',{class:'clk',id:'clk'},hm(n))),
  ab?E('div',{class:'tag '+ab.type,style:'background:var(--'+(ab.type==='ferie'?'fe':ab.type==='malattia'?'ma':'pe')+')'},'Oggi: '+TL[ab.type]):null,
  hn?E('p',{class:'mu'},'🎉 Oggi è festa ('+hn+'): niente promemoria di timbratura.'):!sch(uid,today())&&P('canPunch')?E('p',{class:'mu'},'Oggi per te è un giorno di riposo: niente promemoria di timbratura.'):null,
  hp?E('div',{class:'cw',style:'margin:8px 0;font-weight:600'},'🕓 '+hpTxt(hp,sch(uid,today()))):null,
  lv?E('p',{class:'mu'},'Sei in '+TL[lv.type].toLowerCase()+(lv.status==='pending'?' (richiesta in attesa)':'')+(lv.to>today()?' fino al '+new Date(lv.to+'T12:00').toLocaleDateString('it-IT',{day:'numeric',month:'long'})+' incluso':'')+': non ti chiedo di timbrare.'):null,
  E('div',{class:'stats'},stat('Entrata',d?.in?tmR(d,'in'):'--:--'),stat('Uscita',d?.out?tmR(d,'out'):'--:--'),stat('Ore nette',d?.out?fHM(net(d)):'—')),
  P('canPunch')?null:E('p',{class:'mu'},role==='super'?'Hai scelto di non timbrare. Puoi riattivarlo dalla scheda Team, nella tua scheda.':'La timbratura non è abilitata per il tuo profilo. Contatta un amministratore.'),
  E('div',{class:'big'},E('button',{class:'btn ok',disabled:!!d?.in||!P('canPunch'),onclick:punchIn},'🟢 Timbra entrata'),E('button',{class:'btn er',disabled:!d?.in||!!d?.out||!P('canPunch'),onclick:punchOut},'🔴 Timbra uscita')));
 if(!rslOn())return E('div',{class:'home'},E('div',{},timb));
 const w=myWork();return E('div',{class:'home'},E('div',{},timb),E('div',{},w?vWork(w):vPick()))}
function vPick(){const st=S.hs||(S.hs=selNew()),box=selBox(st,{tix:true});
 return E('div',{class:'card'},E('h3',{},'Timbra per cliente o reseller'),box,
  gpsOn()?E('div',{class:'row',style:'margin-bottom:10px'},E('button',{type:'button',class:'gps'+(S.gpsUse!==false?' on':''),'aria-pressed':S.gpsUse!==false?'true':'false',onclick:()=>{S.gpsUse=S.gpsUse===false;render()}},'📍 GPS '+(S.gpsUse!==false?'attivo':'spento'))):null,
  E('div',{class:'go'},E('button',{class:'btn',onclick:()=>workStart(st,box)},'▶ Inizia lavoro')))}
function vWork(w){const t=w.tix&&S.tix[w.tix],on=!!w.on||!w.start;
 return E('div',{class:'card work'+(on?'':' paused')},E('div',{class:'row sp'},E('span',{class:'mu'},on?'🟢 Lavoro in corso':'⏸ In pausa'),E('span',{class:'mu'},'Inizio '+hmOf(w.start||w.t0))),
  E('div',{class:'who'},wPayer(w)),w.rsl?E('div',{},'↳ '+wWho(w)):null,
  E('div',{style:'margin-top:6px'},E('span',{class:'pill'},t?'🎫 '+t.title:w.tixT?'🎫 '+w.tixT:'Senza ticket'),w.gps?E('span',{class:'pill'},gpsTxt(w.gps)):null),
  E('div',{class:'crono',id:'wcrono'},clkHms(wMs(w))),
  E('div',{class:'big'},on?E('button',{class:'btn wa',onclick:()=>workDo(w,'pause')},'⏸ Pausa'):E('button',{class:'btn ok',onclick:()=>workDo(w,'resume')},'▶ Riprendi'),E('button',{class:'btn er',onclick:()=>workStop(w)},'⏹ Ferma')))}
const clkHms=ms=>{const s=Math.floor(ms/1000);return Math.floor(s/3600)+':'+pad(Math.floor(s/60)%60)+':'+pad(s%60)};
setInterval(()=>{const c=document.getElementById('wcrono'),w=c&&myWork();if(w)c.textContent=clkHms(wMs(w))},1000);

/* ---------- ALTRO (griglia a quadretti sul telefono) ---------- */
const navMore=()=>[['req','📝','Richieste'],['rep','📊','Report timbrature'],...(isA()&&rslOn()?[['repa','🏢','Report aziende']]:[]),...(isA()?[['cli','👥','Clienti'],['prev','📄','Preventivi'],['team','🧑‍🤝‍🧑','Team']]:[]),['set','⚙️','Impostazioni'],['faq','❓','FAQ'],['prof','👤','Profilo']];
function navGo(k){if(k==='prev'){location.href='preventivi/'+location.search;return}if(k==='faq')return faqModal();if(k==='prof')return emailModal();S.tab=k;S.sel=null;render();scrollTo(0,0)}
function vAltro(){const pend=isA()?Object.values(S.reqs).filter(q=>q.status==='pending').length:0;
 return E('div',{},E('h2',{},'Altro'),E('div',{class:'grid'},...navMore().map(([k,i,l])=>E('button',{class:'tile',onclick:()=>navGo(k)},E('span',{},i),l,k==='req'&&pend?E('i',{class:'nb'},pend):null))))}

/* ---------- REPORT AZIENDE (Proprietario e Admin): ore dei lavori per chi paga, invio singolo o a selezione ---------- */
const RQ=[['oggi','Oggi',0],['sett','Settimana',6],['mese','Mese',null]];
const wDate=w=>w.date||ymd(new Date(w.start||w.t0||Date.now())),dS=dt=>dt.slice(8,10)+'/'+dt.slice(5,7),dL=dt=>dS(dt)+'/'+dt.slice(0,4);
function repaList(){const y=S.ram||(S.ram=today().slice(0,7));return Object.values(S.work||{}).filter(w=>w.end&&wPayer(w)&&wDate(w).slice(0,7)===y).sort((a,b)=>(b.start||0)-(a.start||0))}
function repaQuick(k){const L=repaList(),T=today(),n=RQ.find(x=>x[0]===k)[2];S.rq=k;S.rsel=new Set(L.filter(w=>n===null||wDate(w)>=addD(T,-n)).map(w=>w.id))}
function vRepA(){if(!isA())return E('div',{});const L=repaList(),sel=S.rsel||(S.rsel=new Set());[...sel].forEach(i=>{if(!L.some(w=>w.id===i))sel.delete(i)});
 const G=new Map();L.forEach(w=>{const k=(w.rsl?'r:':'d:')+cliKey(wPayer(w));if(!G.has(k))G.set(k,{nome:wPayer(w),rsl:!!w.rsl,L:[]});G.get(k).L.push(w)});
 const mos=[...new Set([today().slice(0,7),...Object.values(S.work||{}).map(wDate).map(d=>d.slice(0,7))])].sort().reverse(),
  msel=E('select',{style:'width:auto',onchange:()=>{S.ram=msel.value;S.rq=null;S.rsel=new Set();render()}},opts(mos.map(m=>[m,MESI[+m.slice(5)-1]+' '+m.slice(0,4)]),S.ram)),
  tot=L.filter(w=>sel.has(w.id)).reduce((a,w)=>a+wMin(w),0);
 const card=g=>{const ns=g.L.filter(w=>sel.has(w.id)),all=ns.length===g.L.length;
  return E('div',{class:'card'},E('div',{class:'gh2'},E('input',{type:'checkbox',class:'ck',checked:all,'aria-label':'Seleziona tutto '+g.nome,onchange:e=>{g.L.forEach(w=>e.target.checked?sel.add(w.id):sel.delete(w.id));S.rq=null;render()}}),
    E('h3',{},(g.rsl?'🤝 ':'')+g.nome),E('span',{class:'mu'},fmtMin(g.L.reduce((a,w)=>a+wMin(w),0))),E('button',{class:'btn sm',disabled:!ns.length,onclick:()=>repaSend(ns)},'✉️ Invia'+(ns.length?' ('+ns.length+')':''))),
   ...g.L.map(w=>E('div',{class:'wr'},E('input',{type:'checkbox',class:'ck',checked:sel.has(w.id),'aria-label':'Seleziona lavoro del '+dL(wDate(w)),onchange:e=>{e.target.checked?sel.add(w.id):sel.delete(w.id);S.rq=null;render()}}),
    E('span',{},dS(wDate(w))),E('span',{class:'wt'},g.rsl?E('span',{class:w.fin?'':'mu'},wWho(w)):null,E('span',{class:'mu'},[w.tixT?'🎫 '+w.tixT:'',nm(w.uid),w.inv?'✉️ inviato':''].filter(Boolean).join(' · '))),
    E('b',{},fmtMin(wMin(w))),E('button',{class:'send',title:'Invia solo questo','aria-label':'Invia solo questo',onclick:()=>repaSend([w])},'✉️'))))};
 const dir=[...G.values()].filter(g=>!g.rsl).sort(byNome),rs=[...G.values()].filter(g=>g.rsl).sort(byNome);
 return E('div',{class:'pcw'},E('div',{class:'row sp'},E('h2',{},'🏢 Report aziende'),msel),
  E('div',{class:'row'},E('span',{class:'mu'},'Seleziona:'),...RQ.map(([k,l])=>E('button',{class:'btn sm'+(S.rq===k?'':' gh'),onclick:()=>{repaQuick(k);render()}},l)),E('button',{class:'btn sm gh',disabled:!sel.size,onclick:()=>{S.rq=null;S.rsel=new Set();render()}},'✕ Togli tutto')),
  L.length?null:E('p',{class:'mu'},'Nessun lavoro in questo mese. I lavori si iniziano dalla Home, con «Timbra per cliente o reseller».'),
  dir.length?E('div',{class:'mu',style:'margin:14px 0 6px'},'Clienti diretti'):null,...dir.map(card),
  rs.length?E('div',{class:'mu',style:'margin:14px 0 6px'},'Reseller · paga il reseller'):null,...rs.map(card),
  L.length?E('div',{class:'bar'},E('span',{},E('b',{},String(sel.size)),' selezionati · '+fmtMin(tot)),E('button',{class:'btn',disabled:!sel.size,onclick:()=>repaSend(L.filter(w=>sel.has(w.id)))},'✉️ Invia selezionati')):null,
  E('p',{class:'mu'},'Separato dal Report timbrature.'))}
/* PDF per chi paga: data, cliente finale, ticket, tecnico, ore */
function azPdf(nome,ws,isR){const d=pdfNew(),M=40,MW=d.W-2*M;d.page();const ds=ws.map(wDate).sort();
 let y=pdfHead(d,'Report lavori',(isR?'Reseller: ':'Cliente: ')+nome+' · dal '+dL(ds[0])+' al '+dL(ds[ds.length-1]));
 const cols=isR?[{h:'Data',w:62},{h:'Cliente finale',w:150},{h:'Ticket / lavoro',w:MW-62-150-95-60},{h:'Tecnico',w:95},{h:'Ore',w:60,al:'r'}]:[{h:'Data',w:62},{h:'Ticket / lavoro',w:MW-62-110-60},{h:'Tecnico',w:110},{h:'Ore',w:60,al:'r'}];
 const L=ws.slice().sort((a,b)=>wDate(a).localeCompare(wDate(b)));
 y=pdfTable(d,y,cols,[...L.map((w,i)=>({c:[dL(wDate(w)),...(isR?[w.fin||'—']:[]),w.tixT||'Lavoro',nm(w.uid),fmtMin(wMin(w))],fill:i%2?'#f8f9fc':null})),{c:['Totale',...(isR?['']:[]),'','',fmtMin(L.reduce((a,w)=>a+wMin(w),0))],b:1,fill:'#e8ebf5'}]);
 const mt=L.filter(w=>w.mat?.used&&w.mat.txt);if(mt.length){y+=18;d.text(M,y,'Materiale usato',10.5,{b:1,c:'#4f46e5'});y+=14;mt.forEach(w=>pdfWrap(dL(wDate(w))+': '+w.mat.txt,9,0,MW).forEach(l=>{d.text(M,y,l,9,{c:'#1a2233'});y+=12}))}
 return d.build(pdfFoot)}
function repaSend(ws){const G=new Map();ws.forEach(w=>{const k=(w.rsl?'r:':'d:')+cliKey(wPayer(w));if(!G.has(k))G.set(k,{nome:wPayer(w),rsl:!!w.rsl,L:[]});G.get(k).L.push(w)});
 const gs=[...G.values()];if(gs.length===1)return repaOne(gs[0]);
 modal('✉️ Invia report',E('div',{},E('p',{class:'mu'},'Un PDF per ognuno: premi «Invia» su ciascuno.'),...gs.map(g=>E('div',{class:'li'},E('div',{},E('b',{},(g.rsl?'🤝 ':'')+g.nome),E('span',{class:'mu'},g.L.length+(g.L.length===1?' lavoro':' lavori')+' · '+fmtMin(g.L.reduce((a,w)=>a+wMin(w),0)))),E('button',{class:'btn sm',onclick:()=>repaOne(g)},'✉️ Invia')))),[E('button',{class:'btn gh',onclick:close},'Chiudi')])}
async function repaOne(g){await clLoad();const c=(CL||[]).find(x=>cliKey(x.nome)===cliKey(g.nome))||{},az=cf().name,fn=('Report lavori - '+g.nome).replace(/[\\/:*?"<>|]+/g,'-').slice(0,100)+'.pdf',
 em=E('input',{type:'email',value:c.email||'',placeholder:'nome@cliente.it'}),sb=E('input',{value:'Report lavori – '+(az||'')}),
 tx=E('textarea',{rows:6},'Gentile '+g.nome+',\n\nin allegato il riepilogo dei lavori svolti ('+g.L.length+(g.L.length===1?' lavoro':' lavori')+', '+fmtMin(g.L.reduce((a,w)=>a+wMin(w),0))+').\n\nCordiali saluti'+(az?'\n'+az:'')),
 file=()=>new File([azPdf(g.nome,g.L,g.rsl)],fn,{type:'application/pdf'}),
 down=()=>{const a=E('a',{href:URL.createObjectURL(file()),download:fn});document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},4000)},
 mark=via=>{g.L.forEach(w=>run(db.doc('work/'+w.id).update({inv:{at:Date.now(),a:em.value.trim(),via,by:uid}})))};
 modal('✉️ Report a '+g.nome,E('div',{},E('p',{class:'mu',style:'margin:0 0 8px'},g.L.length+(g.L.length===1?' lavoro':' lavori')+' · '+fmtMin(g.L.reduce((a,w)=>a+wMin(w),0))+' · PDF senza prezzi'),fld('Email',em),fld('Oggetto',sb),fld('Testo',tx)),
  [...(canShareF?[E('button',{class:'btn ok',onclick:async()=>{try{await navigator.share({files:[file()],title:sb.value,text:tx.value});mark('condivisione');close();toast('Report inviato')}catch(e){if(e&&e.name!=='AbortError')toast('Condivisione non riuscita: usa «Email»')}}},'📤 Condividi')]:[]),
   E('button',{class:'btn'+(canShareF?'':' ok'),onclick:()=>{down();const u='mailto:'+encodeURIComponent(em.value.trim()).replace(/%40/g,'@')+'?subject='+encodeURIComponent(sb.value)+'&body='+encodeURIComponent(tx.value);setTimeout(()=>{location.href=u},600);mark('email');close();toast('PDF scaricato: allegalo alla email che si apre')}},'✉️ Email'),
   E('button',{class:'btn gh',onclick:()=>{down();toast('PDF scaricato')}},'⬇️ Scarica PDF'),E('button',{class:'btn gh',onclick:close},'Chiudi')])}

/* ---------- IMPOSTAZIONI ---------- */
/* orari a tendina (ogni 15 minuti); se l'orario salvato è diverso resta tra le scelte */
function tSel(v,a,b){a=a??300;b=b??1425;const L=[];for(let m=a;m<=b;m+=15)L.push(pad(Math.floor(m/60))+':'+pad(m%60));if(v&&!L.includes(v)){L.push(v);L.sort()}return E('select',{},opts(L.map(x=>[x,x]),v))}
/* secondo avviso di uscita: '' = un'ora e mezza dopo la fine dell'orario, 'off' = spento, 'HH:MM' = a quell'ora */
const out2Min=o=>{const v=rulesOf().out2||'';return v==='off'?1e9:/^\d{1,2}:\d{2}$/.test(v)?Math.max(mn(v),mn(o.out)+30):mn(o.out)+90},
 out2Txt=()=>{const v=rulesOf().out2||'';return v==='off'?'Spento':/^\d{1,2}:\d{2}$/.test(v)?'Alle '+v:'1 ora e 30 dopo la fine dell\'orario'};
function vSet(){const c=cf(),sw=(k,l,on)=>E('div',{class:'tg'},E('b',{},l),E('label',{class:'sw'},E('input',{type:'checkbox',checked:on,'aria-label':l,onchange:e=>saveRules({[k]:e.target.checked})}),E('i',{}))),
  o2=E('select',{onchange:()=>saveRules({out2:o2.value})},opts([['','1 ora e 30 dopo la fine dell\'orario'],['off','Spento'],...['17:30','18:00','18:30','19:00','19:30','20:00','20:30','21:00'].map(x=>[x,'Alle '+x])],rulesOf().out2||'')),
  row=(l,v)=>E('div',{class:'tg'},E('span',{},l),E('b',{},v));
 return E('div',{class:'pcw'},E('h2',{},'⚙️ Impostazioni'),E('div',{class:'sgrid'},
  isA()?E('div',{class:'card'},E('h3',{},'Funzioni'),sw('rsl','Attiva RSL / reseller',rslOn()),sw('gps','Attiva GPS',gpsOn())):null,
  E('div',{class:'card'},E('h3',{},'🕘 Orario'),row('Il tuo orario',wkTxt(uid)),isA()?row('Ditta',c.in+'–'+c.out+' · pausa '+c.pause+' min'):null,
   E('div',{class:'row',style:'margin-top:8px'},role==='super'?E('button',{class:'btn gh sm',onclick:()=>setModal()},'🏢 Orario della ditta'):null,isA()?E('button',{class:'btn gh sm',onclick:()=>hrModal(uid)},'🕘 Il mio orario e ferie'):null)),
  E('div',{class:'card'},E('h3',{},'🔔 Promemoria'),row('Entrata','5 min prima'),row('Uscita','5 min dopo'),isA()?fld('Secondo avviso uscita',o2):row('Secondo avviso uscita',out2Txt()),
   E('div',{class:'row',style:'margin-top:8px'},canPush()?(pushOn?[E('button',{class:'btn sm',onclick:pushTest},'🔔 Invia notifica di prova'),E('button',{class:'btn gh sm',onclick:pushOff},'🔕 Disattiva notifiche')]:E('button',{class:'btn sm',onclick:pushEnable},'🔔 Attiva notifiche (anche ad app chiusa)')):pushApi&&pushApi.key&&isIOS()&&!isStd()?E('p',{class:'mu'},'Su iPhone le notifiche funzionano solo dopo aver installato l\'app sulla schermata Home (tasto «Installa» in alto).'):typeof Notification!=='undefined'&&Notification.permission==='default'?E('button',{class:'btn gh sm',onclick:()=>Notification.requestPermission().then(render)},'Attiva notifiche del dispositivo'):null,
    E('button',{class:'btn gh sm',onclick:()=>checkMissing()||toast('Nessun giorno mancante ✅')},'Controlla giorni mancanti'),E('button',{class:'btn gh sm',onclick:()=>remind(true)},'Prova popup'))),
  isA()?E('div',{class:'card'},E('h3',{},'🏢 '+(c.name||'Ditta non impostata')),E('div',{class:'mu'},'⏱️ Tolleranza e arrotondamento: '+rndTxt()),
   E('div',{class:'row',style:'margin-top:8px'},role==='super'?E('button',{class:'btn gh sm',onclick:()=>setModal()},'🏢 Dati ditta e logo'):null,E('button',{class:'btn gh sm',onclick:()=>rndModal()},'⏱️ Tolleranza e arrotondamento'),E('button',{class:'btn gh sm',onclick:()=>ptModal()},'📋 Tipi di permesso'),E('button',{class:'btn gh sm',onclick:()=>usoModal()},'📊 Risorse'),role==='super'?E('button',{class:'btn gh sm',onclick:()=>fotoSetup()},'📷 Foto su Drive'):null,/^https:\/\//.test(S.settings.company?.backupUrl||'')?E('a',{class:'btn gh sm',href:S.settings.company.backupUrl,target:'_blank',rel:'noopener'},'📁 Cartella backup'):null)):null,
  E('div',{class:'card'},E('h3',{},'Altro'),E('div',{class:'row'},E('button',{class:'btn gh sm',onclick:()=>emailModal()},'👤 Profilo e calendario'),E('button',{class:'btn gh sm',onclick:faqModal},'❓ FAQ')))))}
