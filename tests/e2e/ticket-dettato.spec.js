// Ticket dettato a voce: l'AI compila i campi, per quelli mancanti l'app chiede «detta o salta», poi riepilogo e conferma
const {test,expect,seed,EMP}=require('./fixture');

const AI={titolo:'Stampante non stampa',descrizione:'La stampante dell\'ufficio non stampa.',cliente:'Rossi Srl',indirizzo:'',data:'2026-11-18',ora:'',durata:0,urgenza:'urgente',tecnici:[]};
const db=()=>{const s=seed({docs:[{coll:'settings',id:'company',data:{name:'Prova',in:'09:00',out:'18:00',pause:60}}]});s.fn={'capisci-ticket':AI,transcribe:{text:'Domani da Rossi, la stampante non stampa, urgente'}};return s};
test.use({db:db(),launchOptions:{args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream'],...(process.env.PW_CHROMIUM?{executablePath:process.env.PW_CHROMIUM}:{})}});

test('ticket scritto: chiede luogo, ora e tecnico, salta l\'ora, poi crea il ticket',async({page})=>{
  await page.clock.setFixedTime(new Date('2026-11-17T09:00:00+01:00'));
  await page.goto('/');
  await page.locator('nav').getByRole('button',{name:'Ticket'}).click();
  await page.getByRole('button',{name:'🎤 Detta'}).click();
  const md=page.locator('.md');
  await md.locator('textarea').fill('Domani da Rossi, la stampante non stampa, urgente');
  await md.getByRole('button',{name:'Avanti'}).click();
  await expect(md).toContainText('Manca il luogo');
  await expect(md).toContainText('Rossi Srl');
  await md.locator('input[type=text]').fill('Via Roma 5, Pavia');
  await md.getByRole('button',{name:'Avanti'}).click();
  await expect(md).toContainText('Manca l\'ora');
  await md.getByRole('button',{name:'⏭ Salta'}).click();
  await expect(md).toContainText('Manca il tecnico');
  await md.locator('label.tgl:has-text("Mario Dipendente") input').check();
  await md.getByRole('button',{name:'Avanti'}).click();
  await expect(md.locator('h3')).toHaveText('✅ Controlla e conferma');
  await expect(md).toContainText('Via Roma 5, Pavia');
  await expect(md).toContainText('mercoledì 18 novembre');
  await md.getByRole('button',{name:'✅ Conferma e crea'}).click();
  const tix=()=>page.fakeDb().then(s=>s.tables.docs.filter(d=>d.coll==='tix'));
  await expect.poll(async()=>(await tix()).length).toBe(1);
  expect((await tix())[0].data).toMatchObject({title:'Stampante non stampa',addr:'Via Roma 5, Pavia',due:'2026-11-18',time:'',prio:'urgente',status:'Fare',cliente:{nome:'Rossi Srl'},assignees:[EMP.id]});
  expect((await tix())[0].data.desc).toContain('Cliente: Rossi Srl');
  const calls=(await page.fakeDb()).calls.filter(c=>c.fn==='capisci-ticket');
  expect(calls.length).toBe(2);                                     // testo iniziale + risposta per il luogo
  expect(calls[1].body.text).toContain('Risposta per indirizzo: Via Roma 5, Pavia');
  expect(calls[0].body.staff).toEqual(expect.arrayContaining(['Mario Dipendente']));
  expect(page.errors).toEqual([]);
});

test('ticket dettato col microfono: trascrive, chiede, e «Correggi» apre il modulo già compilato',async({page})=>{
  await page.clock.setFixedTime(new Date('2026-11-17T09:00:00+01:00'));
  await page.goto('/');
  await page.locator('nav').getByRole('button',{name:'Ticket'}).click();
  await page.getByRole('button',{name:'🎤 Detta'}).click();
  const md=page.locator('.md');
  await md.getByRole('button',{name:'🎤 Inizia a parlare'}).click();
  await md.getByRole('button',{name:'⏹ Ho finito'}).click();
  await expect(md).toContainText('Manca il luogo');
  for(const q of ['Manca il luogo','Manca l\'ora','Manca il tecnico']){await expect(md).toContainText(q);await md.getByRole('button',{name:'⏭ Salta'}).click()}
  await expect(md).toContainText('Il vocale resta allegato');
  await md.getByRole('button',{name:'✏️ Correggi'}).click();
  await expect(md.locator('h3')).toHaveText('Nuovo ticket');
  await expect(md.locator('label.f:has-text("Titolo") input')).toHaveValue('Stampante non stampa');
  await expect(md.locator('label.f:has-text("Scadenza") input')).toHaveValue('2026-11-18');
  await md.getByRole('button',{name:'Salva'}).click();
  const tix=()=>page.fakeDb().then(s=>s.tables.docs.filter(d=>d.coll==='tix'));
  await expect.poll(async()=>(await tix()).length).toBe(1);
  expect((await tix())[0].data).toMatchObject({title:'Stampante non stampa',prio:'urgente',cliente:{nome:'Rossi Srl'}});
  expect((await tix())[0].data.audio).toBeTruthy();
  expect((await page.fakeDb()).calls.some(c=>c.fn==='transcribe')).toBe(true);
  expect(page.errors).toEqual([]);
});
