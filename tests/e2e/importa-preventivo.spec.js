// Importa un preventivo già fatto (Word / PDF): il testo si legge nel browser, l'AI (finta qui) ricava i dati,
// il preventivo si apre come bozza da controllare, con gli avvisi, e si salva nell'archivio senza spostare la numerazione.
const path=require('path');
const {test,expect,seed}=require('./fixture');
const F=n=>path.join(__dirname,'file-prova',n);

const AI={numero:'45/2025',data:'2026-10-28',validita:0,oggetto:'Posa fibra ottica in Via Roma',
  cliente:{nome:'Comune di Prova',piva:'01234567890',cf:'',legale:'Piazza Garibaldi, 3, Pavia',cap:'27100',prov:'PV',esecutiva:'',ref:'',tel:'',email:'',sdi:''},
  righe:[{titolo:'Noleggio piattaforma aerea',descr:'',cat:'mat',qta:1,um:'corpo',prezzo:500,totale:500,sconto:0},
         {titolo:'Squadra tecnica (3 tecnici)',descr:'',cat:'man',qta:4,um:'gg',prezzo:1000,totale:4000,sconto:0},
         {titolo:'Materiale di consumo',descr:'',cat:'mat',qta:1,um:'corpo',prezzo:300,totale:300,sconto:0}],
  sconto:0,scontoTipo:'%',iva:0,totale:2570,note:'Sgombero dei portici a cura del Comune.',pag:'',tempi:'2 giorni lavorativi',cond:''};
const db=seed();db.fn={'leggi-preventivo':AI};

test.describe('importa',()=>{
  test.use({db});

  test('da Word: legge il testo, apre la bozza con gli avvisi e la salva nell\'archivio',async({page})=>{
    await page.goto('/preventivi/');
    await expect(page.locator('#syncSt')).toContainText('Salvato');
    await page.locator('#bNew').click();
    await page.locator('#nvImp').click();
    const fc=page.waitForEvent('filechooser');
    await page.locator('#imFile').click();
    await (await fc).setFiles(F('preventivo-esempio.docx'));
    await expect(page.locator('#c_nome')).toHaveValue('Comune di Prova');

    // il testo del Word è arrivato all'AI, con la tabella a celle separate
    const call=(await page.fakeDb()).calls.find(c=>c.fn==='leggi-preventivo');
    expect(call.body.text).toContain('Comune di Prova');
    expect(call.body.text).toContain('Squadra tecnica (3 tecnici) | 4 giorni | € 4000,00');

    await expect(page.locator('#q_numero')).toHaveValue('45/2025');
    await expect(page.locator('#q_data')).toHaveValue('2026-10-28');
    await expect(page.locator('#c_cap')).toHaveValue('27100');
    await expect(page.locator('#q_tempi')).toHaveValue('2 giorni lavorativi');
    await expect(page.locator('#sheet')).toContainText('Noleggio piattaforma aerea');
    await expect(page.locator('#sheet')).toContainText('4.800,00');
    // il totale scritto nel documento non torna con le voci: avviso
    await expect(page.locator('#impBar')).toContainText('2.570,00');
    await expect(page.locator('#impBar')).toContainText('4.800,00');

    // salvato nell'archivio online; la numerazione dei nuovi preventivi non si sposta
    await page.locator('#impSave').click();
    await expect(page.locator('#impBar')).toBeHidden();
    const prevq=()=>page.fakeDb().then(s=>s.tables.docs.filter(d=>d.coll==='prevq'));
    await expect.poll(async()=>(await prevq()).length).toBe(1);
    expect((await prevq())[0].data).toMatchObject({numero:'45/2025',data:'2026-10-28',cliente:{nome:'Comune di Prova'},importato:{numDoc:true}});
    await page.locator('#bNew').click();
    await page.locator('#nvLav').click();
    await expect(page.locator('#q_numero')).toHaveValue('1');
    expect(page.errors).toEqual([]);
  });

  test('da PDF: legge il testo del PDF',async({page})=>{
    await page.goto('/preventivi/');
    await expect(page.locator('#syncSt')).toContainText('Salvato');
    await page.locator('[data-v=archive]').click();
    await page.locator('#bImporta').click();
    const fc=page.waitForEvent('filechooser');
    await page.locator('#imFile').click();
    await (await fc).setFiles(F('preventivo-esempio.pdf'));
    await expect(page.locator('#c_nome')).toHaveValue('Comune di Prova');
    const call=(await page.fakeDb()).calls.find(c=>c.fn==='leggi-preventivo');
    expect(call.body.text).toContain('PREVENTIVO N. 45/2025');
    expect(call.body.text).toMatch(/Telecamera IP 4MP \| 4 pz \| € 480,00/);
    // annulla: torna un preventivo nuovo
    await page.locator('#impNo').click();
    await page.locator('#cfOk').click();
    await expect(page.locator('#c_nome')).toHaveValue('');
    expect(page.errors).toEqual([]);
  });
});
