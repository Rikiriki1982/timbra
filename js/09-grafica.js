/* Solo aspetto: dopo che l'app ha disegnato la pagina aggiunge colori, icone, badge del calendario,
   legenda e scelta del tema. Non scrive nel database e non cambia i dati. */
(()=>{
const NOMI={'Oggi':'oggi','Preventivi':'prev','Ticket':'tix','Calendario':'cal','Altro':'altro','Richieste':'req','Report timbrature':'rep','Report aziende':'repa','Clienti':'cli','Team':'team','Impostazioni':'set','FAQ':'faq','Profilo':'prof'};
const STATI={urgente:'Urgente',lav:'In lavorazione',aperto:'Aperto',attesa:'In attesa',chiuso:'Chiuso'};
const CARICO=[['k0','Nessun evento'],['k1','Leggero: 1-2'],['k2','Medio: 3-4'],['k3','Pieno: 5-6'],['k4','7 o più, o un urgente'],['kf','Riposo o festa, senza eventi']];
const TEMI=[['light','Chiaro'],['dark','Scuro'],['auto','Auto']],mq=matchMedia('(prefers-color-scheme: dark)');
const tema=()=>{try{const t=localStorage.getItem('ptp_tema');if(TEMI.some(x=>x[0]===t))return t}catch(e){}return'dark'};
function applica(){const t=tema(),scuro=t==='dark'||(t==='auto'&&mq.matches);document.documentElement.dataset.tema=scuro?'dark':'light';
 const m=document.querySelector('meta[name=theme-color]');if(m)m.content=scuro?'#0a1120':'#eef2f6'}
const scegli=t=>{try{localStorage.setItem('ptp_tema',t)}catch(e){}applica();render()};

const chiave=b=>NOMI[b.getAttribute('aria-label')||[...b.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join('').trim()];
function icone(){document.querySelectorAll('#nav button,#v .tile').forEach(b=>{const k=chiave(b);if(k)b.dataset.f=k})}

const carico=(n,urg,riposo)=>urg||n>=7?'k4':n>=5?'k3':n>=3?'k2':n>=1?'k1':riposo?'kf':'k0';
const inCorso=()=>new Set(Object.values(S.work||{}).filter(w=>!w.end).flatMap(wTix));
function conta(tk,aperti){const q={};tk.forEach(t=>{const k=t.status==='Fatto'?'chiuso':aperti.has(t.id)?'lav':t.prio==='urgente'?'urgente':t.status==='Attesa'?'attesa':'aperto';q[k]=(q[k]||0)+1});return q}
function badge(q){const K=Object.keys(STATI).filter(k=>q[k]),vedi=K.length>3?K.slice(0,2):K,b=vedi.map(k=>E('i',{class:'gb','data-s':k,title:q[k]+' ticket: '+STATI[k].toLowerCase()},String(q[k])));
 if(K.length>vedi.length)b.push(E('i',{class:'gb piu'},'+'+(K.length-vedi.length)));return b}
const voce=(el,t)=>E('span',{},el,t);
function legenda(extra){return E('details',{class:'gleg',open:S.gleg!==false,ontoggle:e=>{S.gleg=e.target.open}},E('summary',{},'Legenda'),
 E('h4',{},'Colore della casella: carico della giornata'),E('div',{class:'g'},CARICO.map(([k,t])=>voce(E('i',{class:'sw4 '+k}),t))),
 E('div',{class:'g',style:'margin-top:6px'},E('span',{},'Bordo blu: oggi'),E('span',{},'Bordo spesso: giorno scelto')),
 E('h4',{},'Badge: tipo di evento e quantità'),E('div',{class:'g'},Object.entries(STATI).map(([k,t])=>voce(E('i',{class:'gb','data-s':k},'1'),t)),
  extra.map(([k,t])=>voce(E('em',{class:k}),t))),
 E('h4',{},'Colori delle funzioni'),E('div',{class:'g'},Object.entries(NOMI).map(([t,k])=>voce(E('i',{class:'fn','data-f':k}),t))))}

// scheda «Calendario»: ticket, ferie, permessi e malattia della persona scelta
function calendario(){const g=document.querySelector('#v div.cal');if(!g||g.dataset.g)return;g.dataset.g=1;
 const u=S.sel||uid,y=S.m.getFullYear(),mo=S.m.getMonth(),aperti=inCorso();
 g.querySelectorAll('.cell').forEach((c,i)=>{const dt=ymd(new Date(y,mo,i+1)),tk=tixOn(u,dt),
  req=reqsOn(u,dt).filter(q=>(q.type==='malattia'||sch(u,dt))&&!azSkip(q,dt)),q=conta(tk,aperti);
  c.classList.add(carico(tk.length+req.length,q.urgente,holName(dt)||!sch(u,dt)));c.append(...badge(q))});
 g.parentNode.append(legenda([['','Ore lavorate'],['ferie','Ferie'],['permesso','Permesso'],['malattia','Malattia'],['modifica','Modifica in attesa'],['hol','Festa']]))}

// Agenda dei ticket: conta gli stessi ticket che l'app ha messo in ogni giorno (pvBy)
function agenda(){const g=document.querySelector('#v .mg');if(!g||g.dataset.g)return;g.dataset.g=1;const aperti=inCorso();
 g.querySelectorAll('.mc[data-d]').forEach(c=>{const dt=c.dataset.d,tk=pvBy[dt]||[],q=conta(tk,aperti);
  c.classList.add(carico(tk.length,q.urgente,holName(dt)||!sch(uid,dt)));if(tk.length)c.append(E('div',{class:'gbs'},badge(q)))});
 g.parentNode.append(legenda([]))}

function aspetto(){const g=document.querySelector('#v .sgrid');if(!g||g.querySelector('.gtema'))return;const c=tema();
 g.append(E('div',{class:'card gtema'},E('h3',{},'Aspetto'),E('div',{class:'row'},TEMI.map(([k,l])=>E('button',{type:'button',class:'btn sm'+(c===k?'':' gh'),'aria-pressed':String(c===k),onclick:()=>scegli(k)},l))),E('p',{class:'mu'},'Vale solo per questo dispositivo. Auto segue il tema del telefono.')))}

function disegna(){try{if(!uid)return;document.body.dataset.f=S.tab;icone();if(S.tab==='cal')calendario();if(S.tab==='tix')agenda();if(S.tab==='set')aspetto()}catch(e){console.warn('grafica',e)}}
applica();mq.addEventListener('change',applica);
const o=new MutationObserver(disegna);['v','nav'].forEach(i=>o.observe(document.getElementById(i),{childList:true}));disegna();
})();
