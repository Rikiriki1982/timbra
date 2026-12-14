/* Preventivi · Documento A4 (anteprima e stampa).
   I file in questa cartella si caricano in ordine (vedi boot.js) e condividono le stesse variabili. */
"use strict";
/* ---------- documento A4 ---------- */
const eurP=v=>"€ "+eur.format(v).replace(/\s?€/,"").trim();
/* pezzo dell'anteprima collegato a un campo del modulo: cliccandolo (su computer) si modifica (vedi in fondo) */
const pf=(f,h)=>`<span data-f="${f}">${h}</span>`;
function lmDesc(r,i){
  const C=`<b data-f="r:${i}:codice">${esc(r.codice)}</b>`,T=`<b data-f="r:${i}:titolo">${esc(r.titolo)}</b>`;
  const head=r.codice&&r.titolo?`${C} - ${pf(`r:${i}:titolo`,esc(r.titolo))}`:r.codice?C:r.titolo?T:"";
  const lines=String(r.descr||"").split("\n").map(x=>x.replace(/^\s*[-•*]\s*/,"").trim()).filter(Boolean);
  let h=head?`<div class="ln">${head}</div>`:"";
  if(lines.length>1||(!head&&lines.length))h+=`<ul data-f="r:${i}:descr">${lines.map(l=>`<li>-&nbsp;&nbsp;&nbsp;&nbsp;${esc(l)}</li>`).join("")}</ul>`;
  else if(lines.length)h+=`<div class="sub" data-f="r:${i}:descr">${esc(lines[0])}</div>`;
  return h||`<span style='color:#999' data-f="r:${i}:titolo">Voce senza descrizione</span>`;
}
function lmPrice(x){
  const r=x.r,pz=eurP(n(r.prezzo)),qt=n(r.qta),pers=n(r.pers)||1,um=String(r.um||"").trim().toLowerCase();
  let h;
  if(r.cat==="man"||um==="h"||um==="ore"){h=`${pz} x ${um==="h"||um==="ore"?"ore ":(um&&um!=="pz"?um+" ":"")}${num.format(qt)}`;if(r.cat==="man"&&pers>1)h+=`<br>${pers} tecnici`}
  else h=qt!==1?`${pz} x${num.format(qt)}`:pz;
  if(!r.omaggio&&n(r.sconto)>0)h+=`<br><span style="color:#a15c00">sconto ${num.format(n(r.sconto))}%</span>`;
  return h;
}
/* sede legale del cliente con CAP e provincia (senza ripeterli se sono già scritti nell'indirizzo) */
function cliSede(cl){
  let s=String(cl.legale||"").trim();const cap=String(cl.cap||"").trim(),pr=String(cl.prov||"").replace(/[^a-z]/gi,"").toUpperCase();
  if(cap&&!s.includes(cap)){const i=s.lastIndexOf(",");s=i>=0?`${s.slice(0,i+1)} ${cap} ${s.slice(i+1).trim()}`.trim():(s?s+", ":"")+cap}
  if(pr&&!new RegExp("\\(\\s*"+pr+"\\s*\\)|\\b"+pr+"$","i").test(s))s+=(s?" ":"")+`(${pr})`;
  return s;
}
/* codice SDI nel documento solo se è spuntato «visibile» */
const cliSdi=cl=>cl.sdi&&cl.sdiVis?`<br>Cod. SDI ${pf("c_sdi",esc(cl.sdi))}`:"";
const pgFootHtml=()=>{if(!hasFoot())return "";const f=footLines(),row=a=>a.map(([l,v])=>`<div>${l?`<b>${l}</b>`:""}${esc(v)}</div>`).join("");
  return `<div class="pgsp"></div><div class="pgfoot" style="--ft-line:${esc(footRgb())}"><div class="pfh"><span class="pfn">${esc(f.name)}</span><span class="pfp">1</span></div><div class="pfc"><div>${row(f.L)}</div><div class="pfr">${row(f.R)}</div></div></div>`};
function renderConn(){
  const cl=q.cliente,t=calcConn(q),anyDett=q.conn.some(r=>String(r.dett||"").trim());
  const nl=s=>esc(s).replace(/\n/g,"<br>");
  const rows=q.conn.map((r,i)=>`<tr class="it">${anyDett?(String(r.dett||"").trim()?`<td class="ds" data-f="conn:${i}:titolo">${nl(r.titolo)}</td><td class="dt" data-f="conn:${i}:dett">${nl(r.dett)}</td>`:`<td class="ds" colspan="2" data-f="conn:${i}:titolo">${nl(r.titolo)}</td>`):`<td class="ds" data-f="conn:${i}:titolo">${nl(r.titolo)}</td>`}
    <td class="cq" data-f="conn:${i}:qta">${num.format(n(r.qta))}</td><td class="cq" data-f="conn:${i}:una">${eurP(n(r.una))}</td><td class="cq" data-f="conn:${i}:can">${eurP(n(r.can))}</td></tr>`).join("")||`<tr><td colspan="4" style="text-align:center;color:#999">Aggiungi i servizi del preventivo</td></tr>`;
  const eurV=v=>"€ "+new Intl.NumberFormat("it-IT",{minimumFractionDigits:2,maximumFractionDigits:3}).format(v);
  const voip=q.voip.length&&q.voipVis!==false?`<table class="cn" style="margin-top:7mm"><tr><td class="hd2" colspan="2" data-f="q_voipTitolo">${esc(q.voipTitolo)}</td></tr>${q.voip.map((r,i)=>`<tr><td class="ds" data-f="voip:${i}:label">${esc(r.label)}</td><td class="cq" style="width:28mm" data-f="voip:${i}:prezzo">${eurV(n(r.prezzo))}</td></tr>`).join("")}</table>`:"";
  const note=[q.connNote,q.connDurata].filter(x=>String(x||"").trim());
  $("#sheet").innerHTML=`<div class="lm" style="--lm-col:${esc(az.colore||"#a4c2f4")}">
   <div class="lh"><div>${az.logo?`<img src="${esc(az.logo)}" alt="Logo">`:`<b style="font-size:16pt">${esc(az.nome)}</b>`}</div><div class="web">${esc(az.web)}</div></div>
   <div class="lp">
    <div class="ogg" data-f="q_oggetto">OGGETTO:<br>${esc(q.oggetto).replace(/\n/g,"<br>")}</div>
    <div class="cli"><div class="cn">Spett. ${pf("c_nome",esc(cl.nome))}${cl.piva?`<br>p.iva ${pf("c_piva",esc(cl.piva))}`:""}</div>
     <div class="ca">${pf("c_legale",esc(cliSede(cl)))}${cl.esecutiva?`<br>Sede esecutiva: ${pf("c_esecutiva",esc(cl.esecutiva))}`:""}${cl.cf?`<br>C.F. ${pf("c_cf",esc(cl.cf))}`:""}${cliSdi(cl)}${cl.ref?`<br>Alla c.a. ${pf("c_ref",esc(cl.ref))}`:""}</div></div>
   </div>
   <div class="pn">Preventivo ${pf("q_numero",esc(q.numero))}${q.rev?" "+pf("q_rev",esc(q.rev)):""} del ${pf("q_data",fmtDate(q.data))}</div>
   <table class="cn"><tr><td class="hd2"${anyDett?' colspan="2"':""}>SERVIZIO/PRODOTTO</td><td class="hd2 c">QUANTITA'</td><td class="hd2 c">UNA TANTUM</td><td class="hd2 c">CANONE MENSILE</td></tr>
    ${rows}
    <tr class="fin"><td class="tl2" colspan="${anyDett?3:2}" data-f="q_connFinale">${esc(q.connFinale)}</td><td class="ta2">${eurP(t.una)}</td><td class="ta2">${eurP(t.can)}</td></tr></table>
   ${voip}
   ${note.length?`<div class="cnote">${note.map(x=>`<span data-f="${x===q.connNote?"q_connNote":"q_connDurata"}">${esc(x)}</span>`).join("<span>-</span>")}</div>`:""}
   ${az.foot?`<div class="after" style="color:#666;font-size:8pt">${esc(az.foot)}</div>`:""}
   ${pgFootHtml()}
  </div>`;
}
function renderLumia(c){
  const cl=q.cliente,lw=q.showImg;const cols=lw?4:3;
  const rows=Object.keys(CATS).flatMap(k=>c.rows.filter(x=>x.r.cat===k));
  const disc=c.listino>c.subtot;
  let tot=`<u>${eurP(c.imp)} +iva</u>`;
  if(q.totIva==="dettaglio")tot=`<span class="sm">Imponibile ${eurP(c.imp)}</span><span class="sm">IVA ${num.format(n(q.iva))}% ${eurP(c.ivaV)}</span><u>${eurP(c.tot)} iva incl.</u>`;
  let pre="";
  if(c.sc>0||disc&&q.showListino)pre=`<span class="sm">${disc&&q.showListino?"Listino "+eurP(c.listino):"Subtotale "+eurP(c.subtot)}</span>`+
    (disc&&q.showListino?`<span class="sm">Sconti voci − ${eurP(r2(c.listino-c.subtot))}</span>`:"")+(c.sc>0?`<span class="sm">Sconto${q.scontoTipo==="%"&&n(q.sconto)?" "+num.format(n(q.sconto))+"%":""} − ${eurP(c.sc)}</span>`:"");
  const after=[q.tempi&&`<b>Tempi</b>${pf("q_tempi",esc(q.tempi))}`,q.pag&&`<b>Pagamento</b>${pf("q_pag",esc(q.pag))}${az.iban?" – IBAN "+esc(az.iban):""}`,q.cond&&`<b>Condizioni</b>${pf("q_cond",esc(q.cond))}`].filter(Boolean).join("");
  $("#sheet").innerHTML=`<div class="lm" style="--lm-col:${esc(az.colore||"#a4c2f4")}">
   <div class="lh"><div>${az.logo?`<img src="${esc(az.logo)}" alt="Logo">`:`<b style="font-size:16pt">${esc(az.nome)}</b>`}</div><div class="web">${esc(az.web)}</div></div>
   <div class="lp">
    <div class="ogg" data-f="q_oggetto">OGGETTO:<br>${esc(q.oggetto).replace(/\n/g,"<br>")}</div>
    <div class="cli"><div class="cn">Spett.${pf("c_nome",esc(cl.nome))}${cl.piva?`<br>p.iva ${pf("c_piva",esc(cl.piva))}`:""}</div>
     <div class="ca">${pf("c_legale",esc(cliSede(cl)))}${cl.esecutiva?`<br>Sede esecutiva: ${pf("c_esecutiva",esc(cl.esecutiva))}`:""}${cl.cf?`<br>C.F. ${pf("c_cf",esc(cl.cf))}`:""}${cliSdi(cl)}${cl.ref?`<br>Alla c.a. ${pf("c_ref",esc(cl.ref))}`:""}</div></div>
   </div>
   <div class="pn">Preventivo ${pf("q_numero",esc(q.numero))}${q.rev?" "+pf("q_rev",esc(q.rev)):""} del ${pf("q_data",fmtDate(q.data))}</div>
   <table>
    <tr>${q.dataTab?`<td class="hd" style="width:${lw?"25mm":"30mm"}" data-f="q_data">${fmtDate(q.data)}</td>`:""}<td class="hd" colspan="${q.dataTab?cols-1:cols}" data-f="q_titoloTab">PREVENTIVO ${esc(q.titoloTab).toUpperCase()}</td></tr>
    <tr>${lw?"<th>IMMAGINE</th>":""}<th>DESCRIZIONE</th><th>PREZZO CAD</th><th>TOT</th></tr>
    ${rows.map(x=>{const r=x.r,i=q.righe.indexOf(r),img=r.img||(r.cat==="man"?IMG.tools:"");return `<tr class="it">${lw?`<td class="im">${img?`<img src="${esc(IS(img))}" alt="" referrerpolicy="no-referrer">`:""}</td>`:""}
      <td class="ds">${lmDesc(r,i)}</td><td class="pr" data-f="r:${i}:prezzo">${lmPrice(x)}</td>
      <td class="tt" data-f="r:${i}:qta">${r.omaggio?`<s>${eurP(x.lordo)}</s><span class="gift">OMAGGIO</span>`:(x.netto!==x.lordo&&q.showListino?`<s>${eurP(x.lordo)}</s>`:"")+(r.omaggio?"":eurP(x.netto))}</td></tr>`}).join("")||`<tr><td colspan="${cols}" style="text-align:center;color:#999">Aggiungi le voci del preventivo</td></tr>`}
    <tr><td class="nt" colspan="${cols-1}" rowspan="2" data-f="q_note">${esc(q.note)}</td><td class="tl">Totale</td></tr>
    <tr><td class="ta" data-f="q_sconto">${pre}${tot}</td></tr>
   </table>
   ${after?`<div class="after">${after}</div>`:""}
   ${az.foot?`<div class="after" style="color:#666;font-size:8pt">${esc(az.foot)}</div>`:""}
   ${pgFootHtml()}
  </div>`;
}
function renderSheet(){
  if(q.tipo==="conn"){renderConn();return}
  const c=calc(q),cl=q.cliente,show=q.show;
  if(q.layout!=="classico"){renderLumia(c);return}
  const scad=q.data&&n(q.validita)?(()=>{const d=new Date(q.data);d.setDate(d.getDate()+n(q.validita));return d.toISOString().slice(0,10)})():"";
  const cols=show==="all"?6:show==="tot"?4:3;
  const useImg=q.showImg&&q.righe.some(r=>r.img);const colsImg=useImg?1:0;
  let rowsH="";
  for(const cat of Object.keys(CATS)){
    const list=c.rows.filter(x=>x.r.cat===cat);if(!list.length)continue;
    rowsH+=`<tr class="cat"><td colspan="${cols+colsImg}">${CATS[cat]}</td></tr>`;
    for(const x of list){const r=x.r,i=q.righe.indexOf(r);const disc=!r.omaggio&&n(r.sconto)>0;
      rowsH+=`<tr>${useImg?`<td style="width:19mm">${r.img?`<img class="pimg" src="${esc(IS(r.img))}" alt="" referrerpolicy="no-referrer">`:""}</td>`:""}
       <td><div class="ititle" data-f="r:${i}:titolo">${esc(r.titolo)||"<span style='color:#999'>Voce senza titolo</span>"}</div>${r.descr?`<div class="idesc" data-f="r:${i}:descr">${esc(r.descr)}</div>`:""}
        ${r.omaggio?`<span class="tag">Omaggio</span>`:disc?`<span class="tag sc">Sconto ${num.format(n(r.sconto))}%</span>`:""}</td>
       <td class="num" data-f="r:${i}:qta">${num.format(n(r.qta))}</td><td data-f="r:${i}:um">${esc(r.um)}</td>
       ${show==="all"?`<td class="num" data-f="r:${i}:prezzo">${eur.format(n(r.prezzo))}</td><td class="num" data-f="r:${i}:sconto">${disc?num.format(n(r.sconto))+"%":r.omaggio?"100%":"–"}</td>`:""}
       ${show!=="none"?`<td class="num" data-f="r:${i}:prezzo">${(r.omaggio||disc)&&q.showListino?`<span class="old">${eur.format(x.lordo)}</span>`:""}${r.omaggio?"0,00 €":eur.format(x.netto)}</td>`:""}</tr>`;
    }
  }
  const anyDisc=c.listino>c.subtot;
  $("#sheet").innerHTML=`
   <div class="hdr">
    <div class="az">${az.logo?`<img class="logo" src="${esc(az.logo)}" alt="Logo">`:""}<b>${esc(az.nome)}</b><br>
      ${esc(az.sede)}${az.oper?`<br>Sede operativa: ${esc(az.oper)}`:""}<br>
      P.IVA ${esc(az.piva)}${az.cf&&az.cf!==az.piva.replace(/^IT/,"")?` · C.F. ${esc(az.cf)}`:""}<br>
      ${[az.tel&&"Tel. "+esc(az.tel),esc(az.email),esc(az.web)].filter(Boolean).join(" · ")}</div>
    <div class="docid"><div class="t">PREVENTIVO</div><div class="n">N. ${pf("q_numero",esc(q.numero))}${q.rev?` – ${pf("q_rev",esc(q.rev))}`:""}</div>
      <div class="d">Data ${pf("q_data",fmtDate(q.data))}${scad?`<br>Valido fino al ${pf("q_validita",fmtDate(scad))}`:""}</div></div>
   </div>
   <div class="parties">
    <div class="box"><div class="lbl">Cliente</div><b data-f="c_nome">${esc(cl.nome)||"—"}</b><br>
      ${cl.piva?`P.IVA ${pf("c_piva",esc(cl.piva))}`:""}${cl.cf&&cl.cf!==cl.piva.replace(/^IT/,"")?`${cl.piva?" · ":""}C.F. ${pf("c_cf",esc(cl.cf))}`:""}
      ${cliSdi(cl)}${cl.ref?`<br>Alla c.a. ${pf("c_ref",esc(cl.ref))}`:""}
      ${cl.tel||cl.email?`<br>${[cl.tel&&pf("c_tel",esc(cl.tel)),cl.email&&pf("c_email",esc(cl.email))].filter(Boolean).join(" · ")}`:""}</div>
    <div class="box"><div class="lbl">Sede legale</div>${pf("c_legale",esc(cliSede(cl))||"—")}
      <div class="lbl" style="margin-top:2mm">Sede esecutiva</div>${pf("c_esecutiva",esc(cl.esecutiva)||(cliSede(cl)?"Coincide con la sede legale":"—"))}</div>
   </div>
   ${q.oggetto?`<div class="ogg" data-f="q_oggetto"><span>Oggetto</span>${esc(q.oggetto).replace(/\n/g,"<br>")}</div>`:""}
   <table class="items"><thead><tr>${useImg?"<th></th>":""}<th>Descrizione</th><th class="num">Q.tà</th><th>U.M.</th>
     ${show==="all"?`<th class="num">Prezzo unit.</th><th class="num">Sc.</th>`:""}${show!=="none"?`<th class="num">Importo</th>`:""}</tr></thead>
    <tbody>${rowsH||`<tr><td colspan="${cols+colsImg}" style="color:#999;padding:6mm 0;text-align:center">Aggiungi le voci del preventivo</td></tr>`}</tbody></table>
   <div class="bottom">
    <div class="notes">
     ${q.note?`<p class="lbl">Note</p>${pf("q_note",esc(q.note))}<br><br>`:""}
     ${q.pag?`<p class="lbl">Pagamento</p>${pf("q_pag",esc(q.pag))}${az.iban?`<br>IBAN ${esc(az.iban)}`:""}<br><br>`:""}
     ${q.tempi?`<p class="lbl">Tempi</p>${pf("q_tempi",esc(q.tempi))}<br><br>`:""}
     ${q.cond?`<p class="lbl">Condizioni</p>${pf("q_cond",esc(q.cond))}`:""}
    </div>
    <div>
     <table class="tot">
      ${anyDisc&&q.showListino?`<tr><td>Totale a listino</td><td class="num">${eur.format(c.listino)}</td></tr><tr class="disc"><td>Sconti e omaggi sulle voci</td><td class="num">− ${eur.format(r2(c.listino-c.subtot))}</td></tr>`:""}
      ${Object.keys(CATS).filter(k=>q.righe.some(r=>r.cat===k)).length>1?Object.keys(CATS).filter(k=>q.righe.some(r=>r.cat===k)).map(k=>`<tr><td>${CATS[k]}</td><td class="num">${eur.format(c.sub[k])}</td></tr>`).join(""):""}
      <tr><td><b>Totale voci</b></td><td class="num"><b>${eur.format(c.subtot)}</b></td></tr>
      ${c.sc>0?`<tr class="disc"><td>Sconto${q.scontoTipo==="%"&&n(q.sconto)?" "+num.format(n(q.sconto))+"%":""}${c.arr?" e arrotondamento":""}</td><td class="num">− ${eur.format(c.sc)}</td></tr>`:""}
      <tr data-f="q_sconto"><td>Imponibile</td><td class="num">${eur.format(c.imp)}</td></tr>
      <tr data-f="q_iva"><td>IVA ${num.format(n(q.iva))}%</td><td class="num">${eur.format(c.ivaV)}</td></tr>
      <tr class="grand"><td>Totale</td><td class="num">${eur.format(c.tot)}</td></tr>
     </table>
     ${c.risparmio>0.009?`<div class="save">Risparmio sul prezzo di listino: ${eur.format(c.risparmio)} + IVA</div>`:""}
    </div>
   </div>
   <div class="sign"><div>Luogo e data</div><div>Per accettazione (timbro e firma del cliente)</div></div>
   ${az.foot?`<div class="foot">${esc(az.foot)}</div>`:""}
   ${pgFootHtml()}`;
}


/* ---------- anteprima su computer: resta ferma a destra, si adatta alla larghezza e si modifica cliccandola ----------
   Ogni pezzo collegato a un campo ha data-f: un id del modulo (es. "q_oggetto") oppure "r:2:prezzo" (voce 2),
   "conn:0:titolo" (servizio 0), "voip:1:label" (tariffa 1). Su telefono non cambia niente. */
const WIDE=matchMedia("(min-width:1101px)");
function fitSheet(){
  const w=$(".sheet-wrap"),s=$("#sheet"),h=$("header.top");
  if(h)document.documentElement.style.setProperty("--hh",h.offsetHeight+"px");
  if(!w||!s||!w.clientWidth)return;
  s.style.zoom="";
  if(WIDE.matches){const z=Math.min(1,(w.clientWidth-4)/s.offsetWidth);if(z<1)s.style.zoom=z.toFixed(3)}
}
function pvTarget(f){
  const m=/^(r|conn|voip):(\d+):(\w+)$/.exec(f||"");
  if(!m)return f?document.getElementById(f):null;
  return $(`${{r:"#rows",conn:"#connRows",voip:"#voipRows"}[m[1]]} .row-card[data-i="${m[2]}"] [data-k="${m[3]}"]`);
}
/* il contrario: dal campo del modulo al suo data-f */
function pvKey(t){
  if(!t||!t.closest)return "";
  const card=t.closest(".row-card"),box=card&&card.parentElement;
  if(card&&t.dataset.k&&box)return ({rows:"r",connRows:"conn",voipRows:"voip"}[box.id]||"x")+":"+card.dataset.i+":"+t.dataset.k;
  return t.id||"";
}
/* evidenzia nell'anteprima il pezzo del campo che si sta modificando (resta anche quando l'anteprima si ridisegna) */
function pvMark(f,scroll){
  let st=$("#pvStyle");if(!st){st=document.createElement("style");st.id="pvStyle";document.head.appendChild(st)}
  const k=String(f||"").replace(/"/g,"");
  st.textContent=k?`@media screen{#sheet [data-f="${k}"]{background:rgba(255,200,0,.28);outline:2px solid #f0a800;outline-offset:1px}}`:"";
  if(!k||!scroll||!WIDE.matches)return;
  const w=$(".sheet-wrap"),el=$(`#sheet [data-f="${k}"]`);if(!el||!w)return;
  const wr=w.getBoundingClientRect(),r=el.getBoundingClientRect();
  if(r.top<wr.top+10||r.bottom>wr.bottom-10)w.scrollTo({top:w.scrollTop+r.top-wr.top-wr.height/3,behavior:"smooth"});
}
let pvEd=null;
function pvClose(){if(pvEd){const b=pvEd;pvEd=null;b.remove()}$$(".pv-on").forEach(x=>x.classList.remove("pv-on"));pvMark("")}
function pvLabel(t){const l=t.closest("label");const s=l?[...l.childNodes].filter(x=>x.nodeType===3).map(x=>x.textContent).join(" ").trim():"";return s||t.placeholder||"Modifica"}
$("#sheet").addEventListener("click",e=>{
  if(!WIDE.matches)return;
  const el=e.target.closest("[data-f]");if(!el)return;
  const f=el.dataset.f,t=pvTarget(f);if(!t)return;
  pvClose();
  // il modulo a sinistra scorre fino al campo e lo evidenzia
  t.classList.add("pv-on");
  t.scrollIntoView({block:"center",behavior:"smooth"});
  if(t.tagName==="SELECT"||t.type==="checkbox"){t.focus({preventScroll:true});pvMark(f);return}
  // casella di modifica direttamente sull'anteprima, collegata al campo del modulo
  const w=$(".sheet-wrap"),wr=w.getBoundingClientRect(),r=el.getBoundingClientRect(),ta=t.tagName==="TEXTAREA";
  const box=document.createElement("div");box.className="pv-ed";
  const ed=document.createElement(ta?"textarea":"input");ed.className="inp";
  if(ta)ed.rows=Math.min(6,Math.max(2,t.value.split("\n").length));
  else{ed.type=t.type||"text";["step","min","max","inputmode","maxlength","placeholder"].forEach(a=>{if(t.hasAttribute(a))ed.setAttribute(a,t.getAttribute(a))})}
  ed.value=t.value;
  const lb=document.createElement("div");lb.className="pv-lbl";lb.textContent=pvLabel(t)+(ta?" · Esc per chiudere":" · Invio per chiudere");
  box.append(lb,ed);
  const width=Math.min(Math.max(r.width+16,260),wr.width-16);
  box.style.width=width+"px";
  box.style.left=Math.max(6,Math.min(r.left-wr.left+w.scrollLeft-8,w.scrollLeft+wr.width-width-8))+"px";
  box.style.top=(r.bottom-wr.top+w.scrollTop+4)+"px";
  w.appendChild(box);pvEd=box;
  ed.addEventListener("input",()=>{t.value=ed.value;t.dispatchEvent(new Event("input",{bubbles:true}))});
  ed.addEventListener("keydown",k=>{if(k.key==="Escape"||(k.key==="Enter"&&!ta)){k.preventDefault();pvClose()}});
  ed.addEventListener("blur",()=>setTimeout(()=>{if(pvEd===box&&!box.contains(document.activeElement))pvClose()},150));
  ed.focus({preventScroll:true});if(!ta&&ed.type!=="date"&&ed.type!=="number")ed.select();
  pvMark(f);
});
// cliccando un campo del modulo si illumina il suo pezzo nell'anteprima
$("#v-quote .editor").addEventListener("focusin",e=>{if(WIDE.matches&&!pvEd)pvMark(pvKey(e.target),true)});
$("#v-quote .editor").addEventListener("focusout",()=>{if(!pvEd)pvMark("")});
if(window.ResizeObserver){const ro=new ResizeObserver(()=>fitSheet());ro.observe($(".sheet-wrap"));ro.observe($("header.top"))}
WIDE.addEventListener("change",()=>{pvClose();fitSheet()});
