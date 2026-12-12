// Due persone modificano lo stesso ticket: si salvano solo i campi cambiati; se cambiano lo stesso campo si chiede prima
const {test,expect,seed,ADMIN,EMP}=require('./fixture');
const db=seed({docs:[
  {coll:'settings',id:'company',data:{name:'Prova',in:'09:00',out:'18:00',pause:60}},
  {coll:'tix',id:'t1',data:{uid:ADMIN.id,title:'Caldaia',desc:'Non parte',status:'Fare',prio:'normale',due:'2026-11-20',assignees:[EMP.id],created:Date.parse('2026-11-17T08:00:00Z')}}]});
test.use({db});

const apri=async page=>{
  await page.clock.setFixedTime(new Date('2026-11-17T10:00:00+01:00'));
  await page.goto('/');
  await page.locator('nav').getByRole('button',{name:'Ticket'}).click();
  await page.getByRole('button',{name:'📋 Elenco'}).click();
  await page.locator('main').getByText('Caldaia').click();
  await page.locator('.md').getByRole('button',{name:'Apri'}).click();
  await page.locator('.md').getByRole('button',{name:/Modifica$/}).first().click();
};
// un collega cambia il ticket nel database mentre la finestra è aperta
const collega=(page,v)=>page.evaluate(v=>{const s=JSON.parse(localStorage.getItem('__fake_db'));const t=s.tables.docs.find(d=>d.coll==='tix'&&d.id==='t1');Object.assign(t.data,v);localStorage.setItem('__fake_db',JSON.stringify(s))},v);
const tix=page=>page.fakeDb().then(s=>s.tables.docs.find(d=>d.id==='t1').data);

test('campi diversi: restano le modifiche di tutti e due, senza domande',async({page})=>{
  await apri(page);
  await collega(page,{status:'Attesa'});
  const dialogs=[];page.removeAllListeners('dialog');page.on('dialog',d=>{dialogs.push(d.message());d.accept()});
  await page.locator('.md label.f:has-text("Titolo") input').fill('Caldaia in blocco');
  await page.locator('.md').getByRole('button',{name:'Salva'}).click();
  await expect.poll(async()=>(await tix(page)).title).toBe('Caldaia in blocco');
  expect((await tix(page)).status).toBe('Attesa');
  expect(dialogs).toEqual([]);
  expect(page.errors).toEqual([]);
});

test('stesso campo: avviso, e con Annulla non sovrascrive',async({page})=>{
  await apri(page);
  await collega(page,{title:'Caldaia Rossi'});
  const dialogs=[];page.removeAllListeners('dialog');page.on('dialog',d=>{dialogs.push(d.message());d.dismiss()});
  await page.locator('.md label.f:has-text("Titolo") input').fill('Caldaia in blocco');
  await page.locator('.md').getByRole('button',{name:'Salva'}).click();
  await expect.poll(()=>dialogs.length).toBe(1);
  expect(dialogs[0]).toContain('ha cambiato questo ticket mentre lo modificavi (titolo)');
  expect((await tix(page)).title).toBe('Caldaia Rossi');
  await expect(page.locator('.md label.f:has-text("Titolo") input')).toHaveValue('Caldaia in blocco'); // la finestra resta aperta
});

test('stesso campo: con OK salva le proprie modifiche',async({page})=>{
  await apri(page);
  await collega(page,{title:'Caldaia Rossi',prio:'alta'});
  page.removeAllListeners('dialog');page.on('dialog',d=>d.accept());
  await page.locator('.md label.f:has-text("Titolo") input').fill('Caldaia in blocco');
  await page.locator('.md').getByRole('button',{name:'Salva'}).click();
  await expect.poll(async()=>(await tix(page)).title).toBe('Caldaia in blocco');
  expect((await tix(page)).prio).toBe('alta');   // l'urgenza cambiata dal collega resta
});
