// Ticket collegati al cliente: scelta dall'archivio clienti (indirizzo compilato da solo) e storico del cliente
const {test,expect,seed,ADMIN,scegli}=require('./fixture');
test.use({db:seed({docs:[
  {coll:'settings',id:'company',data:{name:'Prova',in:'09:00',out:'18:00',pause:60}},
  {coll:'prev',id:'clienti',data:{v:[{nome:' Pizzeria Mare ',email:'info@mare.it',legale:'Via Roma 1, Pavia',cap:'27100',prov:'PV',esecutiva:'Via Po 5, Pavia'}]}},
  {coll:'prevq',id:'q1',data:{id:'q1',numero:'12',data:'2026-11-05',stato:'inviato',oggetto:'Wifi sala',cliente:{nome:'Pizzeria Mare'}}},
  {coll:'tix',id:'t0',data:{uid:ADMIN.id,title:'Sopralluogo',status:'Fatto',prio:'normale',due:'2026-11-10',assignees:[],created:1,cliente:{nome:'pizzeria  mare',email:''},rep:{min:90}}}]})});

test('scelgo il cliente dall\'archivio e vedo il suo storico',async({page})=>{
  await page.clock.setFixedTime(new Date('2026-11-17T09:00:00+01:00'));
  await page.goto('/');
  await page.locator('nav').getByRole('button',{name:'Ticket'}).click();
  await page.getByRole('button',{name:'+ Nuovo',exact:true}).click();
  const md=page.locator('.md');
  await md.locator('label.f:has-text("Titolo") input').fill('Installazione access point');
  await md.locator('button.dd').first().click();
  await expect(page.locator('#ovp button.opt')).toHaveCount(1);              // un solo cliente in archivio
  await page.locator('#ovp button.opt',{hasText:'Pizzeria Mare'}).click();
  await expect(md.locator('label.f:has-text("Indirizzo") input')).toHaveValue('Via Po 5, Pavia');
  await md.getByRole('button',{name:'Salva'}).click();
  const tix=()=>page.fakeDb().then(s=>s.tables.docs.filter(d=>d.coll==='tix'&&d.id!=='t0'));
  await expect.poll(async()=>(await tix()).length).toBe(1);
  expect((await tix())[0].data.cliente).toEqual({nome:'Pizzeria Mare',email:'info@mare.it'});
  await page.getByRole('button',{name:'📋 Elenco'}).click();
  await page.locator('main').getByText('Installazione access point').click();
  await page.locator('.md').getByRole('button',{name:'Apri'}).click();
  await expect(md).toContainText('🏢 Cliente: Pizzeria Mare');
  await md.getByRole('button',{name:'📂 Storico del cliente'}).click();
  await expect(md).toContainText('2 interventi · 1 h 30 min di lavoro registrate');
  await expect(md).toContainText('Sopralluogo');
  await expect(md).toContainText('n. 12');
  expect(page.errors).toEqual([]);
});
