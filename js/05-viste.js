/* Presenze & Ticket Pro · Viste: Oggi, Calendario, Richieste, Report, Team.
   I file della cartella js/ si caricano in ordine (vedi index.html) e condividono le stesse variabili. */
/* viste */
const repIds=()=>{const has=new Set(Object.values(S.days).map(d=>d.uid));return allIds().filter(k=>!S.staff[k]||S.staff[k].canPunch!==false||has.has(k))};
const pick=(rp)=>{if(!isA())return null;const L=rp?repIds():allIds(),v=L.includes(S.sel||uid)?S.sel||uid:L[0];const s=E('select',{class:'sel',onchange:()=>{S.sel=s.value;render()}},opts(L.map(k=>[k,nm(k)]),v));return s};
const mnav=()=>E('div',{class:'row sp',style:'margin-bottom:10px'},E('button',{class:'btn gh sm',onclick:()=>{S.m=new Date(S.m.getFullYear(),S.m.getMonth()-1,1);render()}},'◀'),E('b',{},MESI[S.m.getMonth()]+' '+S.m.getFullYear()),E('button',{class:'btn gh sm',onclick:()=>{S.m=new Date(S.m.getFullYear(),S.m.getMonth()+1,1);render()}},'▶'));
const stat=(l,v)=>E('div',{class:'stat'},E('span',{class:'mu'},l),E('b',{},v));
/* la Home (ex «Oggi») è in 07b-lavori.js: vHome */
function qd(q){if(q.type!=='modifica')return'';const a=q.as||'work';return q.off||a==='off'?' · non lavorato':a==='work'?' · '+q.in+' → '+(q.out||'…')+' · pausa '+(q.pause||0)+' min':' · '+TL[a]+(a==='permesso'?' '+q.hours+' h/giorno':'')}
function chgModal(dt){const d=S.days[uid+'_'+dt]||{},cr=P('canRequest'),RG=['ferie','malattia','permesso'];
 const ty=E('select',{},opts([['work','Ho lavorato (correggi gli orari)'],['off','Non lavoravo'],['malattia','Malattia'],...(cr?[['ferie','Ferie'],['permesso','Permesso']]:[])],'work')),
  a=E('input',{type:'date',value:dt}),b=E('input',{type:'date',value:dt}),ein=E('input',{type:'time',value:d.in||(sch(uid,dt)||cf()).in}),eout=E('input',{type:'time',value:d.out||(sch(uid,dt)||cf()).out}),
  pa=E('select',{},opts(PAUSES,d.pause??cf().pause)),h=E('input',{type:'number',min:.5,max:8,step:.5,value:2}),no=E('textarea',{rows:2,placeholder:'Motivo (facoltativo)'});
 const w=E('div',{},fld('Entrata',ein),fld('Uscita',eout),fld('Pausa',pa)),rg=E('div',{style:'display:none'},fld('Fino al giorno',b)),ph=E('div',{style:'display:none'},fld('Ore di permesso al giorno',h));
 ty.onchange=()=>{const v=ty.value;w.style.display=v==='work'?'':'none';rg.style.display=RG.includes(v)?'':'none';ph.style.display=v==='permesso'?'':'none'};
 a.onchange=()=>{if(b.value<a.value)b.value=a.value};
 modal('📝 Richiedi una modifica',E('div',{},E('p',{class:'mu'},'La modifica viene registrata solo dopo l\'approvazione di un amministratore.'),fld('Cosa vuoi registrare?',ty),fld('Giorno (o dal giorno)',a),w,rg,ph,fld('Motivo',no)),
  [cancel(),E('button',{class:'btn',onclick:()=>{const v=ty.value,range=RG.includes(v);if(!a.value)return toast('Scegli il giorno');if(range&&b.value<a.value)return toast('La data finale non può essere prima di quella iniziale');
   if(v==='work'){if(!ein.value||!eout.value)return toast('Inserisci entrata e uscita');if(mn(eout.value)<=mn(ein.value))return toast('L\'uscita deve essere dopo l\'entrata')}
   const doc={uid,by:uid,type:'modifica',as:v,from:a.value,to:range?b.value:a.value,note:no.value,status:'pending',created:Date.now(),...(v==='work'?{in:ein.value,out:eout.value,pause:+pa.value}:v==='off'?{off:true}:v==='permesso'?{hours:+h.value}:{})};
   // c'è già una correzione in attesa per lo stesso giorno: si sostituisce, così l'amministratore non ne trova due
   const old=Object.values(S.reqs).filter(q=>q.uid===uid&&q.type==='modifica'&&q.status==='pending'&&q.from===doc.from),send=()=>{run((async()=>{for(const q of old)await db.doc('reqs/'+q.id).delete();await db.collection('reqs').add(doc)})());close();toast(old.length?'Richiesta aggiornata: attende l\'approvazione':'Richiesta inviata: attende l\'approvazione')};
   if(old.length)return ask('Hai già chiesto una correzione per il '+new Date(doc.from+'T12:00').toLocaleDateString('it-IT',{day:'numeric',month:'long'})+qd(old[0])+', ancora in attesa. Vuoi sostituirla con questa?',send,'Sostituisci');send()}},'Invia richiesta')])}
function vCal(){const u=S.sel||uid,y=S.m.getFullYear(),mo=S.m.getMonth(),first=(new Date(y,mo,1).getDay()+6)%7,n=new Date(y,mo+1,0).getDate(),g=E('div',{class:'cal'});
 ['L','M','M','G','V','S','D'].forEach(x=>g.append(E('b',{},x)));for(let i=0;i<first;i++)g.append(E('i'));
 for(let i=1;i<=n;i++){const dt=ymd(new Date(y,mo,i)),d=S.days[u+'_'+dt],c=E('div',{class:'cell'+(dt===S.day?' on':'')+(dt===today()?' today':''),onclick:()=>{S.day=dt;render()}},E('span',{},i));const hn=holName(dt);if(hn)c.append(E('em',{class:'hol',title:hn},'Festa'));else if(!sch(u,dt))c.classList.add('off');
  if(d?.in)c.append(E('em',{title:d.out?'':'Entrata '+d.in},d.out?fHM(net(d),1):d.in));
  reqsOn(u,dt).filter(q=>q.type==='malattia'||sch(u,dt)).forEach(q=>c.append(E('em',{class:q.type+(q.status==='pending'?' pn':'')},TL[q.type].slice(0,5))));
  if(reqsOn(u,dt,1).some(q=>q.type==='modifica'&&q.status==='pending'))c.append(E('em',{class:'modifica pn'},'Modif.'));
  const k=tixOn(u,dt).length;if(k)c.append(E('em',{class:'tk'},'🎫'+k));g.append(c)}
 let det=null;if(S.day){const dt=S.day,d=S.days[u+'_'+dt];det=E('div',{class:'card'},E('h2',{},new Date(dt+'T12:00').toLocaleDateString('it-IT',{weekday:'long',day:'numeric',month:'long'})),holName(dt)?E('p',{},'🎉 Festività: '+holName(dt)):sch(u,dt)?E('p',{class:'mu'},'Orario previsto '+sch(u,dt).in+' – '+sch(u,dt).out):E('p',{class:'mu'},'Giorno di riposo'),
  E('p',{},d?.in?`🕘 ${tmR(d,'in')} → ${d.out?tmR(d,'out'):'…'} · pausa ${d.pause||0} min · ${d.out?fHM(net(d)):'…'}`:'Nessuna timbratura'),d&&isA()&&manInfo(d)?E('p',{class:'mu'},manInfo(d)):null,
  ...reqsOn(u,dt).map(q=>E('p',{},`📝 ${TL[q.type]}${pDesc(q)} (${ST[q.status]})${q.note?' – '+q.note:''} `,canR(q)&&q.type!=='modifica'?E('button',{class:'btn gh sm',onclick:()=>reqModal(q)},'✏️ Modifica'):null,' ',canR(q)?E('button',{class:'btn er sm',onclick:()=>ask(TL[q.type]+(q.from===q.to?'':' dal '+q.from+' al '+q.to)+': eliminare?',()=>run(db.doc('reqs/'+q.id).delete()))},'🗑 Elimina'):null)),
  ...reqsOn(u,dt,1).filter(q=>q.type==='modifica'&&q.status==='pending').map(q=>E('p',{},'⏳ Modifica in attesa di approvazione'+qd(q)+' ',canR(q)?E('button',{class:'btn er sm',onclick:()=>ask('Annullare questa richiesta di modifica?',()=>run(db.doc('reqs/'+q.id).delete()))},'🗑 Annulla'):null)),...tixOn(u,dt).map(t=>E('p',{},'🎫 '+t.title+' · '+t.status)),isA()||(u===uid&&S.staff[uid]?.canEditPast===true)?E('button',{class:'btn gh sm',onclick:()=>editDay(u,dt)},'✏️ Modifica presenza'):null,' ',u===uid&&!isA()?E('button',{class:'btn gh sm',onclick:()=>chgModal(dt)},'📝 Richiedi modifica'):null,' ',d&&isA()?E('button',{class:'btn er sm',onclick:()=>ask('Eliminare la timbratura del '+dt+'?',()=>run(dref(u,dt).delete()))},'🗑 Elimina timbratura'):null,' ',isA()&&hist?E('button',{class:'btn gh sm',onclick:()=>histModal(u,dt)},'🕓 Storico modifiche'):null)}
 const lg=[['','Lavorato'],['ferie','Ferie'],['malattia','Malattia'],['permesso','Permesso'],['tk','Ticket'],['hol','Festa']];
 return E('div',{},pick(),E('div',{class:'card'},mnav(),E('div',{class:'cmt'},'Ore lavorate nel mese: ',E('b',{},f1(calc(u,y,mo).w)+' h')),g,E('div',{class:'cleg'},lg.map(([k,l])=>E('span',{},E('em',{class:k}),l)))),det)}
function vReq(){const l=Object.values(S.reqs).filter(q=>isA()||q.uid===uid).sort((a,b)=>b.created-a.created);
 return E('div',{},E('div',{class:'row sp'},E('h2',{},'Ferie, permessi e malattia'),E('button',{class:'btn sm',onclick:()=>reqModal()},'+ Nuova')),
  isA()?null:balCard(uid,'Il tuo saldo ferie e permessi'),
  (()=>{const pm=l.filter(q=>q.type==='modifica'&&q.status==='pending');return isA()&&pm.length>1?E('div',{class:'card row sp',style:'align-items:center'},E('span',{},'📝 '+pm.length+' correzioni di presenza in attesa'),
   E('button',{class:'btn ok sm',onclick:()=>ask('Approvare tutte le '+pm.length+' correzioni di presenza in attesa? Ferie e permessi restano da approvare una per una.',async()=>{for(const q of [...pm].sort((a,b)=>a.created-b.created))await decide(q,'approved');toast(pm.length+' correzioni approvate')},'✔ Approva tutte')},'✔ Approva tutte le correzioni')):null})(),
  ...l.map(q=>E('div',{class:'card'},E('div',{class:'row sp'},E('b',{},(isA()?nm(q.uid)+' · ':'')+TL[q.type]),E('span',{class:'tag '+q.status},ST[q.status])),
   E('div',{class:'mu'},q.from===q.to?fmtD(q.from):fmtD(q.from)+' → '+fmtD(q.to),q.type==='permesso'?pDesc(q):q.type==='modifica'?qd(q):'',q.type==='ferie'||q.type==='permesso'?' · totale '+f1(reqH(q))+' h':''),
   isA()&&q.status==='pending'&&(q.type==='ferie'||q.type==='permesso')&&hasBal(q.uid)?(()=>{const b=bal(q.uid)[q.type],r=b.left-b.pend;return E('div',{class:'mu',style:r<0?'color:var(--er)':''},(r<0?'⚠️ ':'')+'Residuo '+(q.type==='ferie'?'ferie':'permessi')+' dopo le richieste in attesa: '+f1(r)+' h')})():null,q.note?E('div',{},q.note):null,
   E('div',{class:'row',style:'margin-top:8px'},isA()&&q.status==='pending'?[E('button',{class:'btn ok sm',onclick:()=>decide(q,'approved')},'✔ Approva'),E('button',{class:'btn er sm',onclick:()=>decide(q,'rejected')},'✖ Rifiuta')]:null,
    canR(q)&&q.type!=='modifica'?E('button',{class:'btn gh sm',onclick:()=>reqModal(q)},'✏️ Modifica'):null,canR(q)?E('button',{class:'btn gh sm',onclick:()=>ask('Eliminare questa richiesta?',()=>run(db.doc('reqs/'+q.id).delete()))},'🗑'):null))),
  l.length?null:E('div',{class:'card mu'},'Nessuna richiesta.'))}
