// Senza internet: timbrature e ticket si salvano sul telefono e partono da soli quando torna la rete
const {test,expect,seed,EMP}=require('./fixture');
test.use({db:seed({as:EMP})});
const offline=(page,on)=>page.evaluate(v=>{v?localStorage.setItem('__offline','1'):localStorage.removeItem('__offline');if(!v)dispatchEvent(new Event('online'))},on);
const days=page=>page.fakeDb().then(s=>s.tables.docs.filter(d=>d.coll==='days'));

test('entrata senza internet: salvata sul telefono, inviata al ritorno della rete, segnata 📴',async({page})=>{
  await page.clock.setFixedTime(new Date('2026-11-17T09:02:00+01:00'));
  await page.goto('/');
  await expect(page.getByRole('button',{name:/Timbra entrata/})).toBeVisible();
  await offline(page,true);
  await page.getByRole('button',{name:/Timbra entrata/}).click();
  await expect(page.locator('#toast')).toContainText('Senza internet: salvato sul telefono');
  await expect(page.locator('.hero')).toContainText('09:02');
  await expect(page.locator('#offbar')).toContainText('1 operazione in attesa');
  expect(await days(page)).toHaveLength(0);

  // l'app si riapre anche senza rete, con la timbratura ancora in attesa
  await page.reload();
  await expect(page.locator('.hero')).toContainText('09:02');
  await expect(page.locator('#offbar')).toBeVisible();

  // torna la rete: parte da sola
  await offline(page,false);
  await expect.poll(async()=>(await days(page)).length).toBe(1);
  const d=(await days(page))[0].data;
  expect(d).toMatchObject({uid:EMP.id,date:'2026-11-17',in:'09:02',off:{in:'09:02'},in_src:'manual'});
  expect(d.punch).toBeUndefined();
  await expect(page.locator('#offbar')).toHaveCount(0);
  await expect(page.locator('#toast')).toContainText('dati inviati');
  expect(page.errors).toEqual([]);
});

test('ticket scritto senza internet non va perso',async({page})=>{
  await page.clock.setFixedTime(new Date('2026-11-17T09:00:00+01:00'));
  await page.goto('/');
  await page.locator('nav').getByRole('button',{name:'Ticket'}).click();
  await offline(page,true);
  await page.getByRole('button',{name:'+ Nuovo',exact:true}).click();
  const md=page.locator('.md');
  await md.locator('label.f:has-text("Titolo") input').fill('Caldaia in blocco');
  await md.getByRole('button',{name:'Salva'}).click();
  await expect(page.locator('#toast')).toContainText('salvato sul telefono');
  await page.getByRole('button',{name:'📋 Elenco'}).click();
  await expect(page.locator('main')).toContainText('Caldaia in blocco');
  await offline(page,false);
  await expect.poll(async()=>(await page.fakeDb()).tables.docs.filter(d=>d.coll==='tix').map(d=>d.data.title)).toEqual(['Caldaia in blocco']);
  expect(page.errors).toEqual([]);
});

test('se il server rifiuta una timbratura fatta offline, l\'avviso resta finché non lo leggi',async({page})=>{
  await page.clock.setFixedTime(new Date('2026-11-17T09:02:00+01:00'));
  await page.goto('/');
  await offline(page,true);
  await page.getByRole('button',{name:/Timbra entrata/}).click();
  await expect(page.locator('#offbar')).toBeVisible();
  await page.evaluate(()=>localStorage.setItem('__rifiuta','1'));
  await offline(page,false);
  await expect(page.locator('#offbar')).toContainText('non accettata dal server');
  await page.locator('#offbar').click();
  await expect(page.getByText('Timbratura del 2026-11-17 (entrata 09:02)')).toBeVisible();
  await page.getByRole('button',{name:'Ho capito'}).click();
  await expect(page.locator('#offbar')).toHaveCount(0);
});
