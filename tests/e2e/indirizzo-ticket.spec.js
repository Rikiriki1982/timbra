// Indirizzo dell'intervento nel ticket: si scrive nel ticket e dal dettaglio apre la navigazione in Google Maps
const {test,expect,EMP}=require('./fixture');

test('indirizzo salvato nel ticket e tasto Naviga verso Maps',async({page})=>{
  await page.clock.setFixedTime(new Date('2026-11-17T09:00:00+01:00'));
  await page.goto('/');
  await page.locator('nav').getByRole('button',{name:'Ticket'}).click();
  await page.getByRole('button',{name:'+ Nuovo',exact:true}).click();
  const md=page.locator('.md');
  await md.locator('label.f:has-text("Titolo") input').fill('Allarme dal cliente');
  await md.locator('label.f:has-text("Indirizzo") input').fill('  Via Roma 1,   Pieve del Cairo  ');
  await md.locator('label.f:has-text("Scadenza") input').fill('2026-11-18');
  await md.locator('label.tgl:has-text("Mario Dipendente") input').check();
  await md.getByRole('button',{name:'Salva'}).click();
  const tix=()=>page.fakeDb().then(s=>s.tables.docs.filter(d=>d.coll==='tix'));
  await expect.poll(async()=>(await tix()).length).toBe(1);
  expect((await tix())[0].data).toMatchObject({title:'Allarme dal cliente',addr:'Via Roma 1, Pieve del Cairo',assignees:[EMP.id]});
  await page.getByRole('button',{name:'📋 Elenco'}).click();
  await page.locator('main').getByText('Allarme dal cliente').click();
  await page.locator('.md').getByRole('button',{name:'Apri'}).click();
  const d=page.locator('.md');
  await expect(d).toContainText('📍 Indirizzo: Via Roma 1, Pieve del Cairo');
  const nav=d.getByRole('link',{name:'🧭 Naviga'});
  await expect(nav).toHaveAttribute('href','https://www.google.com/maps/dir/?api=1&destination=Via%20Roma%201%2C%20Pieve%20del%20Cairo');
  await expect(nav).toHaveAttribute('target','_blank');
  expect(page.errors).toEqual([]);
});

test('ticket senza indirizzo: niente tasto Naviga e nessun campo vuoto salvato',async({page})=>{
  await page.clock.setFixedTime(new Date('2026-11-17T09:00:00+01:00'));
  await page.goto('/');
  await page.locator('nav').getByRole('button',{name:'Ticket'}).click();
  await page.getByRole('button',{name:'+ Nuovo',exact:true}).click();
  const md=page.locator('.md');
  await md.locator('label.f:has-text("Titolo") input').fill('Ordine materiale');
  await md.getByRole('button',{name:'Salva'}).click();
  const tix=()=>page.fakeDb().then(s=>s.tables.docs.filter(d=>d.coll==='tix'));
  await expect.poll(async()=>(await tix()).length).toBe(1);
  expect((await tix())[0].data).not.toHaveProperty('addr');
  await page.getByRole('button',{name:'📋 Elenco'}).click();
  await page.locator('main').getByText('Ordine materiale').click();
  await page.locator('.md').getByRole('button',{name:'Apri'}).click();
  await expect(page.locator('.md')).not.toContainText('Naviga');
  expect(page.errors).toEqual([]);
});

test('ticket da preventivo: indirizzo già compilato con sede esecutiva o sede legale',async({page})=>{
  await page.goto('/preventivi/');
  await expect(page.locator('#syncSt')).toContainText('Salvato');
  const r=await page.evaluate(()=>[
    ticketAddr({legale:'Via Roma 1, Pieve del Cairo',cap:'27030',prov:'pv'}),
    ticketAddr({legale:'Via Roma 1, Pieve del Cairo',esecutiva:' Cantiere Via Po 5, Voghera '}),
    ticketAddr({})]);
  expect(r).toEqual(['Via Roma 1, 27030 Pieve del Cairo (PV)','Cantiere Via Po 5, Voghera','']);
  expect(page.errors).toEqual([]);
});
