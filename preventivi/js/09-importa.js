/* Preventivi · Importa un preventivo già fatto fuori dall'app (Word .docx, PDF, Excel .xlsx, testo).
   Il testo del file si legge qui nel browser; l'AI gratuita (funzione «leggi-preventivo») ne ricava
   cliente, righe, quantità e prezzi. Il preventivo si apre come bozza da controllare prima di salvarlo. */
"use strict";

/* ---------- lettura dei file ---------- */
// file .docx e .xlsx sono archivi zip: li apriamo senza librerie (DecompressionStream del browser)
async function unzipFile(buf,want){
  const v=new DataView(buf),u8=new Uint8Array(buf),out={};
  let e=-1;for(let i=buf.byteLength-22;i>=Math.max(0,buf.byteLength-65557);i--)if(v.getUint32(i,true)===0x06054b50){e=i;break}
  if(e<0)throw new Error("Il file non è un documento Word/Excel valido");
  let p=v.getUint32(e+16,true);const cnt=v.getUint16(e+10,true);
  for(let k=0;k<cnt;k++){
    if(v.getUint32(p,true)!==0x02014b50)break;
    const met=v.getUint16(p+10,true),csz=v.getUint32(p+20,true),nl=v.getUint16(p+28,true),xl=v.getUint16(p+30,true),cl=v.getUint16(p+32,true),off=v.getUint32(p+42,true);
    const name=new TextDecoder().decode(u8.subarray(p+46,p+46+nl));p+=46+nl+xl+cl;
    if(!want(name))continue;
    const d=off+30+v.getUint16(off+26,true)+v.getUint16(off+28,true),raw=u8.subarray(d,d+csz);
    let data=raw;
    if(met===8){const ds=new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"));data=new Uint8Array(await new Response(ds).arrayBuffer())}
    else if(met!==0)continue;
    out[name]=new TextDecoder().decode(data);
  }
  return out;
}
const xmlTxt=s=>s.replace(/<[^>]+>/g,"").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&#(\d+);/g,(m,c)=>String.fromCharCode(+c)).replace(/&amp;/g,"&");
function docxText(x){
  const b=(x.match(/<w:body[\s\S]*<\/w:body>/)||[x])[0];
  return xmlTxt(b.replace(/<w:tab\/>/g,"\t").replace(/<w:(br|cr)\/>/g,"\n").replace(/<\/w:p>/g,"\n").replace(/<\/w:tc>/g," | ").replace(/<\/w:tr>/g,"\n"))
    .replace(/[ \t]*\n[ \t]*\|/g," |").replace(/\n{3,}/g,"\n\n").trim();
}
function xlsxText(files){
  const ss=[];(files["xl/sharedStrings.xml"]||"").replace(/<si>([\s\S]*?)<\/si>/g,(m,a)=>{ss.push(xmlTxt(a.replace(/<rPh[\s\S]*?<\/rPh>/g,"")));return""});
  return Object.keys(files).filter(f=>/^xl\/worksheets\/sheet\d+\.xml$/.test(f)).sort().map(f=>{
    const rows=[];files[f].replace(/<row[^>]*>([\s\S]*?)<\/row>/g,(m,r)=>{
      const cells=[];r.replace(/<c([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g,(m2,at,body)=>{body=body||"";
        const t=(at.match(/\bt="(\w+)"/)||[])[1],vv=(body.match(/<v>([\s\S]*?)<\/v>/)||[])[1];
        let val=t==="s"?ss[+vv]||"":t==="inlineStr"?xmlTxt(body):vv!=null?xmlTxt(vv):"";
        if(String(val).trim())cells.push(String(val).trim());return""});
      if(cells.length)rows.push(cells.join(" | "));return""});
    return rows.join("\n")}).join("\n\n").trim();
}
async function pdfText(buf){
  const pdfjs=await import(new URL("lib/pdfjs/pdf.min.mjs",location.href).href);
  pdfjs.GlobalWorkerOptions.workerSrc=new URL("lib/pdfjs/pdf.worker.min.mjs",location.href).href;
  const doc=await pdfjs.getDocument({data:new Uint8Array(buf)}).promise,pages=[];
  for(let i=1;i<=Math.min(doc.numPages,30);i++){
    const tc=await (await doc.getPage(i)).getTextContent(),lines=[];
    // ricompone le righe: pezzi alla stessa altezza vanno sulla stessa riga, separati da « | » se lontani
    tc.items.filter(it=>it.str&&it.str.trim()).forEach(it=>{const y=Math.round(it.transform[5]),x=it.transform[4];
      let l=lines.find(l=>Math.abs(l.y-y)<=3);if(!l)lines.push(l={y,parts:[]});l.parts.push({x,s:it.str,w:it.width||0})});
    lines.sort((a,b)=>b.y-a.y);
    pages.push(lines.map(l=>{l.parts.sort((a,b)=>a.x-b.x);let s="",end=null;
      l.parts.forEach(p=>{s+=end==null?p.s:(p.x-end>25?" | ":p.x-end>1?" ":"")+p.s;end=p.x+p.w});return s}).join("\n"));
  }
  return pages.join("\n\n").trim();
}
async function fileText(f){
  const nm=(f.name||"").toLowerCase(),buf=await f.arrayBuffer();
  if(/\.docx$/.test(nm))return docxText((await unzipFile(buf,x=>x==="word/document.xml"))["word/document.xml"]||"");
  if(/\.xlsx$/.test(nm))return xlsxText(await unzipFile(buf,x=>x==="xl/sharedStrings.xml"||/^xl\/worksheets\/sheet\d+\.xml$/.test(x)));
  if(/\.pdf$/.test(nm))return pdfText(buf);
  if(/\.(txt|csv|md)$/.test(nm))return new TextDecoder().decode(buf).trim();
  if(/\.(doc|xls)$/.test(nm))throw new Error("I file .doc/.xls vecchi non si leggono: aprili e salvali come .docx/.xlsx o PDF");
  throw new Error("Formato non supportato: usa un file Word (.docx), PDF o Excel (.xlsx)");
}

/* ---------- dal risultato dell'AI al preventivo ---------- */
function quoteFromImport(d,fileName){
  const x=newQuote(false);x.tipo="lavoro";
  const numDoc=!!String(d.numero||"").trim();
  if(numDoc)x.numero=String(d.numero).trim();
  if(d.data)x.data=d.data;
  if(n(d.validita)>0)x.validita=n(d.validita);
  x.oggetto=d.oggetto||"";
  // cliente: se è già in anagrafica (stessa P.IVA o stesso nome) si completano i dati mancanti
  const c=Object.assign({},x.cliente),dc=d.cliente||{};
  Object.keys(dc).forEach(k=>{if(dc[k])c[k]=dc[k]});
  const cl=store.get("clienti",[]),old=cl.find(o=>(c.piva&&o.piva===c.piva)||(c.nome&&String(o.nome||"").toLowerCase()===c.nome.toLowerCase()));
  if(old)Object.keys(old).forEach(k=>{if(!c[k]&&old[k])c[k]=old[k]});
  x.cliente=c;
  x.righe=(d.righe||[]).map(r=>{const b=blankRow(r.cat==="man"?"man":"mat");
    return Object.assign(b,{titolo:r.titolo||"",descr:r.descr||"",um:r.um||b.um,qta:n(r.qta)||1,prezzo:n(r.prezzo),sconto:n(r.sconto)})});
  if(n(d.sconto)>0){x.sconto=n(d.sconto);x.scontoTipo=d.scontoTipo==="€"?"€":"%"}
  if(n(d.iva)>0)x.iva=n(d.iva);
  ["note","pag","tempi","cond"].forEach(k=>{if(d[k])x[k]=d[k]});
  x.importato={file:fileName||"",il:new Date().toISOString(),numDoc,totDoc:n(d.totale)};
  return normalize(x);
}
// cose da guardare bene prima di salvare
function importChecks(x){
  const w=[],imp=calc(Object.assign({},x,{arr:"0"})).imp,td=x.importato&&x.importato.totDoc;
  if(td&&Math.abs(td-imp)>=1)w.push(`Il totale scritto nel documento è <b>${eur.format(td)}</b>, ma la somma delle voci fa <b>${eur.format(imp)}</b> (IVA esclusa): controlla quantità e prezzi.`);
  if(!x.cliente.nome)w.push("Non ho trovato il nome del cliente.");
  if(!x.righe.length)w.push("Non ho trovato voci con i prezzi.");
  x.righe.forEach((r,i)=>{if(!n(r.prezzo))w.push(`La voce ${i+1} («${esc(r.titolo||r.descr).slice(0,60)}») non ha il prezzo.`)});
  if(x.importato&&x.importato.numDoc&&archive.some(a=>a.id!==x.id&&a.numero===x.numero))w.push(`Esiste già un preventivo numero <b>${esc(x.numero)}</b> nell'archivio.`);
  if(x.importato&&!x.importato.numDoc)w.push(`Il documento non ha un numero: gli ho dato il prossimo numero libero (${esc(x.numero)}).`);
  return w;
}

/* ---------- finestra «Importa preventivo» ---------- */
function importModal(){
  modal(`<h3>📥 Importa un preventivo già fatto</h3>
   <p class="hint" style="margin-bottom:10px">Scegli il file del preventivo (Word .docx, PDF o Excel .xlsx). L'app legge cliente, voci, quantità e prezzi; poi controlli tu prima di salvare.</p>
   <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><button class="btn primary" id="imFile">📄 Scegli il file</button><span id="imNome" class="muted"></span></div>
   <details style="margin-top:10px"><summary class="muted" style="cursor:pointer">Oppure incolla il testo del preventivo</summary><textarea id="imTxt" class="inp" rows="7" style="margin-top:6px"></textarea></details>
   <p id="imMsg" class="hint" role="status" style="min-height:1.2em"></p>
   <div style="display:flex;gap:6px;justify-content:flex-end;margin-top:6px"><button class="btn" data-close>Annulla</button><button class="btn primary" id="imGo">Leggi il preventivo</button></div>`);
  let file=null;const msg=$("#imMsg");
  const inp=document.createElement("input");inp.type="file";inp.accept=".docx,.pdf,.xlsx,.txt,.doc,.xls";inp.hidden=true;$("#modalRoot .modal").appendChild(inp);
  inp.onchange=()=>{file=inp.files[0]||null;$("#imNome").textContent=file?file.name:"";if(file)go()};
  $("#imFile").onclick=()=>{inp.value="";inp.click()};
  const go=async()=>{
    const txt=$("#imTxt").value.trim();
    if(!file&&!txt){msg.textContent="Scegli prima il file del preventivo.";return}
    if(!window.PREV_FN){msg.textContent="L'importazione funziona dopo l'accesso nell'app (serve internet).";return}
    const b=$("#imGo");b.disabled=true;$("#imFile").disabled=true;
    try{
      msg.textContent="⏳ Leggo il file…";
      const text=file?await fileText(file):txt;
      if(text.replace(/\s/g,"").length<20)throw new Error(file&&/\.pdf$/i.test(file.name)?"Nel PDF non c'è testo: forse è una scansione (foto). Serve il file originale Word o un PDF creato dal computer.":"Nel file non c'è testo da leggere.");
      msg.textContent="⏳ Capisco cliente, voci e prezzi… (qualche secondo)";
      const d=await window.PREV_FN("leggi-preventivo",{text,ditta:az.ragione||az.nome||""});
      if(d&&d.error)throw new Error(d.error);
      q=quoteFromImport(d||{},file?file.name:"testo incollato");store.set("bozza",q);
      closeModal();fillForm();show("quote");window.scrollTo(0,0);
      toast("Preventivo importato: controllalo e premi «Salva nell'archivio»");
    }catch(e){msg.textContent="❌ "+(e.message||e);b.disabled=false;$("#imFile").disabled=false}
  };
  $("#imGo").onclick=go;
}

// riquadro in cima al modulo finché il preventivo importato non è salvato
function impBar(){
  const el=$("#impBar");if(!el)return;
  if(!q.importato||q.salvato){el.hidden=true;el.innerHTML="";return}
  const w=importChecks(q);
  el.hidden=false;
  el.innerHTML=`<h2>📥 Preventivo importato${q.importato.file?" da «"+esc(q.importato.file)+"»":""}</h2>
   <p>Controlla cliente, voci, quantità e prezzi qui sotto (l'anteprima a destra mostra il documento). Puoi correggere tutto. Quando va bene premi il pulsante.</p>
   ${w.map(t=>`<p class="imp-warn">⚠️ ${t}</p>`).join("")}
   <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><button class="btn primary" id="impSave">💾 Salva nell'archivio</button><button class="btn" id="impNo">Annulla importazione</button></div>`;
  $("#impSave").onclick=()=>{saveQuote(false);impBar()};
  $("#impNo").onclick=()=>confirmBox("Annullare il preventivo importato?",()=>{q=newQuote(false);normalize(q);store.set("bozza",q);fillForm()});
}
{const ff=fillForm;fillForm=function(){ff();impBar()}}
{const ch=changed;let t;changed=function(a){ch(a);clearTimeout(t);t=setTimeout(impBar,400)}}
$("#bImporta").onclick=()=>importModal();
impBar();
