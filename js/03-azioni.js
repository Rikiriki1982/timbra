/* Presenze & Ticket Pro · Finestre, moduli e azioni (timbrature, richieste, ticket), esportazione CSV.
   I file della cartella js/ si caricano in ordine (vedi index.html) e condividono le stesse variabili. */
/* modali e form */
const close=()=>$('#ov')?.remove();
function modal(t,body,btns){close();document.body.append(E('div',{class:'ov',id:'ov',onclick:e=>{if(e.target.id==='ov')close()}},E('div',{class:'md'},E('h3',{},t),body,E('div',{class:'row end'},btns))))}
const fld=(l,i)=>E('label',{class:'f'},E('span',{},l),i);
const opts=(a,v)=>a.map(([k,l])=>E('option',{value:k,selected:String(k)===String(v)},l));
const cancel=()=>E('button',{class:'btn gh',onclick:close},'Annulla');
/* azioni */
const today=()=>ymd(new Date());
const dref=(u,dt)=>db.doc('days/'+u+'_'+dt);
/* orari scritti a mano: ✏️ e dettagli (li scrive il server, non il telefono); 📴 timbrata senza internet: ora del telefono */
const mk=(d,k)=>d?.off?.[k]&&d.off[k]===d[k]?' 📴':d?.[k+'_src']==='manual'?' ✏️':'',dts=v=>{const t=new Date(v);return t.toLocaleDateString('it-IT',{day:'numeric',month:'short'})+' alle '+hm(t)};
const tm=(d,k)=>(d?.[k]||'')+mk(d,k),tmR=(d,k)=>{const t=d?.[k],r=t?(k==='in'?rIn:rOut)(t,d):t;return tm(d,k)+(t&&r!==t?' (conta '+r+')':'')},manInfo=d=>['in','out'].filter(k=>mk(d,k)).map(k=>mk(d,k)==' 📴'?'📴 '+(k==='in'?'Entrata ':'Uscita ')+d[k]+' timbrata senza internet (ora del telefono)'+(d[k+'_at']?', arrivata al server il '+dts(d[k+'_at']):', non ancora inviata'):'✏️ '+(k==='in'?'Entrata ':'Uscita ')+d[k]+' inserita a mano il '+dts(d[k+'_at'])+(d[k+'_by']&&d[k+'_by']!==d.uid?' da '+nm(d[k+'_by']):'')).join(' · ');
const dsum=x=>!x?'—':x.off?'non lavorato':(x.in||'--:--')+mk(x,'in')+' → '+(x.out||'…')+mk(x,'out')+' · pausa '+(x.pause||0)+' min';
async function histModal(u,dt){if(!hist)return;let l;try{l=await hist.day(u+'_'+dt)}catch(e){return err(e)}const AC={insert:'Creata',update:'Modificata',delete:'Eliminata'};
 modal('Storico '+new Date(dt+'T12:00').toLocaleDateString('it-IT',{day:'numeric',month:'long'})+' · '+nm(u),E('div',{},l.length?null:E('p',{class:'mu'},'Nessuna modifica registrata (lo storico parte dal 21 novembre 2026).'),
  ...l.map(r=>E('p',{},E('b',{},dts(r.at)+' · '+AC[r.action]+' da '+(r.by_user?nm(r.by_user):'sistema')),E('br'),E('span',{class:'mu'},r.action==='insert'?dsum(r.after):r.action==='delete'?'era: '+dsum(r.before):dsum(r.before)+'  ⇒  '+dsum(r.after))))),[E('button',{class:'btn',onclick:close},'Chiudi')])}
function punchIn(){if(!P('canPunch')){close();return toast('Non sei abilitato alla timbratura')}run(dref(uid,today()).set({uid,date:today(),in:hm(new Date()),out:'',pause:0,punch:'in'})).then(ok=>ok&&toast('Entrata registrata'));close()}
function outModal(def){if(!P('canPunch'))return toast('Non sei abilitato alla timbratura');const d=S.days[uid+'_'+today()];if(!d?.in)return toast('Prima timbra l\'entrata');const o=E('input',{type:'time',value:def}),p=E('select',{},opts(PAUSES,d.pause||(sch(uid,today())||cf()).pause));
 modal('Timbra uscita',E('div',{},fld('A che ora sei uscito/a?',o),E('div',{style:'margin-bottom:10px'},E('button',{class:'btn gh sm',onclick:()=>{o.value=hm(new Date())}},'Imposta l\'ora attuale')),fld('Pausa effettuata',p)),
 [cancel(),E('button',{class:'btn er',onclick:()=>{if(!o.value||mn(o.value)<=mn(d.in))return toast('L\'uscita deve essere dopo l\'entrata ('+d.in+')');run(dref(uid,today()).update({out:o.value,pause:+p.value,...(o.value===def||o.value===hm(new Date())?{punch:'out'}:{})})).then(ok=>ok&&toast('Uscita registrata'));close()}},'Salva uscita')])}
const punchOut=()=>outModal(hm(new Date()));
function editDay(u,dt){const d=S.days[u+'_'+dt]||{},sc=sch(u,dt)||cf(),cr=isA()||P('canRequest'),hh=x=>pad(Math.floor(x/60))+':'+pad(x%60);
 // cosa registrare nel giorno: presenza (entrata/uscita/pausa), non lavorato, oppure ferie / malattia / permesso (diventano richieste come quelle del menu Richieste)
 const st=E('select',{},opts([['work','Presenza (entrata e uscita)'],['off','Non lavorato'],...(cr?[['ferie','Ferie'],['permesso','Permesso']]:[]),['malattia','Malattia']],d.off?'off':'work'));
 const i=E('input',{type:'time',value:d.in||''}),o=E('input',{type:'time',value:d.out||''}),p=E('select',{},opts(PAUSES,String(d.pause??sc.pause)));
 const b=E('input',{type:'date',value:dt}),pk=E('select',{},opts(PT.filter(x=>ptOn(x[0])).map(x=>[x[0],x[1]]),'rol')),du=E('select',{},opts([['ore','A ore (dalle… alle…)'],['giorno','Giornata intera']],'ore')),
  hi=E('input',{type:'time',value:hh(Math.max(0,mn(sc.out)-120))}),ho=E('input',{type:'time',value:sc.out}),n=E('textarea',{rows:2,placeholder:'Note (facoltativo)'}),inf=E('p',{class:'mu'});
 const w=E('div',{},fld('Entrata',i),fld('Uscita',o),fld('Pausa',p)),hb=E('div',{class:'row'},fld('Dalle',hi),fld('Alle',ho)),pb=E('div',{},fld('Tipo di permesso',pk),fld('Durata',du),hb),rg=E('div',{},fld('Fino al giorno',b)),nb=E('div',{},fld('Note',n));
 const intero=()=>st.value==='off'||st.value==='ferie'||st.value==='malattia'||(st.value==='permesso'&&du.value==='giorno');
 const vis=()=>{const v=st.value,q=v==='ferie'||v==='malattia'||v==='permesso';w.style.display=v==='work'||(v==='permesso'&&du.value==='ore')?'':'none';pb.style.display=v==='permesso'?'':'none';hb.style.display=du.value==='ore'?'':'none';rg.style.display=q?'':'none';nb.style.display=q?'':'none';
  inf.textContent=v==='permesso'&&du.value==='ore'?'Se ha lavorato il resto della giornata, lascia anche entrata e uscita.':intero()&&d.in?'La timbratura di questo giorno ('+d.in+(d.out?' → '+d.out:'')+') verrà eliminata.':''};
 [st,du].forEach(x=>x.addEventListener('change',vis));vis();
 const save=async()=>{const v=st.value;
  if(v==='work'||(v==='permesso'&&du.value==='ore'&&i.value)){if(!i.value)return toast('Inserisci l\'entrata');if(o.value&&mn(o.value)<=mn(i.value))return toast('L\'uscita deve essere dopo l\'entrata')}
  if(v==='permesso'&&du.value==='ore'&&(!hi.value||!ho.value||mn(ho.value)<=mn(hi.value)))return toast('Orario del permesso non valido: «Alle» deve essere dopo «Dalle»');
  if((v==='ferie'||v==='malattia'||v==='permesso')&&b.value<dt)return toast('«Fino al giorno» non può essere prima del '+dt);
  close();
  try{if(v==='work')return await dref(u,dt).set({uid:u,date:dt,in:i.value,out:o.value,pause:+p.value});
   if(v==='off')return await dref(u,dt).set({uid:u,date:dt,off:true});
   const x={uid:u,type:v,from:dt,to:b.value||dt};if(v==='permesso'){x.kind=pk.value;if(du.value==='giorno')x.full=true;else{x.hin=hi.value;x.hout=ho.value;x.hours=Math.max(0,mn(ho.value)-mn(hi.value))/60}}
   const ok=v==='malattia'||role==='super'||u!==uid;await db.collection('reqs').add({...x,note:n.value,status:ok?'approved':'pending',by:uid,created:Date.now()});
   if(intero()){if(d.in||d.off)await dref(u,dt).delete()}else if(i.value)await dref(u,dt).set({uid:u,date:dt,in:i.value,out:o.value,pause:+p.value});
   toast(ok?'Salvato: '+TL[v]:'Richiesta inviata: attende l\'approvazione')}catch(e){err(e)}};
 modal('Presenza '+dt+' · '+nm(u),E('div',{},fld('Cosa registrare',st),w,pb,rg,nb,inf),[cancel(),d.in||d.off?E('button',{class:'btn er',onclick:()=>{run(dref(u,dt).delete());close()}},'Elimina'):null,E('button',{class:'btn',onclick:save},'Salva')])}
function reqModal(q){const u=E('select',{},opts(Object.entries(S.staff).map(([k])=>[k,nm(k)]),q?.uid||uid)),t=E('select',{},opts(P('canRequest')?[['malattia','Malattia (registrazione immediata)'],['ferie','Ferie'],['permesso','Permesso']]:[['malattia','Malattia (registrazione immediata)']],P('canRequest')?q?.type||'ferie':'malattia'));
 const a=E('input',{type:'date',value:q?.from||today()}),b=E('input',{type:'date',value:q?.to||today()}),n=E('textarea',{rows:2},q?.note||''),inf=E('p',{class:'mu'});
 const sc0=sch(q?.uid||uid,q?.from||today())||cf(),hh=x=>pad(Math.floor(x/60))+':'+pad(x%60),dO=q?.hours&&!q.hin?hh(Math.max(0,mn(sc0.out)-Math.round(q.hours*60))):hh(Math.max(0,mn(sc0.out)-120));
 const pk=E('select',{},opts(PT.filter(p=>ptOn(p[0])||p[0]===q?.kind).map(p=>[p[0],p[1]]),q?.kind||'rol')),du=E('select',{},opts([['ore','A ore (dalle… alle…)'],['giorno','Giornata intera']],q?.full?'giorno':'ore')),
  hi=E('input',{type:'time',value:q?.hin||dO}),ho=E('input',{type:'time',value:q?.hout||(q?.hours&&!q.hin?sc0.out:hh(Math.min(1439,mn(dO)+120)))}),hb=E('div',{},E('div',{class:'row'},fld('Dalle',hi),fld('Alle',ho))),pb=E('div',{},fld('Tipo di permesso',pk),fld('Durata',du),hb);
 const vis=()=>{pb.style.display=t.value==='permesso'?'':'none';hb.style.display=du.value==='ore'?'':'none'};
 const mk=tg=>{const ty=t.value,x={uid:tg,type:ty,from:a.value,to:b.value};if(ty==='permesso'){x.kind=pk.value;if(du.value==='giorno')x.full=true;else{x.hin=hi.value;x.hout=ho.value;x.hours=hi.value&&ho.value?Math.max(0,mn(ho.value)-mn(hi.value))/60:0}}return x};
 const upd=()=>{vis();const tg=isA()?u.value:uid,ty=t.value;if((ty!=='ferie'&&ty!=='permesso')||!a.value||!b.value||b.value<a.value){inf.textContent='';return}
  const x=mk(tg),o=reqH(x),cnt=ty==='ferie'||ptBal(x.kind);let m='Ore '+(ty==='ferie'?'di ferie':'di permesso')+' conteggiate: '+f1(o)+' h (festivi e giorni di riposo esclusi).',bad=false;
  if(ty==='permesso'&&!cnt)m+=' Questo tipo di permesso non scala il saldo permessi.';
  else if(hasBal(tg)){const B=bal(tg),bb=B[ty],own=q&&q.status!=='rejected'&&q.type===ty&&q.uid===tg&&(ty==='ferie'||ptBal(q.kind))?reqH(q,B.d0):0,r=bb.left-bb.pend+own-o;bad=r<0;m+=' Residuo dopo questa richiesta: '+f1(r)+' h'+(bad?' ⚠️ supera il saldo disponibile.':'.')}
  inf.textContent=m;inf.style.color=bad?'var(--er)':''};[u,t,a,b,pk,du,hi,ho].forEach(x=>{x.addEventListener('change',upd);x.addEventListener('input',upd)});upd();
 modal(q?'Modifica richiesta':'Nuova richiesta',E('div',{},P('canRequest')?null:E('p',{class:'mu'},'Non sei abilitato a richiedere ferie e permessi: puoi solo segnalare una malattia.'),isA()?fld('Dipendente',u):null,fld('Tipo',t),fld('Dal',a),fld('Al',b),pb,inf,fld('Note / certificato',n)),[cancel(),E('button',{class:'btn',onclick:()=>{if(b.value<a.value||!a.value)return toast('Date non valide');const tg=isA()?u.value:uid;
  if(t.value==='permesso'&&du.value==='ore'&&(!hi.value||!ho.value||mn(ho.value)<=mn(hi.value)))return toast('Orario del permesso non valido: «Alle» deve essere dopo «Dalle»');
  const ok=t.value==='malattia'||role==='super'||tg!==uid,x=mk(tg);const dat={kind:null,full:null,hin:null,hout:null,hours:null,...x,note:n.value,status:q&&tg!==uid?q.status:ok?'approved':'pending'};run(q?db.doc('reqs/'+q.id).update(dat):db.collection('reqs').add({...x,note:n.value,status:dat.status,by:uid,created:Date.now()}));close();toast(q?'Modifica salvata':ok?'Registrata':'Richiesta inviata')}},'Invia')])}
async function shrink(f){const im=await createImageBitmap(f),s=Math.min(1,720/Math.max(im.width,im.height)),c=E('canvas');c.width=im.width*s;c.height=im.height*s;c.getContext('2d').drawImage(im,0,0,c.width,c.height);return c.toDataURL('image/jpeg',.6)}
const asg=(au,ag,G=S.groups)=>{const set=new Set(au);for(const id of ag)(G[id]?.members||[]).forEach(m=>{if(S.staff[m]&&S.staff[m].active!==false)set.add(m)});return{assignUsers:au,groups:ag,gnames:ag.map(i=>G[i]?.name).filter(Boolean),assignees:[...set]}};
function asgBox(x){const us=Object.keys(S.staff).filter(k=>S.staff[k].active!==false).sort((a,b)=>nm(a).localeCompare(nm(b))),gs=Object.values(S.groups).sort((a,b)=>(a.name||'').localeCompare(b.name||''));
 const cu=us.map(k=>[k,E('input',{type:'checkbox',checked:(x?.assignUsers||[]).includes(k)})]),cg=gs.map(g=>[g.id,E('input',{type:'checkbox',checked:(x?.groups||[]).includes(g.id)})]);
 return{el:E('div',{class:'f'},E('span',{},'Assegna a (facoltativo)'),gs.length?E('div',{class:'perm'},...cg.map(([,c],i)=>E('label',{class:'tgl'},c,'👥 '+gs[i].name))):null,E('div',{class:'perm'},...cu.map(([k,c])=>E('label',{class:'tgl'},c,nm(k))))),
  get:()=>asg(cu.filter(([,c])=>c.checked).map(([k])=>k),cg.filter(([,c])=>c.checked).map(([k])=>k))}}
const titleFrom=t=>{const a=String(t||'').replace(/\s+/g,' ').trim().split(/(?<=[.!?])\s/)[0].slice(0,70).trim();return a?a[0].toUpperCase()+a.slice(1):''};
async function handleShare(){if(!/[?&]share=1/.test(location.search))return;history.replaceState(null,'',location.pathname);
 try{const c=await caches.open('ptp-share'),m=await c.match('meta');if(!m)return;const meta=await m.json(),fr=await c.match('file');let file=null;if(fr){const b=await fr.blob();file=new File([b],decodeURIComponent(fr.headers.get('x-name')||'vocale'),{type:b.type||fr.headers.get('content-type')||''})}
  await caches.delete('ptp-share');const text=[meta.title,meta.text,meta.url].filter(Boolean).join('\n').trim();if(!text&&!file)return;tixModal(null,{text,file})}catch(e){}}
function audioEl(a){const el=E('audio',{controls:true,preload:'none',style:'width:100%;margin:6px 0'});voice.url(a.path).then(u=>{el.src=u}).catch(()=>el.replaceWith(E('div',{class:'mu'},'Vocale non disponibile')));return el}
/* modifica di un ticket: si salvano solo i campi cambiati, così le modifiche fatte intanto da un collega su altri campi restano.
   Se un collega ha cambiato proprio gli stessi campi, si chiede prima di sovrascrivere. */
const TIXF={title:'titolo',desc:'descrizione',addr:'indirizzo',due:'scadenza',time:'ora',dur:'durata',rem:'promemoria',prio:'urgenza',status:'stato',photo:'foto',audio:'vocale',assignees:'assegnati',assignUsers:'assegnati',groups:'gruppi'};
async function tixPatch(x0,dat,t0){const J=v=>JSON.stringify(v??null),ch={};for(const k in dat)if(J(dat[k])!==J(x0[k]))ch[k]=dat[k];
 if(!Object.keys(ch).length)return true;
 let cur=x0;try{cur=(await db.doc('tix/'+x0.id).get()).data()||x0}catch(e){}
 const clash=Object.keys(ch).filter(k=>k!=='doneAt'&&J(cur[k])!==J(x0[k])&&J(cur[k])!==J(ch[k]));
 if(clash.length){let who='Un collega';try{const l=hist?await hist.tix(x0.id):[],r=(l||[]).find(e=>+new Date(e.at)>t0-2000&&e.by_user!==uid);if(r)who=nm(r.by_user)}catch(e){}
  const f=[...new Set(clash.map(k=>TIXF[k]||k))].join(', ');
  if(!confirm(who+' ha cambiato questo ticket mentre lo modificavi ('+f+').\n\nOK = salva le tue modifiche al posto delle sue.\nAnnulla = torna al ticket senza salvare.'))return false}
 return run(db.doc('tix/'+x0.id).update(ch))}
function tixModal(x,pre){pre=pre||{};const x0=x?JSON.parse(JSON.stringify(x)):null,t0=Date.now();const ab=asgBox(x),t=E('input',{value:x?.title||''}),d=E('textarea',{rows:3},x?.desc||''),due=E('input',{type:'date',value:x?.due||''}),st=E('select',{},opts([['Fare','Da fare'],['Attesa','In attesa'],['Fatto','Fatto']],x?.status||'Fare')),tm=E('input',{type:'time',value:x?.time||''}),rm=E('select',{},opts([[0,'Nessun promemoria'],[15,'15 minuti prima'],[60,'1 ora prima'],[1440,'1 giorno prima']],x?.rem??60)),pr=E('select',{},opts(PRK.map(k=>[k,PR[k][0]]),x?.prio||'normale')),ph=E('input',{type:'file',accept:'image/*',capture:'environment'}),du=E('select',{},opts([[30,'30 minuti'],[60,'1 ora'],[90,'1 ora e 30'],[120,'2 ore'],[180,'3 ore'],[240,'4 ore']],x?.dur||60)),cb=E('div',{class:'cw'}),
  ad0=E('input',{value:x?.addr||'',placeholder:'Es. Via Roma 1, Pavia',autocomplete:'street-address'});
 let aud=null,tr=0;const isAud=f=>f&&(/^audio\//.test(f.type||'')||/\.(ogg|opus|m4a|mp3|wav|aac)$/i.test(f.name||'')),isImg=f=>f&&/^image\//.test(f.type||''),
  ast=E('div',{class:'mu'},x?.audio?'Vocale già allegato (scegline un altro per sostituirlo).':''),
  af=E('input',{type:'file',accept:'audio/*,.opus,.ogg,.m4a',onchange:()=>{if(af.files[0])setAud(af.files[0])}}),
  setAud=f=>{aud=f;const id=++tr;ast.textContent='🎤 Vocale allegato · trascrizione in corso…';voice.transcribe(f).then(txt=>{if(id!==tr)return;if(txt){d.value=(d.value?d.value+'\n\n':'')+txt;if(!t.value.trim())t.value=titleFrom(txt);ast.textContent='✅ Vocale trascritto: controlla il testo e salva.'}else ast.textContent='Nessun parlato riconosciuto: il vocale resta allegato.'}).catch(e=>{if(id===tr)ast.textContent='⚠️ '+e.message+' (il vocale resta allegato)'})};
 if(pre.text){d.value=pre.text;t.value=titleFrom(pre.text)}
 if(pre.due)due.value=pre.due;
 let ack=false,sig='',sb=null;const chk=()=>{const c=tConf({due:due.value,time:tm.value,dur:+du.value,assignees:ab?ab.get().assignees:[],uid:x?.uid||uid},x?.id),sg=c.map(o=>o.t.id+o.k).join();if(sg!==sig){sig=sg;ack=false;if(sb)sb.textContent='Salva'}cb.className='cw'+(c.some(o=>o.k==='overlap')?' bad':'');cb.replaceChildren(...confUi(c));cb.style.display=c.length?'':'none';return c};
 [due,tm,du].forEach(e=>{e.addEventListener('input',chk);e.addEventListener('change',chk)});if(ab)['click','change'].forEach(ev=>ab.el.addEventListener(ev,()=>setTimeout(chk,0)));setTimeout(chk,0);
 setTimeout(()=>{if(voice&&isAud(pre.file))setAud(pre.file)},0);
 const pb=E('button',{class:'btn sm gh',type:'button',onclick:async()=>{let v='';try{v=await navigator.clipboard.readText()}catch(e){}v=(v||'').trim();if(!v){toast('Non riesco a leggere gli appunti: tieni premuto nel campo Descrizione e scegli Incolla');d.focus();return}d.value=(d.value?d.value+'\n\n':'')+v;if(!t.value.trim())t.value=titleFrom(v);toast('Testo incollato ✅')}},'📋 Incolla messaggio copiato');
 modal(x?'Modifica ticket':'Nuovo ticket',E('div',{},fld('Titolo',t),fld('Descrizione',E('div',{},d,pb)),voice?fld('🎤 Vocale (si trascrive da solo)',E('div',{},af,ast)):null,fld('📍 Indirizzo dell\'intervento',ad0),fld('Urgenza',pr),fld('Scadenza / intervento',due),fld('Ora',tm),fld('Durata',du),cb,fld('Promemoria calendario',rm),fld('Stato',st),fld(x?.photo?'Foto (vuoto = mantieni quella attuale)':'Foto',ph),ab?ab.el:null),[cancel(),E('button',{class:'btn',onclick:async ev=>{if(!t.value.trim())return toast('Inserisci un titolo');sb=ev.currentTarget;const cs=chk();if(cs.some(o=>o.k==='overlap')&&!ack){ack=true;sb.textContent='Salva comunque';cb.scrollIntoView({block:'center',behavior:'smooth'});return toast('Si accavalla con un altro impegno: cambia ora/durata o premi «Salva comunque»')}let photo=x?.photo||'';let ad=null;try{if(ph.files[0])photo=await shrink(ph.files[0]);else if(isImg(pre.file))photo=await shrink(pre.file);if(aud&&voice)ad=await voice.put(aud)}catch(e){return err(e)}
  const adr=ad0.value.replace(/\s+/g,' ').trim(),dat={title:t.value.trim(),desc:d.value,...(adr||x?.addr?{addr:adr}:{}),due:due.value,status:st.value,photo,time:tm.value,dur:+du.value,rem:+rm.value,prio:pr.value,doneAt:st.value==='Fatto'?(x?.status==='Fatto'&&x.doneAt?x.doneAt:Date.now()):0,...(ad?{audio:ad}:{}),...(ab?ab.get():{})};if(!await(x?tixPatch({...x0,id:x.id},dat,t0):run(db.collection('tix').add({...dat,uid,created:Date.now()}))))return;close();toast('Ticket salvato');if(S.staff[uid]?.calSync&&dat.due)setTimeout(()=>calModal({...dat,created:x?.created||Date.now()}),300)}},'Salva')])}
function ask(msg,fn,lbl){modal('Conferma',E('p',{},msg),[cancel(),E('button',{class:'btn er',onclick:()=>{close();fn()}},lbl||'Elimina')])}
const showPh=src=>modal('Foto',E('img',{src,style:'width:100%;border-radius:10px'}),[cancel()]);
function csv(rows,fn){const x=rows.map(r=>r.map(c=>'"'+String(c).replace(/"/g,'""')+'"').join(';')).join('\n');if(!dl)return toast('Download non disponibile');dl.save({filename:fn,data:'\ufeff'+x}).catch(()=>{})}
