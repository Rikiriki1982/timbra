// Ticket: alla chiusura si crea il rapporto di intervento in PDF (senza prezzi) da mandare al cliente
const fs=require('fs');
const {test,expect,seed,ADMIN,EMP}=require('./fixture');

// testo del PDF: l'app scrive ogni riga come <esadecimale> Tj
const pdfText=b=>[...b.toString('latin1').matchAll(/<([0-9a-f]+)> Tj/g)].map(m=>Buffer.from(m[1],'hex').toString('latin1')).join('\n');

test.use({db:seed({as:EMP,docs:[
  {coll:'settings',id:'company',data:{name:'Impianti Prova',in:'09:00',out:'18:00',pause:60}},
  {coll:'tix',id:'t1',data:{uid:ADMIN.id,title:'Rete ufficio Rossi',desc:'Switch guasto in sala riunioni',status:'Fare',prio:'normale',due:'2026-11-17',
    assignees:[EMP.id],preventivo:{id:'q1',numero:'7'},cliente:{nome:'Rossi Srl',email:'info@rossi.it'},
    matPrev:[{d:'SW8 - Switch 8 porte',q:'2',c:'SW8'}]}}]})});

test('completa e invia il rapporto di intervento',async({page})=>{
  await page.clock.setFixedTime(new Date('2026-11-17T10:00:00+01:00'));
  await page.goto('/');
  await page.locator('nav').getByRole('button',{name:'Ticket'}).click();
  await page.getByRole('button',{name:'📋 Elenco'}).click();
  await page.getByTitle('Segna come fatto').click();
  const md=page.locator('.md');
  await md.getByPlaceholder('Seriali (facoltativi, separati da virgola)').first().fill('SN111, SN222');
  await md.locator('input[type=number]').nth(0).fill('2');
  await md.getByPlaceholder('Note sul lavoro (facoltative)').fill('Sostituito lo switch e provata la rete');
  await md.getByRole('button',{name:'📄 Completa e invia PDF'}).click();
  // il ticket è chiuso e si apre la finestra del rapporto, con il cliente del preventivo
  await expect(md).toContainText('📄 Rapporto di intervento');
  const tix=()=>page.fakeDb().then(s=>s.tables.docs.find(d=>d.id==='t1').data);
  await expect.poll(async()=>(await tix()).status).toBe('Fatto');
  await expect(md.getByPlaceholder('Nome del cliente')).toHaveValue('Rossi Srl');
  await expect(md.getByPlaceholder('nome@cliente.it')).toHaveValue('info@rossi.it');
  await expect(md.locator('textarea')).toHaveValue(/Gentile Rossi Srl/);
  await md.getByPlaceholder('nome@cliente.it').fill('tecnico@rossi.it');
  const [dl]=await Promise.all([page.waitForEvent('download'),md.getByRole('button',{name:'⬇️ Scarica PDF'}).click()]);
  expect(dl.suggestedFilename()).toBe('Rapporto intervento - Rete ufficio Rossi.pdf');
  const txt=pdfText(fs.readFileSync(await dl.path()));
  for(const s of ['Rapporto di intervento','Impianti Prova','Rossi Srl','tecnico@rossi.it','Switch guasto in sala riunioni','Mario Dipendente','2 h',
    'SW8 - Switch 8 porte','S/N: SN111, SN222','Sostituito lo switch e provata la rete','Rif. preventivo n. 7','Firma del cliente'])expect(txt).toContain(s);
  expect(txt).not.toMatch(/€|prezzo|totale/i);
  // l'email del cliente resta nel ticket per la volta dopo
  await expect.poll(async()=>(await tix()).rep.cli).toEqual({nome:'Rossi Srl',email:'tecnico@rossi.it'});
  expect((await tix()).rep.min).toBe(120);
  // dal dettaglio del ticket chiuso si può rifare
  await md.getByRole('button',{name:'Chiudi'}).click();
  await page.getByRole('button',{name:/🗄 Archivio/}).click();
  await page.locator('main').getByText('Rete ufficio Rossi').click();
  await page.locator('.md').getByRole('button',{name:'Apri'}).click();
  await md.getByRole('button',{name:'📄 Rapporto PDF al cliente'}).click();
  await expect(md.getByPlaceholder('nome@cliente.it')).toHaveValue('tecnico@rossi.it');
  expect(page.errors).toEqual([]);
});
