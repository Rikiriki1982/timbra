// «📅 Posticipa al…»: tocco il ticket e dalla scheda sposto la data col calendario, senza aprire e modificare il ticket
const {test,expect,seed,ADMIN,EMP}=require('./fixture');

const noPunch=d=>{d.tables.profiles.forEach(p=>p.can_punch=false);return d};
const tx=(id,title,due,o)=>({coll:'tix',id,data:{uid:ADMIN.id,title,status:'Fare',prio:'normale',due,assignees:[EMP.id],assignUsers:[EMP.id],groups:[],created:Date.parse('2026-12-01T08:00:00Z'),...o}});
const docs=[
  {coll:'settings',id:'company',data:{name:'Prova',in:'09:00',out:'18:00',pause:60,hol:[]}},
  {coll:'staff',id:EMP.id,data:{email:EMP.email,name:EMP.name,calSync:false}},
  {coll:'staff',id:ADMIN.id,data:{email:ADMIN.email,name:ADMIN.name,calSync:false,role:'super'}},
  tx('t1','Caldaia in blocco','2026-12-14',{time:'10:00'}),
  tx('t2','Altro intervento','2026-12-16',{time:'15:00'})];
const apri=async(page,title)=>{
  await page.locator('nav').getByRole('button',{name:'Ticket'}).click();
  await page.getByRole('button',{name:'📋 Elenco'}).click();
  await page.locator('main .tr',{hasText:title}).click();
};

test.describe('dipendente assegnato',()=>{
  test.use({db:noPunch(seed({as:EMP,docs}))});
  test('sposta la data con un tocco sul calendario',async({page})=>{
    await page.clock.install({time:new Date('2026-12-14T11:00:00+01:00')});       // lunedì
    await page.goto('/');
    await apri(page,'Caldaia in blocco');
    const md=page.locator('.md'),tix=id=>page.fakeDb().then(s=>s.tables.docs.find(d=>d.id===id).data);
    await md.getByRole('button',{name:'📅 Posticipa al…'}).click();
    await expect(md.locator('h3')).toHaveText('📅 Posticipa al…');
    // proposto il prossimo giorno di lavoro (martedì 15); sabato e domenica grigi; il 16 ha già un impegno
    await expect(md.getByRole('button',{name:/Sposta a mar 15/})).toBeVisible();
    await expect(md.locator('.pgr .pd.off',{hasText:/^20$/})).toHaveCount(1);
    await expect(md.locator('.pgr .pd',{hasText:/^16/}).locator('small')).toHaveText('1');
    await expect(md.locator('.pgr .pd',{hasText:/^13$/})).toBeDisabled();           // giorni passati non si scelgono
    // l'assegnato cambia solo la data
    await expect(md.getByText('👤 Cambia chi lo fa')).toHaveCount(0);
    await md.locator('.pgr .pd',{hasText:/^17$/}).click();
    await md.getByRole('button',{name:/Sposta a gio 17/}).click();
    await expect.poll(async()=>(await tix('t1')).due).toBe('2026-12-17');
    expect((await tix('t1')).time).toBe('10:00');
    await expect(page.locator('#ov')).toHaveCount(0);
    expect(page.errors).toEqual([]);
  });
});

test.describe('titolare',()=>{
  test.use({db:noPunch(seed({as:ADMIN,docs}))});
  test('sposta al mese dopo, cambia ora e chi lo fa',async({page})=>{
    await page.clock.install({time:new Date('2026-12-14T11:00:00+01:00')});
    await page.goto('/');
    await apri(page,'Caldaia in blocco');
    const md=page.locator('.md'),tix=id=>page.fakeDb().then(s=>s.tables.docs.find(d=>d.id===id).data);
    await md.getByRole('button',{name:'📅 Posticipa al…'}).click();
    await md.getByRole('button',{name:'Mese dopo'}).click();
    await expect(md.locator('.pch b')).toHaveText('Gennaio 2027');
    await md.locator('.pgr .pd',{hasText:/^8$/}).click();
    await md.locator('label.f:has-text("Ora") input').fill('14:30');
    await md.getByText('👤 Cambia chi lo fa').click();
    await md.locator('label.tgl:has-text("Mario Dipendente") input').uncheck();
    await md.locator('label.tgl:has-text("Titolare Prova") input').check();
    await md.getByRole('button',{name:/Sposta a ven 08\/01 alle 14:30/}).click();
    await expect.poll(async()=>(await tix('t1')).due).toBe('2027-01-08');
    expect(await tix('t1')).toMatchObject({time:'14:30',assignees:[ADMIN.id],assignUsers:[ADMIN.id]});
    expect(page.errors).toEqual([]);
  });

  test('dal dettaglio del ticket c\'è lo stesso tasto; stesso orario chiede conferma',async({page})=>{
    await page.clock.install({time:new Date('2026-12-14T11:00:00+01:00')});
    await page.goto('/');
    await apri(page,'Caldaia in blocco');
    const md=page.locator('.md'),tix=id=>page.fakeDb().then(s=>s.tables.docs.find(d=>d.id===id).data);
    await md.getByRole('button',{name:'Apri'}).click();
    await md.getByRole('button',{name:'📅 Posticipa'}).click();
    await md.locator('.pgr .pd',{hasText:/^16/}).click();
    await md.locator('label.f:has-text("Ora") input').fill('15:00');                // c'è già «Altro intervento» alle 15
    const msg=[];let si=false;page.removeAllListeners('dialog');page.on('dialog',d=>{msg.push(d.message());si?d.accept():d.dismiss()});
    await md.getByRole('button',{name:/Sposta a mer 16/}).click();
    await page.waitForTimeout(300);
    expect(msg[0]).toContain('Vuoi inserirlo lo stesso?');
    expect((await tix('t1')).due).toBe('2026-12-14');                                 // annullato: non cambia
    si=true;
    await md.getByRole('button',{name:/Sposta a mer 16/}).click();
    await expect.poll(async()=>(await tix('t1')).due).toBe('2026-12-16');
    expect(page.errors).toEqual([]);
  });
});
