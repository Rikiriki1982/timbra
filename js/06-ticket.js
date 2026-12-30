/* Presenze & Ticket Pro · Ticket: agenda, giornata, settimana, elenco, archivio; disegno delle viste.
   I file della cartella js/ si caricano in ordine (vedi index.html) e condividono le stesse variabili. */
/* ticket: viste Oggi / Settimana / Mese / Tutti, colori per scadenza e urgenza */
const PR={urgente:['Urgente','#e00018'],alta:['Alta','#ff6a00'],normale:['Normale','#3b5bff'],bassa:['Bassa','#7b8794']},PRK=['urgente','alta','normale','bassa'];
const TC={late:'Scaduto',today:'Oggi',soon:'Entro 3 giorni',week:'Entro 7 giorni',far:'Più avanti',none:'Senza data',done:'Fatto'};
const addD=(dt,n)=>{const d=new Date(dt+'T12:00');d.setDate(d.getDate()+n);return ymd(d)},
 fmtD=dt=>new Date(dt+'T12:00').toLocaleDateString('it-IT',{weekday:'short',day:'2-digit',month:'2-digit'}),
 fmtI=ms=>new Date(ms).toLocaleDateString('it-IT',{day:'2-digit',month:'2-digit',year:'numeric'});
function tCls(t){if(t.status==='Fatto')return'done';if(!t.due)return'none';const T=today(),s0=tStart(t);if(t.due<T)return'late';if(s0<=T)return'today';if(s0<=addD(T,3))return'soon';if(s0<=addD(T,7))return'week';return'far'}
/* data del ticket: un giorno «lun 14/12», più giorni «lun 14/12 → mer 16/12 · 3 giorni» */
const fmtR=(t,tm)=>!t.due?'':(tMulti(t)?fmtD(t.dal)+' → '+fmtD(t.due)+' · '+tDays(t).length+' giorni':fmtD(t.due))+(tm&&t.time?(tMulti(t)?' · dalle ':tm===1?' ':' alle ')+t.time:''),
 durT=t=>tMulti(t)?((+t.dur||60)>=480?' · 8 ore al giorno':''):'';
const tSort=(a,b)=>((tStart(a)||'9')+(a.time||'99:99')).localeCompare((tStart(b)||'9')+(b.time||'99:99'))||PRK.indexOf(a.prio||'normale')-PRK.indexOf(b.prio||'normale')||(a.created||0)-(b.created||0);
let tVis=[];
/* giorni in cui si è lavorato su un ticket (dai lavori registrati, anche per i ticket uniti):
   il ticket non chiuso resta visibile in quei giorni anche se poi viene spostato o esteso */
let wkC={},wkS=null;
const wkDays=()=>{if(wkS!==S.work){wkS=S.work;wkC={};Object.values(S.work||{}).forEach(w=>{const d=wDate(w);wTix(w).forEach(i=>{const m=S.tix[i]?.mergedInto;[i,m].filter(Boolean).forEach(k=>(wkC[k]=wkC[k]||new Set()).add(d))})})}return wkC},
 tWk=(t,d)=>!!wkDays()[t.id]?.has(d),tSee=(t,d)=>tOn(t,d)||tWk(t,d),
 tWkOnly=(t,d)=>!!d&&!tOn(t,d)&&tWk(t,d);
function tRow(t,o){o=o||{};tVis.push(t.id);const sl=S.tsel,on=!!sl&&sl.has(t.id);const k=tCls(t),p=PR[t.prio]||PR.normale,a=(t.assignees||[]).map(nm),
  meta=[tWkOnly(t,o.dt)?'🛠 lavorato questo giorno':'',t.due&&!o.noDate?fmtR(t,1)+durT(t):t.due?(tMulti(t)?'📆 '+fmtR(t)+durT(t):''):'Senza data',a.length?'👤 '+a.join(', '):'',(t.chk||[]).length?'☑ '+chkN(t):'',t.audio?'🎤 vocale':'',(t.foto||[]).length?'📷 '+t.foto.length:'',t.status==='Attesa'?'⏸ in attesa':'',t.clk?.[uid]?.on&&t.status!=='Fatto'?'⏱️ lavoro in corso':'',t.status==='Fatto'&&t.doneAt?'completato il '+fmtI(t.doneAt):''].filter(Boolean).join(' · '),ins=(t.created?'Inserito il '+fmtI(t.created):'')+(t.uid!==uid?(t.created?' · ':'')+'da '+nm(t.uid):'');
 return E('div',{class:'tr '+k+(on?' sel':''),style:'--pc:'+p[1],onclick:()=>{if(sl){on?sl.delete(t.id):sl.add(t.id);render()}else tixPv(t)}},
  sl?E('input',{type:'checkbox',class:'ck',checked:on}):null,
  o.tm?E('div',{class:'ttm'},t.time||'—'):null,
  E('div',{class:'tt'},...tHead(t,t.status==='Fatto'),meta?E('div',{class:'mu'},meta):null,),
  t.prio&&t.prio!=='normale'?E('span',{class:'tag',style:'background:'+p[1]},p[0]):null,
  !sl&&t.status!=='Fatto'?E('button',{class:'btn gh sm',title:'Segna come fatto',onclick:e=>{e.stopPropagation();doneModal(t)}},'✓'):null,
  !sl&&t.status==='Fatto'&&tEd(t)?E('button',{class:'btn gh sm',title:'Ripristina',onclick:e=>{e.stopPropagation();run(setSt(t,'Fare'));toast('Ticket ripristinato')}},'↩'):null)}
/* ticket: prima in grande la ditta (o il reseller 🤝), sotto più piccolo «↳ cliente finale» e poi la cosa da fare */
const tPay=t=>t.interno?'🏠 Lavoro interno':t.rsl?.nome?'🤝 '+t.rsl.nome:t.cliente?.nome||'',
 tHead=(t,x)=>{const p=tPay(t),st=x?'text-decoration:line-through':'';return p?[E('b',{class:'big1'},p),t.rsl?.nome&&t.cliente?.nome?E('span',{class:'fin1'},'↳ '+t.cliente.nome):null,E('span',{class:'todo',style:st},t.title)]:[E('b',{class:'big1',style:st},t.title)]};
/* tocco su un ticket: scheda dal basso con «📅 Posticipa al…» e «Apri» (il dito non copre le scritte) */
function tixPv(t){const p=PR[t.prio]||PR.normale,k=tCls(t),a=(t.assignees||[]).map(nm);
 pvSheet(tPay(t)||t.title,tPay(t)?E('div',{},t.rsl?.nome&&t.cliente?.nome?E('div',{},'↳ '+t.cliente.nome):null,E('b',{style:'color:var(--tx)'},t.title)):null,[
  ['Stato',({Fare:'Da fare',Attesa:'In attesa',Fatto:'Fatto'}[t.status]||t.status)+' · '+TC[k]],[tMulti(t)?'Giorni':'Scadenza',t.due?fmtR(t,2)+durT(t):'nessuna'],['Urgenza',p[0]],
  ['Assegnato a',a.join(', ')],['Indirizzo',t.addr||''],['Lavori da fare',(t.chk||[]).length?(t.chk.map(x=>(x.done?'✅ ':'☐ ')+x.t).join('\n')):''],['Descrizione',t.desc?(t.desc.length>220?t.desc.slice(0,220)+'…':t.desc):'']],['Apri',()=>tixDetail(t)],
  t.addr||canPost(t)?E('div',{},t.addr?E('a',{class:'btn ppost',href:mapsUrl(t.addr),target:'_blank',rel:'noopener',onclick:close},'🧭 Naviga'):null,
   canPost(t)?E('button',{class:'btn ok ppost',onclick:()=>postModal(t)},'📅 Posticipa al…'):null):null)}
/* unisci ticket: solo dello stesso cliente. Resta il più vecchio, con tutti i titoli e le descrizioni; gli altri si chiudono come «uniti» */
const tKey=t=>t.interno?'#int':cliKey(t.rsl?.nome)+'|'+cliKey(t.cliente?.nome);
function mergeModal(ts){ts=ts.filter(t=>t.status!=='Fatto').sort((a,b)=>(a.created||0)-(b.created||0));
 if(ts.length<2)return toast('Scegli almeno 2 ticket aperti');if(new Set(ts.map(tKey)).size>1||tKey(ts[0])==='|')return toast('Si uniscono solo ticket dello stesso cliente');
 if(!ts.every(tEd))return toast('Puoi unire solo ticket che hai creato tu');
 const k=ts[0],tit=[...new Set(ts.map(t=>t.title))].join(' + '),cs=chkOf(ts),
  dd=[...new Set(cs.filter(x=>x.due).map(x=>(x.dal||'')+x.due))],sd=cs.filter(x=>x.due).map(x=>x.dal||x.due).sort(),ed=cs.filter(x=>x.due).map(x=>x.due).sort(),
  piu=dd.length>1,dIn=E('input',{type:'date',value:sd[0]||'',style:'width:100%'}),wh=E('div',{class:'ch gg3'}),pick=E('div',{}),
  dIt=cs.map(x=>E('input',{type:'date',value:x.dal||x.due||'',style:'width:100%'}));
 let gg='tutti';
 const ggD=()=>{wh.replaceChildren(...[['tutti','📆 Mantieni tutti i giorni'],['uno','📅 Tutto in un giorno'],['scegli','✏️ Scegli i giorni']].map(([v,l])=>E('button',{type:'button',class:gg===v?'on':'',onclick:()=>{gg=v;ggD()}},l)));
  pick.replaceChildren(gg==='uno'?fld('Quale giorno',dIn):gg==='scegli'?E('div',{},...cs.map((x,i)=>fld('☐ '+x.t,dIt[i]))):E('p',{class:'mu',style:'margin:0'},'Ogni spunta resta nel suo giorno: il ticket compare in agenda solo in quei giorni.'))};
 if(piu)ggD();
 modal('🔗 Unisci '+ts.length+' ticket',E('div',{},E('p',{},'Resta un solo ticket per '+(tPay(k)||'il cliente')+':'),E('div',{class:'card'},E('b',{},tit),...cs.map(x=>E('div',{class:'mu',style:'margin:6px 0 0'},'☐ '+(piu&&x.due?'📅 '+chkDt(x)+' · ':'')+x.t+(x.d?': '+x.d:'')))),
  piu?E('div',{class:'q'},E('b',{},'I ticket sono in giorni diversi. Cosa faccio?'),wh,pick):null,
  E('p',{class:'mu'},'Ogni ticket diventa una spunta ☑ dentro quello che resta. Gli altri '+(ts.length-1)+' si chiudono come «uniti» e restano in Archivio. Assegnatari, foto e cronometri restano dove sono; quelli del ticket che resta si sommano.')),
  [cancel(),E('button',{class:'btn',onclick:async()=>{if(piu&&gg==='uno'&&!dIn.value)return toast('Scegli il giorno');if(piu&&gg==='scegli'&&dIt.some(i=>!i.value))return toast('Scegli il giorno di ogni spunta');close();const au=[...new Set(ts.flatMap(t=>t.assignUsers||[]))],gr=[...new Set(ts.flatMap(t=>t.groups||[]))];
   const ok=await run((async()=>{const c2=gg==='scegli'?cs.map((x,i)=>{const v=dIt[i].value;if(v===(x.dal||x.due))return x;const{dal,time,...y}=x;return{...y,due:v}}):cs,
     a=c2.filter(x=>x.due).map(x=>x.dal||x.due).sort(),b=c2.filter(x=>x.due).map(x=>x.due).sort(),
     dz=!piu?{}:gg==='uno'||a[0]===b[b.length-1]?{due:gg==='uno'?dIn.value:a[0],dal:'',time:(ts.find(t=>t.due===(gg==='uno'?dIn.value:a[0])&&!tMulti(t))||{}).time||'',chk:c2.map(({due,dal,time,...x})=>x)}
     :{dal:a[0],due:b[b.length-1],time:(c2.find(x=>(x.dal||x.due)===a[0])||{}).time||'',chk:c2};
    await db.doc('tix/'+k.id).update({title:tit,desc:'',chk:cs,...dz,...(au.length||gr.length?asg(au,gr):{}),merged:[...(k.merged||[]),...ts.slice(1).map(t=>t.id)]});
    for(const t of ts.slice(1))await db.doc('tix/'+t.id).update({status:'Fatto',doneAt:Date.now(),mergedInto:k.id})})());
   if(ok){S.tsel=null;render();toast('Ticket uniti in «'+tit+'» 🔗')}}},'🔗 Unisci')])}
/* spunte del ticket unito (campo chk): ogni ticket unito diventa una parte da spuntare {id,t,d,done,by,at,nt,inv,cli}.
   Quando si spunta una parte l'app chiede se mandare subito il rapporto PDF di quella parte o aspettare la fine del ticket */
const chkId=()=>Math.random().toString(36).slice(2,9),
 // giorno del ticket: le spunte che non hanno un giorno loro (unite «tutto in un giorno» o con la versione vecchia) prendono quello del ticket
 tDay=t=>({...(t.due?{due:t.due}:{}),...(tMulti(t)?{dal:t.dal}:{}),...(t.time?{time:t.time}:{})}),
 chkOf=ts=>ts.flatMap(t=>(t.chk||[]).length?t.chk.map(x=>x.due?x:{...x,...tDay(t)}):[{id:chkId(),t:t.title,d:t.desc||'',...tDay(t)}]),
 chkDt=x=>(x.dal&&x.dal<x.due?fmtD(x.dal)+' → '+fmtD(x.due):fmtD(x.due))+(x.time?' '+x.time:''),
 chkN=t=>{const l=t.chk||[];return l.length?l.filter(x=>x.done).length+'/'+l.length:''};
function chkBox(t,back){const l=t.chk||[];if(!l.length)return null;const can=t.status!=='Fatto'&&canRep(t);
 return E('div',{class:'card chkb',style:'margin:8px 0'},E('b',{},'☑ Lavori da fare · '+chkN(t)+' fatti'),
  ...l.map((x,i)=>E('button',{type:'button',class:'chk'+(x.done?' on':''),disabled:!can,onclick:()=>x.done?chkUndo(t,i,back):chkDone(t,i,back)},
   E('span',{class:'chkx'},x.done?'✅':'☐'),
   E('span',{class:'chkt'},x.due&&chkGg(t)?E('span',{class:'mu'},'📅 '+chkDt(x)):null,E('b',{style:x.done?'text-decoration:line-through':''},x.t),x.d?E('span',{class:'mu'},x.d):null,
    x.done?E('span',{class:'mu'},'Fatto'+(x.by?' da '+nm(x.by):'')+(x.at?' il '+fmtI(x.at):'')+(x.inv?.at?' · 📄 rapporto inviato il '+fmtI(x.inv.at):' · rapporto alla fine del ticket')):null))))}
const chkPut=(t,i,v)=>{const c=S.tix[t.id]||t,l=(c.chk||[]).map((x,j)=>j===i?{...x,...v}:x);return run(db.doc('tix/'+t.id).update({chk:l})).then(()=>({...c,chk:l}))};
function chkUndo(t,i,back){ask('Togliere la spunta da «'+t.chk[i].t+'»?',async()=>{const n=await chkPut(t,i,{done:false,by:null,at:null});(back||tixDetail)(n)},'Togli la spunta')}
function chkDone(t,i,back){const x=t.chk[i],nt=E('textarea',{rows:2,placeholder:'Note su questa parte (facoltative, vanno nel rapporto)'},x.nt||''),
  last=(t.chk||[]).every((y,j)=>j===i||y.done),
  go=async ora=>{close();const at=Date.now(),n=await chkPut(t,i,{done:true,by:uid,at,nt:nt.value.trim()});
   if(ora)return setTimeout(()=>tixSend(chkPart(n,i),{mark:(via,cli)=>{if(via)chkPut(n,i,{inv:{at:Date.now(),a:cli.email,via,by:uid},cli})}}),50);
   (back||tixDetail)(n);toast(last?'Tutte le parti sono fatte: premi «✓ Completa» per chiudere il ticket':'Rapporto alla fine del ticket ✓')};
 modal('✅ '+x.t,E('div',{},E('p',{},'Fatto! Vuoi mandare subito al cliente il rapporto di questa parte, oppure tutto insieme alla fine del ticket?'),fld('Note',nt)),
  [E('button',{class:'btn gh',onclick:()=>(back||tixDetail)(t)},'Annulla'),E('button',{class:'btn gh',onclick:()=>go(false)},'⏳ Alla fine del ticket'),E('button',{class:'btn ok',onclick:()=>go(true)},'📄 Invia report ora')])}
// rapporto di una sola parte: stesso PDF del ticket, con titolo e richiesta di quella parte
const chkPart=(t,i)=>{const x=t.chk[i];return{...t,title:x.t,desc:x.d,doneAt:x.at,part:t.title,chk:null,rep:{note:x.nt||'',cli:x.cli||t.rep?.cli,inv:x.inv}}};
/* link universale di Google Maps: sul telefono apre l'app Maps già in navigazione verso l'indirizzo, sul computer apre il sito */
const mapsUrl=a=>'https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(String(a||'').trim());
function tixDetail(t){const k=tCls(t),p=PR[t.prio]||PR.normale,a=(t.assignees||[]).map(nm),can=isA()||t.uid===uid,
  ln=(l,v)=>v?E('div',{},E('span',{class:'mu'},l+': '),v):null;
 modal(E('span',{class:'tttl'},t.title),E('div',{},E('div',{class:'row',style:'margin-bottom:6px'},t.prio&&t.prio!=='normale'?E('span',{class:'tag',style:'background:'+p[1]},'Urgenza: '+p[0]):null,E('span',{class:'tag tc '+k},TC[k]),E('span',{class:'tag'},{Fare:'Da fare',Attesa:'In attesa',Fatto:'Fatto'}[t.status]||t.status)),
   t.desc?E('p',{class:'tdesc'},t.desc):null,chkBox(t),t.audio&&voice?audioEl(t.audio):null,t.photo?E('img',{class:'ph',src:t.photo,onclick:()=>showPh(t.photo)}):null,fotoBox(t),
   t.interno?E('div',{style:'margin:4px 0'},intLbl()):null,
   t.cliente?.nome?E('div',{class:'row',style:'margin:4px 0;align-items:center'},E('span',{},E('span',{class:'mu'},'🏢 Cliente: '),t.cliente.nome),E('button',{class:'btn gh sm',onclick:()=>cliHist(t.cliente.nome)},'📂 Storico del cliente')):null,
   t.addr?E('div',{class:'row',style:'margin:4px 0;align-items:center'},E('span',{},E('span',{class:'mu'},'📍 Indirizzo: '),t.addr),E('a',{class:'btn sm',href:mapsUrl(t.addr),target:'_blank',rel:'noopener',style:'text-decoration:none'},'🧭 Naviga')):null,
   ln(tMulti(t)?'Giorni':'Scadenza',t.due?fmtR(t,2)+durT(t):'nessuna'),ln('Inserito il',t.created?fmtI(t.created)+' da '+nm(t.uid):'da '+nm(t.uid)),
   ln('Assegnato a',a.length?a.join(', ')+((t.gnames||[]).length?' · gruppi: '+t.gnames.join(', '):''):''),clkCard(t),repView(t),t.status!=='Fatto'&&canRep(t)?E('div',{class:'row',style:'margin-top:6px'},E('button',{class:'btn gh sm',onclick:()=>lavModal(t,{back:1})},'✍️ Lavorazioni'),E('button',{class:'btn gh sm',onclick:()=>matModal(t,{back:1})},'📦 Materiale e seriali')):null,t.status==='Fatto'&&canRep(t)?E('div',{class:'row',style:'margin-top:6px'},E('button',{class:'btn gh sm',onclick:()=>doneModal(t)},t.rep?'✏️ Modifica materiale e ore':'🧰 Aggiungi materiale e ore'),E('button',{class:'btn gh sm',onclick:()=>tixSend(t)},'📄 Rapporto PDF al cliente')):null,
   t.status!=='Fatto'?E('button',{class:'btn ok tdone',onclick:()=>doneModal(t)},'→ Fatto'):null,E('div',{class:'row',style:'margin-top:10px'},...['Fare','Attesa'].filter(s=>s!==t.status).map(s=>E('button',{class:'btn gh sm',onclick:()=>{if(s==='Fatto')return doneModal(t);run(setSt(t,s));close()}},'→ '+{Fare:'Da fare',Attesa:'In attesa',Fatto:'Fatto'}[s])),
    S.staff[uid]?.calSync&&t.due?E('button',{class:'btn gh sm',onclick:()=>calModal(t)},'📅 Calendario'):null,
    canPost(t)?E('button',{class:'btn gh sm',onclick:()=>postModal(t)},'📅 Posticipa'):null,
    can?E('button',{class:'btn gh sm',onclick:()=>tixModal(t)},'✏️ Modifica'):null,
    hist?.tix?E('button',{class:'btn gh sm',onclick:()=>tixHist(t)},'🕓 Storico modifiche'):null),
    can?E('div',{class:'tdel'},E('button',{class:'btn gh sm del',onclick:()=>ask('Eliminare il ticket?',()=>{run(db.doc('tix/'+t.id).delete());if(t.audio&&voice)voice.del(t.audio.path).catch(()=>{});fotoDelAll(t)})},'🗑 Elimina')):null),[E('button',{class:'btn',onclick:close},'Chiudi')])}

/* storico modifiche del ticket (tabella tix_log, scritta dal database) */
const TXF={cliente:'Cliente',interno:'Lavoro interno',title:'Titolo',desc:'Descrizione',addr:'Indirizzo',status:'Stato',prio:'Urgenza',due:'Scadenza',dal:'Primo giorno',time:'Ora',dur:'Durata',rem:'Promemoria',assignees:'Assegnato a',gnames:'Gruppi',photo:'Foto',foto:'Foto su Drive',audio:'Vocale',uid:'Inserito da',preventivo:'Preventivo',clk:'Cronometro',chk:'Spunte',rsl:'Reseller',gps:'Posizione'},
 TXS={Fare:'Da fare',Attesa:'In attesa',Fatto:'Fatto'};
function txv(k,v){if(v==null||v===''||(Array.isArray(v)&&!v.length))return'—';
 if(k==='status')return TXS[v]||v;if(k==='prio')return(PR[v]||[v])[0];if(k==='due'||k==='dal')return fmtD(v);
 if(k==='dur')return v>=60?(Math.floor(v/60)+' h'+(v%60?' '+v%60+' min':'')):v+' min';if(k==='rem')return+v?(v>=1440?'1 giorno':v>=60?(v/60)+' ore':v+' min')+' prima':'nessuno';
 if(k==='assignees')return[].concat(v).map(nm).join(', ');if(k==='uid')return nm(v);if(k==='gnames')return[].concat(v).join(', ');
 if(k==='photo')return v==='[nuova foto]'?'nuova foto':'foto';if(k==='foto')return Array.isArray(v)?v.length+' foto':'—';if(k==='audio')return'vocale';if(k==='desc'){v=String(v);return v.length>80?v.slice(0,80)+'…':v}
 if(k==='clk')return clkTxt(v);if(k==='chk')return Array.isArray(v)?v.filter(x=>x.done).length+'/'+v.length+' fatte':'—';if(k==='gps')return gpsTxt(v);if(typeof v==='object')return Array.isArray(v)?v.join(', '):(v.numero?'n. '+v.numero:v.nome!==undefined?v.nome:JSON.stringify(v));return String(v)}
function txLines(r){const c=r.changes||{};
 if(r.action==='update')return Object.keys(c).filter(k=>TXF[k]&&Array.isArray(c[k])).map(k=>E('div',{class:'mu'},TXF[k]+': '+txv(k,c[k][0])+'  ⇒  '+txv(k,c[k][1])));
 return['status','prio','due','assignees','gnames','photo','audio'].filter(k=>c[k]!=null&&c[k]!==''&&!(Array.isArray(c[k])&&!c[k].length)&&!(k==='status'&&r.action==='insert'&&c[k]==='Fare')).map(k=>E('div',{class:'mu'},TXF[k]+': '+txv(k,c[k])))}
async function tixHist(t){if(!hist?.tix)return;let l;try{l=await hist.tix(t.id)}catch(e){return err(/tix_log/.test(e.message||'')?new Error('Lo storico dei ticket non è ancora attivo: va eseguito su Supabase il file SQL dello storico ticket.'):e)}
 const AC={insert:'Creato',update:'Modificato',delete:'Eliminato'};
 modal('Storico · '+t.title,E('div',{},l.length?null:E('p',{class:'mu'},'Nessuna modifica registrata (lo storico dei ticket parte dal 23 novembre 2026).'),
  ...l.map(r=>E('div',{style:'margin-bottom:10px'},E('b',{},dts(r.at)+' · '+AC[r.action]+' da '+(r.by_user?nm(r.by_user):'sistema')),...txLines(r)))),[E('button',{class:'btn',onclick:close},'Chiudi')])}

const tEd=t=>isA()||t.uid===uid;
function tixBar(){const ts=Object.values(S.tix).filter(t=>S.tsel.has(t.id)),n=ts.length,ok=n>0;
 return E('div',{class:'selbar'},E('b',{style:'flex:1;min-width:90px'},n+(n===1?' selezionato':' selezionati')),
  E('button',{class:'btn gh sm',onclick:()=>{const all=tVis.length&&tVis.every(i=>S.tsel.has(i));tVis.forEach(i=>all?S.tsel.delete(i):S.tsel.add(i));render()}},'Tutti/nessuno'),
  E('button',{class:'btn sm',disabled:!ok,onclick:()=>bulkModal(ts)},'✏️ Modifica'),
  E('button',{class:'btn sm',disabled:n<2,onclick:()=>mergeModal(ts)},'🔗 Unisci'),
  E('button',{class:'btn ok sm',disabled:!ok,onclick:()=>{run(Promise.all(ts.map(t=>setSt(t,'Fatto'))));S.tsel=null;render();toast('Completati: spostati in Archivio 🗄')}},'✓ Fatti'),
  E('button',{class:'btn er sm',disabled:!ok,onclick:()=>{const d=ts.filter(tEd);if(!d.length)return toast('Non puoi eliminare questi ticket');ask('Eliminare '+d.length+(d.length===1?' ticket?':' ticket?')+(d.length<n?' ('+(n-d.length)+' non tuoi restano)':''),()=>{run(Promise.all(d.map(t=>db.doc('tix/'+t.id).delete())));d.forEach(t=>{if(t.audio&&voice)voice.del(t.audio.path).catch(()=>{});fotoDelAll(t)});S.tsel=null;render()})}},'🗑'))}
function bulkModal(ts){const bw={el:E('div',{class:'cw',style:'display:none'})},ed=ts.filter(tEd),ab=ed.length?asgBox(null):null,
  st=E('select',{},opts([['','— non cambiare —'],['Fare','Da fare'],['Attesa','In attesa'],['Fatto','Fatto']],'')),
  pr=E('select',{},opts([['','— non cambiare —'],...PRK.map(k=>[k,PR[k][0]])],'')),
  due=E('input',{type:'date'}),nd=E('input',{type:'checkbox'}),
  rm=E('select',{},opts([['','— non cambiare —'],[0,'Nessun promemoria'],[15,'15 minuti prima'],[60,'1 ora prima'],[1440,'1 giorno prima']],''));
 modal('Modifica '+ts.length+(ts.length===1?' ticket':' ticket'),E('div',{},ed.length<ts.length?E('p',{class:'mu'},'Dei '+ts.length+' ticket, '+(ts.length-ed.length)+' sono stati assegnati da altri: per quelli puoi cambiare solo lo stato.'):null,
  fld('Stato',st),ed.length?E('div',{},fld('Urgenza',pr),fld('Nuova scadenza',due),bw.el,E('label',{class:'tgl'},nd,'Togli la scadenza'),fld('Promemoria calendario',rm),ab.el,E('p',{class:'mu'},'Gli assegnatari scelti si aggiungono a quelli già presenti.')):null),
  [cancel(),E('button',{class:'btn',onclick:ev=>{const ps=[];let ch=0;
   if(due.value&&!nd.checked){const ids=new Set(ed.map(t=>t.id)),mv=ed.map(t=>tMulti(t)?{...t,dal:due.value,due:wdEnd(people(t),due.value,tDays(t).length)}:{...t,due:due.value}),bad=[];mv.forEach((m,i)=>{tConf(m,ids).filter(o=>o.k==='overlap').forEach(o=>bad.push(m.title+' ↔ '+(o.t.time||'')+' '+o.t.title));mv.slice(i+1).forEach(m2=>{if(people(m).some(p=>people(m2).includes(p))&&isOv(m,m2))bad.push(m.title+' ↔ '+m2.title)})});if(bad.length&&!confirm('C\'è già un appuntamento a quell\'ora:\n'+bad.slice(0,5).join('\n')+(bad.length>5?'\n… e altri '+(bad.length-5):'')+'\n\nVuoi spostarli lo stesso?')){bw.el.className='cw bad';bw.el.replaceChildren(E('b',{},'⛔ Si accavallano con altri impegni:'),...bad.slice(0,5).map(x=>E('div',{},x)),E('div',{style:'margin-top:4px'},'Scegli un\'altra data, oppure premi di nuovo Applica e rispondi OK.'));bw.el.style.display='';return}}

   for(const t of ts){const e=tEd(t),pt={};if(st.value){pt.status=st.value;pt.doneAt=st.value==='Fatto'?Date.now():0}
    if(e){if(pr.value)pt.prio=pr.value;if(nd.checked){pt.due='';pt.time='';if(t.dal)pt.dal=''}else if(due.value){if(tMulti(t)){pt.dal=due.value;pt.due=wdEnd(people(t),due.value,tDays(t).length)}else pt.due=due.value}if(rm.value!=='')pt.rem=+rm.value;
     const g=ab.get();if(g.assignUsers.length||g.groups.length)Object.assign(pt,asg([...new Set([...(t.assignUsers||[]),...g.assignUsers])],[...new Set([...(t.groups||[]),...g.groups])]))}
    if(Object.keys(pt).length){ch++;ps.push(db.doc('tix/'+t.id).update(pt))}}
   if(!ch)return toast('Nessuna modifica scelta');run(Promise.all(ps));close();S.tsel=null;render();toast(ch+' ticket aggiornati ✅')}},'Applica')])}
function tixLegend(){const c=k=>E('span',{class:'lgi'},E('i',{class:'tr '+k}),TC[k]);
 return E('details',{class:'card lg',open:S.tlg===true,ontoggle:e=>{S.tlg=e.target.open}},E('summary',{},'🎨 Legenda colori'),E('div',{class:'mu',style:'margin:6px 0 4px'},'Colore = scadenza (nell\'elenco è il bordo della scheda)'),E('div',{class:'row'},['late','today','soon','week','far','none','done'].map(c)),
  E('div',{class:'mu',style:'margin:8px 0 4px'},'Barra a sinistra e etichetta = urgenza (si sceglie quando crei il ticket)'),E('div',{class:'row'},PRK.map(k=>E('span',{class:'lgi'},E('i',{class:'bar',style:'background:'+PR[k][1]}),PR[k][0]))))}
/* agenda: conflitti, anteprima giorno, archivio */
const people=t=>(t.assignees&&t.assignees.length)?t.assignees:[t.uid],tdur=t=>+t.dur||60,
 isOv=(a,b)=>a.time&&b.time&&mn(a.time)<mn(b.time)+tdur(b)&&mn(b.time)<mn(a.time)+tdur(a),
 longD=dt=>{const s=new Date(dt+'T12:00').toLocaleDateString('it-IT',{weekday:'long',day:'numeric',month:'long'});return s[0].toUpperCase()+s.slice(1)},
 setSt=(t,s)=>db.doc('tix/'+t.id).update({status:s,doneAt:s==='Fatto'?Date.now():0});
/* altri impegni nello stesso giorno per le stesse persone (skip = id o Set di id da ignorare) */
function tConf(c,skip){if(!c.due)return[];const pc=people(c),sk=skip instanceof Set?skip:new Set([skip]),cd=tDays(c);
 return Object.values(S.tix).filter(t=>!sk.has(t.id)&&t.status!=='Fatto'&&cd.some(d=>tOn(t,d))&&people(t).some(p=>pc.includes(p)))
  .map(t=>({t,k:isOv(c,t)?'overlap':'day',who:people(t).filter(p=>pc.includes(p)).map(nm)}))
  .sort((a,b)=>(a.k==='overlap'?0:1)-(b.k==='overlap'?0:1)||(a.t.time||'99').localeCompare(b.t.time||'99'))}
/* due impegni alla stessa ora: si chiede conferma (un tecnico può farli insieme) */
function ovOk(c){const ov=c.filter(o=>o.k==='overlap');if(!ov.length)return true;
 return confirm('C\'è già un appuntamento a quest\'ora:\n'+ov.slice(0,5).map(o=>(o.t.time||'')+' · '+o.t.title+(o.who.length?' ('+o.who.join(', ')+')':'')).join('\n')+(ov.length>5?'\n… e altri '+(ov.length-5):'')+'\n\nVuoi inserirlo lo stesso?')}
function confUi(c){if(!c.length)return[];const ov=c.some(o=>o.k==='overlap');
 return[E('b',{},ov?'⛔ Si accavalla con un altro impegno':'⚠️ Lo stesso giorno hai già altri impegni'),...c.slice(0,5).map(o=>E('div',{},(o.k==='overlap'?'⛔ ':'')+(o.t.time||'tutto il giorno')+' · '+o.t.title+(o.who.length?' ('+o.who.join(', ')+')':''))),c.length>5?E('div',{},'… e altri '+(c.length-5)):null,
  ov?E('div',{style:'margin-top:4px'},'Si può fare lo stesso: quando salvi ti chiedo conferma.'):E('div',{style:'margin-top:4px'},'Gli orari sono diversi: controlla che non si accavallino.')].filter(Boolean)}
function dayOver(items){const o=[];for(let i=0;i<items.length;i++)for(let j=i+1;j<items.length;j++){const a=items[i],b=items[j];if(!isOv(a,b))continue;const sh=people(a).filter(p=>people(b).includes(p));if(sh.length)o.push([a,b,sh.map(nm)])}return o}
/* anteprima del giorno (mouse sopra o dito tenuto premuto e fatto scorrere) */
let pvBy={};
const hidePv=()=>{const p=document.getElementById('tpv');if(p)p.remove()};
function showPv(c){hidePv();const dt=c.dataset.d,it=(pvBy[dt]||[]).slice().sort(tSort),ov=dayOver(it).length;
 const el=E('div',{id:'tpv',class:'pv'},E('b',{},longD(dt)),E('div',{class:'mu'},it.length?it.length+(it.length===1?' impegno':' impegni')+(ov?' · ⛔ accavallamenti':''):'Giornata libera'),
  ...it.slice(0,6).map(t=>E('div',{class:'pvr',style:'--pc:'+PR[t.prio||'normale'][1]},E('span',{class:'pt'},t.time||'giorno'),E('span',{class:'pn'},t.title))),it.length>6?E('div',{class:'mu'},'+ altri '+(it.length-6)):null);
 document.body.append(el);const r=c.getBoundingClientRect(),w=el.offsetWidth,h=el.offsetHeight;
 el.style.left=Math.max(8,Math.min(innerWidth-w-8,r.left+r.width/2-w/2))+'px';el.style.top=(r.top-h-8>8?r.top-h-8:r.bottom+8)+'px'}
function wireCal(el,mm){let sx=0,sy=0,tm=null,sc=false,last=null;
 const at=(x,y)=>{const e=document.elementFromPoint(x,y);return e&&e.closest?e.closest('.mc[data-d]'):null},show=c=>{if(c===last)return;last=c;c?showPv(c):hidePv()};
 el.addEventListener('touchstart',e=>{const t=e.touches[0];sx=t.clientX;sy=t.clientY;sc=false;clearTimeout(tm);tm=setTimeout(()=>{sc=true;if(navigator.vibrate)navigator.vibrate(12);show(at(sx,sy))},350)},{passive:true});
 el.addEventListener('touchmove',e=>{const t=e.touches[0];if(!sc){if(Math.hypot(t.clientX-sx,t.clientY-sy)>10)clearTimeout(tm);return}e.preventDefault();show(at(t.clientX,t.clientY))},{passive:false});
 const end=e=>{clearTimeout(tm);if(sc){sc=false;const c=last;last=null;hidePv();if(e.cancelable)e.preventDefault();if(c){S.sd=c.dataset.d;render()}return}
  const t=e.changedTouches&&e.changedTouches[0];if(!t||e.type==='touchcancel')return;const dx=t.clientX-sx,dy=t.clientY-sy;if(Math.abs(dx)>70&&Math.abs(dy)<45){S.tm=mm+(dx<0?1:-1);S.anim=dx<0?'l':'r';render()}};
 el.addEventListener('touchend',end);el.addEventListener('touchcancel',end);el.addEventListener('contextmenu',e=>e.preventDefault());
 if(matchMedia('(hover:hover)').matches){el.addEventListener('mouseover',e=>{const c=e.target.closest?e.target.closest('.mc[data-d]'):null;show(c)});el.addEventListener('mouseleave',()=>show(null))}}
const TVS=[['mese','📆 Agenda'],['oggi','☀️ Giornata'],['sett','🗓 Settimana'],['tutti','📋 Elenco']];
function tvDef(){try{const v=localStorage.getItem('tix_def');return TVS.some(x=>x[0]===v)?v:'mese'}catch(e){return'mese'}}
function tvSet(v){try{localStorage.setItem('tix_def',v)}catch(e){}toast('Vista predefinita: '+TVS.find(x=>x[0]===v)[1].slice(3));render()}
function vTix(){tVis=[];hidePv();const T=today(),sc=S.tv||(S.tv=tvDef()),vis=Object.values(S.tix).filter(t=>isA()||mineT(t,uid)),mine=vis.filter(t=>mineT(t,uid)),mo=isA()&&S.tmine,src=mo?mine:vis,
 op=src.filter(t=>t.status!=='Fatto').sort(tSort),arch=src.filter(t=>t.status==='Fatto').sort((a,b)=>(b.doneAt||0)-(a.doneAt||0)||(b.due||'').localeCompare(a.due||'')),
 sec=(title,items,o,empty)=>E('div',{style:'margin-top:12px'},E('b',{},title+' ('+items.length+')'),items.length?items.map(t=>tRow(t,o)):E('div',{class:'mu',style:'margin-top:4px'},empty||'Nessun ticket.'));
 const tabs=E('div',{class:'seg tvs'},[['mese','📆 Agenda'],['oggi','☀️ Giornata'],['sett','🗓 Settimana'],['tutti','📋 Elenco'],['arch','🗄 Archivio ('+arch.length+')']].map(([k,l])=>E('button',{class:'btn sm '+(sc===k?'':'gh'),onclick:()=>{S.tv=k;render()}},l)));
 const nav=(lbl,prev,next,reset)=>E('div',{class:'row sp',style:'margin:8px 0'},E('button',{class:'btn gh sm',onclick:prev},'◀'),E('b',{},lbl),E('div',{class:'row'},reset?E('button',{class:'btn gh sm',onclick:reset},'Oggi'):null,E('button',{class:'btn gh sm',onclick:next},'▶')));
 let body;
 if(sc==='oggi'){const m=mine.filter(t=>t.status!=='Fatto').sort(tSort),dd=S.days[uid+'_'+T],lv=reqsOn(uid,T)[0],od=m.filter(t=>t.due&&t.due<T&&!tWk(t,T)),td=m.filter(t=>tSee(t,T));
  body=E('div',{},E('div',{class:'card',style:'margin-top:8px'},E('div',{class:'row sp'},E('b',{},new Date().toLocaleDateString('it-IT',{weekday:'long',day:'numeric',month:'long'})),E('span',{class:'mu'},td.length?td.length+' da fare':'giornata libera')),
    E('div',{class:'mu'},lv?'🏖 '+TL[lv.type]+(lv.status==='pending'?' (in attesa)':''):P('canPunch')?'Entrata '+(dd?.in||'--:--')+' · Uscita '+(dd?.out||'--:--'):'')),
   dayOver(td).length?E('div',{class:'cw bad',style:'margin-top:8px'},E('b',{},'⛔ Possibili accavallamenti oggi'),...dayOver(td).map(([a,b])=>E('div',{},(a.time||'')+' '+a.title+' ↔ '+(b.time||'')+' '+b.title))):null,
   od.length?sec('⚠️ Scaduti da completare',od,{}):null,sec('📅 Appuntamenti di oggi',td,{tm:1,noDate:1,dt:T},'Nessun appuntamento oggi 🎉'),
   sec('📥 Da pianificare (senza data)',m.filter(t=>!t.due),{},'Niente da pianificare.'),sec('⏭ Prossimi',m.filter(t=>t.due>T&&!tSee(t,T)).slice(0,5),{},'Niente in programma.'))}
 else if(sc==='sett'){const w=S.tw||0,mon=new Date();mon.setHours(12,0,0,0);mon.setDate(mon.getDate()-((mon.getDay()+6)%7)+7*w);const d0=ymd(mon),d1=addD(d0,6),fm=x=>new Date(x+'T12:00').toLocaleDateString('it-IT',{day:'numeric',month:'short'}),od=w===0?op.filter(t=>t.due&&t.due<d0):[];
  body=E('div',{},nav('Settimana '+fm(d0)+' – '+fm(d1),()=>{S.tw=w-1;render()},()=>{S.tw=w+1;render()},w?()=>{S.tw=0;render()}:null),od.length?sec('⚠️ Scaduti da prima',od,{}):null,
   ...Array.from({length:7},(_,i)=>{const dt=addD(d0,i),x=op.filter(t=>tSee(t,dt)),ov=dayOver(x.filter(t=>tOn(t,dt))).length;return E('div',{style:'margin-top:10px'},E('div',{class:'dh'+(dt===T?' on':'')},E('b',{},fmtD(dt)),E('span',{class:'mu'},(ov?'⛔ ':'')+(x.length?x.length+' ticket':'—'))),x.map(t=>tRow(t,{noDate:1,tm:1,dt})))}))}
 else if(sc==='mese'){const mm=S.tm||0,b=new Date();b.setHours(12,0,0,0);b.setDate(1);b.setMonth(b.getMonth()+mm);const y=b.getFullYear(),mo2=b.getMonth(),n=new Date(y,mo2+1,0).getDate(),first=(new Date(y,mo2,1).getDay()+6)%7,ym=y+'-'+pad(mo2+1),by={};
  op.forEach(t=>[...new Set([...tDays(t),...(wkDays()[t.id]||[])])].forEach(d=>{if(d.slice(0,7)===ym)(by[d]=by[d]||[]).push(t)}));pvBy=by;if(!S.sd||S.sd.slice(0,7)!==ym)S.sd=mm===0?T:(Object.keys(by).sort()[0]||ym+'-01');
  const dc=dt=>dt<T?'late':dt===T?'today':dt<=addD(T,3)?'soon':dt<=addD(T,7)?'week':'far',cells=[...Array(first).fill(null),...Array.from({length:n},(_,i)=>i+1)];
  const grid=E('div',{class:'mg'+(S.anim?' sl'+S.anim:'')},...['L','M','M','G','V','S','D'].map(x=>E('div',{class:'mh'},x)),...cells.map(c=>{if(!c)return E('div',{});const dt=ym+'-'+pad(c),x=(by[dt]||[]).slice().sort(tSort),cf=x.length&&dayOver(x.filter(t=>tOn(t,dt))).length;
   return E('div',{class:'mc'+(x.length?' tr '+dc(dt):'')+(dt===T?' now':'')+(dt===S.sd?' selday':''),'data-d':dt,onclick:()=>{S.sd=dt;render()}},E('div',{class:'dn'},E('span',{},c),cf?E('i',{class:'wr'},'⚠️'):null),
    x.length?E('div',{class:'chips'},...x.slice(0,3).map((t,i)=>E('div',{class:'chip'+(i>1?' c3':''),style:'--pc:'+PR[t.prio||'normale'][1]},E('span',{},t.time||'●'),E('span',{class:'ct'},' '+t.title))),x.length>2?E('div',{class:'more mm'},'+'+(x.length-2)):null,x.length>3?E('div',{class:'more dd'},'+'+(x.length-3)):null):null)}));S.anim=null;
  const cal=E('div',{class:'card cal agc'},grid);wireCal(cal,mm);
  const items=(by[S.sd]||[]).slice().sort(tSort),ov=dayOver(items.filter(t=>tOn(t,S.sd))),total=Object.values(by).reduce((a,x)=>a+x.length,0);
  body=E('div',{class:'tsplit'},E('div',{class:'tleft'},nav(MESI[mo2]+' '+y,()=>{S.tm=mm-1;S.anim='r';render()},()=>{S.tm=mm+1;S.anim='l';render()},mm?()=>{S.tm=0;S.sd=T;S.anim=mm>0?'r':'l';render()}:null),cal,
   E('div',{class:'mu hint',style:'text-align:center;margin:-2px 0 6px'},'Scorri per cambiare mese · tieni premuto un giorno per l\'anteprima')),
   E('div',{class:'tright'},E('div',{class:'card',style:'margin-top:8px'},E('div',{class:'row sp'},E('div',{},E('b',{},longD(S.sd)),E('div',{class:'mu'},items.length?items.length+(items.length===1?' impegno':' impegni'):'Giornata libera')),E('button',{class:'btn sm',onclick:()=>tixModal(null,{due:S.sd})},'+ Aggiungi')),
    ov.length?E('div',{class:'cw bad'},E('b',{},'⛔ Possibili accavallamenti'),...ov.map(([a,c2,who])=>E('div',{},(a.time||'')+' '+a.title+' ↔ '+(c2.time||'')+' '+c2.title+(who.length?' ('+who.join(', ')+')':'')))):null,
    items.length?items.map(t=>tRow(t,{noDate:1,tm:1,dt:S.sd})):E('p',{class:'mu'},'Nessun impegno: tocca «+ Aggiungi» per inserirne uno.')),
   total?E('details',{class:'card',open:matchMedia('(min-width:1000px)').matches},E('summary',{style:'cursor:pointer;font-weight:600'},'📜 Tutti gli impegni di '+MESI[mo2]+' ('+total+')'),...Object.keys(by).sort().map(dt=>E('div',{style:'margin-top:8px'},E('div',{class:'dh'+(dt===T?' on':'')},E('b',{},fmtD(dt)),E('span',{class:'mu'},by[dt].length)),by[dt].map(t=>tRow(t,{noDate:1,tm:1,dt}))))):null,
   (()=>{const nd=op.filter(t=>!t.due);return nd.length?sec('📥 Da pianificare (senza data)',nd,{}):null})()))}
 else if(sc==='arch')body=E('div',{},E('p',{class:'mu',style:'margin:8px 0'},'I ticket completati si nascondono dall\'agenda e restano qui. Tocca ↩ per riportarne uno tra quelli attivi.'),arch.length?arch.map(t=>tRow(t,{arch:1})):E('div',{class:'card mu'},'Archivio vuoto.'));
 else body=E('div',{},...[['Fare','🔵 Da fare'],['Attesa','🟡 In attesa']].map(([s,lb])=>sec(lb,op.filter(t=>t.status===s))));
 const bar=S.tsel?tixBar():null,gk=new Map();if(sc!=='arch')op.filter(tEd).forEach(t=>{const k=tKey(t);if(k!=='|'){if(!gk.has(k))gk.set(k,[]);gk.get(k).push(t)}});
 const sgl=[...gk.values()].filter(l=>l.length>1).slice(0,3),sug=sgl.length?[E('div',{class:'card sug'},E('div',{class:'sgh'},sgl.length>1?'Questi clienti hanno più ticket aperti. Vuoi farne uno solo?':'Vuoi farne uno solo?'),...sgl.map(l=>E('div',{class:'sgr'},E('span',{},E('b',{},tPay(l[0])),' ha '+l.length+' ticket aperti'),E('button',{class:'btn sm',onclick:()=>mergeModal(l)},'🔗 Unisci'))))]:[];
 return E('div',{style:S.tsel?'padding-bottom:70px':''},E('div',{class:'row sp'},E('h2',{},'Ticket & interventi'),E('div',{class:'row'},E('button',{class:'btn gh sm',onclick:()=>{S.tsel=S.tsel?null:new Set();render()}},S.tsel?'✕ Fine selezione':'☑ Seleziona'),voice?.capisci?E('button',{class:'btn gh sm',onclick:()=>dtModal()},'🎤 Detta'):null,E('button',{class:'btn sm',onclick:()=>tixModal()},'+ Nuovo'))),tabs,E('div',{class:'trow'},isA()&&sc!=='oggi'?E('label',{class:'tgl'},E('input',{type:'checkbox',checked:!!S.tmine,onchange:e=>{S.tmine=e.target.checked;render()}}),'Solo i miei'):E('span',{}),E('span',{class:'tlk'},TVS.some(x=>x[0]===sc)?(tvDef()===sc?E('span',{class:'mu'},'📌 Vista predefinita'):E('a',{href:'#',onclick:e=>{e.preventDefault();tvSet(sc)}},'📌 Rendi predefinita')):null,isA()?E('button',{class:'btn gh sm',onclick:()=>{S.tab='cli';S.cli=null;render()}},'👥 Clienti'):null)),...sug,sc==='mese'||sc==='arch'?null:tixLegend(),body,bar)}
function vRep(){const csvR=[],u=!isA()?uid:repIds().includes(S.sel||uid)?S.sel||uid:repIds()[0]||uid,y=S.m.getFullYear(),mo=S.m.getMonth(),r=calc(u,y,mo),n=new Date(y,mo+1,0).getDate(),rows=[];
 for(let i=1;i<=n;i++){const dt=ymd(new Date(y,mo,i)),d=S.days[u+'_'+dt],pd=pDay(u,dt);if(d||pd.h){const s=sE(u,dt),pc=pd.h?f1(pd.h)+' h · '+pd.t:'';
  rows.push(d?[fmtD(dt),rShow(d.in,rIn,d),rShow(d.out,rOut,d),d.pause||0,f1(net(d)),f1(Math.min(net(d),s)),f1(ot(net(d),s)),pc]:[fmtD(dt),'','','','','','',pc]);
  csvR.push(d?[dt,d.in?rIn(d.in,d):'',d.out?rOut(d.out,d):'',d.pause||0,f1(net(d)),f1(Math.min(net(d),s)),f1(ot(net(d),s)),pd.h?f1(pd.h):'',pd.t,d.in||'',d.out||'']:[dt,'','','','','','',f1(pd.h),pd.t,'',''])}}
 const tot=[['Lavoro',r.w],['Straordinario',r.o],['Permesso',r.p],['Ferie',r.f],['Malattia',r.s]];
 const team=isA()?repIds().map(k=>[k,calc(k,y,mo)]).filter(([k,c])=>S.staff[k]||c.w+c.o+c.p+c.f+c.s>0).map(([k,c])=>[nm(k),(S.staff[k]||S.ex[k]||{}).email||'',f1(c.w),f1(c.o),f1(c.p),f1(c.f),f1(c.s)]):[];
 const th=a=>E('tr',{},a.map(x=>E('th',{},x))),td=a=>E('tr',{},a.map(x=>E('td',{},x)));
 return E('div',{},pick(1),E('div',{class:'card'},mnav(),E('div',{class:'row'},tot.map(([l,v])=>stat(l,f1(v)+' h'))),
  E('div',{class:'row',style:'margin-top:10px'},E('button',{class:'btn sm',onclick:()=>csv([['Dipendente',nm(u)],['Mese',MESI[mo]+' '+y],[],['Data','Entrata','Uscita','Pausa min','Ore nette','Ore lavoro','Straordinario','Ore permesso','Tipo permesso','Entrata reale','Uscita reale'],...csvR,[],['Totali ore'],...tot.map(([l,v])=>[l,f1(v)]),...(Object.keys(r.pk).length?[[],['Permessi per tipo'],...Object.entries(r.pk).map(([k,v])=>[k?ptName(k):'Permesso',f1(v)])]:[])],`report-${y}-${pad(mo+1)}-${nm(u)}.csv`)},'📥 Esporta CSV'),E('button',{class:'btn sm',onclick:()=>repPdf(u,y,mo)},'📄 Esporta PDF'))),
  E('div',{class:'card'},E('h2',{},'Presenze del mese'),E('table',{},th(['Data','Entr.','Usc.','Pausa','Nette','Lavoro','Straord.','Permessi']),rows.map(td),rows.length?null:E('tr',{},E('td',{colspan:8},'Nessuna presenza.'))),rows.length?E('p',{class:'mu'},'Ore in centesimi: per esempio 8,33 h = 8 h 20 min.'):null,rnd().inStep||rnd().outStep||rnd().otStep||rnd().inTol||rnd().outTol?E('p',{class:'mu'},'Ore calcolate con le regole della ditta ('+rndTxt()+'). Tra parentesi l\'orario reale timbrato.'):null),
  Object.keys(r.pk).length?E('div',{class:'card'},E('h2',{},'Permessi per tipo'),E('table',{},th(['Tipo','Ore']),Object.entries(r.pk).map(([k,v])=>td([k?ptName(k):'Permesso',f1(v)+' h'])))):null,
  isA()?E('div',{class:'card'},E('div',{class:'row sp'},E('h2',{},'Riepilogo team (ore)'),E('div',{class:'row'},E('button',{class:'btn gh sm',onclick:()=>csv([['Dipendente','Email','Lavoro','Straordinario','Permesso','Ferie','Malattia'],...team],`team-${y}-${pad(mo+1)}.csv`)},'📥 CSV'),E('button',{class:'btn gh sm',onclick:()=>teamPdf(team,y,mo)},'📄 PDF'))),
   E('table',{},th(['Dipendente','Lavoro','Straord.','Perm.','Ferie','Mal.']),team.map(t=>td([t[0],...t.slice(2)])))):null,
  balCard(u,'Saldo ferie e permessi'+(isA()?' · '+nm(u):'')),
  isA()?(()=>{const L=repIds().filter(k=>S.staff[k]&&hasBal(k));return L.length?E('div',{class:'card'},E('div',{class:'row sp'},E('h2',{},'Saldo ferie e permessi del team (ore)'),E('button',{class:'btn gh sm',onclick:()=>csv([['Dipendente','Ferie maturate','Ferie usate','Ferie in attesa','Ferie residue','Permessi maturati','Permessi usati','Permessi in attesa','Permessi residui'],...L.map(k=>{const b=bal(k);return[nm(k),...['ferie','permesso'].flatMap(t=>[b[t].acc,b[t].used,b[t].pend,b[t].left].map(f1))]})],'saldo-ferie-permessi-'+today()+'.csv')},'📥 CSV')),
   E('table',{},th(['Dipendente','Ferie residue','Permessi residui']),L.map(k=>{const b=bal(k);return td([nm(k),f1(b.ferie.left)+' h'+gg(k,b.ferie.left),f1(b.permesso.left)+' h'])}))):null})():null)}
function vTeam(){const gn=k=>Object.values(S.groups).filter(g=>(g.members||[]).includes(k)).map(g=>g.name),gl=Object.values(S.groups).sort((a,b)=>(a.name||'').localeCompare(b.name||'')),ids=Object.keys(S.staff).sort((a,b)=>nm(a).localeCompare(nm(b)));
 const canEd=(k,s)=>(role==='super'&&k!==uid)||(role==='admin'&&s.role==='user');
 const tg=(k,f,l,s,me)=>E('label',{class:'tgl'},E('input',{type:'checkbox',checked:s[f]!==false,disabled:!me&&!canEd(k,s),onchange:e=>run(db.doc('staff/'+k).update({[f]:e.target.checked}))}),l);
 return E('div',{},
  E('div',{class:'row sp'},E('h2',{},'Team ('+ids.length+')'),E('div',{class:'row'},E('button',{class:'btn gh sm',onclick:faqModal},'❓ FAQ'),inv?E('button',{class:'btn sm',onclick:()=>inviteModal()},'✉️ Invita'):null)),
  ...ids.map(k=>{const s=S.staff[k],st=s.active===false?['Disattivato','rejected']:s.joined===false?['Invitato','pending']:['Attivo','approved'];
   return E('div',{class:'card'},E('div',{class:'row sp'},E('div',{},E('b',{},nm(k)),E('div',{class:'mu'},(s.email||'')+(gn(k).length?' · 👥 '+gn(k).join(', '):''))),E('div',{class:'row'},E('span',{class:'tag '+st[1]},st[0]),
     role==='super'&&k!==uid&&s.role!=='super'?E('select',{style:'width:auto',onchange:e=>run(db.doc('staff/'+k).update({role:e.target.value}))},opts([['user','Utente'],['admin','Admin']],s.role||'user')):E('span',{class:'tag'},s.role==='super'?'Proprietario':s.role==='admin'?'Admin':'Utente'))),
    E('div',{class:'mu',style:'margin-top:4px'},'🕘 '+(hrOf(k).wk?wkTxt(k):'Orario della ditta')+(hasBal(k)?(()=>{const b=bal(k);return' · Ferie residue '+f1(b.ferie.left)+' h · Permessi residui '+f1(b.permesso.left)+' h'})():'')),
    canEd(k,s)||(role==='super'&&k===uid)?E('div',{class:'row',style:'margin-top:6px'},E('button',{class:'btn gh sm',onclick:()=>hrModal(k)},'🕘 Orario e ferie')):null,
    s.role==='super'&&k===uid?E('div',{class:'perm'},tg(k,'canPunch','Voglio timbrare anch\'io (presenze, promemoria e report)',s,true),inv?E('div',{class:'row',style:'margin-top:6px'},E('button',{class:'btn gh sm',onclick:()=>transferModal()},'🔑 Trasferisci la proprietà a un altro Admin')):null):null,
    s.role==='admin'&&role==='super'&&k!==uid?E('div',{class:'perm'},tg(k,'canPunch','Può timbrare',s)):null,
    s.role==='user'?E('div',{class:'perm'},tg(k,'canPunch','Può timbrare',s),tg(k,'canEditPast','Può modificare le timbrature passate',s),tg(k,'canRequest','Può richiedere ferie e permessi',s)):null,
    k!==uid&&canEd(k,s)&&s.role!=='super'?E('div',{class:'row',style:'margin-top:8px'},s.active===false?E('button',{class:'btn ok sm',onclick:()=>run(db.doc('staff/'+k).update({active:true})).then(()=>toast(nm(k)+' riattivato'))},'✅ Riattiva'):E('button',{class:'btn gh sm',onclick:()=>ask('Disattivare '+nm(k)+'? Non potrà più entrare finché non lo riattivi; timbrature e storico restano.',()=>run(db.doc('staff/'+k).update({active:false})).then(()=>toast(nm(k)+' disattivato')),'Disattiva')},'⏸ Disattiva'),inv&&s.active!==false?E('button',{class:'btn gh sm',onclick:()=>inviteModal(s)},'🔗 Link di accesso'):null,inv?E('button',{class:'btn er sm',onclick:()=>delModal(k)},'🗑 Elimina utente'):null):null)}),
  E('div',{class:'row sp',style:'margin-top:14px'},E('h2',{},'Gruppi ('+gl.length+')'),E('button',{class:'btn sm',onclick:()=>groupModal()},'+ Nuovo gruppo')),
  ...gl.map(g=>{const m=(g.members||[]).filter(i=>S.staff[i]);return E('div',{class:'card'},E('div',{class:'row sp'},E('b',{},'👥 '+g.name),E('div',{class:'row'},E('button',{class:'btn gh sm',onclick:()=>groupModal(g)},'✏️ Modifica'),E('button',{class:'btn gh sm',onclick:()=>ask('Eliminare il gruppo «'+g.name+'»? I ticket assegnati al gruppo non saranno più assegnati ai suoi membri (restano quelli assegnati ai singoli).',()=>run(delGroup(g)))},'🗑'))),E('div',{class:'mu'},m.length?m.map(nm).join(', '):'Nessun membro'))}),
  gl.length?null:E('p',{class:'mu'},'Crea un gruppo (per esempio «Tecnici») per assegnare un ticket a più persone insieme.'),
  inv?null:E('p',{class:'mu'},'Gli inviti funzionano solo nella versione online con Supabase.'))}
function hrModal(k){const h=hrOf(k),c=cf(),w=wkOf(k),us=E('input',{type:'checkbox',checked:!h.wk});
 const rows=WDO.map(i=>{const x=w[i],on=E('input',{type:'checkbox',checked:!!(x&&x.in&&x.out)}),a=tSel(x?.in||c.in),b=tSel(x?.out||c.out),p=E('select',{},opts(PAUSES,x?.pause??c.pause)),sy=()=>[a,b,p].forEach(e=>e.disabled=!on.checked);on.onchange=sy;sy();
  return{i,on,a,b,p,r:E('div',{class:'wkr'},E('label',{class:'tgl'},on,WDN[i]),a,b,p)}});
 const box=E('div',{},E('div',{class:'wkr mu'},E('span',{},'Giorno'),E('span',{},'Entrata'),E('span',{},'Uscita'),E('span',{},'Pausa')),...rows.map(x=>x.r)),sw=()=>{box.style.display=us.checked?'none':''};us.onchange=sw;sw();
 const num=(v,ph)=>E('input',{type:'number',min:0,step:.5,value:v??'',placeholder:ph||''}),fy=num(h.fy,'es. 160'),py=num(h.py,'es. 104'),d0=E('input',{type:'date',value:h.d0||new Date().getFullYear()+'-01-01'}),f0=E('input',{type:'number',step:.5,value:h.f0??''}),p0=E('input',{type:'number',step:.5,value:h.p0??''});
 modal('Orario e ferie · '+nm(k),E('div',{},E('b',{},'Orario settimanale'),E('label',{class:'tgl'},us,'Usa l\'orario della ditta ('+c.in+'–'+c.out+', dal lunedì al venerdì)'),box,
  E('b',{style:'display:block;margin-top:14px'},'Ferie e permessi'),fld('Ore di ferie spettanti all\'anno',fy),fld('Ore di permesso spettanti all\'anno (ROL ed ex festività)',py),fld('Conteggio dal',d0),fld('Ferie residue a quella data (ore)',f0),fld('Permessi residui a quella data (ore)',p0),
  E('p',{class:'mu'},'Le ore spettanti maturano ogni mese (1/12 all\'anno). Esempio: 4 settimane di ferie a tempo pieno da 40 ore = 160 h. Lascia vuoto se non vuoi tenere il saldo.')),
 [cancel(),E('button',{class:'btn',onclick:()=>{let wk=null;if(!us.checked){wk={};for(const x of rows)if(x.on.checked){if(!x.a.value||!x.b.value||mn(x.b.value)-mn(x.a.value)-+x.p.value<=0)return toast('Orario non valido per '+WDN[x.i]);wk[x.i]={in:x.a.value,out:x.b.value,pause:+x.p.value}}}
  const n=e=>e.value===''?null:+e.value;run(db.doc('staff/'+k).update({hr:{wk,fy:n(fy),py:n(py),d0:d0.value||null,f0:n(f0),p0:n(p0)}}).then(()=>toast('Orario e ferie salvati')));close()}},'Salva')])}
async function syncTix(G,gid){for(const t of Object.values(S.tix))if((t.groups||[]).includes(gid))await db.doc('tix/'+t.id).update(asg(t.assignUsers||[],(t.groups||[]).filter(i=>G[i]),G))}
async function delGroup(g){const G={...S.groups};delete G[g.id];await db.doc('groups/'+g.id).delete();await syncTix(G,g.id);toast('Gruppo eliminato')}
function groupModal(g){const n=E('input',{value:g?.name||'',placeholder:'Nome del gruppo'}),us=Object.keys(S.staff).filter(k=>S.staff[k].active!==false).sort((a,b)=>nm(a).localeCompare(nm(b))),cs=us.map(k=>[k,E('input',{type:'checkbox',checked:(g?.members||[]).includes(k)})]);
 modal(g?'Modifica gruppo':'Nuovo gruppo',E('div',{},fld('Nome',n),E('div',{class:'f'},E('span',{},'Membri'),E('div',{class:'perm'},...cs.map(([k,c])=>E('label',{class:'tgl'},c,nm(k)))))),
  [cancel(),E('button',{class:'btn',onclick:async()=>{const name=n.value.trim();if(!name)return toast('Inserisci il nome del gruppo');if(Object.values(S.groups).some(x=>x.id!==g?.id&&(x.name||'').toLowerCase()===name.toLowerCase()))return toast('Esiste già un gruppo con questo nome');
   const members=cs.filter(([,c])=>c.checked).map(([k])=>k);try{let id=g?.id;if(g)await db.doc('groups/'+id).update({name,members});else id=(await db.collection('groups').add({name,members,created:Date.now()})).id;await syncTix({...S.groups,[id]:{id,name,members}},id)}catch(e){return err(e)}close();toast('Gruppo salvato')}},'Salva')])}

const FAQ=[
['Quali festività riconosce l\'app?','Tutte quelle nazionali: Capodanno, Epifania, Pasqua e Lunedì dell\'Angelo, 25 aprile, 1 maggio, 2 giugno, Ferragosto, 1 novembre, 8 dicembre, Natale e Santo Stefano. Il Proprietario può aggiungere il Santo Patrono e le chiusure aziendali in Impostazioni ditta. Nei festivi niente promemoria e le ferie non vengono scalate.'],
['Posso avere un orario diverso dai colleghi?','Sì. In Team, «🕘 Orario e ferie», l\'amministratore imposta per ogni persona i giorni lavorativi e, per ciascun giorno, entrata, uscita e pausa (per esempio part-time solo al mattino). Promemoria, ore giornaliere e straordinario seguono quell\'orario; chi non ne ha uno usa quello della ditta.'],
['Come vedo quante ferie e permessi mi restano?','In Richieste, nelle schede «Ferie» e «Permessi», trovi il tuo saldo: ore maturate, usate o già approvate, in attesa e residue. Le ore maturano ogni mese. Se una richiesta supera il residuo l\'app te lo segnala, ma decide l\'amministratore.'],
['Come si timbra?','In «Oggi» tocca «Timbra entrata» quando inizi e «Timbra uscita» quando finisci: l\'app calcola da sola ore nette, pausa e straordinario in base agli orari della ditta.'],
['Ho dimenticato di timbrare, cosa faccio?','Il giorno dopo l\'app ti mostra i giorni mancanti e ti chiede cosa è successo (ho lavorato, permesso, ferie, malattia, non lavoravo). Se non puoi correggere le timbrature passate, la tua risposta diventa una richiesta che un amministratore approva.'],
['Come segno le ferie decise dall\'azienda (chiusura)?','Proprietario e Admin: in Richieste apri la scheda «Chiusure» e tocca «+ Nuova chiusura». Scegli le date e se serve la reperibilità: con «Sì» indichi chi è reperibile. Le ferie vengono segnate subito a tutti, senza richieste da approvare, e tolte dal saldo; in quei giorni l\'app non chiede di timbrare. Chi è reperibile lo vede nella Home.'],
['Come chiedo un permesso a ore?','In Richieste apri la scheda «Permessi», tocca «+ Nuova», scegli il tipo (ROL, visita medica, Legge 104…) e «A ore» con l\'orario, per esempio dalle 16:00 alle 18:00. Per un giorno intero scegli «Giornata intera»; per le ferie l\'orario non serve. Quando il permesso è approvato, in «Oggi» vedi l\'uscita (o l\'entrata) prevista e il promemoria arriva a quell\'ora.'],
['Come funziona la tolleranza su entrata e uscita?','Il Proprietario o un Admin la imposta in Impostazioni, «⏱️ Tolleranza e arrotondamento». Per esempio con orario 8:00 e tolleranza in entrata di 10 minuti, chi timbra alle 8:10 conta come entrato alle 8:00; chi timbra alle 8:11 conta l\'orario reale (con l\'eventuale arrotondamento). In uscita è lo stesso: con orario 17:00 e tolleranza 10 minuti, chi esce alle 16:50 conta 17:00. Si usa l\'orario di ogni dipendente, anche spostato da un permesso a ore. L\'orario reale timbrato resta sempre salvato.'],
['Come funziona l\'arrotondamento degli orari?','Il Proprietario o un Admin lo imposta in Impostazioni, «⏱️ Tolleranza e arrotondamento»: per esempio entrata a 15 minuti in avanti (9:10 diventa 9:15) e uscita a 15 minuti indietro (18:10 diventa 18:00), e lo straordinario a blocchi di 30 minuti. L\'orario reale timbrato resta sempre salvato e si vede nel report tra parentesi; l\'arrotondamento cambia solo le ore calcolate.'],
['Come chiedo ferie, permessi o malattia?','In Richieste tocca la scheda che ti serve (Ferie, Permessi, Malattia), poi «+ Nuova», e scegli le date. Ferie e permessi restano «In attesa» finché un amministratore li approva o li rifiuta; la malattia viene registrata subito. Puoi anche chiedere la modifica di un giorno dal calendario.'],
['Se sono in ferie, l\'app mi chiede di timbrare?','No. Dal primo all\'ultimo giorno della richiesta (anche se ancora in attesa) niente popup, niente promemoria e niente notifiche di timbratura; i giorni coperti non compaiono tra quelli mancanti. Dal giorno dopo si riparte.'],
['Come funzionano i promemoria?','Se all\'orario di entrata non hai timbrato, o a quello di uscita non hai chiuso la giornata, ricevi un avviso: popup nell\'app e, con le notifiche attive, anche una notifica sul telefono ad app chiusa. Nei tuoi giorni di riposo e nelle festività non arrivano.'],
['Come attivo le notifiche sul telefono?','In «Oggi», riquadro Promemoria, tocca «Attiva notifiche» e consenti. Con «Invia notifica di prova» controlli che funzionino: chiudi l\'app e attendi circa un minuto. Su iPhone prima installa l\'app sulla schermata Home (Condividi → Aggiungi a Home). Va fatto su ogni dispositivo.'],
['Non mi arrivano le notifiche','Controlla che siano consentite per il sito/app nelle impostazioni del telefono, che il risparmio energetico non blocchi Chrome o l\'app installata e di avere attivato le notifiche su questo dispositivo. Poi usa «Invia notifica di prova» chiudendo l\'app. Se la notifica a schermo aperto non compare, vedrai un messaggio dentro l\'app.'],
['Come installo l\'app?','Tocca «Installa» nella barra in alto. Su Android compare la richiesta del browser; su iPhone usa Condividi → Aggiungi alla schermata Home.'],
['Come leggo la pagina Ticket?','Quattro viste: «La mia giornata» (appuntamenti di oggi, scaduti e prossimi), Settimana, Mese e Tutti. Lo sfondo indica la scadenza (rosso scaduto, arancione oggi, giallo entro 3 giorni, azzurro entro 7, verde fatto); la barra a sinistra e l\'etichetta indicano l\'urgenza. Tocca un ticket per vedere i dettagli, la data di inserimento e le azioni; con ✓ lo segni subito come fatto.'],
['Cosa sono i ticket?','Attività con titolo, scadenza, ora, foto e promemoria. Un amministratore può assegnarli a una o più persone e a gruppi; chi li riceve ne vede e cambia lo stato (Da fare, In attesa, Fatto) e riceve una notifica.'],
['Il cronometro del ticket si ferma quando esco?','Sì. Un lavoro può durare tutto il giorno o più giorni: quando timbri l\'uscita, il tuo cronometro sui ticket in corso va in pausa da solo, e le ore fatte restano. Il giorno dopo, quando timbri l\'entrata, l\'app ti chiede se vuoi riprendere il lavoro con «▶ Riprendi».'],
['Come vedo tutti gli interventi di un cliente?','Nel ticket scegli il cliente nel campo «🏢 Cliente» (Proprietario e Admin lo trovano già nell\'archivio dei preventivi, e l\'indirizzo si compila da solo). Poi, aprendo il ticket, premi «📂 Storico del cliente»: vedi tutti i suoi interventi con le ore di lavoro e, per Proprietario e Admin, i suoi preventivi.'],
['Come creo un ticket parlando?','Nella pagina Ticket premi «🎤 Detta», poi «Inizia a parlare» e racconta il lavoro come a un collega (cosa, cliente, dove, quando, a chi). Premi «Ho finito»: l\'app compila da sola i campi e in una sola schermata ti mostra tutti quelli che mancano. Detti tutto in una volta («🎤 Detta quello che manca») o lo scrivi, poi premi «💾 Salva». Se non ti servono premi «⏭ Salta tutte e salva». «✏️ Correggi» apre il modulo completo.'],
['Dove vedo tutti i clienti?','Proprietario e Admin, nella pagina Ticket, premono «👥 Clienti». Ci sono tutti i clienti dei preventivi e dei ticket, divisi in Privati, Aziende e Reseller. Ogni cliente scritto in un ticket entra da solo nell\'elenco: quelli nuovi sono segnati «⚠️ Da completare». Tocca il cliente per scegliere il tipo e scrivere indirizzo, telefono, email e dati fiscali.'],
['Come segno un lavoro interno della ditta?','Nel ticket metti la spunta «🏠 Lavoro interno». Se detti il ticket a voce basta dire il nome della ditta (es. «Lumianetwork») o «lavoro interno»: l\'app non lo tratta come un cliente e non chiede per quale cliente è.'],
['Come apro la navigazione verso il cliente?','Nel ticket scrivi l\'indirizzo nel campo «📍 Indirizzo dell\'intervento» (se crei il ticket da un preventivo è già compilato con la sede esecutiva o la sede legale del cliente). Toccando il ticket (anche dalla Home) l\'anteprima ha subito il tasto «🧭 Naviga», e lo trovi anche aprendo il ticket: sul telefono apre Google Maps (o il browser) già pronto per la navigazione.'],
['Come aggiungo le foto a un ticket?','Apri il ticket e tocca «📸 Scatta foto» (si apre subito la fotocamera) oppure «🖼 Dalla galleria» per sceglierne più di una. Mentre lavori puoi farle anche dalla Home, col tasto «📸 Foto» sotto il ticket del lavoro in corso. L\'app le rimpicciolisce (circa 300 KB l\'una) e le salva nel Google Drive della ditta, cartella «Timbra foto», con una cartella per ogni ticket: non occupano spazio nel database. Senza internet restano sul telefono e partono da sole quando torna la rete. Tocca una miniatura per vederla grande, ✕ per eliminarla. Il collegamento a Google Drive lo fa una volta il Proprietario da Team → «📷 Foto su Drive».'],
['Come creo un ticket da WhatsApp?','Su Android, con l\'app installata: in WhatsApp tieni premuto un vocale, tocca ⋮ → Condividi (o Inoltra → Condividi) e scegli «Presenze». Si apre «Nuovo ticket» con il vocale allegato e già trascritto in testo: controlla, scegli urgenza e scadenza e salva. Per un messaggio scritto usa Condividi allo stesso modo, oppure copia e incolla il testo in un nuovo ticket. Da iPhone salva il vocale nei File e allegalo dal campo «Vocale» del ticket.'],
['Come creo un ticket da un messaggio di WhatsApp scritto?','Su Android (app installata): tieni premuto il messaggio, scegli Condividi (o ⋮ › Condividi) e seleziona Presenze & Ticket: si apre un nuovo ticket già compilato. Su iPhone, o se non vedi l\'app: copia il messaggio, apri «+ Nuovo» e premi «📋 Incolla messaggio copiato».'],
['Come scrivo le lavorazioni e il materiale mentre lavoro?','Quando il lavoro è in corso, in Home sotto il ticket ci sono tre tasti: «✍️ Lavorazioni» (scrivi cosa hai fatto, puoi aggiungere righe quando vuoi), «📸 Foto» (apre subito la fotocamera) e «📦 Materiale» (scegli dal listino o scrivi, con quantità e seriali). Gli stessi tasti sono anche dentro il ticket aperto. Tutto resta nel ticket: quando lo completi è già scritto e finisce nel rapporto PDF per il cliente.'],
['Dove trovo i preventivi?','Proprietario e Admin vedono il tasto «📄 Preventivi» nella pagina Ticket. Si crea il preventivo con cliente, voci dal listino (con foto) e sconti, e si salva in PDF con intestazione e logo. Preventivi, clienti e listino sono salvati online e uguali su PC e telefono; gli utenti semplici non li vedono.'],
['Come funziona l\'Agenda dei ticket?','L\'Agenda mostra il mese: ogni giorno ha i suoi impegni colorati per urgenza/scadenza. Tieni premuto un giorno e fai scorrere il dito per vedere l\'anteprima di cosa c\'è da fare (col mouse basta passarci sopra); scorri a destra o sinistra per cambiare mese; tocca un giorno per vederne i dettagli e aggiungere un impegno.'],
['Dove vanno i ticket completati?','Quando premi ✓ il ticket va in 🗄 Archivio e sparisce da Agenda, Giornata, Settimana ed Elenco. Dall\'Archivio puoi riaprirlo con ↩.'],
['Cosa sono gli avvisi di accavallamento?','Se inserisci un ticket per la stessa persona nello stesso giorno ti avviso subito, anche con orari diversi (⚠️). Se gli orari, tenendo conto della Durata, si sovrappongono compare ⛔ e quando salvi ti chiedo «Vuoi inserirlo lo stesso?»: rispondi OK se il tecnico può fare i due interventi insieme. Il controllo vale per i ticket che puoi vedere.'],
['Come modifico più ticket insieme?','Nella pagina Ticket tocca «☑ Seleziona», spunta i ticket (o «Tutti/nessuno») e usa la barra in basso: ✏️ Modifica cambia stato, urgenza, scadenza, promemoria e assegnatari di tutti in un colpo, ✓ Fatti li chiude, 🗑 li elimina.'],
['Posso assegnare un ticket anche se sono un utente?','Sì: quando crei o modifichi un tuo ticket scegli a chi assegnarlo tra colleghi e gruppi. Chi lo riceve può cambiarne lo stato e, se è scaduto, ripianificarlo.'],
['Come metto un lavoro che dura più giorni?','Nel ticket spunta «📆 Dura più giorni» e scegli primo e ultimo giorno: la durata diventa 8 ore al giorno e il ticket compare in ogni giorno di lavoro del tecnico (salta festivi e riposi). Dal tasto «📅 Posticipa al…» puoi anche scegliere «Quanti giorni» con − e +. Se il lavoro non è finito usa «➕ Estendi fino a…»: il primo giorno resta, si aggiungono i giorni. Il promemoria arriva il primo giorno, l\'avviso «scaduto» dopo l\'ultimo.'],
['Come sposto un ticket a un altro giorno?','Tocca il ticket e premi «📅 Posticipa al…»: si apre subito il calendario. Tocca il giorno (o una scelta rapida: prossimo giorno di lavoro, domani, tra una settimana) e premi «Sposta». I giorni grigi non sono lavorativi, il numerino indica quanti impegni ci sono già. Chi ha creato il ticket può anche cambiare l\'ora e, da «👤 Cambia chi lo fa», assegnarlo a un altro.'],
['Cosa succede se un ticket scade senza essere fatto?','Un ticket scade solo dopo il suo ultimo giorno (per i lavori su più giorni, dopo l\'ultimo), all\'orario di uscita della ditta o alla fine dell\'intervento se finisce dopo; se qualcuno ci sta ancora lavorando col cronometro acceso aspetta. Chi l\'ha inserito e chi è assegnato ricevono la notifica «Ticket scaduto» e aprendo l\'app compare il riquadro ⏰: «➕ Un giorno in più» lo allunga fino al prossimo giorno di lavoro (il primo giorno resta), «➡️ Continua il…» lo mette al prossimo giorno di lavoro (salta festivi, riposi e ferie), «🗓 Scegli la data» per un altro giorno, oppure «È fatto», «Modifica» o «Cancella». Se si accavalla con altri ticket ti chiedo cosa fare: spostare gli altri dopo o tenerli tutti. «Più tardi» lo richiede domani. Ogni cambio finisce nello storico del ticket.'],
['Perché vedo un ticket in un giorno che non è il suo?','Se ci avete lavorato quel giorno (dal lavoro registrato) il ticket non chiuso resta visibile in quel giorno con la scritta «🛠 lavorato questo giorno», anche se poi è stato spostato o esteso. Così il calendario mostra dove siete stati.'],
['Come si usano i gruppi?','In Team crea un gruppo (per esempio «Tecnici») e scegli i membri. Assegnando un ticket al gruppo lo ricevono tutti i membri attivi.'],
['Come invito un dipendente?','Con «Invita» inserisci email, nome e ruolo e scegli se mandare l\'email o ottenere un link da inviare tu. L\'accesso è solo su invito. Con «Link di accesso» generi un nuovo link per reimpostare la password.'],
['Disattivare, riattivare o eliminare un utente?','«Disattiva» blocca l\'accesso senza cancellare nulla; «Riattiva» lo ripristina con tutto lo storico. «Elimina utente» lo rimuove e ti chiede se conservare lo storico delle timbrature.'],
['Cosa possono fare i ruoli?','Utente: timbra e gestisce le proprie richieste e i propri ticket, secondo i permessi dati. Admin e Proprietario: vedono tutto, approvano richieste, assegnano ticket, gestiscono il team e i report. Il Proprietario può anche cambiare i ruoli e le impostazioni della ditta.'],
['Il Proprietario deve timbrare?','Dipende da lui: nella sua scheda in Team l\'interruttore «Voglio timbrare anch\'io» decide se vede i pulsanti di timbratura, riceve i promemoria e compare nei report.'],
['Come cedo la proprietà?','Il Proprietario, nella sua scheda in Team, usa «Trasferisci la proprietà a un altro Admin». Il nuovo Proprietario deve essere un Admin attivo che ha già fatto l\'accesso; chi cede diventa Admin.'],
['Dove trovo i report?','Nella scheda «Report timbrature» scegli mese e persona: vedi ore, straordinari, ferie, malattie e permessi. Puoi esportare un PDF con l\'intestazione della ditta (logo, indirizzo, P.IVA), con le firme in fondo, oppure il file CSV per il consulente. C\'è anche il PDF riepilogativo di tutto il team.'],
['Posso fare due lavori nello stesso momento?','Sì. Nella Home, sotto il lavoro in corso, premi «➕ Inizia un altro lavoro» e scegli cliente e ticket. Quando premi «▶ Inizia lavoro» l\'app ti chiede se mettere in pausa l\'altro oppure farli andare avanti insieme. Se vanno insieme, ognuno conta tutte le sue ore. Per correggere l\'ora in cui hai cominciato tocca il cronometro ⏱️ del lavoro.'],
['Come timbro un lavoro per un cliente o un reseller?','Nella Home, sotto i pulsanti di entrata e uscita, c\'è «Timbra per cliente o reseller». Scegli «Cliente diretto» oppure «Tramite reseller» (e poi il suo cliente finale, o «Senza cliente finale»). Se il cliente non c\'è, scrivi il nome e premi «+ Crea»: un cliente finale nuovo va da solo sotto il reseller. Se c\'è un solo ticket aperto si collega da solo. Premi «▶ Inizia lavoro»; alla fine «⏹ Ferma» chiede se chiudere il ticket e se hai usato materiale. Le ore finiscono nel «Report aziende», diviso per chi paga. Il Proprietario o un Admin può spegnere questa parte in Impostazioni, «Attiva RSL / reseller».'],
['Dove sono i messaggi?','Premi «💬» in alto. Si apre la pagina Messaggi con due chat separate: «⏱️ Timbrature», dove arrivano da sole entrate, uscite e promemoria (Proprietario e Admin vedono quelle di tutti, ognuno vede le sue), e «💬 Chat interna», per scrivere ai colleghi: ogni messaggio arriva a tutti anche come notifica sul telefono. Il numero sul pulsante conta i messaggi nuovi. «← Timbra» riporta all\'app.'],
['Dove sono i backup?','Ogni sera alle 20:34 viene salvata una copia completa di Timbra: timbrature, richieste, ticket, preventivi, account, vocali e codice dell\'app. Restano gli ultimi 14 giorni in una cartella di Google Drive privata (apribile solo dall\'account del titolare). Proprietario e Admin la aprono da Impostazioni con «📁 Cartella backup»; il link si imposta in Impostazioni → «🏢 Dati ditta e logo», campo «Cartella dei backup».'],
['Come ripristino Timbra se qualcosa si rompe?','1) Impostazioni → «📁 Cartella backup». 2) Apri la cartella del giorno PRIMA del problema (es. 2026-12-08). 3) Scarica il file RIPRISTINA.html e aprilo con doppio clic sul computer. 4) La pagina chiede «Cosa è successo?» e ti guida un passo alla volta: i pulsanti «Copia» copiano tutto da soli, tu incolli con Ctrl+V su Supabase e premi Run. Attenzione: quello inserito dopo l\'ora del backup si perde. Nel dubbio, prima di ripristinare chiedi aiuto.'],
['L\'app non funziona: cosa faccio?','Spesso non serve ripristinare. 1) Prova da un altro telefono o dal computer: se funziona, chiudi e riapri l\'app (sul computer Ctrl+F5). 2) Senza internet si può timbrare lo stesso: la timbratura resta sul telefono (📴) e parte da sola quando torna la rete. 3) Il titolare apre supabase.com: se il progetto è «Paused» preme «Restore project». 4) Se non si risolve, intanto si segnano le presenze su carta (nome, data, entrata, uscita, firma) e si inseriscono dopo con Calendario → Modifica presenza.'],
['Come metto il logo della ditta?','Il Proprietario apre Team → Impostazioni, carica il logo e scrive l\'intestazione (indirizzo, P.IVA, contatti). Il logo compare in alto nell\'app e nell\'intestazione dei PDF.']
];
function faqModal(){modal('❓ Domande frequenti',E('div',{class:'faq'},...FAQ.map(([q,a])=>E('details',{},E('summary',{},q),E('p',{},a)))),[E('button',{class:'btn',onclick:close},'Chiudi')])}
function transferModal(){const ad=Object.keys(S.staff).filter(k=>k!==uid&&S.staff[k].role==='admin'&&S.staff[k].active!==false&&S.staff[k].joined!==false);
 if(!ad.length)return modal('🔑 Trasferisci la proprietà',E('p',{},'Per trasferire la proprietà serve almeno un Admin attivo che abbia già fatto l\'accesso. Promuovi prima un utente ad Admin dal menu del ruolo nella sua scheda.'),[E('button',{class:'btn',onclick:close},'Ho capito')]);
 const sl=E('select',{},opts(ad.map(k=>[k,nm(k)]),ad[0]));
 modal('🔑 Trasferisci la proprietà',E('div',{},E('p',{},'Scegli l\'Admin che diventerà il nuovo Proprietario.'),fld('Nuovo Proprietario',sl),E('p',{class:'mu'},'Tu diventerai Admin. Solo il nuovo Proprietario potrà modificare i dati della ditta, i ruoli e i permessi, e potrà restituirti la proprietà.')),
  [cancel(),E('button',{class:'btn er',onclick:()=>{const id=sl.value;close();ask('Confermi? '+nm(id)+' diventa il nuovo Proprietario e tu diventi Admin.',async()=>{try{await inv({action:'transfer',id});toast('Proprietà trasferita a '+nm(id))}catch(e){err(e)}},'Trasferisci')}},'Trasferisci')])}
function delModal(k){const s=S.staff[k]||{},n=nm(k),go=async keep=>{close();try{await inv({action:'delete',id:k,keepHistory:keep});toast(n+' eliminato'+(keep?' (storico conservato)':' con tutti i suoi dati'))}catch(e){err(e)}};
 if(s.joined===false)return ask('Eliminare l\'invito di '+n+'?',()=>go(false));
 modal('Elimina '+n,E('div',{},E('p',{},'L\'utente non potrà più accedere. Vuoi tenere lo storico delle sue timbrature, richieste e ticket?'),E('p',{class:'mu'},'Se lo tieni, i dati restano nel calendario e nei report come «'+n+' (ex)». Altrimenti vengono cancellati per sempre.')),
  [cancel(),E('button',{class:'btn er',onclick:()=>{close();ask('Sicuro? Timbrature, richieste e ticket di '+n+' verranno cancellati per sempre.',()=>go(false))}},'Elimina tutto'),E('button',{class:'btn ok',onclick:()=>go(true)},'Tieni lo storico')])}
function inviteModal(pre){const em=E('input',{type:'email',value:pre?.email||'',readonly:!!pre,placeholder:'email@dipendente.it'}),nI=E('input',{value:pre?.name||'',readonly:!!pre,placeholder:'Nome e cognome'}),ro=E('select',{},opts(role==='super'?[['user','Utente'],['admin','Admin']]:[['user','Utente']],'user')),mo=E('select',{},opts([['link','Genera link (da inviare su WhatsApp)'],['email','Invia email di invito']],'link'));
 const ck=v=>E('input',{type:'checkbox',checked:v}),c1=ck(true),c2=ck(false),c3=ck(true);
 modal(pre?'Link di accesso per '+nm(pre.id):'Invita un dipendente',E('div',{},fld('Email',em),pre?null:fld('Nome e cognome',nI),pre?E('p',{class:'mu'},role==='super'||pre.joined===false?'Genera un nuovo link per impostare o reimpostare la password.':'Riceverà un\'email per reimpostare la password: per sicurezza il link lo vede solo la persona.'):E('div',{},fld('Ruolo',ro),E('label',{class:'tgl'},c1,'Può timbrare'),E('label',{class:'tgl'},c2,'Può modificare le timbrature passate'),E('label',{class:'tgl'},c3,'Può richiedere ferie e permessi'),fld('Come inviare l\'invito',mo))),
  [cancel(),E('button',{class:'btn',onclick:async ev=>{const b=ev.target;if(!/^\S+@\S+\.\S+$/.test(em.value))return toast('Email non valida');b.disabled=true;
   try{const r=await inv({email:em.value.trim(),name:nI.value.trim(),role:ro.value,mode:pre?'link':mo.value,canPunch:c1.checked,canEditPast:c2.checked,canRequest:c3.checked,redirectTo:PTP_LINK});showInvite(r,em.value.trim(),nI.value.trim())}catch(e){b.disabled=false;err(e)}}},pre?(role==='super'||pre.joined===false?'Genera link':'Invia email'):'Invita')])}
function showInvite(r,email,name){if(!r.link){close();return toast(r.sent?'Email per reimpostare la password inviata a '+email:'Invito inviato a '+email)}
 const msg='Ciao'+(name?' '+name:'')+', ecco il tuo accesso a '+(cf().name||'Presenze')+': '+r.link,i=E('input',{readonly:true,value:r.link,onclick:e=>e.target.select()});
 modal('Link pronto',E('div',{},E('p',{},'Invia questo link a '+email+'. Al primo accesso imposta la password e trova il profilo già configurato. Il link è personale e a uso singolo.'),i),
  [E('button',{class:'btn gh',onclick:()=>{i.select();try{navigator.clipboard.writeText(r.link)}catch(e){document.execCommand('copy')}toast('Link copiato')}},'Copia'),E('a',{class:'btn ok',href:'https://wa.me/?text='+encodeURIComponent(msg),target:'_blank',rel:'noopener',style:'text-decoration:none'},'WhatsApp'),E('button',{class:'btn',onclick:close},'Chiudi')])}
async function decide(q,st){try{if(st==='approved'&&q.type==='modifica'){const a=q.as||'work';if(a==='work'||a==='off')await dref(q.uid,q.from).set(q.off||a==='off'?{uid:q.uid,date:q.from,off:true}:{uid:q.uid,date:q.from,in:q.in,out:q.out||'',pause:+q.pause||0});else await db.collection('reqs').add({uid:q.uid,by:uid,type:a,from:q.from,to:q.to||q.from,hours:+q.hours||0,...(q.hin&&q.hout?{hin:q.hin,hout:q.hout}:{}),note:q.note||'Da modifica approvata',status:'approved',created:Date.now()})}
 await db.doc('reqs/'+q.id).update({status:st});for(const n of Object.values(S.notifs).filter(x=>x.ref===q.id&&!x.to&&!x.read))await db.doc('notifs/'+n.id).update({read:true});toast(st==='approved'?'Approvata':'Rifiutata')}catch(e){err(e)}}
const myN=()=>Object.values(S.notifs||{}).filter(n=>isA()?(!n.to||n.to===uid):n.to===uid).sort((a,b)=>b.created-a.created);
function notifPanel(){const l=myN(),un=l.filter(n=>!n.read).length,box=E('div',{}),again=()=>setTimeout(()=>{if($('#ov h3')?.textContent.startsWith('🔔'))notifPanel()},450);
 l.slice(0,40).forEach(n=>{const q=S.reqs[n.ref],pend=isA()&&n.kind==='req'&&q?.status==='pending';
  box.append(E('div',{class:'card',style:'margin-bottom:8px;'+(n.read?'opacity:.7':'border-color:var(--ac)')},E('div',{},n.msg),E('div',{class:'mu'},new Date(n.created).toLocaleString('it-IT',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})+(q&&n.kind==='req'?' · '+ST[q.status]:'')),
   pend&&q.type==='modifica'?E('div',{class:'mu'},qd(q).slice(3)+(q.note?' · '+q.note:'')):(pend&&q.note?E('div',{class:'mu'},q.note):null),
   E('div',{class:'row',style:'margin-top:8px'},pend?[E('button',{class:'btn ok sm',onclick:async()=>{await decide(q,'approved');again()}},'✔ Approva'),E('button',{class:'btn er sm',onclick:async()=>{await decide(q,'rejected');again()}},'✖ Rifiuta')]:null,n.kind==='ticket'?E('button',{class:'btn sm',onclick:async()=>{await run(db.doc('notifs/'+n.id).update({read:true}));S.tab='tix';close();render()}},'🎫 Apri i ticket'):null,!n.read?E('button',{class:'btn gh sm',onclick:async()=>{await run(db.doc('notifs/'+n.id).update({read:true}));again()}},'Segna letta'):null)))});
 modal('🔔 Notifiche'+(un?' ('+un+' da leggere)':''),l.length?box:E('p',{class:'mu'},'Nessuna notifica.'),[un?E('button',{class:'btn gh',onclick:async()=>{for(const n of l.filter(x=>!x.read))await db.doc('notifs/'+n.id).update({read:true}).catch(()=>{});again()}},'Segna tutte lette'):null,E('button',{class:'btn',onclick:close},'Chiudi')])}
/* notifiche lette da sole: quelle dei ticket quando apri la pagina Ticket, le risposte alle richieste quando apri Richieste,
   e tutte quelle più vecchie di 7 giorni (così il numero sulla campanella conta solo le cose nuove) */
const autoReadDone=new Set();function autoRead(){if(typeof navigator!=='undefined'&&!navigator.onLine)return;const old=Date.now()-7*864e5;
 for(const n of Object.values(S.notifs||{}))if(n.to===uid&&!n.read&&!autoReadDone.has(n.id)&&((n.kind==='ticket'&&S.tab==='tix')||(n.kind==='decision'&&S.tab==='req')||(+n.created||0)<old)){autoReadDone.add(n.id);db.doc('notifs/'+n.id).update({read:true}).catch(()=>autoReadDone.delete(n.id))}}
function render(){if(!uid)return;syncPunchNote();autoRead();role=S.staff[uid]?.role||'user';const y=scrollY;
 $('#who').textContent=nm(uid);{const un=myN().filter(n=>!n.read).length;{const b=$('#bell'),ic=b.querySelector('svg');b.replaceChildren(...(ic?[ic]:[]),...(un?[E('span',{class:'n'},String(un))]:[]))}}{const L=$('#logo'),lg=cf().logo;if(lg){if(L.getAttribute('src')!==lg)L.src=lg;L.hidden=false}else{L.hidden=true;L.removeAttribute('src')}$('header h1').textContent=(lg?'':'⏱️ ')+(cf().name||'Presenze & Ticket Pro');document.title=cf().name?cf().name+' · Presenze':'Presenze & Ticket Pro'}$('#role').textContent={super:'Proprietario',admin:'Admin',user:'Utente'}[role];
 // menu: sul telefono Home, Ticket, Calendario e Altro (griglia a quadretti); sul PC menu laterale con tutte le voci
 const pend=Object.values(S.reqs).filter(q=>q.status==='pending').length,bd=k=>k==='req'&&isA()&&pend?E('i',{},pend):null,more=navMore(),inMore=more.some(x=>x[0]===S.tab)||S.tab==='altro';
 const nb=([k,i,l],c)=>E('button',{'aria-label':l,class:(c||'')+(S.tab===k||(k==='tix'&&S.tab==='cli'&&!isA())?' on':''),onclick:()=>navGo(k)},E('span',{},i),l,bd(k));
 const opn=Object.values(S.tix).filter(t=>t.status!=='Fatto'&&mineT(t,uid)).length;
 $('#nav').replaceChildren(nb(['oggi','🏠','Oggi']),...(isA()?[nb(['prev','📄','Preventivi'],'tel')]:[]),(b=>(opn&&b.append(E('i',{class:'bl'},opn)),b))(nb(['tix','🎫','Ticket'])),nb(['cal','📅','Calendario']),E('hr',{class:'pc'}),...more.map(x=>nb(x,'pc')),
  E('button',{class:'tel'+(inMore?' on':''),onclick:()=>navGo('altro')},E('span',{},'▦'),'Altro',isA()&&pend?E('i',{},pend):null));
 if((S.tab==='team'||S.tab==='cli'||S.tab==='repa')&&!isA())S.tab='oggi';
 const back=inMore&&S.tab!=='altro'&&!matchMedia('(min-width:900px)').matches?E('button',{class:'btn gh sm',style:'margin-bottom:10px',onclick:()=>navGo('altro')},'‹ Altro'):null;
 $('#v').classList.toggle('wide',S.tab==='tix'&&(S.tv||tvDef())==='mese');$('#v').replaceChildren(...[back,({oggi:vHome,cal:vCal,req:vReq,tix:vTix,rep:vRep,team:vTeam,cli:vCli,repa:vRepA,set:vSet,altro:vAltro}[S.tab]||vHome)()].filter(Boolean));aaSet();scrollTo(0,y)}

/* completamento del ticket: materiale usato (dal listino o a mano, con seriali), ore di lavoro, note e link alla pagina OneNote (campo rep).
   matPrev = materiale previsto, copiato dal preventivo quando il ticket nasce da un preventivo accettato. */
const okLink=u=>/^(https:\/\/|onenote:)/i.test(u||''),
 fmtMin=m=>{m=+m||0;const h=Math.floor(m/60),r=m%60;return(h?h+' h':'')+(h&&r?' ':'')+(r||!h?r+' min':'')},
 canRep=t=>tEd(t)||(t.assignees||[]).includes(uid),
 matLi=m=>E('li',{},m.d+(m.q?' · '+m.q:''),m.sn?E('div',{class:'mu',style:'font-size:13px'},'S/N: '+m.sn):null);
/* voci del listino dei preventivi (solo codice e nome, senza prezzi): lette una volta dal database */
let LST=null;
async function lstVoci(){if(LST)return LST;try{LST=window.ptpCat?(await ptpCat.voci()||[]):[]}catch(e){LST=[]}
 LST=LST.map(v=>({c:v.codice||'',l:[v.codice,v.titolo].filter(Boolean).join(' - ')||String(v.descr||'').split('\n')[0],um:v.um||''})).filter(v=>v.l);return LST}
function repView(t){const r=t.rep;
 if(!r||!((r.mat||[]).length||r.min||r.link||r.note||r.lav||r.noMat))return t.status!=='Fatto'&&(t.matPrev||[]).length?E('div',{class:'card',style:'margin:8px 0'},E('b',{},'📦 Materiale previsto'+(t.preventivo?.numero?' (preventivo '+t.preventivo.numero+')':'')),E('ul',{style:'margin:4px 0 0;padding-left:20px'},t.matPrev.map(matLi))):null;
 return E('div',{class:'card',style:'margin:8px 0'},E('b',{},'🧰 Lavoro svolto'),
  r.lav?E('div',{},E('span',{class:'mu'},'Lavorazioni eseguite:'),E('p',{style:'white-space:pre-wrap;margin:2px 0 4px'},r.lav)):null,
  r.min?E('div',{},E('span',{class:'mu'},'Ore di lavoro: '),fmtMin(r.min)):null,
  (r.mat||[]).length?E('div',{},E('span',{class:'mu'},'Materiale usato:'),E('ul',{style:'margin:4px 0 0;padding-left:20px'},r.mat.map(matLi))):r.noMat?E('div',{},E('span',{class:'mu'},'Materiale usato: '),'nessuno'):null,
  r.note?E('p',{style:'white-space:pre-wrap;margin:4px 0'},r.note):null,
  okLink(r.link)?E('a',{class:'btn gh sm',href:r.link,target:'_blank',rel:'noopener',style:'text-decoration:none;display:inline-block;margin-top:6px'},'📓 Apri pagina OneNote'):null,
  r.by?E('div',{class:'mu',style:'font-size:12px;margin-top:4px'},'Inserito da '+nm(r.by)+(r.at?' il '+fmtI(r.at):'')):null)}
/* cronometro del lavoro: Avvio / Pausa / Fine lavori. Ogni tecnico ha il suo cronometro sul ticket (campo clk = {utente:{ms,on,end}}):
   l'app manda solo clk_do = start / pause / stop, gli orari li scrive il server (il telefono non può falsificarli).
   Il totale di tutti i tecnici precompila le ore di lavoro al completamento; completare il ticket ferma tutti i cronometri. */
let CLK_SK=0;                                                    // differenza tra orologio del telefono e del server
const clkMs=c=>(+c?.ms||0)+(c?.on?Math.max(0,Date.now()-CLK_SK-c.on):0),
 clkTot=t=>Object.values(t.clk||{}).reduce((s,c)=>s+clkMs(c),0),
 clkMin=t=>Math.round(clkTot(t)/60000),
 hms=ms=>{const s=Math.floor(ms/1000),p=n=>String(n).padStart(2,'0');return Math.floor(s/3600)+':'+p(Math.floor(s%3600/60))+':'+p(s%60)},
 clkSt=c=>c?.on?'in corso':c?.end?'finito':'in pausa',
 clkTxt=(v,lv)=>v&&typeof v==='object'&&Object.keys(v).length?Object.entries(v).map(([k,c])=>nm(k)+' '+fmtMin(Math.round((lv?clkMs(c):+c?.ms||0)/60000))+' ('+clkSt(c)+')').join(', '):'—';
async function clkDo(t,a){let f;try{await db.doc('tix/'+t.id).update({clk_do:a});f=(await db.doc('tix/'+t.id).get()).data()}catch(e){return err(e)}
 if(!f)return close();const x={...f,id:t.id},c=x.clk?.[uid];if(a==='start'&&c?.on){const d=Date.now()-c.on;CLK_SK=Math.abs(d)<1e4?0:d}
 toast({start:'▶ Lavoro avviato',pause:'⏸ Lavoro in pausa',stop:'⏹ Lavoro finito: '+fmtMin(Math.round(clkMs(c)/60000))}[a]);
 if(a==='stop'&&x.status!=='Fatto'&&canRep(x))return doneModal(x);tixDetail(x)}
/* storico del cliente: tutti i ticket collegati allo stesso cliente e (per Proprietario e Admin) i suoi preventivi */
async function cliHist(nome){const k=cliKey(nome),l=Object.values(S.tix).filter(t=>cliKey(t.cliente?.nome)===k||cliKey(t.rsl?.nome)===k).sort((a,b)=>(b.due||'').localeCompare(a.due||'')||(b.created||0)-(a.created||0));
 let pv=[];const pc=db.collection('prevq');if(isA()&&pc.list)try{pv=(await pc.list()).filter(q=>cliKey(q?.cliente?.nome)===k).sort((a,b)=>(b.data||'').localeCompare(a.data||''))}catch(e){}
 const ore=l.reduce((s,t)=>s+(+t.rep?.min||0),0),ST2={bozza:'Bozza',inviato:'Inviato',accettato:'Accettato',rifiutato:'Rifiutato'};
 modal('📂 '+nome.trim(),E('div',{},E('p',{class:'mu'},l.length+(l.length===1?' intervento':' interventi')+(ore?' · '+fmtMin(ore)+' di lavoro registrate':'')),
  ...l.map(t=>E('div',{class:'card',style:'margin:6px 0;cursor:pointer;padding:8px 10px',onclick:()=>tixDetail(t)},E('b',{},t.title),E('div',{class:'mu'},[t.due?fmtD(t.due):'senza data',{Fare:'Da fare',Attesa:'In attesa',Fatto:'Fatto'}[t.status]||t.status,t.rep?.min?fmtMin(+t.rep.min):''].filter(Boolean).join(' · ')))),
  ...(wl=>wl.length?[E('h3',{style:'margin-top:12px'},'⏱️ Lavori ('+fmtMin(wl.reduce((a,w)=>a+wMin(w),0))+')'),...wl.map(w=>E('div',{class:'mu',style:'margin:4px 0'},[dL(wDate(w)),w.rsl&&cliKey(w.rsl)===k?wWho(w):'',w.tixT?'🎫 '+w.tixT:'',nm(w.uid),fmtMin(wMin(w))].filter(Boolean).join(' · ')))]:[])(Object.values(S.work||{}).filter(w=>w.end&&[w.cli,w.rsl,w.fin].some(x=>cliKey(x)===k)).sort((a,b)=>(b.start||0)-(a.start||0))),
  pv.length?E('h3',{style:'margin-top:12px'},'📄 Preventivi'):null,...pv.map(q=>E('div',{class:'mu',style:'margin:4px 0'},'n. '+(q.numero||'—')+' del '+(q.data?fmtD(q.data):'—')+' · '+(ST2[q.stato]||'Bozza')+(q.oggetto?' · '+q.oggetto:'')))),
  [E('button',{class:'btn',onclick:close},'Chiudi')])}
/* pagina Clienti (Proprietario e Admin): l'archivio clienti dei preventivi (prev/clienti) più i clienti scritti nei ticket
   che non ci sono ancora («da completare»). Tipo: privato, azienda o reseller. Si salva nello stesso archivio,
   così i preventivi trovano già indirizzo e dati fiscali. */
const CTIPI=[['privato','👤 Privato','👤 Privati'],['azienda','🏢 Azienda','🏢 Aziende'],['reseller','🤝 Reseller','🤝 Reseller']],ctN=k=>(CTIPI.find(x=>x[0]===k)||[])[1];
/* clienti tolti dall'elenco che hanno uno storico: prev/clienti-nascosti {v:[{k,at}]}. I loro ticket restano col nome scritto;
   il cliente ricompare solo se gli si fa un ticket nuovo (creato dopo la cancellazione) */
async function cliHid(){try{const v=(await db.doc('prev/clienti-nascosti').get()).data()?.v;return Array.isArray(v)?v.filter(x=>x?.k):[]}catch(e){return null}}
async function cliAll(){let a=[];try{const v=(await db.doc('prev/clienti').get()).data()?.v;a=(Array.isArray(v)?v:[]).filter(c=>cliKey(c?.nome))}catch(e){}
 const m=new Map(a.map(c=>[cliKey(c.nome),{...c}])),n={},h=new Map((await cliHid()||[]).map(x=>[x.k,+x.at||0]));
 Object.values(S.tix).forEach(t=>{const k=cliKey(t.cliente?.nome);if(!k||isInt(k))return;n[k]=(n[k]||0)+1;if(!m.has(k)&&!(h.has(k)&&(t.created||0)<=h.get(k)))m.set(k,{nome:t.cliente.nome.replace(/\s+/g,' ').trim(),email:t.cliente.email||'',esecutiva:t.addr||'',nuovo:true,...(t.rsl?.nome?{rsl:t.rsl.nome}:{})})});
 return[...m.values()].map(c=>({...c,nt:n[cliKey(c.nome)]||0})).sort((x,y)=>String(x.nome).localeCompare(String(y.nome),'it',{sensitivity:'base'}))}
const cliTodo=c=>c.nuovo||!ctN(c.tipo);
function vCli(){if(!S.cli){S.cli={l:null};cliAll().then(l=>{if(S.cli){S.cli.l=l;if(S.tab==='cli')render()}})}
 const l=S.cli.l,f=S.cliF||'tutti',q=E('input',{type:'search',placeholder:'🔎 Cerca per nome, città, telefono…',value:S.cliQ||'',style:'width:100%'}),box=E('div',{});
 const cnt=k=>!l?0:k==='tutti'?l.length:k==='todo'?l.filter(cliTodo).length:l.filter(c=>c.tipo===k).length;
 const tabs=E('div',{class:'seg tvs',style:'margin:8px 0'},...[['tutti','Tutti'],...CTIPI.map(x=>[x[0],x[2]]),['todo','⚠️ Da completare']].map(([k,lb])=>E('button',{class:'btn sm'+(f===k?'':' gh'),onclick:()=>{S.cliF=k;render()}},lb+' ('+cnt(k)+')')));
 const draw=()=>{if(!l)return box.replaceChildren(E('p',{class:'mu'},'⏳ Carico i clienti…'));const w=cmpN(q.value);
  const hit=c=>!w||cmpN([c.nome,c.legale,c.esecutiva,c.tel,c.email,c.piva,c.ref,c.rsl].join(' ')).includes(w),rk=new Set(l.filter(c=>c.tipo==='reseller').map(c=>cliKey(c.nome))),
   fin=c=>c.tipo!=='reseller'&&c.rsl&&rk.has(cliKey(c.rsl)),kids=r=>l.filter(c=>fin(c)&&cliKey(c.rsl)===cliKey(r.nome));
  // i clienti finali stanno sotto il loro reseller (in «Tutti» e «Reseller»); negli altri filtri compaiono con «↳ reseller»
  const tree=f==='tutti'||f==='reseller',v=l.filter(c=>(f==='tutti'?!fin(c):f==='reseller'?c.tipo==='reseller':f==='todo'?cliTodo(c):c.tipo===f)&&(hit(c)||(c.tipo==='reseller'&&tree&&kids(c).some(hit))));
  const one=(c,sub)=>E('button',{type:'button',class:'ctr'+(sub?' sub':''),onclick:()=>cliPv(c,fin,kids)},E('span',{class:'nm'},(c.tipo==='reseller'?'🤝 ':'')+c.nome,fin(c)&&!sub?E('small',{},'↳ cliente finale di '+c.rsl):cliTodo(c)?E('small',{},'⚠️ Da completare'):null),
   E('span',{class:'bdg '+(c.tipo==='reseller'?'b-r':fin(c)?'b-f':c.tipo?'b-d':'b-n')},c.tipo==='reseller'?'Reseller':fin(c)?'Finale':ctN(c.tipo)||'Da completare'),E('span',{class:'tc'},c.nt?String(c.nt):'–'));
  box.replaceChildren(E('p',{class:'mu',style:'margin:4px 2px 8px'},'Tocca un nome per vedere la scheda.'),E('div',{class:'ctbl'},E('div',{class:'ctr h'},E('span',{},'Nome'),E('span',{},'Tipo'),E('span',{style:'text-align:right'},'Ticket')),
   ...(v.length?v.flatMap(c=>c.tipo==='reseller'&&tree?[one(c),...kids(c).filter(x=>hit(x)||hit(c)).map(x=>one(x,1)),E('button',{type:'button',class:'ctr add',onclick:()=>cliEdit({nome:'',tipo:'',rsl:c.nome},true)},'+ Cliente finale di '+c.nome)]:[one(c)]):[E('div',{class:'ctr'},E('span',{class:'nm mu'},l.length?'Nessun cliente trovato.':'Nessun cliente ancora: si aggiungono da soli quando li scrivi in un ticket o in un preventivo.'))])))};
 q.addEventListener('input',()=>{S.cliQ=q.value;draw()});draw();
 return E('div',{},E('div',{class:'row sp'},E('h2',{},'👥 Clienti'),E('div',{class:'row'},E('button',{class:'btn gh sm',onclick:()=>{S.tab='tix';render()}},'← Ticket'),E('button',{class:'btn sm',onclick:()=>cliEdit({nome:'',tipo:''},true)},'+ Nuovo cliente'),E('button',{class:'btn gh sm',onclick:()=>cliEdit({nome:'',tipo:'reseller'},true)},'+ Reseller'))),tabs,q,box)}
/* tocco su un cliente: scheda con i dati e «Apri» (la modifica completa) */
function cliPv(c,fin,kids){pvSheet((c.tipo==='reseller'?'🤝 ':'')+c.nome,c.tipo==='reseller'?'Reseller':fin(c)?'Cliente finale di '+c.rsl:cliTodo(c)?'⚠️ Da completare':ctN(c.tipo),[
  c.tipo==='reseller'?['Clienti finali',String(kids(c).length)]:null,['Ticket',c.nt?String(c.nt):'Nessuno'],['Indirizzo',cliAddr(c)],['Telefono',c.tel||''],['Email',c.email||''],['P. IVA',c.piva||''],['Referente',c.ref||'']],['Apri',()=>cliEdit(c)])}
/* ricerca dati cliente (stessa funzione cerca-azienda dei preventivi): dal nome o dalla partita IVA */
const cercaAz=q=>{if(!window.ptpCerca)throw new Error('ricerca non disponibile');return window.ptpCerca(q)};
const cliSplit=x=>{let s=String(x||'').replace(/\s*\n\s*/g,', ').replace(/\s+/g,' ').replace(/(,\s*)+/g,', ').replace(/^[,\s]+|[,\s]+$/g,''),cap='',prov='';
 const m=s.match(/\b(\d{5})\b/);if(m)cap=m[1];const p=s.match(/\(([A-Za-z]{2})\)$/)||(cap&&s.match(new RegExp(cap+'\\s+\\S.*?\\s+([A-Za-z]{2})$')));
 if(p){prov=p[1].toUpperCase();s=s.replace(/\s*\(?[A-Za-z]{2}\)?$/,'')}return{legale:s,cap,prov}};
function cliEdit(c,isNew,opt){opt=opt||{};const o=c.nome,F={},inp=(k,lb,ph,ty)=>(F[k]=E('input',{type:ty||'text',value:c[k]||'',placeholder:ph||''}),E('label',{class:'f'},E('span',{},lb),F[k]));
 const tp=E('select',{},opts([['','— scegli —'],...CTIPI.map(x=>[x[0],x[1]])],ctN(c.tipo)?c.tipo:(!isNew&&c.piva?'azienda':''))),nl=E('span',{}),
  rsL=(S.cli?.l||[]).filter(x=>x.tipo==='reseller'&&cliKey(x.nome)!==cliKey(o)).map(x=>x.nome),
  rs=E('select',{},opts([['','Nessun reseller (cliente diretto)'],...[...new Set([...rsL,...(c.rsl&&!rsL.some(n=>cliKey(n)===cliKey(c.rsl))?[c.rsl]:[])])].map(n=>[n,'🤝 '+n])],c.rsl||'')),rsF=fld('Appartiene a',rs);
 const rows={nome:inp('nome','',''),piva:inp('piva','Partita IVA','11 cifre'),cf:inp('cf','Codice fiscale',''),legale:inp('legale','Indirizzo (via, numero, città)','Es. Via Roma 1, Pavia'),cap:inp('cap','CAP',''),prov:inp('prov','Provincia','Es. PV'),
  esecutiva:inp('esecutiva','Indirizzo per gli interventi (se diverso)','Es. Via Po 5, Voghera'),ref:inp('ref','Referente',''),tel:inp('tel','Telefono','','tel'),email:inp('email','Email','','email'),sdi:inp('sdi','Codice SDI o PEC','')};
 rows.nome.firstChild.replaceWith(nl);
 const sMsg=E('p',{class:'mu',style:'margin:4px 0'}),sRes=E('div',{style:'display:flex;flex-direction:column;gap:6px'}),
  put=(k,v)=>{if(v){F[k].value=v;F[k].dispatchEvent(new Event('input'))}},
  apply=r=>{const a=cliSplit(r.indirizzo);put('nome',r.nome);put('piva',r.piva);put('legale',a.legale);put('cap',a.cap);put('prov',a.prov);put('sdi',r.sdi);if(r.pec&&!F.email.value)put('email',r.pec);
   if(!tp.value){tp.value='azienda';upd()}sRes.textContent='';sMsg.textContent='✅ Dati trovati'+(r.fonte?' ('+r.fonte.replace(/ *\(.*$/,'')+')':'')+'. Controlla che siano giusti e aggiungi telefono e referente se servono.'},
  sBtn=E('button',{type:'button',class:'btn gh',onclick:async()=>{const pi=F.piva.value.replace(/\D/g,''),nm=F.nome.value.trim(),qq=pi.length===11?pi:nm;sRes.textContent='';
   if(qq.length<3){sMsg.textContent='Scrivi il nome della ditta (almeno 3 lettere) o la partita IVA, poi tocca «Cerca dati».';return}
   sBtn.disabled=true;sBtn.textContent='Cerco…';sMsg.textContent='Cerco «'+qq+'»…';
   try{const d=await cercaAz(qq),R=d.risultati||[];if(!R.length){sMsg.textContent=d.nota||'Nessun risultato. Prova con la partita IVA.';return}
    if(R.length===1&&R[0].punteggio>=0.8)return apply(R[0]);
    sMsg.textContent=(d.nota?d.nota+' ':'Ho trovato più risultati: ')+'Tocca quello giusto.';
    R.forEach(r=>sRes.appendChild(E('button',{type:'button',class:'btn gh',style:'text-align:left;white-space:normal;line-height:1.35',onclick:()=>apply(r)},(r.nome||'(nome non disponibile)')+(r.piva?' · P.IVA '+r.piva:'')+(r.indirizzo?' · '+r.indirizzo.replace(/\s*\n\s*/g,', '):''))))}
   catch(e){sMsg.textContent='Ricerca non riuscita: '+(e?.message||e)+'. Puoi scrivere i dati a mano.'}
   finally{sBtn.disabled=false;sBtn.textContent='🔎 Cerca dati'}}},'🔎 Cerca dati'),
  srch=E('div',{class:'f'},sBtn,sMsg,sRes);
 sMsg.textContent='Scrivi il nome della ditta o la partita IVA e tocca «Cerca dati»: indirizzo, CAP e provincia si compilano da soli.';
 const upd=()=>{const pv=tp.value==='privato';nl.textContent=pv?'Nome e cognome':'Ragione sociale';['piva','ref','sdi'].forEach(k=>rows[k].style.display=pv?'none':'');srch.style.display=pv?'none':'';rsF.style.display=tp.value==='reseller'?'none':''};tp.addEventListener('change',upd);upd();
 if(opt.auto&&window.ptpCerca&&F.nome.value.trim().length>=3)queueMicrotask(()=>sBtn.click());
 modal(isNew?'+ Nuovo cliente':'👥 '+o,E('div',{},c.nuovo?E('p',{class:'mu'},'⚠️ Cliente scritto in un ticket: scegli il tipo e completa i dati, poi Salva.'):null,fld('Tipo di cliente',tp),rsF,rows.nome,srch,...Object.values(rows).filter(x=>x!==rows.nome)),
  [!isNew?E('button',{class:'btn gh',onclick:()=>cliHist(o)},'📂 Storico'):null,!isNew?E('button',{class:'btn gh er',onclick:()=>cliDel(c)},'Elimina'):null,cancel(),
   E('button',{class:'btn',onclick:async ev=>{const v={};for(const k in F)v[k]=F[k].value.replace(/\s+/g,' ').trim();v.prov=v.prov.toUpperCase();
    if(!v.nome)return toast('Scrivi il nome del cliente');if(!tp.value&&!opt.done)return toast('Scegli se è privato, azienda o reseller');
    if(isInt(v.nome))return toast('È la tua ditta: per i lavori interni usa la spunta «🏠 Lavoro interno» nel ticket');
    if(v.piva&&tp.value!=='privato'&&v.piva.replace(/\D/g,'').length!==11&&!confirm('La partita IVA italiana ha 11 cifre. Salvo lo stesso?'))return;
    if(tp.value==='privato'){v.piva='';v.ref='';v.sdi=''}
    v.rsl=tp.value==='reseller'?'':rs.value;
    ev.currentTarget.disabled=true;if(await cliPut(isNew?'':o,{tipo:tp.value,...v})&&(!opt.done||(opt.done(v.nome),1)))toast(v.rsl&&cliKey(v.rsl)!==cliKey(c.rsl)?'Cliente salvato sotto '+v.rsl+' ✅':c.rsl&&!v.rsl&&!isNew?'Cliente spostato tra i clienti diretti ✅':'Cliente salvato ✅');else ev.currentTarget.disabled=false}},'Salva')])}
/* toglie il cliente dall'elenco. Ticket e preventivi già fatti non si toccano: il nome resta scritto lì e lo storico si legge ancora */
function cliDel(c){const o=c.nome,nt=c.nt||0;
 ask('Togliere «'+o+'» dall\'elenco clienti?'+(c.tipo==='reseller'?' I suoi clienti finali diventano clienti diretti.':'')+(nt?' I suoi '+(nt===1?'1 ticket resta':nt+' ticket restano')+' com\'erano, col nome scritto, e anche i preventivi. Se gli fai un ticket nuovo, il cliente ricompare.':' I suoi preventivi restano.'),async()=>{
  if(nt){const h=await cliHid();if(!h)return toast('Senza internet: riprova più tardi');const k=cliKey(o);
   if(!await run(db.doc('prev/clienti-nascosti').set({v:[...h.filter(x=>x.k!==k),{k,at:Date.now()}]})))return}
  if(c.nuovo){S.cli=null;render();toast('Cliente tolto dall\'elenco')}else if(await cliPut(o,null))toast('Cliente tolto dall\'elenco')})}
/* scrive un cliente nell'archivio (rilegge prima, così non cancella le modifiche fatte nel frattempo dai preventivi). val=null lo toglie */
async function cliPut(old,val){const r=db.doc('prev/clienti');let a;try{const v=(await r.get()).data()?.v;a=Array.isArray(v)?v.slice():[]}catch(e){err(e);return false}
 const ko=cliKey(old),i=ko?a.findIndex(x=>cliKey(x?.nome)===ko):-1;
 if(val&&a.some((x,j)=>j!==i&&cliKey(x?.nome)===cliKey(val.nome))){toast('Esiste già un cliente con questo nome');return false}
 const wasR=i>=0&&a[i]?.tipo==='reseller';
 if(!val){if(i>=0)a.splice(i,1)}else if(i>=0)a[i]={...a[i],...val};else a.push(val);
 // reseller rinominato: i suoi clienti finali lo seguono; reseller tolto (o non più reseller): diventano clienti diretti
 if(wasR&&ko)a.forEach((x,j)=>{if(x&&cliKey(x.rsl)===ko)a[j]=val&&val.tipo==='reseller'?{...x,rsl:val.nome}:{...x,rsl:''}});
 if(!await run(r.set({v:a})))return false;close();S.cli=null;clReset();render();return true}
/* all'uscita il lavoro in corso sui ticket va in pausa da solo (il ticket può durare più giorni);
   all'entrata del giorno dopo l'app chiede se riprenderlo */
async function clkPauseAll(){const l=Object.values(S.tix).filter(t=>t.status!=='Fatto'&&t.clk?.[uid]?.on);for(const t of l){try{await db.doc('tix/'+t.id).update({clk_do:'pause'})}catch(e){}}
 if(l.length)setTimeout(()=>toast('⏸ Lavoro in pausa fino a domani: '+l.map(t=>t.title).join(', ')),1600);return l.length}
function clkResume(){if($('#ov')||seen('riprendi'))return;const l=Object.values(S.tix).filter(t=>t.status!=='Fatto'&&t.clk?.[uid]&&!t.clk[uid].on&&!t.clk[uid].end).sort(tSort);if(!l.length)return;seen('riprendi',1);
 modal('⏸ Lavori in pausa',E('div',{},E('p',{},l.length>1?'Questi lavori sono in pausa. Vuoi riprenderne uno?':'Questo lavoro è in pausa. Vuoi riprenderlo?'),
  ...l.map(t=>E('div',{class:'row',style:'align-items:center;margin:6px 0'},E('span',{style:'flex:1'},E('b',{},t.title),E('span',{class:'mu'},' · fatto finora '+fmtMin(Math.round(clkMs(t.clk[uid])/60000)))),E('button',{class:'btn ok sm',onclick:()=>{close();clkDo(t,'start')}},'▶ Riprendi')))),
  [E('button',{class:'btn gh',onclick:close},'Più tardi')])}
function clkCard(t){const cs=t.clk||{},me=cs[uid],open=t.status!=='Fatto'&&canRep(t),oth=Object.keys(cs).filter(k=>k!==uid);
 if(!open&&!Object.keys(cs).length)return null;
 const live=[],sp=(c,f)=>{const e=E('b',{style:'font-variant-numeric:tabular-nums'},f(c));if(c?.on)live.push(()=>e.textContent=f(c));return e},
  tot=E('b',{},fmtMin(clkMin(t))),btn=(l,a,k)=>E('button',{class:'btn sm'+(k?' '+k:''),onclick:()=>clkDo(t,a)},l),
  card=E('div',{class:'card clkc',style:'margin:8px 0'},E('span',{class:'mu'},'⏱️ Cronometro'),
   open?E('div',{class:'row',style:'margin:6px 0 0;align-items:center'},E('span',{},sp(me,c=>hms(clkMs(c)))),
    E('span',{class:'mu'},me?'· '+clkSt(me):''),
    ...(me?.on?[btn('⏸ Pausa','pause','gh'),btn('⏹ Fine lavori','stop','ok')]:me&&!me.end?[btn('▶ Riprendi','start'),btn('⏹ Fine lavori','stop','ok')]:[btn(me?'▶ Riprendi':'▶ Avvio lavori','start')])):null,
   ...(open?oth:Object.keys(cs)).map(k=>E('div',{class:'mu'},nm(k)+': ',sp(cs[k],c=>fmtMin(Math.round(clkMs(c)/60000))),' · '+clkSt(cs[k]))),
   Object.keys(cs).length>1||!open?E('div',{style:'margin-top:4px'},E('span',{class:'mu'},'Totale ore: '),tot):null);
 if(live.length){const iv=setInterval(()=>{if(!card.isConnected)return clearInterval(iv);live.forEach(f=>f());tot.textContent=fmtMin(clkMin(t))},1000)}
 return card}
/* righe del materiale: voce dal listino (o scritta a mano), quantità e seriali. Usate al completamento e durante il lavoro. */
function matEd(start,voci){const rows=E('div',{}),byL=new Map(voci.map(v=>[v.l,v])),dl=E('datalist',{id:'lstv'},voci.map(v=>E('option',{value:v.l}))),
 add=m=>{m=m||{};const d=E('input',{placeholder:voci.length?'Cerca nel listino o scrivi':'Materiale (es. cavo di rete)',value:m.d||'',list:'lstv',style:'flex:1',autocomplete:'off'}),
   q=E('input',{placeholder:'Q.tà',value:m.q||'',style:'width:70px'}),sn=E('input',{placeholder:'Seriali (facoltativi, separati da virgola)',value:m.sn||'',style:'width:100%;font-size:14px'}),
   row=E('div',{class:'mat',style:'margin:0 0 10px;padding-bottom:8px;border-bottom:1px solid var(--bd)'},
    E('div',{class:'row',style:'margin:0 0 4px;flex-wrap:nowrap'},d,q,E('button',{class:'btn gh sm',title:'Togli riga',onclick:()=>row.remove()},'✕')),sn);
   row._v=()=>{const l=d.value.trim(),v=byL.get(l);return{d:l,q:q.value.trim(),sn:sn.value.trim(),c:v?v.c:(m.d===l?m.c||'':'')}};
   d.onchange=()=>{const v=byL.get(d.value.trim());if(v&&!q.value)q.value='1'+(v.um&&v.um!=='pz'?' '+v.um:'')};
   rows.append(row);return d};
 (start&&start.length?start:[{}]).forEach(m=>add(m));
 return{dl,rows,add,get:()=>[...rows.querySelectorAll('.mat')].map(x=>x._v()).filter(x=>x.d).map(x=>{const o={d:x.d,q:x.q};if(x.sn)o.sn=x.sn;if(x.c)o.c=x.c;return o})}}
async function doneModal(t){const r=t.rep||{},done=t.status==='Fatto',cm=clkMin(t),pm=r.min||(!done&&cm)||0,voci=await lstVoci(),
 ed=matEd((r.mat||[]).length?r.mat:(t.matPrev||[]),voci),rows=ed.rows,dl=ed.dl,addRow=ed.add,
 hh=E('input',{type:'number',min:0,max:999,inputmode:'numeric',placeholder:'0',value:pm?Math.floor(pm/60):'',style:'width:70px'}),
 mm=E('input',{type:'number',min:0,max:59,step:5,inputmode:'numeric',placeholder:'0',value:pm?pm%60:'',style:'width:70px'}),
 ln=E('input',{type:'url',placeholder:'Incolla qui il link della pagina',value:r.link||'',style:'width:100%'}),
 no=E('textarea',{rows:2,placeholder:'Note sul lavoro (facoltative)'},r.note||''),
 lv=E('textarea',{rows:3,placeholder:'Cosa hai fatto (va nel rapporto per il cliente)'},r.lav||''),
 msg=E('p',{style:'color:#e00018;margin:0'});
 // domanda obbligatoria: hai usato materiale? (con «No» resta scritto che non è stato usato: rep.noMat)
 let mq=r.noMat?'no':(r.mat||[]).length||(t.matPrev||[]).length?'si':null;
 const matBox=E('div',{class:'f'},E('span',{},'Materiale usato'+(!(r.mat||[]).length&&(t.matPrev||[]).length?' (dal preventivo: correggi se serve)':'')),rows,E('button',{class:'btn gh sm',onclick:()=>addRow().focus()},'➕ Aggiungi materiale')),
  mqB=E('div',{class:'ch'}),mqD=()=>{mqB.replaceChildren(...[['si','Sì'],['no','No']].map(([v,l])=>E('button',{type:'button',class:mq===v?'on':'',onclick:()=>{mq=v;mqD()}},l)));matBox.style.display=mq==='si'?'':'none'};mqD();
 let zero0=false;
 const save=()=>{const h=+hh.value||0,m=+mm.value||0,min=h*60+m,link=ln.value.trim();
  if(h<0||m<0||m>59||h>999||!Number.isInteger(h)||!Number.isInteger(m)){msg.textContent='Controlla le ore di lavoro.';return}
  if(link&&!okLink(link)){msg.textContent='Il link della pagina OneNote deve iniziare con https://';return}
  if(!mq){msg.textContent='Rispondi alla domanda «Hai usato materiale?».';return}
  if(!min&&!zero0){zero0=true;msg.textContent='Non hai scritto le ore di lavoro. Se è giusto così (per esempio un sopralluogo veloce) premi di nuovo.';hh.focus();return}
  const mat=mq==='no'?[]:ed.get(),lav=lv.value.trim(),
   u={rep:{mat,min,link,note:no.value.trim(),...(lav?{lav}:{}),by:uid,at:Date.now(),...(mq==='no'?{noMat:true}:{})}};
  if(mq==='si'&&!mat.length){msg.textContent='Scrivi il materiale usato, oppure rispondi «No».';return}
  if(!done){u.status='Fatto';u.doneAt=Date.now();if((t.chk||[]).some(x=>!x.done))u.chk=t.chk.map(x=>x.done?x:{...x,done:true,by:uid,at:Date.now()})}
  if(r.cli)u.rep.cli=r.cli;if(r.inv)u.rep.inv=r.inv;                 // dati del cliente e invio del rapporto restano
  run(db.doc('tix/'+t.id).update(u));close();toast(done?'Materiale e ore salvati':'Ticket completato: spostato in Archivio 🗄');return{...t,...u}},
  send=()=>{const x=save();if(x)setTimeout(()=>tixSend(x),50)};
 const nChk=done?0:(t.chk||[]).filter(x=>!x.done).length;
 modal((done?'🧰 ':'✓ Completa · ')+t.title,E('div',{},dl,nChk?E('p',{class:'mu',style:'margin:0 0 8px'},'☑ '+(nChk>1?nChk+' parti non sono ancora spuntate: verranno segnate come fatte.':'1 parte non è ancora spuntata: verrà segnata come fatta.')):null,
  fld('Lavorazioni eseguite',lv),
  E('div',{class:'q'},E('b',{},'Hai usato materiale?'),mqB),matBox,
  E('div',{class:'f'},E('span',{},'Ore di lavoro'+(!r.min&&!done&&cm?' (dal cronometro: correggi se serve)':'')),E('div',{class:'row',style:'margin:0'},hh,'ore',mm,'minuti'),
   t.clk&&Object.keys(t.clk).length?E('div',{class:'mu',style:'font-size:13px;margin-top:4px'},'⏱️ Cronometro: '+clkTxt(t.clk,1)+(Object.keys(t.clk).length>1?' · totale '+fmtMin(cm):'')):null),
  fld('Pagina OneNote (facoltativa)',ln),E('p',{class:'mu',style:'margin:-6px 0 10px;font-size:13px'},'In OneNote: tasto destro sulla pagina → «Copia collegamento alla pagina», poi incolla qui.'),
  fld('Note',no),msg),
  [E('button',{class:'btn gh',onclick:close},'Annulla'),done?null:E('button',{class:'btn gh',onclick:send},'📄 Completa e invia PDF'),E('button',{class:'btn ok',onclick:save},done?'Salva':'✓ Completa')])}
/* durante il lavoro (ticket non ancora chiuso): lavorazioni eseguite (rep.lav) e materiale con seriali (rep.mat).
   Si scrivono quando si vuole, dal lavoro in corso in Home o dal ticket: al completamento sono già compilati e vanno nel rapporto PDF.
   Prima di salvare si rilegge il ticket, così non si cancella quello che ha scritto un collega. */
const tixFresh=async t=>({...t,...((await db.doc('tix/'+t.id).get()).data()||{}),id:t.id});
async function repPatch(t,p){const f=await tixFresh(t),r={...(f.rep||{})};Object.keys(p).forEach(k=>p[k]===undefined?delete r[k]:r[k]=p[k]);
 return await run(db.doc('tix/'+t.id).update({rep:r}))?{...f,rep:r}:null}
const repBack=(o,x)=>{if(o&&o.back&&x)setTimeout(()=>tixDetail(x),60)};
async function lavModal(t,o){let f=t;try{f=await tixFresh(t)}catch(e){}
 const tx=E('textarea',{rows:7,placeholder:'Es. sostituito lo switch nel rack, configurato l\'access point del piano terra…'},f.rep?.lav||''),
  sv=E('button',{class:'btn ok',onclick:async()=>{sv.disabled=true;close();const x=await repPatch(t,{lav:tx.value.trim()||undefined});if(x)toast('✍️ Lavorazioni salvate');repBack(o,x)}},'💾 Salva');
 modal('✍️ Lavorazioni · '+(t.title||''),E('div',{},E('p',{class:'mu',style:'margin:0 0 8px'},'Scrivi cosa hai fatto. Puoi tornare ad aggiungere righe quando vuoi: va nel rapporto per il cliente.'),tx),[cancel(),sv]);
 setTimeout(()=>{tx.focus();tx.selectionStart=tx.selectionEnd=tx.value.length},60)}
async function matModal(t,o){let f=t;try{f=await tixFresh(t)}catch(e){}const r=f.rep||{},pre=!(r.mat||[]).length&&(f.matPrev||[]).length,voci=await lstVoci(),ed=matEd(pre?f.matPrev:(r.mat||[]),voci),
  sv=E('button',{class:'btn ok',onclick:async()=>{sv.disabled=true;const mat=ed.get();close();const x=await repPatch(t,{mat,noMat:undefined});if(x)toast(mat.length?'📦 Materiale salvato ('+mat.length+(mat.length>1?' righe)':' riga)'):'📦 Materiale tolto');repBack(o,x)}},'💾 Salva');
 modal('📦 Materiale · '+(t.title||''),E('div',{},ed.dl,
  E('p',{class:'mu',style:'margin:0 0 8px'},(pre?'Materiale previsto dal preventivo: correggi se serve. ':'')+'Cerca nel listino o scrivi il materiale; i seriali vanno nella riga sotto, separati da virgola.'),
  ed.rows,E('button',{class:'btn gh sm',onclick:()=>ed.add().focus()},'➕ Aggiungi materiale')),[cancel(),sv])}
/* rapporto di intervento in PDF (senza prezzi) da mandare al cliente: gratis, con le app di posta del telefono/computer.
   Nome ed email del cliente restano nel ticket (rep.cli) e l'invio viene segnato (rep.inv), così la volta dopo sono già scritti. */
const canShareF=(()=>{try{return!!(navigator.canShare&&navigator.share&&navigator.canShare({files:[new File(['x'],'p.pdf',{type:'application/pdf'})]}))}catch(e){return false}})();
async function tixCli(t){const r=t.rep||{};if(r.cli&&(r.cli.nome||r.cli.email))return r.cli;const pc=(t.chk||[]).find(x=>x.cli?.email)?.cli;if(pc)return pc;if(t.cliente)return t.cliente;
 if(isA()&&t.preventivo?.id)try{const c=(await db.doc('prevq/'+t.preventivo.id).get()).data()?.cliente;if(c)return{nome:c.nome||'',email:c.email||''}}catch(e){}
 return{nome:'',email:''}}
async function tixSend(t,o){const c=await tixCli(t),r=t.rep||{},az=cf().name,
 cn=E('input',{value:c.nome||'',placeholder:'Nome del cliente'}),em=E('input',{type:'email',value:c.email||'',placeholder:'nome@cliente.it'}),
 sb=E('input',{value:('Rapporto di intervento – '+(t.part?t.part+' · ':'')+(t.title||'')).slice(0,150)}),
 tx=E('textarea',{rows:7},'Gentile '+(c.nome||'cliente')+',\n\nin allegato il rapporto dell\'intervento del '+new Date(t.doneAt||r.at||Date.now()).toLocaleDateString('it-IT')+(t.title?' («'+t.title.replace(/\s+/g,' ')+'»)':'')+'.\n\nRestiamo a disposizione per qualsiasi chiarimento.\n\nCordiali saluti'+(az?'\n'+az:'')),
 pdf=()=>tixPdf(t,{nome:cn.value.trim(),email:em.value.trim()}),
 file=()=>new File([pdf()],tixPdfName(t),{type:'application/pdf'}),
 down=()=>{const a=E('a',{href:URL.createObjectURL(file()),download:tixPdfName(t)});document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},4000)},
 mark=via=>{const cli={nome:cn.value.trim(),email:em.value.trim()};if(o?.mark)return o.mark(via,cli);const u={rep:{...r,cli}};if(via)u.rep.inv={at:Date.now(),a:cli.email,via,by:uid};run(db.doc('tix/'+t.id).update(u))};
 modal('📄 Rapporto di intervento',E('div',{},
  E('p',{class:'mu',style:'margin:0 0 8px;font-size:13px'},(t.part?'Rapporto solo di questa parte del ticket. ':'')+'PDF senza prezzi: lavoro svolto, ore, materiale con seriali, note e spazio per le firme.'+(r.inv?.at?' Già inviato il '+fmtI(r.inv.at)+(r.inv.a?' a '+r.inv.a:'')+'.':'')),
  fld('Cliente',cn),fld('Email del cliente',em),fld('Oggetto',sb),fld('Testo',tx)),
  [...(canShareF?[E('button',{class:'btn ok',onclick:async()=>{try{await navigator.share({files:[file()],title:sb.value,text:tx.value});mark('condivisione');close();toast('Rapporto inviato')}catch(e){if(e&&e.name!=='AbortError')toast('Condivisione non riuscita: usa «Email»')}}},'📤 Condividi')]:[]),
   E('button',{class:'btn'+(canShareF?'':' ok'),title:'Si apre la posta con il testo già scritto; il PDF si scarica e va allegato',onclick:()=>{down();const u='mailto:'+encodeURIComponent(em.value.trim()).replace(/%40/g,'@')+'?subject='+encodeURIComponent(sb.value)+'&body='+encodeURIComponent(tx.value);setTimeout(()=>{location.href=u},600);mark('email');close();toast('PDF scaricato: allegalo alla email che si apre')}},'✉️ Email'),
   E('button',{class:'btn gh',onclick:()=>{down();mark('');toast('PDF scaricato')}},'⬇️ Scarica PDF'),
   E('button',{class:'btn gh',onclick:close},'Chiudi')])}

/* ticket scaduti: se non è segnato «Fatto» entro la scadenza (fine giornata = orario di uscita della ditta,
   o fine dell'intervento se finisce dopo) arriva la notifica e l'app chiede cosa fare: ripianificare al giorno
   lavorativo successivo, scegliere un'altra data, segnarlo fatto, modificarlo o cancellarlo */
const lateAt=t=>{const o=cf().out;if(!t.time)return t.due+' '+o;const m=Math.min(1439,mn(t.time)+tdur(t)),e=pad(Math.floor(m/60))+':'+pad(m%60);return t.due+' '+(e>o?e:o)},
 isLate=t=>t.status!=='Fatto'&&!Object.values(t.clk||{}).some(c=>c&&c.on)&&/^\d{4}-\d{2}-\d{2}$/.test(t.due||'')&&lateAt(t)<=today()+' '+hm(new Date()),
 canMove=t=>tEd(t)||(t.assignees||[]).includes(uid),
 lateSnz=v=>{try{if(v)localStorage.setItem('late_snz',JSON.stringify(v));return JSON.parse(localStorage.getItem('late_snz')||'{}')}catch(e){return v||{}}};
const lateGone=new Set(),lateSeen=new Set();
/* giorni di lavoro: almeno uno di «ps» lavora (niente festivi, riposo, ferie o malattia approvate).
   wdEnd = ultimo giorno contando n giorni di lavoro a partire da d0 (d0 conta sempre come primo) */
const isWd=(ps,d)=>ps.some(u=>sch(u,d)&&!reqsOn(u,d).some(q=>q.status==='approved'&&!hrly(q)));
function wdEnd(ps,d0,n){let d=d0;for(let k=1,i=0;k<n&&i<400;i++){d=addD(d,1);if(isWd(ps,d))k++}return d}
/* primo giorno lavorativo dopo la scadenza (non prima di oggi): niente festivi, giorni di riposo, ferie o malattia approvate */
function nextWd(t){const T=today(),now=hm(new Date()),ps=people(t),away=(u,d)=>reqsOn(u,d).some(q=>q.status==='approved'&&!hrly(q));
 let d=addD(t.due,1);if(d<T)d=T;
 for(let i=0;i<120;i++,d=addD(d,1)){if(d===T&&now>=cf().out)continue;if(ps.some(u=>sch(u,d)&&!away(u,d)))return d}
 return addD(T,1)}
function lateList(){const T=today(),z=lateSnz();return Object.values(S.tix).filter(t=>mineT(t,uid)&&isLate(t)&&!lateGone.has(t.id+'@'+t.due)&&z[t.id]!==t.due+'@'+T).sort(tSort)}
/* all'apertura dell'app (e quando ci si torna): mostra solo i ticket scaduti non ancora mostrati */
function lateCheck(){if(!uid||$('#ov'))return false;const l=lateList().filter(t=>!lateSeen.has(t.id+'@'+t.due));if(!l.length)return false;lateModal(l);return true}
function lateModal(l){l=l||lateList();if(!l.length){close();return}l.forEach(t=>lateSeen.add(t.id+'@'+t.due));
 const T=today(),again=()=>{const r=lateList();r.length?lateModal(r):close()},
  later=()=>{const z=lateSnz();for(const k in z)if(!k||String(z[k]).slice(-10)<T)delete z[k];l.forEach(t=>z[t.id]=t.due+'@'+T);lateSnz(z);close();toast('Te lo richiedo domani')},
  /* ext = «un giorno in più» (resta il primo giorno, si aggiunge fino a d); altrimenti «continua il d» (solo quel giorno).
     I giorni in cui ci avete già lavorato restano comunque nel calendario (dai lavori registrati). */
  mv=async(t,d,ext)=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(d||''))return toast('Scegli la data');
   const pt=ext?{dal:tStart(t),due:d}:{due:d,...(t.dal?{dal:''}:{})};if(ext&&tEd(t)&&!tMulti(t)&&(+t.dur||60)<480)pt.dur=480;
   const n={...t,...pt},cs=Object.values(S.tix).filter(o=>o.id!==t.id&&o.status!=='Fatto'&&people(o).some(p=>people(n).includes(p))&&tDays(n).some(x=>x>t.due&&tOn(o,x))&&(isOv(n,o)||!n.time||!o.time||(+n.dur||60)>=480||(+o.dur||60)>=480));
   const go=async(sh)=>{const k=t.id+'@'+t.due;lateGone.add(k);try{await db.doc('tix/'+t.id).update(pt)}catch(e){lateGone.delete(k);return err(e)}
    let ok=0,no=[];if(sh){const fin=n.due;for(const o of sh){if(!canMove(o)){no.push(o.title);continue}const d0=nextWd({...o,due:fin}),op=tMulti(o)?{dal:d0,due:wdEnd(people(o),d0,tDays(o).length)}:{due:d0};
     try{await db.doc('tix/'+o.id).update(op);ok++}catch(e){no.push(o.title)}}}
    toast('«'+t.title+'» '+(ext?'esteso fino a ':'continua il ')+fmtD(pt.due)+(ok?' · '+ok+' altri spostati dopo':'')+(no.length?' · non spostati: '+no.join(', '):''));again()};
   if(!cs.length)return go();
   // si accavalla con altri ticket: decide l'utente
   modal('⛔ Si accavalla con altri ticket',E('div',{},E('p',{style:'margin-top:0'},'«'+t.title+'» '+(ext?'fino a ':'il ')+fmtD(n.due)+' si accavalla con:'),
     ...cs.slice(0,8).map(o=>E('div',{class:'mu',style:'margin:4px 0'},'• '+fmtR(o,1)+' · '+o.title+((o.assignees||[]).length?' · 👤 '+o.assignees.map(nm).join(', '):''))),cs.length>8?E('div',{class:'mu'},'… e altri '+(cs.length-8)):null,
     E('p',{class:'mu'},'Cosa vuoi fare?')),
    [E('button',{class:'btn gh',onclick:()=>lateModal(l)},'Indietro'),E('button',{class:'btn gh',onclick:()=>go()},'Tienili tutti'),E('button',{class:'btn ok',onclick:()=>go(cs)},'➡️ Sposta gli altri dopo')])},
  card=t=>{const nd=nextWd(t),mov=canMove(t),ed=tEd(t),wk=Object.keys(wkDays()).includes(t.id)||Object.values(t.clk||{}).some(c=>c&&c.ms>0);
   return E('div',{class:'card',style:'margin:8px 0'},E('b',{},t.title),
    E('div',{class:'mu'},(tMulti(t)?'Giorni: ':'Scadenza: ')+fmtR(t,2)+((t.assignees||[]).length?' · 👤 '+t.assignees.map(nm).join(', '):'')),
    wk?E('div',{class:'mu'},'🛠 Ci avete già lavorato: resta nel calendario nei giorni in cui ci siete stati.'):null,
    mov?E('div',{class:'row',style:'margin-top:6px'},E('button',{class:'btn ok sm',title:'Il lavoro non è finito: il primo giorno resta e si aggiunge un giorno',onclick:()=>mv(t,nd,1)},'➕ Un giorno in più · fino a '+fmtD(nd)),E('button',{class:'btn gh sm',onclick:()=>mv(t,nd)},'➡️ Continua il '+fmtD(nd)),E('button',{class:'btn gh sm',onclick:()=>postModal(t,again)},'🗓 Scegli la data')):null,
    E('div',{class:'row',style:'margin-top:6px'},E('button',{class:'btn gh sm',onclick:()=>doneModal(t)},'✓ È fatto'),
     ed?E('button',{class:'btn gh sm',onclick:()=>tixModal(t)},'✏️ Modifica'):null,
     ed?E('button',{class:'btn gh sm',onclick:()=>ask('Cancellare il ticket «'+t.title+'»?',()=>{lateGone.add(t.id+'@'+t.due);run(db.doc('tix/'+t.id).delete());if(t.audio&&voice)voice.del(t.audio.path).catch(()=>{});fotoDelAll(t);toast('Ticket cancellato');again()},'Cancella')},'🗑 Cancella'):null))};
 modal('⏰ '+(l.length===1?'Ticket scaduto':l.length+' ticket scaduti'),E('div',{},E('p',{class:'mu',style:'margin:0'},(l.length===1?'Non è stato segnato come fatto':'Non sono stati segnati come fatti')+' entro l\'ultimo giorno previsto. Cosa vuoi fare?'),...l.map(card)),
  [E('button',{class:'btn gh',onclick:later},'Più tardi')])}

/* 📅 POSTICIPA AL…: dal tocco sul ticket si apre subito il calendario del mese. Tocchi il giorno e «Sposta».
   Giorni grigi = non lavorativi (festivi, riposo, ferie); il numerino = impegni già presenti quel giorno.
   «Quanti giorni»: il lavoro occupa più giorni di lavoro di fila (8 ore al giorno); «➕ Estendi» se non è finito.
   Chi è assegnato cambia giorni e date; chi ha creato il ticket (o un Admin) anche l'ora e chi lo fa. */
const canPost=t=>t.status!=='Fatto'&&canMove(t);
function postModal(t,after){const T=today(),ed=tEd(t),s0=tStart(t),n0=tMulti(t)?tDays(t).length:1,
  base=t.due&&t.due>=T?t:{...t,due:addD(T,-1)},nd=nextWd(base),wk=addD(T,7),ext=t.due?nextWd(t):'';
 let sel=nd,nn=n0,ym=sel.slice(0,7),open=false;
 const tm=ed?E('input',{type:'time',value:t.time||''}):null,ab=ed?asgBox(t):null,
  dt=ed?E('details',{class:'pasg',ontoggle:e=>{open=e.target.open}},E('summary',{},'👤 Cambia chi lo fa'),ab.el):null,
  cal=E('div',{class:'pcal'}),qk=E('div',{class:'pqk'}),go=E('button',{class:'btn ok pgo'}),
  nv=E('b',{class:'pnv'}),nb=E('div',{class:'pnn'},E('span',{},'Quanti giorni'),E('button',{type:'button',class:'btn gh sm','aria-label':'Un giorno in meno',onclick:()=>{if(nn>1){nn--;draw()}}},'−'),nv,E('button',{type:'button',class:'btn gh sm','aria-label':'Un giorno in più',onclick:()=>{if(nn<60){nn++;draw()}}},'+')),
  who=()=>{if(!open)return null;const g=ab.get(),same=(a,b)=>[...(a||[])].sort().join()===[...(b||[])].sort().join();return same(g.assignUsers,t.assignUsers)&&same(g.groups,t.groups)?null:g},
  pss=()=>{const g=who();return g?(g.assignees.length?g.assignees:[t.uid]):people(t)},
  end=()=>nn>1?wdEnd(pss(),sel,nn):sel,
  draw=()=>{const ps=pss(),e=end(),rg={dal:sel,due:e,assignees:ps,uid:t.uid},[y,m]=ym.split('-').map(Number),f=new Date(y,m-1,1),off=(f.getDay()+6)%7,n=new Date(y,m,0).getDate(),
    cnt=d=>Object.values(S.tix).filter(x=>x.id!==t.id&&x.status!=='Fatto'&&tOn(x,d)&&people(x).some(p=>ps.includes(p))).length,
    prev=ym>T.slice(0,7),mv=k=>{const d=new Date(y,m-1+k,1);ym=d.getFullYear()+'-'+pad(d.getMonth()+1);draw()};
   nv.textContent=nn;
   cal.replaceChildren(E('div',{class:'pch'},E('button',{class:'btn gh sm',disabled:!prev,'aria-label':'Mese prima',onclick:()=>mv(-1)},'‹'),E('b',{},MESI[m-1]+' '+y),E('button',{class:'btn gh sm','aria-label':'Mese dopo',onclick:()=>mv(1)},'›')),
    E('div',{class:'pgr'},...['L','M','M','G','V','S','D'].map(x=>E('i',{},x)),...Array.from({length:off},()=>E('span',{})),
     ...Array.from({length:n},(_,i)=>{const d=ym+'-'+pad(i+1),c=cnt(d),ok=d>=T||d===sel;
      return E('button',{type:'button',disabled:!ok,class:'pd'+(isWd(ps,d)?'':' off')+(d===T?' tdy':'')+(tOn(t,d)?' cur':'')+(d===sel?' on':nn>1&&d>sel&&tOn(rg,d)?' on rng':''),title:fmtD(d)+(c?' · '+c+' impegni':''),onclick:()=>{sel=d;draw()}},String(i+1),c?E('small',{},c):null)})));
   qk.replaceChildren(...[[nd,'Prossimo giorno di lavoro'],[addD(T,1),'Domani'],[wk,'Tra una settimana']].filter((x,i,a)=>a.findIndex(z=>z[0]===x[0])===i)
    .map(([d,l])=>E('button',{type:'button',class:'btn sm '+(d===sel&&!(sel===s0&&nn>n0)?'':'gh'),onclick:()=>{sel=d;nn=n0;ym=d.slice(0,7);draw()}},l+' · '+fmtD(d))),
    // il lavoro non è finito: stesso inizio, si aggiungono i giorni fino al prossimo giorno di lavoro
    ext?E('button',{type:'button',class:'btn sm '+(sel===s0&&nn>n0?'':'gh'),onclick:()=>{sel=s0;nn=tDays({...t,dal:s0,due:ext}).length;ym=ext.slice(0,7);draw()}},'➕ Estendi fino a '+fmtD(ext)):null);
   go.textContent='📅 '+(nn>1?'Dal '+fmtD(sel)+' al '+fmtD(e)+' · '+nn+' giorni':'Sposta a '+fmtD(sel))+(tm&&tm.value?' alle '+tm.value:'')};
 if(tm)tm.oninput=draw;if(dt)dt.addEventListener('change',draw);
 go.onclick=async()=>{const g=who(),e=end(),pt={due:e,dal:nn>1?sel:''};if(!t.dal&&nn<2)delete pt.dal;if(tm&&tm.value!==(t.time||''))pt.time=tm.value;if(g)Object.assign(pt,g);
  if(ed&&nn>1&&(+t.dur||60)<480)pt.dur=480;          // lavoro su più giorni: giornata intera (8 ore)
  if(!ovOk(tConf({...t,...pt},t.id)))return;if(t.due)lateGone.add(t.id+'@'+t.due);
  go.disabled=true;try{await db.doc('tix/'+t.id).update(pt)}catch(e){go.disabled=false;return err(e)}
  close();toast('«'+t.title+'» '+(nn>1?'dal '+fmtD(sel)+' al '+fmtD(e):'spostato a '+fmtD(sel))+(g?' · 👤 '+g.assignees.map(nm).join(', '):''));if(after)after()};
 draw();
 modal('📅 Posticipa al…',E('div',{},E('div',{class:'mu',style:'margin-bottom:6px'},E('b',{style:'color:var(--tx)'},t.title),E('br'),'Data attuale: '+(t.due?fmtR(t,2)+durT(t):'senza data')+((t.assignees||[]).length?' · 👤 '+t.assignees.map(nm).join(', '):'')),
  qk,cal,E('div',{class:'mu pleg'},E('span',{},E('i',{class:'pd on'}),' scelto'),E('span',{},E('i',{class:'pd cur'}),' data attuale'),E('span',{},E('i',{class:'pd off'}),' non lavorativo')),
  nb,E('p',{class:'mu',style:'margin:2px 0 8px'},'Più giorni = lo stesso lavoro occupa i giorni di lavoro di fila, 8 ore al giorno (salta festivi e riposi).'),
  tm?fld('Ora di inizio (facoltativa)',tm):null,dt,!ed?E('p',{class:'mu'},'Per cambiare chi lo fa chiedi a chi ha creato il ticket.'):null),
  [after?E('button',{class:'btn gh',onclick:after},'Indietro'):cancel(),go])}

/* FOTO DEI TICKET SU GOOGLE DRIVE (step16): le foto non occupano spazio su Supabase.
   Il Proprietario collega una volta il Google Drive della ditta con un piccolo script di Google (Apps Script, gratuito):
   link e chiave in settings/company (fotoUrl, fotoKey). Il telefono rimpicciolisce la foto (circa 300 KB), la mette in coda
   sul telefono (IndexedDB) e la invia allo script, che la salva in «Timbra foto»/<ticket>. Nel ticket resta solo l'elenco foto:[{id,at,by}].
   Senza internet la foto resta in coda e parte da sola al ritorno della rete. */
const FOTO_RX=/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/;
const fotoCfg=()=>{const c=S.settings.company||{};return FOTO_RX.test(c.fotoUrl||'')&&c.fotoKey?{u:c.fotoUrl,k:c.fotoKey}:null};
async function gdrive(op,o,c){c=c||fotoCfg();if(!c)throw new Error('Google Drive non è collegato: lo collega il Proprietario da Team → «📷 Foto su Drive»');let r,j;
 try{r=await fetch(c.u,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({...o,k:c.k,op}),...(typeof AbortSignal!=='undefined'&&AbortSignal.timeout?{signal:AbortSignal.timeout(90000)}:{})})}
 catch(e){throw Object.assign(new Error('Google Drive non risponde (internet assente o lento)'),{net:true})}
 try{j=await r.json()}catch(e){throw new Error('Google Drive ha risposto in modo strano: controlla che lo script sia pubblicato come «App web» con accesso «Chiunque»')}
 if(!j||j.error)throw new Error(j&&j.error||'errore sconosciuto');return j}
/* foto ridotta: lato lungo al massimo 1600 pixel, JPEG qualità 70% (si leggono targhette e scritte) */
async function fotoPrep(f){const im=await createImageBitmap(f),s=Math.min(1,1600/Math.max(im.width,im.height)),c=E('canvas');c.width=Math.max(1,Math.round(im.width*s));c.height=Math.max(1,Math.round(im.height*s));
 const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(im,0,0,c.width,c.height);return c.toDataURL('image/jpeg',.7).split(',')[1]}
/* coda delle foto sul telefono */
const FQ={p:null,open(){return this.p||(this.p=new Promise((ok,ko)=>{const r=indexedDB.open('ptp-foto-'+(window.PTP_DITTA||'x'),1);r.onupgradeneeded=()=>r.result.createObjectStore('q',{keyPath:'id'});r.onsuccess=()=>ok(r.result);r.onerror=()=>ko(r.error)}))},
 async tx(m,f){const d=await this.open();return new Promise((ok,ko)=>{const t=d.transaction('q',m),r=f(t.objectStore('q'));t.oncomplete=()=>ok(r.result);t.onerror=()=>ko(t.error)})},
 add(x){return this.tx('readwrite',s=>s.put(x))},all(){return this.tx('readonly',s=>s.getAll())},del(id){return this.tx('readwrite',s=>s.delete(id))}};
const fotoBoxes=new Set(),fotoRefresh=()=>fotoBoxes.forEach(f=>f.isConnected?f.re():fotoBoxes.delete(f));
let fotoRun=null;
function fotoFlush(){if(!uid||!db||!fotoCfg())return Promise.resolve(0);return fotoRun||(fotoRun=(async()=>{let n=0;try{for(const it of (await FQ.all()).sort((a,b)=>a.at-b.at)){
  const tk=(await db.doc('tix/'+it.t).get());if(!tk.exists){await FQ.del(it.id);continue}
  const j=await gdrive('up',{t:it.t,tt:it.tt,n:it.n,b:it.b}),cur=(await db.doc('tix/'+it.t).get()).data()||{};
  await db.doc('tix/'+it.t).update({foto:[...(Array.isArray(cur.foto)?cur.foto:[]),{id:j.id,at:it.at,by:it.by}]});await FQ.del(it.id);n++;fotoRefresh()}}
 catch(e){if(!e.net)toast('📷 Foto non inviata: '+e.message)}finally{fotoRun=null}fotoRefresh();if(n)toast('📷 '+(n>1?n+' foto salvate':'Foto salvata')+' su Google Drive');return n})())}
async function fotoAdd(t,files){files=[...(files||[])].filter(f=>f&&(/^image\//.test(f.type||'')||/\.(jpe?g|png|heic|webp)$/i.test(f.name||'')));if(!files.length)return;
 let k=0;for(const f of files){try{const b=await fotoPrep(f),at=Date.now()+k;await FQ.add({id:(crypto.randomUUID?crypto.randomUUID():String(at)+Math.random()),t:t.id,tt:t.title||'',n:'foto-'+ymd(new Date(at))+'-'+pad(new Date(at).getHours())+pad(new Date(at).getMinutes())+'-'+(++k)+'.jpg',b,at,by:uid})}catch(e){toast('📷 Foto non leggibile: '+(e.message||e))}}
 fotoRefresh();if(!navigator.onLine)toast('📴 Senza internet: le foto restano sul telefono e partono da sole quando torna la rete');return fotoFlush()}
/* miniature: si scaricano da Google Drive solo quando si apre il ticket, e restano in memoria finché l'app è aperta */
const fotoMem=new Map(),fotoGet=(id,op)=>{const k=op+id;if(!fotoMem.has(k))fotoMem.set(k,gdrive(op,{id}).then(j=>'data:'+(j.m||'image/jpeg')+';base64,'+j.b).catch(e=>{fotoMem.delete(k);throw e}));return fotoMem.get(k)};
async function fotoBig(id){modal('Foto',E('p',{class:'mu',id:'fbig'},'⏳ Scarico la foto da Google Drive…'),[cancel()]);try{const u=await fotoGet(id,'get'),p=document.getElementById('fbig');if(p)p.replaceWith(E('img',{src:u,style:'width:100%;border-radius:10px'}))}catch(e){const p=document.getElementById('fbig');if(p)p.textContent='⚠️ '+e.message}}
function fotoBox(t){const cfg=fotoCfg(),list=()=>Array.isArray((S.tix[t.id]||t).foto)?(S.tix[t.id]||t).foto:[];
 if(!cfg&&!list().length)return null;
 const canAdd=isA()||mineT(t,uid),box=E('div',{class:'fbox',style:'margin:8px 0'}),inp=E('input',{type:'file',accept:'image/*',multiple:true,style:'display:none',onchange:()=>{const f=[...inp.files];inp.value='';fotoAdd(S.tix[t.id]||t,f)}}),
  cam=E('input',{type:'file',accept:'image/*',capture:'environment',style:'display:none',onchange:()=>{const f=[...cam.files];cam.value='';fotoAdd(S.tix[t.id]||t,f)}});
 box.re=async()=>{const L=list(),wait=(await FQ.all().catch(()=>[])).filter(x=>x.t===t.id).length;
  box.replaceChildren(...[E('div',{class:'row sp',style:'align-items:center'},E('b',{},'📷 Foto'+(L.length?' ('+L.length+')':'')),cfg&&canAdd?E('span',{class:'row',style:'margin:0'},E('button',{class:'btn gh sm',onclick:()=>cam.click()},'📸 Scatta foto'),E('button',{class:'btn gh sm',onclick:()=>inp.click()},'🖼 Dalla galleria')):null),inp,cam,
   wait?E('div',{class:'mu'},'⏳ '+wait+(wait>1?' foto in attesa':' foto in attesa')+' di invio a Google Drive'+(navigator.onLine?'…':' (partono quando torna internet)')):null,
   L.length?E('div',{class:'fgrid',style:'display:flex;flex-wrap:wrap;gap:6px;margin-top:6px'},...L.map(f=>{const im=E('img',{alt:'Foto',title:fmtI(f.at)+' · '+nm(f.by),style:'width:84px;height:84px;object-fit:cover;border-radius:8px;background:#e5e7eb;cursor:pointer',onclick:()=>fotoBig(f.id)});
    if(cfg)fotoGet(f.id,'th').then(u=>{im.src=u}).catch(()=>{im.alt='⚠️';im.title='Foto non disponibile su Google Drive'});
    const del=cfg&&(isA()||t.uid===uid||f.by===uid)?E('button',{class:'btn gh sm',title:'Elimina foto',style:'position:absolute;top:2px;right:2px;padding:0 6px;background:#fff',onclick:()=>ask('Eliminare questa foto? Finisce nel cestino di Google Drive.',async()=>{try{await gdrive('del',{id:f.id}).catch(e=>{if(e.net)throw e});const cur=(await db.doc('tix/'+t.id).get()).data()||{};await db.doc('tix/'+t.id).update({foto:(cur.foto||[]).filter(x=>x.id!==f.id)});toast('Foto eliminata')}catch(e){err(e)}tixDetail(S.tix[t.id]||t)})},'✕'):null;
    return E('span',{style:'position:relative;display:inline-block'},im,del)})):!wait?E('div',{class:'mu'},'Nessuna foto.'):null].filter(Boolean))};
 fotoBoxes.add(box);box.re();return box}
/* collegamento del Google Drive della ditta (solo Proprietario): copia lo script, pubblicalo, incolla il link */
const fotoScript=k=>`// Timbra · foto dei ticket su Google Drive.
// Incolla tutto qui, salva, poi «Esegui il deployment» → «Nuovo deployment» → tipo «App web»,
// «Esegui come: Me», «Chi ha accesso: Chiunque». Le foto restano private nel tuo Drive, cartella «Timbra foto».
const CHIAVE = '${k}'; // chiave segreta: non condividerla
const CARTELLA = 'Timbra foto';
function doGet() { return risposta({ ok: true, info: 'Timbra foto: collegamento attivo' }); }
function doPost(e) {
  try {
    const q = JSON.parse(e.postData.contents);
    if (q.k !== CHIAVE) return risposta({ error: 'Chiave non valida: ricopia il codice da Timbra e pubblica di nuovo' });
    if (q.op === 'ping') return risposta({ ok: true, cartella: radice().getUrl() });
    if (q.op === 'up') {
      const blob = Utilities.newBlob(Utilities.base64Decode(q.b), 'image/jpeg', String(q.n || 'foto.jpg'));
      return risposta({ ok: true, id: sotto(String(q.t), String(q.tt || '')).createFile(blob).getId() });
    }
    if (q.op === 'spazio') { // spazio usato: tutto il Drive e le foto di Timbra
      const fs = radice().getFolders(); let n = 0, b = 0;
      while (fs.hasNext()) { const it = fs.next().getFiles(); while (it.hasNext()) { const x = it.next(); if (!x.isTrashed()) { n++; b += x.getSize(); } } }
      return risposta({ ok: true, usato: DriveApp.getStorageUsed(), limite: DriveApp.getStorageLimit(), foto: n, fotoB: b });
    }
    const f = mia(q.id);
    if (q.op === 'th' || q.op === 'get') {
      let b = null;
      if (q.op === 'th') try { b = f.getThumbnail(); } catch (x) {}
      if (!b) b = f.getBlob();
      return risposta({ ok: true, m: b.getContentType() || 'image/jpeg', b: Utilities.base64Encode(b.getBytes()) });
    }
    if (q.op === 'del') { f.setTrashed(true); return risposta({ ok: true }); }
    return risposta({ error: 'Operazione sconosciuta' });
  } catch (x) { return risposta({ error: String(x && x.message || x) }); }
}
function risposta(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function radice() {
  const p = PropertiesService.getScriptProperties(), id = p.getProperty('radice');
  if (id) try { const c = DriveApp.getFolderById(id); if (!c.isTrashed()) return c; } catch (x) {}
  const c = DriveApp.createFolder(CARTELLA); p.setProperty('radice', c.getId()); return c;
}
function sotto(t, tt) {
  const r = radice(), id = t.replace(/[^A-Za-z0-9-]/g, '').slice(0, 40), it = r.searchFolders("title contains '" + id + "' and trashed = false");
  if (it.hasNext()) return it.next();
  return r.createFolder((tt.replace(/[\\\\/:*?"<>|]/g, ' ').trim().slice(0, 60) || 'Ticket') + ' - ' + id);
}
function mia(id) { // solo le foto dentro «Timbra foto», nessun altro file del Drive
  const f = DriveApp.getFileById(String(id)), r = radice().getId(), ps = f.getParents();
  while (ps.hasNext()) { const pp = ps.next().getParents(); if (pp.hasNext() && pp.next().getId() === r) return f; }
  throw new Error('Foto non trovata');
}
`;
function fotoSetup(){const c=S.settings.company||{},key=c.fotoKey||[...crypto.getRandomValues(new Uint8Array(18))].map(b=>b.toString(16).padStart(2,'0')).join(''),code=fotoScript(key),
  u=E('input',{type:'url',value:c.fotoUrl||'',placeholder:'https://script.google.com/macros/s/…/exec'}),msg=E('p',{class:'mu'}),
  ta=E('textarea',{rows:3,readonly:true,style:'font:12px monospace;display:none'},code),
  st=(n,...x)=>E('div',{style:'margin:10px 0'},E('b',{},n+' '),...x);
 modal('📷 Foto dei ticket su Google Drive',E('div',{},
  E('p',{class:'mu'},'Le foto dei ticket vanno nel Google Drive della ditta (15 GB gratis), cartella «Timbra foto». Si fa una volta sola, da computer, con l\'account Google della ditta.'),
  st('1.',E('button',{class:'btn sm',type:'button',onclick:async()=>{try{await navigator.clipboard.writeText(code);toast('Codice copiato ✅')}catch(e){ta.style.display='';ta.select();toast('Seleziona il testo qui sotto e copialo (Ctrl+C)')}}},'📋 Copia il codice'),ta),
  st('2.',E('a',{class:'btn sm gh',href:'https://script.google.com/create',target:'_blank',rel:'noopener',style:'text-decoration:none'},'Apri Google Apps Script'),E('div',{class:'mu',style:'margin-top:4px'},'Cancella quello che c\'è, incolla (Ctrl+V) e premi 💾 Salva.')),
  st('3.',E('span',{},'In alto a destra: «Esegui il deployment» → «Nuovo deployment» → ⚙️ «App web». In «Chi ha accesso» scegli «Chiunque», poi «Esegui il deployment». Google chiede l\'autorizzazione: scegli il tuo account → «Avanzate» → «Vai a … (non sicuro)» → «Consenti». È normale: lo script è tuo.')),
  st('4.',E('span',{},'Copia l\'«URL app web» e incollalo qui:'),u),
  c.fotoUrl?E('p',{class:'mu'},'Script già collegato e vuoi solo aggiornarlo? Premi «📋 Copia il codice», apri script.google.com, entra nel progetto che avevi creato, sostituisci tutto il testo e premi 💾 Salva. Poi «Esegui il deployment» → «Gestisci deployment» → ✏️ → Versione «Nuova versione» → «Esegui il deployment». Il link resta lo stesso: premi «Prova e salva».'):null,msg),
  [c.fotoUrl?E('button',{class:'btn gh',onclick:()=>ask('Scollegare Google Drive? Le foto già salvate restano nel Drive, ma nell\'app non si vedono finché non lo ricolleghi.',()=>run(db.doc('settings/company').set({...(S.settings.company||{}),fotoUrl:'',fotoKey:key})).then(()=>toast('Google Drive scollegato')),'Scollega')},'Scollega'):null,cancel(),
   E('button',{class:'btn',onclick:async()=>{const v=u.value.trim();if(!FOTO_RX.test(v)){msg.textContent='Il link deve essere quello dell\'app web: inizia con https://script.google.com/macros/s/ e finisce con /exec';return}
    msg.textContent='⏳ Provo il collegamento…';try{const j=await gdrive('ping',{},{u:v,k:key});await db.doc('settings/company').set({...(S.settings.company||{}),fotoUrl:v,fotoKey:key});close();
     modal('✅ Google Drive collegato',E('div',{},E('p',{},'Da adesso nei ticket c\'è il pulsante «📸 Scatta foto». Le foto finiscono nella cartella «Timbra foto» del tuo Drive.'),j.cartella?E('a',{class:'btn gh sm',href:j.cartella,target:'_blank',rel:'noopener',style:'text-decoration:none'},'📁 Apri la cartella «Timbra foto»'):null),[E('button',{class:'btn',onclick:close},'Ok')]);fotoFlush()}
    catch(e){msg.textContent='⚠️ Non funziona ancora: '+e.message}}},'Prova e salva')])}
/* ticket cancellato: le sue foto vanno nel cestino di Google Drive (si recuperano da lì per 30 giorni) */
function fotoDelAll(t){if(fotoCfg())(t.foto||[]).forEach(f=>gdrive('del',{id:f.id}).catch(()=>{}))}
addEventListener('online',()=>setTimeout(()=>fotoFlush(),2000));
setInterval(()=>{if(navigator.onLine)fotoFlush()},120000);
setTimeout(()=>fotoFlush(),5000);
