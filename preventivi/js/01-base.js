/* Preventivi · Strumenti comuni, archivio dati, immagini di base, nuovo preventivo.
   I file in questa cartella si caricano in ordine (vedi boot.js) e condividono le stesse variabili. */
"use strict";
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const CATS={mat:"Materiali e prodotti",acc:"Accessori",man:"Manodopera"};
const CAT_CSV={materiali:"mat",materiale:"mat",prodotti:"mat",prodotto:"mat",mat:"mat",manodopera:"man",man:"man",lavoro:"man",accessori:"acc",accessorio:"acc",acc:"acc"};
let eur;try{eur=new Intl.NumberFormat("it-IT",{style:"currency",currency:"EUR",useGrouping:"always"});eur.format(1)}catch(e){eur=new Intl.NumberFormat("it-IT",{style:"currency",currency:"EUR"})}
const num=new Intl.NumberFormat("it-IT",{maximumFractionDigits:3});
const uid=()=>Math.random().toString(36).slice(2,10)+Date.now().toString(36).slice(-4);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const n=v=>{const x=parseFloat(String(v??"").replace(",","."));return isFinite(x)?x:0};
const r2=x=>Math.round((x+Number.EPSILON)*100)/100;
const today=()=>new Date().toISOString().slice(0,10);
const fmtDate=d=>{if(!d)return"";const[y,m,g]=d.split("-");return `${g}/${m}/${y}`};

/* ---------- storage ---------- */
const store=window.PREV_STORE;

const IMG={tools:"img/manodopera.png"};
const DEF_AZ={nome:"",note:"",ragione:"",capsoc:"",pec:"",piva:"",cf:"",sede:"",oper:"",tel:"",email:"",web:"",iban:"",colore:"#a4c2f4",formato:"n",pref:"",next:1,
  foot:"",cond:"",pag:"",iva:22,logo:""};
/* listino iniziale per una ditta nuova: solo una voce generica di manodopera (i prodotti li aggiunge ogni ditta) */
const DEF_CAT=[
  {id:uid(),cat:"man",codice:"",titolo:"",descr:"Manodopera",um:"h",prezzo:0,pers:1,img:IMG.tools}
];
const IS=p=>(p&&window.IMG_DATA&&window.IMG_DATA[p])||p;
let az=Object.assign({},DEF_AZ,window.PREV_AZ_DEFAULT||{},store.get("azienda",{}));
if(/\(esempio\)/.test(az.nome))az=Object.assign({},DEF_AZ);
let catalog=store.get("listino",null)||DEF_CAT.slice();
// listino fornitori (listino.js): aggiunge le voci che non sono ancora presenti.
// Facoltativo (Dati azienda → «Listino fornitori incluso»): già attivo per chi lo usava, spento per le ditte nuove.
if(az.forn!=="si"&&az.forn!=="no")az.forn=store.get("listinoFornVer","")?"si":"no";
function applyForn(){const F=window.LISTINO_FORNITORI||[];if(!F.length||az.forn!=="si")return;const ver=String(F.length)+"-"+(F[0]&&F[0].id);
  if(store.get("listinoFornVer","")===ver)return;const have=new Set(catalog.map(x=>x.id));
  F.forEach(x=>{if(!have.has(x.id))catalog.push(Object.assign({},x))});
  // voci senza foto: usa quella del fornitore con lo stesso codice
  const key=c=>String(c||"").toLowerCase().replace(/^ubiquiti\s+(unifi\s+)?/,"").replace(/\s+/g,"-");
  const byCode={};F.forEach(x=>byCode[key(x.codice)]=x);
  catalog.forEach(x=>{if(!x.img&&byCode[key(x.codice)])x.img=byCode[key(x.codice)].img});store.set("listinoFornVer",ver);store.set("listino",catalog)}
applyForn();
if(catalog.some(x=>x.codice==="CLM-12"))catalog=DEF_CAT.concat(catalog.filter(x=>!["CLM-12","TUB-14","MO-INST","MO-ORA","STF-50","POMPA"].includes(x.codice)));
const CONN_DEF={connFinale:"PREZZO FINALE A VOI RISERVATO",voipTitolo:"LISTINO VOIP (tariffa al minuto iva esclusa senza scatto alla risposta)",connNote:"I prezzi sopra indicati si intendono iva esclusa",connDurata:"Durata minima contrattuale 24 mesi"};
/* stato del preventivo: "scaduto" non si sceglie, si calcola (bozza o inviato oltre la validità) */
const STATI={bozza:"📝 Bozza",inviato:"📤 Inviato",accettato:"✅ Accettato",rifiutato:"❌ Rifiutato",scaduto:"⌛ Scaduto"};
function scadenzaOf(a){if(!a.data||!n(a.validita))return"";const d=new Date(a.data+"T12:00:00");d.setDate(d.getDate()+n(a.validita));return d.toISOString().slice(0,10)}
function statoOf(a){const s=STATI[a.stato]?a.stato:"bozza";if((s==="bozza"||s==="inviato")&&a.salvato!==false){const sc=scadenzaOf(a);if(sc&&sc<today())return"scaduto"}return s}
let archive=store.get("archivio",null);
let q=store.get("bozza",null);
if(!q)q=newQuote(false);
normalize(q);
// bozza non ancora salvata: data di oggi
if(!q.salvato&&!q.importato)q.data=today();
if(!archive)archive=[];
function normalize(x){if(!x.tipo)x.tipo="lavoro";if(!STATI[x.stato])x.stato="bozza";if(!Array.isArray(x.conn))x.conn=[];if(!Array.isArray(x.voip))x.voip=[];Object.keys(CONN_DEF).forEach(k=>{if(x[k]==null)x[k]=CONN_DEF[k]});if(!x.layout)x.layout="lumia";if(x.titoloTab==null)x.titoloTab="";if(x.dataTab==null)x.dataTab=true;if(!x.totIva)x.totIva="piu";
  x.righe.forEach(r=>{if(r.pers==null)r.pers=1;if(r.codice==null)r.codice=""});return x}

function numOf(v){const m=String(v||"").replace(az.pref||"\u0000","").match(/\d+/);return m?parseInt(m[0],10):0}
/* i preventivi importati col loro numero originale non spostano la numerazione */
function nextNum(){const used=(archive||[]).filter(a=>!(a.importato&&a.importato.numDoc)).map(a=>numOf(a.numero));return Math.max(n(az.next)||1,...used.map(x=>x+1))}
function nextNumber(){const y=new Date().getFullYear(),k=nextNum();return `${az.pref?az.pref+" ":""}${az.formato==="anno"?String(k).padStart(3,"0")+"/"+y:k}`}
function blankRow(cat){return{id:uid(),cat:cat||"mat",codice:"",titolo:"",descr:"",um:cat==="man"?"h":"pz",qta:1,pers:1,prezzo:0,sconto:0,omaggio:false,img:cat==="man"?IMG.tools:"",link:""}}
function newQuote(sample){
  const base={id:uid(),numero:nextNumber(),data:today(),validita:30,rev:"",oggetto:"",
    cliente:{nome:"",piva:"",cf:"",legale:"",esecutiva:"",ref:"",tel:"",email:"",sdi:""},
    tipo:"lavoro",conn:[],voip:[],righe:[],sconto:0,scontoTipo:"%",iva:n(az.iva)||22,arr:"0",show:"all",showImg:true,showListino:true,layout:"lumia",titoloTab:"",dataTab:true,totIva:"piu",
    note:az.note||"",pag:az.pag||"",tempi:"",cond:az.cond||"",salvato:false};
  return base;
}
const lbl=x=>[x.codice,x.titolo].filter(Boolean).join(" - ")||String(x.descr||"").split("\n")[0]||"Voce";
function pick(c){return{cat:c.cat||"mat",titolo:c.titolo||"",descr:c.descr||"",um:c.um||"pz",prezzo:n(c.prezzo),pers:n(c.pers)||1,img:c.img||"",codice:c.codice||""}}

