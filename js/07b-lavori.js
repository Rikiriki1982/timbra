/* Presenze & Ticket Pro · Home, lavori per cliente o reseller, Report aziende, Altro e Impostazioni.
   I file della cartella js/ si caricano in ordine (vedi index.html) e condividono le stesse variabili. */

/* interruttori della ditta (settings/rules, li cambiano Proprietario e Admin): RSL/reseller acceso se non spento, GPS spento se non acceso */
const rulesOf=()=>S.settings.rules||{},rslOn=()=>rulesOf().rsl!==false,gpsOn=()=>rulesOf().gps===true;

/* ---------- clienti per le tendine: diretti, reseller e clienti finali (campo rsl = nome del reseller) ---------- */
let CL=null,CLp=null,CLk='';
const byNome=(x,y)=>String(x.nome).localeCompare(String(y.nome),'it',{sensitivity:'base'}),cleanN=n=>String(n||'').replace(/\s+/g,' ').trim();
function clLoad(force){const k=(S.staff[uid]?role:'?');if(k!==CLk){CL=null;CLp=null;CLk=k}/* rilegge quando si conosce il ruolo */if(CL&&!force)return Promise.resolve(CL);if(CLp&&!force)return CLp;
 return CLp=(async()=>{let a=[];try{if(isA()){const v=(await db.doc('prev/clienti').get()).data()?.v;a=Array.isArray(v)?v:[]}else a=window.ptpCli?await ptpCli.nomi()||[]:[]}catch(e){a=CL||[]}
  const m=new Map();a.forEach(c=>{const k=cliKey(c?.nome);if(k)m.set(k,{nome:cleanN(c.nome),tipo:c.tipo||'',rsl:cleanN(c.rsl),email:c.email||'',tel:c.tel||'',piva:c.piva||'',addr:cliAddr(c)})});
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

/* Home: Proprietario e Admin creano il cliente nuovo dalla scheda completa, che cerca subito i dati (P.IVA, indirizzo) dal nome; i dipendenti come prima */
const cliNewF=(nome,tipo,rsl)=>isA()&&window.ptpCerca&&!isInt(cleanN(nome))?new Promise(ok=>cliEdit({nome:cleanN(nome),tipo:tipo||'',rsl:rsl||''},true,{auto:true,done:n=>{CL=null;ok(n)}})):cliNew(nome,tipo,rsl);
/* tendina cercabile (sopra a tutto, anche sopra al modulo del ticket), con «+ Crea» per il nome nuovo */
function pickOne(title,items,cb,o){o=o||{};const q=E('input',{type:'search',placeholder:'🔎 Cerca'+(o.create?' o scrivi un nome nuovo':''),autocomplete:'off'}),box=E('div',{class:'pkl'});
 const ov=E('div',{class:'ov',id:'ovp',onclick:e=>{if(e.target===ov)ov.remove()}},E('div',{class:'md'},E('h3',{},title),q,box,E('div',{class:'row end',style:'margin-top:10px'},E('button',{class:'btn gh',onclick:()=>ov.remove()},'Chiudi'))));
 const go=v=>{ov.remove();cb(v)},draw=()=>{const raw=cleanN(q.value),w=cmpN(raw),L=items.filter(i=>!w||cmpN(i.nome).includes(w));
  box.replaceChildren(...(o.extra&&!w?[E('button',{class:'opt',onclick:()=>go(o.extra[0])},E('span',{},o.extra[1]))]:[]),
   ...L.map(i=>E('button',{class:'opt',onclick:()=>go(i.nome)},E('span',{},i.nome),i.n!=null?cntB(i.n):null)),
   o.none&&!L.length?E('p',{class:'mu'},(w?'Nessun risultato. ':'')+o.none):o.create?(raw&&!items.some(i=>cliKey(i.nome)===cliKey(raw))?E('button',{class:'opt new',onclick:async()=>{ov.remove();const n=await o.create(raw);if(n)cb(n)}},'+ Crea «'+raw+'»'+(o.where?' '+o.where:'')):E('p',{class:'mu'},L.length||!w?'Non c\'è? Scrivi il nome e premi «+ Crea».':'Nessun risultato')):L.length?null:E('p',{class:'mu'},'Nessun risultato'))};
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
  else{p.push(dd('Reseller',r,r?rslCnt(r):null,st.bad&&!r,()=>pickOne('Reseller',clRsl().map(c=>({nome:c.nome,n:rslCnt(c.nome)})),v=>{st.rsl=v;st.fin='';st.tix='';draw()},{none:'I reseller nuovi si aggiungono dalla pagina Clienti.'})));
   if(r)p.push(dd('Cliente finale',st.fin==='-'?'Senza cliente finale':st.fin,st.fin?tixFor(st.fin==='-'?'':st.fin,r).length:null,st.bad&&!st.fin,()=>pickOne('Cliente finale',clFin(r).map(c=>({nome:c.nome,n:tixFor(c.nome,r).length})),v=>{st.fin=v;st.bad=0;auto();draw()},{extra:['-','Senza cliente finale (solo '+r+')'],create:n=>cliNew(n,'',r),where:'sotto '+r})))}
  if(o.tix){const L=selTix(st);if(L){const s=E('select',{onchange:()=>{st.tix=s.value}},E('option',{value:''},'Senza ticket'),...L.map(t=>E('option',{value:t.id,selected:st.tix===t.id},t.title)));p.push(fld('Ticket',s))}}
  el.replaceChildren(...p)}
 el.draw=draw;draw();if(!CL)clLoad().then(()=>{if(el.isConnected)draw()});return el}
function selOk(st,el){const d=st.mode!=='rsl',m=d&&!st.cli?'Scegli il cliente':!d&&!st.rsl?'Scegli il reseller':!d&&!st.fin?'Scegli il cliente finale, oppure «Senza cliente finale»':'';
 if(m){st.bad=1;el?.draw?.();toast(m);return false}return true}

/* ---------- lavori (docs coll 'work'): tempi scritti dal server con do = start / pause / resume / stop ---------- */
/* i miei lavori aperti (possono essere più di uno insieme): prima quelli che vanno, poi quelli in pausa, dal più recente */
const wOn=w=>!!w.on||!w.start,
 myWorks=()=>Object.values(S.work||{}).filter(w=>w.uid===uid&&!w.end).sort((a,b)=>wOn(b)-wOn(a)||(b.start||b.t0||0)-(a.start||a.t0||0)),
 wName=w=>(w.rsl?w.fin||w.rsl:w.cli)||w.tixT||'Senza cliente',
 wTaken=()=>new Set(myWorks().flatMap(wTix)),                                    // ticket già in un mio lavoro aperto: il cronometro è uno solo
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
/* ---------- punti GPS (diario): work.cos = [{lat,lng,acc,at,nt}]; il vecchio campo gps vale come primo punto ---------- */
const coOf=w=>Array.isArray(w?.cos)?w.cos:w?.gps?[{...w.gps,at:w.start||w.t0||0,nt:''}]:[],
 coTxt=c=>(+c.lat).toFixed(5)+', '+(+c.lng).toFixed(5);
async function coAdd(){toast('📍 Cerco la posizione…');const g=await gpsGet();if(!g){toast('Posizione non disponibile: controlla che il GPS sia acceso e permesso a Timbra');return null}return{...g,at:Date.now(),nt:''}}
/* elenco dei punti: ora, coordinate, nome facoltativo (es. Sede 2, antenna), link a Maps, ✕ per toglierlo */
function coList(a,save){return a.length?E('div',{class:'pts'},...a.map((c,i)=>E('div',{class:'pt'},E('span',{class:'pn'},String(i+1)),
 E('span',{class:'t'},E('b',{},hmOf(c.at)+' · '+coTxt(c)+(c.acc?' (±'+c.acc+' m)':'')),
  E('input',{value:c.nt||'',placeholder:'Nome del punto, es. Sede 2, antenna','aria-label':'Nome del punto '+(i+1),onchange:e=>{a[i]={...c,nt:e.target.value.trim()};save(a)}}),
  E('a',{href:gpsUrl(c),target:'_blank',rel:'noopener'},'🗺️ Apri in Maps')),
 E('button',{type:'button',class:'hx2','aria-label':'Togli il punto '+(i+1),onclick:()=>ask('Togliere il punto '+(i+1)+' ('+hmOf(c.at)+')?',()=>save(a.filter((_,j)=>j!==i)),'Togli')},'✕')))):null}

/* ---------- lavori ---------- */
const wTix=w=>w.tixs||(w.tix?[w.tix]:[]);
/* ---------- lavoro in squadra: i colleghi che lavorano con te (ognuno ha il suo lavoro e il suo cronometro sul ticket) ---------- */
const sqCol=()=>Object.keys(S.staff||{}).filter(k=>k!==uid&&S.staff[k].active!==false&&S.staff[k].joined!==false).sort((a,b)=>nm(a).localeCompare(nm(b))),
 sqNames=L=>L.map(nm).join(', ');
function sqPick(sel,draw,skip){const L=sqCol().filter(k=>!(skip||[]).includes(k));if(!L.length)return null;
 const tg=k=>{const i=sel.indexOf(k);if(i<0)sel.push(k);else sel.splice(i,1);draw()};
 return E('div',{class:'hsq'},E('span',{class:'hlab'},'👥 Chi lavora con te?'+(sel.length?' · '+sel.length+(sel.length>1?' colleghi':' collega'):' · tocca i colleghi')),
  E('div',{class:'htk'},...L.map(k=>E('button',{type:'button',class:sel.includes(k)?'on':'','aria-pressed':String(sel.includes(k)),onclick:()=>tg(k)},(sel.includes(k)?'✓ ':'')+nm(k)))))}
/* aggiunge i colleghi al lavoro (il database crea il loro lavoro, li assegna al ticket e accende il loro cronometro) */
async function sqAdd(wid,L){try{const r=await ptpWork.squadra(wid,L)||{},b=r.busy||[];
  if(b.length)setTimeout(()=>toast(sqNames(b)+(b.length>1?' hanno':' ha')+' già un lavoro in corso: non '+(b.length>1?'aggiunti':'aggiunto')),2500);return r.added||[]}
 catch(e){err(e);return[]}}
const sqDo=(w,a)=>!w.grp&&(w.sq||[]).length?ptpWork.azione(w.id,a).catch(err):null;
function sqAddModal(w){const sel=[],box=E('div',{}),ok=E('button',{class:'btn'},'Aggiungi'),draw=()=>{box.replaceChildren(sqPick(sel,draw,w.sq)||E('p',{class:'mu'},'Non ci sono altri colleghi da aggiungere.'));ok.disabled=!sel.length};
 ok.onclick=async()=>{ok.disabled=true;const a=await sqAdd(w.id,sel.slice());close();if(a.length)toast('👥 '+sqNames(a)+(a.length>1?' lavorano':' lavora')+' con te da adesso')};
 modal('➕ Aggiungi collega',E('div',{},E('p',{class:'mu'},'Le sue ore partono da adesso. Pausa e Ferma che premi tu valgono anche per lui.'),box),[cancel(),ok]);draw()}
/* 🎫 ticket scelto a lavoro già iniziato: si collega a te e ai colleghi, con le ore già fatte */
function wTixModal(w){const has=[...wTaken()],sel=[],box=E('div',{}),ok=E('button',{class:'btn'},'Collega'),sq=w.sq||[];let all=false;
 const mine=()=>(w.rsl?tixFor(w.fin||'',w.rsl):tixFor(w.cli,'')).filter(t=>!has.includes(t.id)),
  draw=()=>{const L=all?tOpen().filter(t=>!has.includes(t.id)).sort(tSort):mine(),tg=id=>{const i=sel.indexOf(id);if(i<0)sel.push(id);else sel.splice(i,1);draw()};
   box.replaceChildren(L.length?E('div',{class:'htk'},...L.map(t=>E('button',{type:'button',class:sel.includes(t.id)?'on':'','aria-pressed':String(sel.includes(t.id)),onclick:()=>tg(t.id)},(sel.includes(t.id)?'✓ ':'')+(all&&t.cliente?.nome?t.cliente.nome+' · ':'')+t.title)))
     :E('p',{class:'mu'},all?'Non ci sono altri ticket aperti.':'Nessun ticket aperto per '+(w.rsl?(w.fin||w.rsl):w.cli)+'.'),
    all?null:E('div',{class:'hcoord'},E('button',{type:'button',class:'hgps',onclick:()=>{all=true;draw()}},'🔎 Mostra tutti i ticket aperti')));ok.disabled=!sel.length};
 ok.onclick=async()=>{ok.disabled=true;try{await ptpWork.ticket(w.id,sel.slice());close();toast('🎫 Ticket collegato'+(sq.length?' anche per '+sqNames(sq):'')+' · ore già fatte comprese ✅')}catch(e){ok.disabled=false;err(e)}};
 modal('🎫 Scegli il ticket',E('div',{},E('p',{class:'mu'},'Il lavoro fatto finora ('+fmtMin(wMin(w))+') conta anche sul ticket'+(sq.length?', per te e per '+sqNames(sq):'')+'.'),box),[cancel(),ok]);draw()}
/* ✏️ Modifica l'ora di inizio: per quando ci si dimentica di premere «Inizia lavoro» */
function wStartEdit(w){const s=w.start||w.t0,inp=E('input',{type:'time',value:hm(new Date(s)),step:60}),ok=E('button',{class:'btn'},'Salva'),sq=w.grp?[]:(w.sq||[]);
 ok.onclick=async()=>{const[h,m]=(inp.value||'').split(':').map(Number);if(isNaN(h)||isNaN(m))return toast('Scegli l\'ora');
  const d=new Date(s);d.setHours(h,m,0,0);const v=d.getTime();if(v>Date.now())return toast('L\'ora di inizio non può essere nel futuro');
  ok.disabled=true;try{await ptpWork.inizio(w.id,v);close();toast('Inizio alle '+inp.value+(sq.length?' anche per '+sqNames(sq):'')+' ✅')}catch(e){ok.disabled=false;err(e)}};
 modal('✏️ Modifica inizio',E('div',{},E('p',{class:'mu'},'Ti eri dimenticato di premere «Inizia lavoro»? Scegli l\'ora in cui hai cominciato davvero: il cronometro e le ore sul ticket si aggiustano da soli'+(sq.length?', anche per '+sqNames(sq):'')+'.'),fld('Ora di inizio',inp)),[cancel(),ok])}
/* c'è già un lavoro che va: prima di farne partire un altro si chiede se metterlo in pausa o tenerli insieme */
function wAskPause(L,go){const m=L.length>1,b=(l,k,p)=>E('button',{class:'btn '+k,onclick:()=>{close();go(p)}},l);
 modal(m?'Metto in pausa gli altri lavori?':'Metto in pausa l\'altro lavoro?',E('div',{},E('p',{},m?'Hai già questi lavori in corso:':'Hai già questo lavoro in corso:'),
  ...L.map(w=>E('p',{},E('b',{},wName(w)),' · '+fmtMin(wMin(w)))),E('p',{class:'mu'},'Se vanno avanti insieme, ognuno conta tutte le sue ore.')),
  [b('⏸ Sì, metti in pausa','wa',true),b('▶ No, vanno avanti insieme','ok',false),cancel()])}
async function wPause(L){for(const w of L)if(!await workDo(w,'pause'))return false;return true}
function workResume(w){const L=myWorks().filter(x=>x.id!==w.id&&wOn(x)),go=async p=>{if(p&&!await wPause(L))return;workDo(w,'resume')};return L.length?wAskPause(L,go):go(false)}
async function workStart(st,pau){if(wBusy)return;if(st.who==null)return toast('Scegli il cliente');
 const tk=wTaken(),du=st.tx.find(i=>tk.has(i));if(du)return toast('Il ticket «'+(S.tix[du]?.title||'')+'» è già in un tuo lavoro aperto');
 const L=myWorks().filter(wOn);if(L.length&&pau==null)return wAskPause(L,p=>workStart(st,p));
 wBusy=true;try{if(pau&&!await wPause(L))return;
 const sq=(st.sq||[]).filter(k=>S.staff[k]);
 const ts=st.tx.map(i=>S.tix[i]).filter(Boolean);let cos=st.cos.slice();
 if(gpsOn()&&!cos.length){const g=await gpsGet();if(g)cos=[{...g,at:Date.now(),nt:''}];else toast('Posizione non disponibile: il lavoro parte lo stesso')}
 const doc={uid,date:today(),t0:Date.now(),...(st.rsl?{rsl:st.rsl,fin:st.who}:{cli:st.who}),...(ts.length?{tix:ts[0].id,tixT:ts.map(t=>t.title).join(' + '),...(ts.length>1?{tixs:ts.map(t=>t.id)}:{})}:{}),...(cos.length?{cos}:{}),do:'start'};
 let ref;try{ref=await db.collection('work').add(doc)}catch(e){err(e);return}
 for(const t of ts)await tixClk(t,'start');const ad=sq.length?await sqAdd(ref.id,sq):[];S.hs=null;S.hs2=false;render();
 toast('Lavoro iniziato'+(ad.length?' · con '+sqNames(ad):'')+(gpsOn()&&cos.length&&!st.cos.length?' · coordinate segnate 📍':''))}finally{wBusy=false}}
async function workDo(w,a){if(!await run(db.doc('work/'+w.id).update({do:a}).then(()=>sqDo(w,a))))return false;for(const i of wTix(w))await tixClk(S.tix[i],a==='resume'?'start':'pause');return true}
/* Ferma di un collega messo in squadra: si ferma solo lui; ticket e materiale li gestisce chi ha iniziato */
function workStopSq(w){const ok=E('button',{class:'btn er'},'⏹ Ferma il mio lavoro');
 ok.onclick=async()=>{ok.disabled=true;close();if(!await run(db.doc('work/'+w.id).update({do:'stop'})))return;for(const i of wTix(w))await tixClk(S.tix[i],'pause');toast('Il tuo lavoro è fermo ✅')};
 modal('Fermi il tuo lavoro?',E('p',{},'Si ferma solo il tuo cronometro. Chiusura del ticket e materiale li gestisce '+nm(w.by)+' quando ferma il lavoro.'),[cancel(),ok])}
/* Ferma: per ogni ticket «chiudi o resta aperto» e poi «hai usato materiale?» (domande obbligatorie) */
function workStop(w){if(w.grp)return workStopSq(w);const ts=wTix(w).map(i=>S.tix[i]).filter(Boolean),gia=ts.reduce((n,t)=>n+(t.rep?.mat||[]).length,0),a={t:{},m:gia?'si':null},body=E('div',{}),ok=E('button',{class:'btn'},'Conferma'),
 mat=E('textarea',{rows:3,placeholder:'Es. 2 cavi di rete 5 m, 1 access point'}),
 ch=(on,fn,l)=>E('button',{type:'button',class:on?'on':'',onclick:()=>{fn();draw()}},l);
 function draw(){body.replaceChildren(
  ...ts.map(t=>E('div',{class:'q'},E('b',{},'Ticket «'+t.title+'»'),E('div',{class:'ch'},ch(a.t[t.id]==='close',()=>a.t[t.id]='close','✅ Chiudi ticket'),ch(a.t[t.id]==='open',()=>a.t[t.id]='open','⏸ Resta aperto')))),
  E('div',{class:'q'},E('b',{},'Hai usato materiale?'),E('div',{class:'ch'},ch(a.m==='si',()=>a.m='si','Sì'),ch(a.m==='no',()=>a.m='no','No'))),
  a.m==='si'&&gia?E('p',{class:'mu',style:'margin:-4px 0 6px'},'📦 Già segnato durante il lavoro: '+gia+(gia>1?' righe':' riga')+'. Scrivi qui sotto solo se c\'è altro.'):null,
  a.m==='si'?fld(gia?'Altro materiale (facoltativo)':'Materiale usato',mat):null);ok.disabled=!(ts.every(t=>a.t[t.id])&&a.m)}
 ok.onclick=async()=>{const txt=mat.value.trim();if(a.m==='si'&&!txt&&!gia)return toast('Scrivi il materiale usato');ok.disabled=true;
  const used=a.m==='si',min=Math.max(1,wMin(w)),nc=ts.filter(t=>a.t[t.id]==='close'),mt=nc[0]||ts[0];close();
  if(!await run(db.doc('work/'+w.id).update({do:'stop',mat:used?{used:true,txt:[...ts.flatMap(t=>(t.rep?.mat||[]).map(m=>m.d+(m.q?' · '+m.q:'')+(m.sn?' (S/N '+m.sn+')':''))),txt].filter(Boolean).join(', ')}:{used:false},...(ts.length?{tixDone:a.t[ts[0].id]==='close'}:{}),...(ts.length>1?{tixDn:Object.fromEntries(ts.map(t=>[t.id,a.t[t.id]==='close']))}:{})})))return;
  await sqDo(w,'stop');                                                          // si ferma anche la squadra
  // il materiale va su un solo ticket (il primo chiuso, altrimenti il primo): così non si conta due volte
  for(const t of ts)try{const f={...t,...((await db.doc('tix/'+t.id).get()).data()||{}),id:t.id},r=f.rep||{},m=[...(r.mat||[]),...(used&&txt&&t===mt?[{d:txt}]:[])];
   if(a.t[t.id]==='close')await db.doc('tix/'+t.id).update({status:'Fatto',doneAt:Date.now(),rep:{...r,mat:m,min:Math.max(+r.min||0,clkMin(f),ts.length===1?min:0),...(m.length?{}:{noMat:true}),by:uid,at:Date.now()}});
   else{await tixClk(f,'pause');if(used&&txt&&t===mt)await db.doc('tix/'+t.id).update({rep:{...r,mat:m}})}}catch(e){err(e)}
  toast((nc.length===1?'Ticket chiuso · ':nc.length?nc.length+' ticket chiusi · ':ts.length?(ts.length===1?'Il ticket resta aperto · ':'I ticket restano aperti · '):'')+(used?'materiale salvato ✅':'nessun materiale ✅'))};
 modal('Cosa vuoi fare?',body,[cancel(),ok]);draw()}

/* ---------- testo più grande: 3 misure (A+), ricordate su questo telefono ---------- */
const AAZ=[1,1.12,1.25];let aaI=0;try{aaI=+localStorage.getItem('ptp-aa')||0}catch(e){}
function aaSet(){const v=document.getElementById('v');if(v)v.style.setProperty('--zm',AAZ[aaI]||1);const b=document.getElementById('aa');if(b)b.textContent=aaI===2?'A−':'A+'}
function aaNext(){aaI=(aaI+1)%3;try{localStorage.setItem('ptp-aa',aaI)}catch(e){}aaSet();toast(['Testo normale','Testo grande','Testo molto grande'][aaI])}
/* tastiera: non si apre mai da sola; si chiude con Invio, scorrendo la pagina o scegliendo un nome */
const hideKb=()=>{const a=document.activeElement;if(a&&a.matches&&a.matches('input[type=search],.hq'))a.blur()};
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches&&e.target.matches('.hq,input[type=search]')){e.preventDefault();hideKb()}});
document.addEventListener('touchmove',e=>{if(!(e.target.closest&&e.target.closest('input,textarea')))hideKb()},{passive:true});
document.addEventListener('wheel',hideKb,{passive:true});

/* ---------- scheda dal basso (tocco su un nome o un ticket): dati + «✓ Scegli» o «Apri» + «Chiudi» ---------- */
function pvSheet(title,sub,rows,act,extra){modal(title,E('div',{class:'pvs'},sub?E('div',{class:'sub'},sub):null,
  rows.filter(r=>r&&r[1]!=null&&r[1]!=='').length?E('dl',{},...rows.filter(r=>r&&r[1]!=null&&r[1]!=='').flatMap(([k,v])=>[E('dt',{},k),E('dd',{},v)])):null,extra||null,
  E('div',{class:'pvb'},E('button',{class:'btn',onclick:()=>{close();act[1]()}},act[0]),E('button',{class:'btn gh',onclick:close},'Chiudi'))),[])}

/* ---------- HOME ---------- */
function vHome(){const n=new Date(),d=S.days[uid+'_'+today()],nh=reqsOn(uid,today()).filter(q=>!hrly(q)),ab=nh.filter(q=>q.status==='approved')[0],lv=ab||nh[0],hp=hpOn(uid,today()),hn=holName(today());
 const inS=!!d?.in&&!d?.out,pill=E('span',{class:'hpill'+(inS?'':' off')},E('i',{}),inS?'In servizio · '+fHM(Math.max(0,(mn(hm(n))-mn(d.in))/60)):d?.out?'Uscita alle '+tmR(d,'out'):'Fuori servizio');
 const ed=isA()||S.staff[uid]?.canEditPast===true,ws=rslOn()?myWorks():[],w=ws[0];if(!w)S.hs2=false;
 const timb=E('div',{class:'card hero hx'},E('div',{class:'row sp'},pill,P('canPunch')?null:E('span',{class:'mu'},'Timbratura non attiva')),
  E('b',{class:'hclk',id:'clk'},hmsN(n)),E('div',{class:'hdate'},n.toLocaleDateString('it-IT',{weekday:'long',day:'numeric',month:'long'})),
  ab?E('div',{class:'tag '+ab.type,style:'background:var(--'+(ab.type==='ferie'?'fe':ab.type==='malattia'?'ma':'pe')+')'},'Oggi: '+TL[ab.type]):null,
  hn?E('p',{class:'mu'},'🎉 Oggi è festa ('+hn+'): niente promemoria di timbratura.'):!sch(uid,today())&&P('canPunch')?E('p',{class:'mu'},'Oggi per te è un giorno di riposo: niente promemoria di timbratura.'):null,
  hp?E('div',{class:'cw',style:'margin:8px 0;font-weight:600'},'🕓 '+hpTxt(hp,sch(uid,today()))):null,
  (()=>{const T=today(),c=chOf(T)||chiuL().find(c=>c.from>T&&c.from<=addD(T,14));return c?E('p',{class:'mu',style:'font-weight:600'},'🏢 '+c.name+': '+chDate(c)+(chOnCall(c,uid)?' · 📞 sei reperibile':'')):null})(),
  lv?E('p',{class:'mu'},'Sei in '+TL[lv.type].toLowerCase()+(lv.status==='pending'?' (richiesta in attesa)':'')+(lv.to>today()?' fino al '+new Date(lv.to+'T12:00').toLocaleDateString('it-IT',{day:'numeric',month:'long'})+' incluso':'')+': non ti chiedo di timbrare.'):null,
  E('div',{class:'stats'},stat('Entrata',d?.in?tmR(d,'in'):'--:--'),stat('Uscita',d?.out?tmR(d,'out'):'--:--'),stat('Ore nette',d?.out?fHM(net(d)):'—')),
  P('canPunch')?null:E('p',{class:'mu'},role==='super'?'Hai scelto di non timbrare. Puoi riattivarlo dalla scheda Team, nella tua scheda.':'La timbratura non è abilitata per il tuo profilo. Contatta un amministratore.'),
  E('div',{class:'big'},E('button',{class:'btn ok',disabled:!!d?.in||!P('canPunch'),onclick:punchIn},'🟢 Timbra entrata'),E('button',{class:'btn er',disabled:!d?.in||!!d?.out||!P('canPunch'),onclick:punchOut},'🔴 Timbra uscita')),
  rslOn()&&!matchMedia('(min-width:900px)').matches?E('button',{class:'hwide hcr',onclick:()=>$('#hsec')?.scrollIntoView({behavior:'smooth',block:'start'})},w?(ws.length>1?'⏱️ Vai ai lavori in corso ('+ws.length+') ↓':'⏱️ Vai al lavoro in corso ↓'):'📍 Timbra per cliente o reseller ↓'):null,
  P('canPunch')?E('button',{class:'hwide hgh',onclick:()=>ed?editDay(uid,today()):chgModal(today())},ed?'✏️ Modifica timbratura di oggi':'✏️ Chiedi una modifica di oggi'):null);
 if(!rslOn())return E('div',{class:'home'},E('div',{class:'ha'},timb),E('div',{class:'hc'},hTix()));
 return E('div',{class:'home h3'+(w?'':' hr')},E('div',{class:'ha'},timb),E('div',{class:'hb'},...(w?[...ws.map((x,i)=>vWork(x,i)),wMore(ws)].flat():[vPick()])),E('div',{class:'hc'},hTix()))}
/* sotto i lavori aperti: «➕ Inizia un altro lavoro» apre la stessa scelta di cliente e ticket */
function wMore(ws){if(!S.hs2)return[E('button',{type:'button',class:'hwide hgh',style:'margin:0 0 12px',onclick:()=>{S.hs=hsNew();S.hs2=true;render();$('#hsec2')?.scrollIntoView({behavior:'smooth',block:'start'})}},'➕ Inizia un altro lavoro'),
  ws.filter(wOn).length>1?E('p',{class:'mu',style:'margin:0 0 12px'},'I lavori vanno avanti insieme: ognuno conta tutte le sue ore.'):null];
 return[vPick('hsec2'),E('button',{type:'button',class:'hwide hgh',style:'margin:0 0 12px',onclick:()=>{S.hs=null;S.hs2=false;render()}},'✕ Non iniziare un altro lavoro')]}
/* Home: ticket da fare oggi (anche scaduti) e ticket recenti; un tocco apre l'anteprima con «🧭 Naviga».
   Il dipendente vede i suoi, Proprietario/Admin quelli di tutti */
function hTix(){tVis=[];const T=today(),vis=Object.values(S.tix||{}).filter(t=>isA()||mineT(t,uid)),
  da=vis.filter(t=>t.status!=='Fatto'&&!t.mergedInto&&(tSee(t,T)||(t.due&&t.due<T))).sort(tSort),dd=new Set(da.map(t=>t.id)),
  at=t=>Math.max(+t.created||0,+t.doneAt||0,...Object.values(t.clk||{}).map(c=>+c?.on||+c?.end||0)),
  rc=vis.filter(t=>!dd.has(t.id)&&!t.mergedInto&&at(t)).sort((a,b)=>at(b)-at(a)).slice(0,5),
  sec=(ti,l,o,em)=>E('div',{class:'htix'},E('b',{},ti+(l.length?' ('+l.length+')':'')),l.length?l.map(t=>tRow(t,o)):E('div',{class:'mu',style:'margin-top:4px'},em));
 return E('div',{class:'card',id:'htix'},E('div',{class:'row sp'},E('h3',{style:'margin:0'},'🎫 Ticket'),E('button',{class:'btn gh sm',onclick:()=>{S.tab='tix';render()}},'Vedi tutti')),
  sec('📋 Da fare oggi',da,{tm:1,noDate:0,dt:T},'Oggi non hai ticket da fare 🎉'),
  sec('🕓 Recenti',rc,{},'Nessun ticket recente.'),
  E('p',{class:'mu',style:'margin:6px 0 0'},'Tocca un ticket per Naviga, Posticipa o Apri.'))}
const hmsN=n=>hm(n)+':'+pad(n.getSeconds());
setInterval(()=>{const c=document.getElementById('clk');if(c)c.textContent=hmsN(new Date())},1000);

/* ricerca unica per iniziali: ogni parola scritta è l'inizio di una parola del nome, oppure le iniziali di seguito («fc» = Farmacia Centrale) */
const nrm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'');
function hitN(name,q){const w=nrm(name).split(/[^a-z0-9]+/).filter(Boolean),qs=nrm(q).trim().split(/\s+/).filter(Boolean);if(!qs.length)return true;
 if(qs.every(x=>w.some(y=>y.startsWith(x))))return true;return qs.length===1&&qs[0].length>1&&w.map(y=>y[0]).join('').startsWith(qs[0])}
const hlN=(name,q)=>{const qs=nrm(q).trim().split(/\s+/).filter(Boolean);return String(name).split(/(\s+)/).map(p=>{const k=qs.find(x=>nrm(p).startsWith(x));return k?[E('mark',{},p.slice(0,k.length)),p.slice(k.length)]:p}).flat()};
/* 🔎 ricerca in tutto (quando il nome non si trova): pezzi di parola ovunque, un errore di battitura, e anche nei ticket aperti */
const lev1=(a,b)=>{if(a===b)return true;if(Math.abs(a.length-b.length)>1)return false;let i=0;while(i<a.length&&a[i]===b[i])i++;return a.slice(i+1)===b.slice(i+1)||a.slice(i)===b.slice(i+1)||a.slice(i+1)===b.slice(i)},
 nrmW=s=>nrm(s).split(/[^a-z0-9]+/).filter(Boolean),
 hitAll=(txt,q)=>{const t=nrm(txt),tw=nrmW(txt),tj=tw.join(''),qs=nrmW(q);if(!qs.length)return false;
  return qs.every(x=>t.includes(x)||tj.includes(x)||(x.length>=4&&tw.some(y=>[x.length-1,x.length,x.length+1].some(n=>n>=x.length-1&&lev1(x,y.slice(0,n))))))},
 cAllTxt=c=>[c.nome,c.rsl,c.addr,c.tel,c.email,c.piva].join(' '),
 tAllTxt=t=>[t.title,t.desc,t.addr,t.cliente?.nome,t.rsl?.nome,(t.chk||[]).map(x=>x.t+' '+(x.d||'')).join(' ')].join(' '),
 tFind=q=>tOpen().filter(t=>!t.mergedInto&&hitAll(tAllTxt(t),q)).sort((a,b)=>(a.due||'9').localeCompare(b.due||'9')||(b.created||0)-(a.created||0)),
 tWho=t=>{const c=cleanN(t.cliente?.nome),r=cleanN(t.rsl?.nome);return r?(c?c+' · reseller '+r:r+' · senza cliente finale'):c||(t.interno?'Lavoro interno':'Senza cliente')};
/* ticket trovato: si sceglie con il suo cliente e reseller già messi (anche se non ha cliente) */
function hsTixPick(t,st){const c=cleanN(t.cliente?.nome),r=cleanN(t.rsl?.nome);st.q='';st.cos=st.cos||[];st.rsl=r;st.who=c;st.tx=[t.id]}
function hsTixItem(t,q,st,draw){return E('button',{type:'button',class:'hit',onclick:()=>{hideKb();pvSheet('🎫 '+t.title,tWho(t),[['Descrizione',t.desc||''],['Indirizzo',t.addr||''],['Quando',t.due?dL(t.due)+(t.time?' · '+t.time:''):''],['Stato',t.status||'']],['✓ Scegli',()=>{hsTixPick(t,st);draw()}])}},
 E('span',{class:'hic'},'🎫'),E('span',{class:'t'},E('b',{},...hlN(t.title||'Ticket',q)),E('small',{},tWho(t)+(t.due?' · '+dL(t.due):'')),t.desc?E('small',{class:'hdsc'},String(t.desc).slice(0,90)):null))}
/* tipo: r = reseller, f = cliente finale (sotto un reseller che c'è), d = cliente diretto */
const cTyp=c=>c.tipo==='reseller'?'r':c.rsl&&clRsl().some(r=>cliKey(r.nome)===cliKey(c.rsl))?'f':'d',
 cRsl=c=>(clRsl().find(r=>cliKey(r.nome)===cliKey(c.rsl))||{}).nome||c.rsl,
 cTix=c=>cTyp(c)==='r'?rslCnt(c.nome):cTyp(c)==='f'?tixFor(c.nome,cRsl(c)).length:tixFor(c.nome).length,
 BDG={r:['b-r','Reseller'],d:['b-d','Diretto'],f:['b-f','Finale']};
const hsNew=()=>({q:'',rsl:'',who:null,tx:[],cos:[],sq:[]});
/* usati di recente: dai miei ultimi lavori */
function hsRecent(){const out=[],seen=new Set();Object.values(S.work||{}).filter(w=>w.uid===uid).sort((a,b)=>(b.start||b.t0||0)-(a.start||a.t0||0)).forEach(w=>{
 const n=w.rsl?(w.fin||w.rsl):w.cli,c=(CL||[]).find(x=>cliKey(x.nome)===cliKey(n));if(c&&!seen.has(cliKey(n))&&out.length<3){seen.add(cliKey(n));out.push(c)}});return out}
function hsItem(c,q,st,draw){const t=cTyp(c),k=cTix(c),nf=t==='r'?clFin(c.nome).length:0;
 return E('button',{type:'button',class:'hit',onclick:()=>{hideKb();hsCard(c,st,draw)}},E('span',{class:'hic'},t==='r'?'🏢':t==='f'?'🏪':'🏬'),
  E('span',{class:'t'},E('b',{},...hlN(c.nome,q)),E('small',{},t==='r'?nf+(nf===1?' cliente finale':' clienti finali'):t==='f'?'Cliente finale di '+cRsl(c):'Cliente diretto'),
   E('span',{class:'tags'},E('span',{class:'bdg '+BDG[t][0]},BDG[t][1]),k?E('span',{class:'hcnt'},k+(k===1?' ticket aperto':' ticket aperti')):null)))}
function hsPick(c,st){const t=cTyp(c);st.q='';st.tx=[];st.cos=st.cos||[];
 if(t==='r'){st.rsl=c.nome;st.who=null;return}
 st.rsl=t==='f'?cRsl(c):'';st.who=c.nome;hsAuto(st)}
function hsAuto(st){const tk=wTaken(),L=tixFor(st.who,st.rsl).filter(t=>!tk.has(t.id));st.tx=L.length===1?[L[0].id]:[];if(L.length===1)toast('Collegato al ticket «'+L[0].title+'»');else if(L.length>1)toast(L.length+' ticket aperti: tocca quelli che fai')}
/* tocco su un nome: scheda con i dati e «✓ Scegli» (il dito non copre le scritte) */
function hsCard(c,st,draw){const t=cTyp(c),L=t==='r'?[]:tixFor(c.nome,t==='f'?cRsl(c):'');
 pvSheet((t==='r'?'🤝 ':'')+c.nome,{r:'Reseller',d:'Cliente diretto',f:'Cliente finale di '+cRsl(c)}[t],[
  t==='r'?['Clienti finali',String(clFin(c.nome).length)]:null,['Ticket aperti',t==='r'?String(rslCnt(c.nome)):L.length?L.map(x=>x.title).join(' · '):'Nessuno'],
  ['Indirizzo',c.addr||''],['Telefono',c.tel||''],['Email',c.email||'']],['✓ Scegli',()=>{hsPick(c,st);draw()}])}
/* cliente nuovo con un reseller: il reseller si sceglie solo tra quelli che ci sono (i reseller nuovi si aggiungono dalla pagina Clienti) */
function hsRslPick(n,st,draw){pickOne('Di quale reseller è «'+n+'»?',clRsl().map(c=>({nome:c.nome,n:rslCnt(c.nome)})),async r=>{const v=await cliNewF(n,'',r);if(v){st.q='';st.rsl=r;st.who=v;st.tx=[];draw()}})}
function vPick(id='hsec'){const st=S.hs||(S.hs=hsNew()),el=E('div',{class:'card hsec',id}),foc=document.activeElement?.id==='hq'?document.activeElement.selectionStart:null;
 const draw=()=>{if(S.hs!==st)return render();el.replaceChildren(...hsBody(st,draw).filter(Boolean));if(foc!=null&&st.who==null){const i=el.querySelector('#hq');if(i)queueMicrotask(()=>{i.focus();try{i.setSelectionRange(foc,foc)}catch(e){}})}};
 draw();const c0=CL;clLoad().then(l=>{if(l!==c0&&el.isConnected)draw()});return el}
function hsBody(st,draw){const out=[E('h3',{},'📍 Timbra per cliente o reseller')],chip=(ic,lab,v,fn,al)=>E('div',{class:'hchip'},E('span',{class:'hic'},ic),E('span',{class:'t'},E('small',{},lab),E('b',{},v)),E('button',{type:'button',class:'hx2','aria-label':al,onclick:()=>{fn();draw()}},'✕'));
 if(st.rsl)out.push(chip('🏢','Reseller',st.rsl,()=>Object.assign(st,hsNew(),{cos:st.cos}),'Togli il reseller'));
 if(st.who!=null){const tk=wTaken(),L0=tixFor(st.who,st.rsl).filter(t=>!tk.has(t.id)),L=[...L0,...st.tx.filter(i=>S.tix[i]&&!L0.some(t=>t.id===i)).map(i=>S.tix[i])],tg=id=>{st.tx=!id?[]:st.tx.includes(id)?st.tx.filter(x=>x!==id):[...st.tx,id];draw()};
  out.push(chip(st.rsl?'🏪':'🏬',st.rsl?'Cliente finale':st.who?'Cliente diretto':'Cliente',st.who||(st.rsl?'Senza cliente finale':'Senza cliente'),()=>{st.who=null;st.tx=[]},'Cambia cliente'),
   E('span',{class:'hlab'},'🎫 Ticket'+(L.length>1?' · puoi sceglierne più di uno':'')),
   E('div',{class:'htk'},E('button',{type:'button',class:st.tx.length?'':'on','aria-pressed':String(!st.tx.length),onclick:()=>tg('')},'Senza ticket'),
    ...L.map(t=>E('button',{type:'button',class:st.tx.includes(t.id)?'on':'','aria-pressed':String(st.tx.includes(t.id)),onclick:()=>tg(t.id)},(st.tx.includes(t.id)?'✓ ':'')+t.title))),
   coList(st.cos,a=>{st.cos=a;draw()}),
   E('div',{class:'hcoord'},E('button',{type:'button',class:'hgps',onclick:async e=>{e.target.disabled=true;const c=await coAdd();if(c){st.cos=[...st.cos,c];toast('📍 Punto '+st.cos.length+' segnato')}draw()}},'📍 Segna coordinate'+(st.cos.length?' · altro punto':'')),
    E('small',{class:'mu'},gpsOn()?'il primo si segna da solo a «Inizia lavoro»':'solo se ti servono')),
   sqPick(st.sq||(st.sq=[]),draw),
   E('button',{class:'hgo',onclick:()=>workStart(st)},'▶ Inizia lavoro'));return out}
 const q=st.q.trim(),qi=E('input',{type:'search',id:'hq',class:'hq',autocomplete:'off',enterkeyhint:'done',placeholder:'Scrivi le iniziali… es. Fa, Te, Ho',value:st.q}),res=E('div',{});
 const list=()=>{const q=st.q.trim(),r=[];if(!CL){res.replaceChildren(E('p',{class:'mu'},'⏳ Carico i clienti…'));return}
  const base=st.rsl?clFin(st.rsl):CL.filter(c=>!isInt(c.nome)),M=base.filter(c=>hitN(c.nome,q)),it=c=>hsItem(c,q,st,draw);
  if(!q&&!st.rsl){const R=hsRecent();if(R.length)r.push(E('div',{class:'hgrp'},'Usati di recente'),E('div',{class:'hres'},...R.map(it)));
   r.push(E('p',{class:'hint2'},'Bastano 2 lettere: «fc» trova Farmacia Centrale.'))}
  else{if(st.rsl&&!q)r.push(E('div',{class:'hres'},E('button',{type:'button',class:'hit',onclick:()=>{st.who='';st.tx=[];hsAuto(st);draw()}},E('span',{class:'hic'},'➖'),E('span',{class:'t'},E('b',{},'Senza cliente finale'),E('small',{},'Il lavoro va solo a '+st.rsl)))));
   [['r','Reseller'],['d','Clienti diretti'],['f',st.rsl?'Suoi clienti finali':'Clienti finali (sotto un reseller)']].forEach(([t,l])=>{const X=M.filter(c=>cTyp(c)===t);if(X.length)r.push(E('div',{class:'hgrp'},l+' · '+X.length),E('div',{class:'hres'},...X.slice(0,30).map(it)))});
   if(q&&!M.length){const A=CL.filter(c=>!isInt(c.nome)&&hitAll(cAllTxt(c),q)),T=nrmW(q).join('').length>=2?tFind(q):[];
    r.push(E('p',{class:'hint2'},'Nessun nome inizia con «'+q+'»'+(A.length||T.length?': ho cercato in tutto (clienti, indirizzi, telefoni e ticket aperti).':', nemmeno cercando in tutto (clienti, indirizzi, telefoni e ticket aperti).')));
    if(A.length)r.push(E('div',{class:'hgrp'},'🔎 Clienti e reseller · '+A.length),E('div',{class:'hres'},...A.slice(0,30).map(it)));
    if(T.length)r.push(E('div',{class:'hgrp'},'🎫 Ticket aperti · '+T.length),E('div',{class:'hres'},...T.slice(0,30).map(t=>hsTixItem(t,q,st,draw))))}
   if(q&&!base.some(c=>cliKey(c.nome)===cliKey(q))){const nw=(lab,sub,fn)=>E('button',{type:'button',class:'hit new',onclick:fn},E('span',{class:'hic'},'➕'),E('span',{class:'t'},E('b',{},lab),E('small',{},sub)));
    r.push(E('div',{class:'hgrp'},'Non c\'è?'),E('div',{class:'hres'},...(st.rsl?[nw('Crea «'+q+'»','Va da solo sotto '+st.rsl,async()=>{const v=await cliNewF(q,'',st.rsl);if(v){st.q='';st.who=v;st.tx=[];draw()}})]:
     [nw('Crea «'+q+'»','Cliente senza reseller',async()=>{const v=await cliNewF(q,'','');if(v){st.q='';st.rsl='';st.who=v;st.tx=[];draw()}}),
      ...(clRsl().length?[nw('Crea «'+q+'» con un reseller','Poi scegli il reseller tra quelli che ci sono',()=>hsRslPick(q,st,draw))]:[])])))}}
  res.replaceChildren(...r)};
 qi.addEventListener('input',()=>{st.q=qi.value;list()});list();
 out.push(E('label',{class:'hlab',for:'hq'},'🔍 '+(st.rsl?'Cerca il cliente finale':'Cerca cliente o reseller')),qi,res);return out}
function vWork(w,n=0){const ts=wTix(w),on=wOn(w),cos=coOf(w),save=a=>run(db.doc('work/'+w.id).update({cos:a}));
 return E('div',{class:'card hsec work'+(on?'':' paused'),id:n?null:'hsec'},E('div',{class:'row sp'},E('b',{class:'mu'},on?'🟢 Lavoro in corso':'⏸ In pausa'),E('span',{class:'mu hst'},'Inizio '+hmOf(w.start||w.t0),' ',E('button',{type:'button',class:'btn gh sm',onclick:()=>wStartEdit(w)},'✏️ Modifica inizio'))),
  E('div',{class:'who'},wPayer(w)||'Senza cliente'),w.rsl?E('div',{class:'fin'},'↳ '+wWho(w)):null,
  E('div',{class:'wtk'},...(ts.length?ts.map((i,k)=>E('div',{class:'wt'},E('div',{class:'wtt'},'🎫 '+(S.tix[i]?.title||(w.tixT||'').split(' + ')[k]||'Ticket')),S.tix[i]?.desc?E('div',{class:'wtd'},S.tix[i].desc):null,wtAct(S.tix[i]))):[E('div',{class:'wt',role:w.grp?null:'button',onclick:w.grp?null:()=>wTixModal(w)},E('div',{class:'wtt'},'Senza ticket'),E('div',{class:'wtd'},'Scegli il ticket per scrivere le lavorazioni, fare le foto e segnare il materiale.'))])),
  w.grp?null:E('div',{class:'hcoord'},E('button',{type:'button',class:'hgps',onclick:()=>wTixModal(w)},ts.length?'🎫 Aggiungi un altro ticket':'🎫 Scegli il ticket')),
  (w.sq||[]).length?E('div',{class:'hsqw'},'👥 Con '+sqNames(w.sq)):w.by?E('div',{class:'hsqw'},'👥 Lavoro iniziato da '+nm(w.by)):null,
  !w.grp&&sqCol().some(k=>!(w.sq||[]).includes(k))?E('div',{class:'hcoord'},E('button',{type:'button',class:'hgps',onclick:()=>sqAddModal(w)},'➕ Aggiungi collega')):null,
  coList(cos,save),
  E('div',{class:'hcoord'},E('button',{type:'button',class:'hgps',onclick:async e=>{e.target.disabled=true;const c=await coAdd();if(c&&await save([...cos,c]))toast('📍 Punto '+(cos.length+1)+' segnato');e.target.disabled=false}},'📍 Segna coordinate'+(cos.length?' · nuovo punto':''))),
  E('button',{type:'button',class:'crono','data-w':w.id,'aria-label':'Modifica l\'ora di inizio',onclick:()=>wStartEdit(w)},E('span',{},clkHms(wMs(w))),' ✏️'),
  E('div',{class:'big'},on?E('button',{class:'btn wa',onclick:()=>workDo(w,'pause')},'⏸ Pausa'):E('button',{class:'btn ok',onclick:()=>workResume(w)},'▶ Riprendi'),E('button',{class:'btn er',onclick:()=>workStop(w)},'⏹ Ferma')))}
/* sul ticket del lavoro in corso: lavorazioni, foto dalla fotocamera e materiale con seriali (salvati nel ticket, vedi lavModal/matModal) */
function wtAct(t){if(!t||t.status==='Fatto'||!canRep(t))return null;const r=t.rep||{},nf=(t.foto||[]).length,nmat=(r.mat||[]).length,
  cam=E('input',{type:'file',accept:'image/*',capture:'environment',style:'display:none',onchange:()=>{const f=[...cam.files];cam.value='';fotoAdd(S.tix[t.id]||t,f)}});
 return E('div',{class:'hcoord wact'},
  E('button',{type:'button',class:'hgps',onclick:()=>lavModal(t)},'✍️ Lavorazioni'+(r.lav?' ✓':'')),
  fotoCfg()?E('button',{type:'button',class:'hgps',onclick:()=>cam.click()},'📸 Foto'+(nf?' · '+nf:'')):null,cam,
  E('button',{type:'button',class:'hgps',onclick:()=>matModal(t)},'📦 Materiale'+(nmat?' · '+nmat:'')))}
const clkHms=ms=>{const s=Math.floor(ms/1000);return Math.floor(s/3600)+':'+pad(Math.floor(s/60)%60)+':'+pad(s%60)};
setInterval(()=>document.querySelectorAll('.crono[data-w]').forEach(c=>{const w=S.work[c.dataset.w];if(w)c.firstElementChild.textContent=clkHms(wMs(w))}),1000);

/* ---------- ALTRO (griglia a quadretti sul telefono) ---------- */
const navMore=()=>[['req','📝','Richieste'],['rep','📊','Report timbrature'],...(isA()&&rslOn()?[['repa','🏢','Report aziende']]:[]),...(isA()?[['cli','👥','Clienti'],['prev','📄','Preventivi'],['team','🧑‍🤝‍🧑','Team']]:[]),['set','⚙️','Impostazioni'],['faq','❓','FAQ'],['prof','👤','Profilo']];
function navGo(k){if(k==='prev'){location.href='preventivi/'+location.search;return}if(k==='faq')return faqModal();if(k==='prof')return emailModal();S.tab=k;S.sel=null;S.rt=null;S.rall=false;render();scrollTo(0,0)}
function vAltro(){const pend=isA()?Object.values(S.reqs).filter(q=>q.status==='pending').length:0;
 return E('div',{},E('h2',{},'Altro'),E('div',{class:'grid'},...navMore().map(([k,i,l])=>E('button',{class:'tile',onclick:()=>navGo(k)},E('span',{},i),l,k==='req'&&pend?E('i',{class:'nb'},pend):null))))}

/* ---------- REPORT AZIENDE (Proprietario e Admin): ore dei lavori per chi paga, invio singolo o a selezione ---------- */
const RQ=[['oggi','Oggi',0],['sett','Settimana',6],['mese','Mese',null]];
const wDate=w=>w.date||ymd(new Date(w.start||w.t0||Date.now())),dS=dt=>dt.slice(8,10)+'/'+dt.slice(5,7),dL=dt=>dS(dt)+'/'+dt.slice(0,4);
/* ticket chiusi con il rapporto (ore e materiale) ma senza un lavoro iniziato dalla Home: entrano nel Report aziende come lavori (id «t:»+ticket) */
function repaTix(){const used=new Set();Object.values(S.work||{}).forEach(w=>wTix(w).forEach(i=>used.add(i)));
 return Object.values(S.tix||{}).filter(t=>t.status==='Fatto'&&t.rep&&!t.mergedInto&&!t.interno&&!used.has(t.id)&&!isInt(t.cliente?.nome||'')).map(t=>{const r=t.rep,at=+r.at||+t.doneAt||0,c=cleanN(t.cliente?.nome),rs=cleanN(t.rsl?.nome),mt=(r.mat||[]).filter(m=>m&&m.d);
  return{id:'t:'+t.id,tixId:t.id,virt:1,uid:r.by||(t.assignees||[])[0]||t.uid,date:at?ymd(new Date(at)):(t.due||today()),start:at,end:at||1,ms:(+r.min||0)*60000,
   ...(rs?{rsl:rs,fin:c}:{cli:c}),tix:t.id,tixT:t.title,...(mt.length?{mat:{used:true,txt:mt.map(m=>m.d+(m.q&&+m.q!==1?' ×'+m.q:'')).join(', ')}}:{}),...(t.azInv?{inv:t.azInv}:{})}})}
const repaAll=()=>[...Object.values(S.work||{}).filter(w=>w.end),...repaTix()];
function repaList(){const y=S.ram||(S.ram=today().slice(0,7));return repaAll().filter(w=>wDate(w).slice(0,7)===y).sort((a,b)=>(b.start||0)-(a.start||0))}
/* raggruppa per chi paga; i lavori senza cliente (es. ticket scelto senza cliente) stanno in «Senza cliente» */
function repaGrp(L){const G=new Map();L.forEach(w=>{const p=wPayer(w),k=p?(w.rsl?'r:':'d:')+cliKey(p):'n:';if(!G.has(k))G.set(k,{nome:p||'Senza cliente',rsl:!!w.rsl,nc:!p,L:[]});G.get(k).L.push(w)});return G}
/* lavori dello stesso cliente riuniti: una riga per giorno (e per cliente finale, se paga un reseller) con tutti i ticket, i tecnici e le ore sommate */
const msMin=L=>Math.round(L.reduce((a,w)=>a+wMs(w),0)/60000),nGg=(L,isR)=>{const n=repaDays(L,isR).length;return n+(n===1?' giorno':' giorni')},uq=a=>[...new Set(a.filter(Boolean))];
function repaDays(L,isR){const M=new Map();L.forEach(w=>{const k=wDate(w)+(isR?'|'+cliKey(w.fin||''):'');if(!M.has(k))M.set(k,{d:wDate(w),fin:w.fin||'',rsl:w.rsl,L:[]});M.get(k).L.push(w)});
 return[...M.values()].map(r=>({...r,id:r.L.map(w=>w.id).join(','),min:msMin(r.L),tix:uq(r.L.flatMap(w=>String(w.tixT||'').split(' + ').map(x=>x.trim()))),who:uq(r.L.map(w=>nm(w.uid))),
  co:r.L.flatMap(coOf),inv:r.L.some(w=>w.inv)})).sort((a,b)=>b.d.localeCompare(a.d)||a.fin.localeCompare(b.fin))}
function repaQuick(k){const L=repaList(),T=today(),n=RQ.find(x=>x[0]===k)[2];S.rq=k;S.rsel=new Set(L.filter(w=>n===null||wDate(w)>=addD(T,-n)).map(w=>w.id))}
function vRepA(){if(!isA())return E('div',{});const L=repaList(),sel=S.rsel||(S.rsel=new Set());[...sel].forEach(i=>{if(!L.some(w=>w.id===i))sel.delete(i)});
 const G=repaGrp(L);
 const mos=[...new Set([today().slice(0,7),...repaAll().map(wDate).map(d=>d.slice(0,7))])].sort().reverse(),
  msel=E('select',{style:'width:auto',onchange:()=>{S.ram=msel.value;S.rq=null;S.rsel=new Set();render()}},opts(mos.map(m=>[m,MESI[+m.slice(5)-1]+' '+m.slice(0,4)]),S.ram)),
  tot=msMin(L.filter(w=>sel.has(w.id)));
 const card=g=>{const ns=g.L.filter(w=>sel.has(w.id)),all=ns.length===g.L.length;
  return E('div',{class:'card'},E('div',{class:'gh2'},E('input',{type:'checkbox',class:'ck',checked:all,'aria-label':'Seleziona tutto '+g.nome,onchange:e=>{g.L.forEach(w=>e.target.checked?sel.add(w.id):sel.delete(w.id));S.rq=null;render()}}),
    E('h3',{},(g.rsl?'🤝 ':'')+g.nome),E('span',{class:'mu'},fmtMin(msMin(g.L))),E('button',{class:'btn sm',disabled:!ns.length,onclick:()=>repaSend(ns)},'✉️ Invia'+(ns.length?' ('+ns.length+')':''))),
   ...repaDays(g.L,g.rsl).map(r=>{const on=r.L.every(w=>sel.has(w.id));return E('div',{class:'wr'},E('input',{type:'checkbox',class:'ck',checked:on,'aria-label':'Seleziona lavoro del '+dL(r.d)+(r.fin?' '+r.fin:''),onchange:e=>{r.L.forEach(w=>e.target.checked?sel.add(w.id):sel.delete(w.id));S.rq=null;render()}}),
    E('span',{},dS(r.d)),E('span',{class:'wt'},g.rsl?E('span',{class:r.fin?'':'mu'},r.fin||'senza cliente finale'):null,E('span',{class:'mu'},[r.tix.length?'🎫 '+r.tix.join(' + '):'',r.who.join(', '),r.co.length?'📍 '+r.co.length+(r.co.length===1?' punto':' punti'):'',r.inv?'✉️ inviato':''].filter(Boolean).join(' · '))),
    E('b',{},fmtMin(r.min)),E('button',{class:'send',title:'Invia solo questo','aria-label':'Invia solo questo',onclick:()=>repaSend(r.L)},'✉️'))}))};
 const nc=[...G.values()].filter(g=>g.nc),dir=[...G.values()].filter(g=>!g.rsl&&!g.nc).sort(byNome),rs=[...G.values()].filter(g=>g.rsl).sort(byNome);
 return E('div',{class:'pcw'},E('div',{class:'row sp'},E('h2',{},'🏢 Report aziende'),msel),
  E('div',{class:'row'},E('span',{class:'mu'},'Seleziona:'),...RQ.map(([k,l])=>E('button',{class:'btn sm'+(S.rq===k?'':' gh'),onclick:()=>{repaQuick(k);render()}},l)),E('button',{class:'btn sm gh',disabled:!sel.size,onclick:()=>{S.rq=null;S.rsel=new Set();render()}},'✕ Togli tutto')),
  L.length?null:E('p',{class:'mu'},'Nessun lavoro in questo mese. I lavori si iniziano dalla Home, con «Timbra per cliente o reseller».'),
  dir.length?E('div',{class:'mu',style:'margin:14px 0 6px'},'Clienti diretti'):null,...dir.map(card),
  rs.length?E('div',{class:'mu',style:'margin:14px 0 6px'},'Reseller · paga il reseller'):null,...rs.map(card),
  nc.length?E('div',{class:'mu',style:'margin:14px 0 6px'},'Senza cliente'):null,...nc.map(card),
  L.length?E('div',{class:'bar'},E('span',{},E('b',{},String(sel.size)),' selezionati · '+fmtMin(tot)),E('button',{class:'btn',disabled:!sel.size,onclick:()=>repaSend(L.filter(w=>sel.has(w.id)))},'✉️ Invia selezionati')):null)}
/* PDF per chi paga: data, cliente finale, ticket, tecnico, ore */
function azPdf(nome,ws,isR,co){const d=pdfNew(),M=40,MW=d.W-2*M;d.page();const ds=ws.map(wDate).sort();
 let y=pdfHead(d,'Report lavori',(isR?'Reseller: ':'Cliente: ')+nome+' · dal '+dL(ds[0])+' al '+dL(ds[ds.length-1]));
 const cols=isR?[{h:'Data',w:62},{h:'Cliente finale',w:150},{h:'Ticket / lavoro',w:MW-62-150-95-60},{h:'Tecnico',w:95},{h:'Ore',w:60,al:'r'}]:[{h:'Data',w:62},{h:'Ticket / lavoro',w:MW-62-110-60},{h:'Tecnico',w:110},{h:'Ore',w:60,al:'r'}];
 const L=ws.slice().sort((a,b)=>wDate(a).localeCompare(wDate(b)));
 const R=repaDays(L,isR).reverse();y=pdfTable(d,y,cols,[...R.map((r,i)=>({c:[dL(r.d),...(isR?[r.fin||'—']:[]),r.tix.join(' + ')||'Lavoro',r.who.join(', '),fmtMin(r.min)],fill:i%2?'#f8f9fc':null})),{c:['Totale',...(isR?['']:[]),'','',fmtMin(msMin(L))],b:1,fill:'#e8ebf5'}]);
 const mt=L.filter(w=>w.mat?.used&&w.mat.txt);if(mt.length){y+=18;d.text(M,y,'Materiale usato',10.5,{b:1,c:'#4f46e5'});y+=14;mt.forEach(w=>pdfWrap(dL(wDate(w))+': '+w.mat.txt,9,0,MW).forEach(l=>{need();d.text(M,y,l,9,{c:'#1a2233'});y+=12}))}
 // diario GPS: ogni punto è un link che apre Google Maps
 const gl=co?L.filter(w=>coOf(w).length):[];if(gl.length){y+=18;need(40);d.text(M,y,'Coordinate GPS (tocca un punto per aprirlo in Maps)',10.5,{b:1,c:'#4f46e5'});y+=14;
  gl.forEach(w=>{need(30);d.text(M,y,dL(wDate(w))+(isR&&w.fin?' · '+w.fin:'')+(w.tixT?' · '+w.tixT:''),9,{b:1,c:'#1a2233'});y+=12;
   coOf(w).forEach((c,i)=>{need();const t=(i+1)+'. '+hmOf(c.at)+(c.nt?' · '+c.nt:'')+' · '+coTxt(c)+' · apri in Maps';d.text(M+10,y,t,9,{c:'#1d4ed8'});d.link(M+8,y-9,Math.min(MW-8,pdfW(t,9)+4),12,gpsUrl(c));y+=12});y+=4})}
 return d.build(pdfFoot);function need(h){if(y>d.H-70-(h||12)){d.page();y=50}}}
function repaSend(ws){const G=repaGrp(ws);
 const gs=[...G.values()],cb=E('input',{type:'checkbox',checked:rulesOf().gpsRep===true});if(gs.length===1)return repaOne(gs[0]);
 modal('✉️ Invia report',E('div',{},E('p',{class:'mu'},'Un PDF per ognuno: premi «Invia» su ciascuno.'),ws.some(w=>coOf(w).length)?E('label',{class:'tgl'},cb,'📍 Includi coordinate GPS (solo per questo invio)'):null,...gs.map(g=>E('div',{class:'li'},E('div',{},E('b',{},(g.rsl?'🤝 ':'')+g.nome),E('span',{class:'mu'},nGg(g.L,g.rsl)+' · '+fmtMin(msMin(g.L)))),E('button',{class:'btn sm',onclick:()=>repaOne(g,cb.checked)},'✉️ Invia')))),[E('button',{class:'btn gh',onclick:close},'Chiudi')])}
async function repaOne(g,co0){await clLoad();const hasCo=g.L.some(w=>coOf(w).length),coB=E('input',{type:'checkbox',checked:co0??rulesOf().gpsRep===true});const c=(CL||[]).find(x=>cliKey(x.nome)===cliKey(g.nome))||{},az=cf().name,fn=('Report lavori - '+g.nome).replace(/[\\/:*?"<>|]+/g,'-').slice(0,100)+'.pdf',
 em=E('input',{type:'email',value:c.email||'',placeholder:'nome@cliente.it'}),sb=E('input',{value:'Report lavori – '+(az||'')}),
 tx=E('textarea',{rows:6},(g.nc?'Buongiorno':'Gentile '+g.nome)+',\n\nin allegato il riepilogo dei lavori svolti ('+nGg(g.L,g.rsl)+', '+fmtMin(msMin(g.L))+').\n\nCordiali saluti'+(az?'\n'+az:'')),
 file=()=>new File([azPdf(g.nome,g.L,g.rsl,hasCo&&coB.checked)],fn,{type:'application/pdf'}),
 down=()=>{const a=E('a',{href:URL.createObjectURL(file()),download:fn});document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},4000)},
 mark=via=>{const inv={at:Date.now(),a:em.value.trim(),via,by:uid};g.L.forEach(w=>run(w.virt?db.doc('tix/'+w.tixId).update({azInv:inv}):db.doc('work/'+w.id).update({inv})))};
 modal('✉️ Report a '+g.nome,E('div',{},E('p',{class:'mu',style:'margin:0 0 8px'},nGg(g.L,g.rsl)+' · '+fmtMin(msMin(g.L))+' · PDF senza prezzi'),hasCo?E('label',{class:'tgl'},coB,'📍 Includi coordinate GPS (solo per questo invio)'):null,fld('Email',em),fld('Oggetto',sb),fld('Testo',tx)),
  [...(canShareF?[E('button',{class:'btn ok',onclick:async()=>{try{await navigator.share({files:[file()],title:sb.value,text:tx.value});mark('condivisione');close();toast('Report inviato')}catch(e){if(e&&e.name!=='AbortError')toast('Condivisione non riuscita: usa «Email»')}}},'📤 Condividi')]:[]),
   E('button',{class:'btn'+(canShareF?'':' ok'),onclick:()=>{down();const u='mailto:'+encodeURIComponent(em.value.trim()).replace(/%40/g,'@')+'?subject='+encodeURIComponent(sb.value)+'&body='+encodeURIComponent(tx.value);setTimeout(()=>{location.href=u},600);mark('email');close();toast('PDF scaricato: allegalo alla email che si apre')}},'✉️ Email'),
   E('button',{class:'btn gh',onclick:()=>{down();toast('PDF scaricato')}},'⬇️ Scarica PDF'),E('button',{class:'btn gh',onclick:close},'Chiudi')])}

/* ---------- IMPOSTAZIONI ---------- */
/* orari a tendina (ogni 15 minuti); se l'orario salvato è diverso resta tra le scelte */
function tSel(v,a,b){a=a??300;b=b??1425;const L=[];for(let m=a;m<=b;m+=15)L.push(pad(Math.floor(m/60))+':'+pad(m%60));if(v&&!L.includes(v)){L.push(v);L.sort()}return E('select',{},opts(L.map(x=>[x,x]),v))}
/* secondo avviso di uscita: '' = un'ora e mezza dopo la fine dell'orario, 'off' = spento, 'HH:MM' = a quell'ora */
const out2Min=o=>{const v=rulesOf().out2||'';return v==='off'?1e9:/^\d{1,2}:\d{2}$/.test(v)?Math.max(mn(v),mn(o.out)+30):mn(o.out)+90},
 out2Txt=()=>{const v=rulesOf().out2||'';return v==='off'?'Spento':/^\d{1,2}:\d{2}$/.test(v)?'Alle '+v:'1 ora e 30 dopo la fine dell\'orario'};
function vSet(){const c=cf(),sw=(k,l,on,ds)=>E('div',{class:'tg'},E('span',{},E('b',{},l),ds?E('div',{class:'mu'},ds):null),E('label',{class:'sw'},E('input',{type:'checkbox',checked:on,'aria-label':l,onchange:e=>saveRules({[k]:e.target.checked})}),E('i',{}))),
  o2=E('select',{onchange:()=>saveRules({out2:o2.value})},opts([['','1 ora e 30 dopo la fine dell\'orario'],['off','Spento'],...['17:30','18:00','18:30','19:00','19:30','20:00','20:30','21:00'].map(x=>[x,'Alle '+x])],rulesOf().out2||'')),
  row=(l,v)=>E('div',{class:'tg'},E('span',{},l),E('b',{},v));
 return E('div',{class:'pcw'},E('h2',{},'⚙️ Impostazioni'),E('div',{class:'sgrid'},
  isA()?E('div',{class:'card'},E('h3',{},'Funzioni'),sw('rsl','Attiva RSL / reseller',rslOn(),'Sezione «Timbra per cliente o reseller» nella Home'),
   sw('gps','GPS automatico',gpsOn(),'Acceso: a «Inizia lavoro» il primo punto si segna da solo. Spento: niente in automatico. Il pulsante «📍 Segna coordinate» c\'è sempre e si può premere quante volte serve (una per sede, antenna…).'),
   sw('gpsRep','Coordinate nei report',rulesOf().gpsRep===true,'Scelta di partenza: a ogni invio si può cambiare solo per quella volta. Nel PDF ogni punto si apre in Maps.')):null,
  E('div',{class:'card'},E('h3',{},'🕘 Orario'),row('Il tuo orario',wkTxt(uid)),isA()?row('Ditta',c.in+'–'+c.out+' · pausa '+c.pause+' min'):null,
   E('div',{class:'row',style:'margin-top:8px'},role==='super'?E('button',{class:'btn gh sm',onclick:()=>setModal()},'🏢 Orario della ditta'):null,isA()?E('button',{class:'btn gh sm',onclick:()=>hrModal(uid)},'🕘 Il mio orario e ferie'):null)),
  E('div',{class:'card'},E('h3',{},'🔔 Promemoria'),row('Entrata','5 min prima'),row('Uscita','5 min dopo'),isA()?fld('Secondo avviso uscita',o2):row('Secondo avviso uscita',out2Txt()),
   E('div',{class:'row',style:'margin-top:8px'},canPush()?(pushOn?[E('button',{class:'btn sm',onclick:pushTest},'🔔 Invia notifica di prova'),E('button',{class:'btn gh sm',onclick:pushOff},'🔕 Disattiva notifiche')]:E('button',{class:'btn sm',onclick:pushEnable},'🔔 Attiva notifiche (anche ad app chiusa)')):pushApi&&pushApi.key&&isIOS()&&!isStd()?E('p',{class:'mu'},'Su iPhone le notifiche funzionano solo dopo aver installato l\'app sulla schermata Home (tasto «Installa» in alto).'):typeof Notification!=='undefined'&&Notification.permission==='default'?E('button',{class:'btn gh sm',onclick:()=>Notification.requestPermission().then(render)},'Attiva notifiche del dispositivo'):null,
    E('button',{class:'btn gh sm',onclick:()=>checkMissing()||toast('Nessun giorno mancante ✅')},'Controlla giorni mancanti'),E('button',{class:'btn gh sm',onclick:()=>remind(true)},'Prova popup'))),
  isA()?E('div',{class:'card'},E('h3',{},'🏢 '+(c.name||'Ditta non impostata')),E('div',{class:'mu'},'⏱️ Tolleranza e arrotondamento: '+rndTxt()),
   E('div',{class:'row',style:'margin-top:8px'},role==='super'?E('button',{class:'btn gh sm',onclick:()=>setModal()},'🏢 Dati ditta e logo'):null,E('button',{class:'btn gh sm',onclick:()=>rndModal()},'⏱️ Tolleranza e arrotondamento'),E('button',{class:'btn gh sm',onclick:()=>ptModal()},'📋 Tipi di permesso'),E('button',{class:'btn gh sm',onclick:()=>usoModal()},'📊 Risorse'),role==='super'?E('button',{class:'btn gh sm',onclick:()=>fotoSetup()},'📷 Foto su Drive'):null,/^https:\/\//.test(S.settings.company?.backupUrl||'')?E('a',{class:'btn gh sm',href:S.settings.company.backupUrl,target:'_blank',rel:'noopener'},'📁 Cartella backup'):null)):null,
  E('div',{class:'card'},E('h3',{},'Altro'),E('div',{class:'row'},E('button',{class:'btn gh sm',onclick:()=>emailModal()},'👤 Profilo e calendario'),E('button',{class:'btn gh sm',onclick:faqModal},'❓ FAQ')))))}
