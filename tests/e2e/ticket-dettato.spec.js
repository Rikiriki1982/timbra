// Ticket dettato a voce: l'AI compila i campi, quelli mancanti sono chiesti TUTTI insieme in una schermata, poi Salva o «Salta tutte e salva»
const {test,expect,seed,EMP}=require('./fixture');

const AI={titolo:'Stampante non stampa',descrizione:'La stampante dell\'ufficio non stampa.',cliente:'Rossi Srl',indirizzo:'',data:'2026-11-18',ora:'',durata:0,urgenza:'urgente',tecnici:[]};
const db=()=>{const s=seed({docs:[{coll:'settings',id:'company',data:{name:'Prova',in:'09:00',out:'18:00',pause:60}}]});s.fn={'capisci-ticket':AI,transcribe:{text:'Domani da Rossi, la stampante non stampa, urgente'}};return s};
test.use({db:db(),launchOptions:{args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream'],...(process.env.PW_CHROMIUM?{executablePath:process.env.PW_CHROMIUM}:{})}});
const tix=page=>page.fakeDb().then(s=>s.tables.docs.filter(d=>d.coll==='tix'));

test('ticket scritto: tutte le domande mancanti insieme, si risponde una volta e si salva',async({page})=>{
  await page.clock.setFixedTime(new Date('2026-11-17T09:00:00+01:00'));
  await page.goto('/');
  await page.locator('nav').getByRole('button',{name:'Ticket'}).click();
  await page.getByRole('button',{name:'🎤 Detta'}).click();
  const md=page.locator('.md');
  await md.locator('textarea').fill('Domani da Rossi, la stampante non stampa, urgente');
  await md.getByRole('button',{name:'Avanti'}).click();
  await expect(md.locator('h3').first()).toHaveText('❓ Mancano 3 dati');
  await expect(md).toContainText('Mancano: luogo, ora, tecnico');
  await expect(md).toContainText('Rossi Srl');
  await md.locator('label.f:has-text("Dove si interviene") input').fill('Via Roma 5, Pavia');
  await md.locator('label.tgl:has-text("Mario Dipendente") input').check();
  await md.getByRole('button',{name:'💾 Salva'}).click();
  await expect.poll(async()=>(await tix(page)).length).toBe(1);
  const d=(await tix(page))[0].data;
  expect(d).toMatchObject({title:'Stampante non stampa',addr:'Via Roma 5, Pavia',due:'2026-11-18',time:'',prio:'urgente',status:'Fare',cliente:{nome:'Rossi Srl'},assignees:[EMP.id]});
  expect(d.desc).toContain('Cliente: Rossi Srl');
  expect((await page.fakeDb()).calls.filter(c=>c.fn==='capisci-ticket').length).toBe(1);
  expect(page.errors).toEqual([]);
});

test('ticket dettato: si detta una volta tutto quello che manca; «Salta tutte e salva»',async({page})=>{
  await page.clock.setFixedTime(new Date('2026-11-17T09:00:00+01:00'));
  await page.goto('/');
  await page.locator('nav').getByRole('button',{name:'Ticket'}).click();
  await page.getByRole('button',{name:'🎤 Detta'}).click();
  const md=page.locator('.md');
  await md.getByRole('button',{name:'🎤 Inizia a parlare'}).click();
  await md.getByRole('button',{name:'⏹ Ho finito'}).click();
  await expect(md).toContainText('Mancano: luogo, ora, tecnico');
  // risposta unica dettata per tutti i campi mancanti: l'AI trova luogo e ora
  await page.evaluate(()=>{const s=JSON.parse(localStorage.getItem('__fake_db'));s.fn['capisci-ticket']={...s.fn['capisci-ticket'],indirizzo:'Via Po 3, Voghera',ora:'10:00'};s.fn.transcribe={text:'in via Po 3 a Voghera alle 10'};localStorage.setItem('__fake_db',JSON.stringify(s))});
  await md.getByRole('button',{name:'🎤 Detta quello che manca'}).click();
  await md.getByRole('button',{name:'⏹ Ho finito'}).click();
  await expect(md).toContainText('Mancano: tecnico');
  await expect(md).toContainText('Via Po 3, Voghera');
  const calls=(await page.fakeDb()).calls.filter(c=>c.fn==='capisci-ticket');
  expect(calls[1].body.text).toContain('Risposta per indirizzo, ora, tecnici: in via Po 3 a Voghera alle 10');
  await expect(md).toContainText('Il vocale resta allegato');
  await md.getByRole('button',{name:'⏭ Salta tutte e salva'}).click();
  await expect.poll(async()=>(await tix(page)).length).toBe(1);
  const d=(await tix(page))[0].data;
  expect(d).toMatchObject({title:'Stampante non stampa',addr:'Via Po 3, Voghera',time:'10:00',prio:'urgente',assignees:[]});
  expect(d.audio).toBeTruthy();
  expect(page.errors).toEqual([]);
});

test('«Correggi» apre il modulo completo già compilato',async({page})=>{
  await page.goto('/');
  await page.locator('nav').getByRole('button',{name:'Ticket'}).click();
  await page.getByRole('button',{name:'🎤 Detta'}).click();
  const md=page.locator('.md');
  await md.locator('textarea').fill('Domani da Rossi, la stampante non stampa, urgente');
  await md.getByRole('button',{name:'Avanti'}).click();
  await md.locator('label.f:has-text("A che ora") input').fill('15:30');
  await md.getByRole('button',{name:'✏️ Correggi'}).click();
  await expect(md.locator('h3')).toHaveText('Nuovo ticket');
  await expect(md.locator('label.f:has-text("Titolo") input')).toHaveValue('Stampante non stampa');
  await expect(md.locator('label.f:has-text("Ora") input')).toHaveValue('15:30');
  await md.getByRole('button',{name:'Salva'}).click();
  await expect.poll(async()=>(await tix(page)).length).toBe(1);
  expect((await tix(page))[0].data).toMatchObject({title:'Stampante non stampa',time:'15:30',cliente:{nome:'Rossi Srl'}});
  expect(page.errors).toEqual([]);
});
