// Ticket su più giorni (8 ore al giorno): dal = primo giorno, due = ultimo (scadenza). Compare in ogni giorno di lavoro,
// si sposta tenendo gli stessi giorni, si estende se il lavoro non è finito.
const {test,expect,seed,ADMIN,EMP}=require('./fixture');

const noPunch=d=>{d.tables.profiles.forEach(p=>p.can_punch=false);return d};
const tx=(id,title,due,o)=>({coll:'tix',id,data:{uid:ADMIN.id,title,status:'Fare',prio:'normale',due,assignees:[EMP.id],assignUsers:[EMP.id],groups:[],created:Date.parse('2026-12-01T08:00:00Z'),...o}});
const base=[
  {coll:'settings',id:'company',data:{name:'Prova',in:'09:00',out:'18:00',pause:60,hol:[]}},
  {coll:'staff',id:EMP.id,data:{email:EMP.email,name:EMP.name,calSync:false}},
  {coll:'staff',id:ADMIN.id,data:{email:ADMIN.email,name:ADMIN.name,calSync:false,role:'super'}}];
const tix=(page,id)=>page.fakeDb().then(s=>s.tables.docs.find(d=>d.id===id).data);
const vai=async(page,vista)=>{await page.locator('nav').getByRole('button',{name:'Ticket'}).click();await page.getByRole('button',{name:vista}).click()};

test.describe('titolare',()=>{
  test.use({db:noPunch(seed({as:ADMIN,docs:[...base,tx('t1','Cablaggio uffici','2026-12-15',{time:'08:00'})]}))});

  test('nuovo ticket su più giorni: compare in ogni giorno di lavoro',async({page})=>{
    await page.clock.install({time:new Date('2026-12-14T09:00:00+01:00')});        // lunedì
    await page.goto('/');
    await vai(page,'📋 Elenco');
    await page.getByRole('button',{name:'+ Nuovo',exact:true}).click();
    const md=page.locator('.md');
    await md.locator('label.f:has-text("Titolo") input').fill('Impianto rete capannone');
    await md.locator('label.f:has-text("Scadenza") input').fill('2026-12-16');
    await md.getByText('📆 Dura più giorni').click();
    await expect(md.locator('label.f:has-text("Primo giorno")')).toBeVisible();
    await expect(md.locator('label.f:has-text("Durata") select')).toHaveValue('480');
    await md.locator('label.f:has-text("Ultimo giorno") input').fill('2026-12-21');
    await md.locator('label.tgl:has-text("Mario Dipendente") input').check();
    await md.getByRole('button',{name:'Salva'}).click();
    const tt=()=>page.fakeDb().then(s=>s.tables.docs.find(d=>d.coll==='tix'&&d.data.title==='Impianto rete capannone')?.data);
    await expect.poll(async()=>(await tt())?.due).toBe('2026-12-21');
    expect(await tt()).toMatchObject({dal:'2026-12-16',due:'2026-12-21',dur:480});
    await expect(page.locator('main')).toContainText('mer 16/12 → lun 21/12 · 4 giorni · 8 ore al giorno');
    // settimana: mer, gio, ven sì; sabato e domenica no (lunedì 21 è nella settimana dopo)
    await page.getByRole('button',{name:'🗓 Settimana'}).click();
    await expect(page.locator('main .tr',{hasText:'Impianto rete capannone'})).toHaveCount(3);
    expect(page.errors).toEqual([]);
  });

  test('posticipa: più giorni dal calendario, poi sposta tenendo gli stessi giorni',async({page})=>{
    await page.clock.install({time:new Date('2026-12-14T09:00:00+01:00')});
    await page.goto('/');
    await vai(page,'📋 Elenco');
    await page.locator('main .tr',{hasText:'Cablaggio uffici'}).click();
    const md=page.locator('.md');
    await md.getByRole('button',{name:'📅 Posticipa al…'}).click();
    await md.locator('.pgr .pd',{hasText:/^17$/}).click();
    await md.getByRole('button',{name:'Un giorno in più'}).click();
    await md.getByRole('button',{name:'Un giorno in più'}).click();
    // gio 17, ven 18, (sab e dom saltati) lun 21
    await expect(md.locator('.pgr .pd.on')).toHaveCount(3);
    await md.getByRole('button',{name:/Dal gio 17\/12 al lun 21\/12 · 3 giorni/}).click();
    await expect.poll(async()=>(await tix(page,'t1')).due).toBe('2026-12-21');
    expect(await tix(page,'t1')).toMatchObject({dal:'2026-12-17',dur:480,time:'08:00'});
    // di nuovo: tocco il 22 → resta di 3 giorni (22, 23, 24)
    await page.locator('main .tr',{hasText:'Cablaggio uffici'}).click();
    await md.getByRole('button',{name:'📅 Posticipa al…'}).click();
    await expect(md.locator('.pnv')).toHaveText('3');
    await md.locator('.pgr .pd',{hasText:/^22$/}).click();
    await md.getByRole('button',{name:/Dal mar 22\/12 al gio 24\/12 · 3 giorni/}).click();
    await expect.poll(async()=>(await tix(page,'t1')).dal).toBe('2026-12-22');
    // torna a un giorno solo
    await page.locator('main .tr',{hasText:'Cablaggio uffici'}).click();
    await md.getByRole('button',{name:'📅 Posticipa al…'}).click();
    await md.getByRole('button',{name:'Un giorno in meno'}).click();
    await md.getByRole('button',{name:'Un giorno in meno'}).click();
    await md.locator('.pgr .pd',{hasText:/^22$/}).click();
    await md.getByRole('button',{name:/Sposta a mar 22\/12/}).click();
    await expect.poll(async()=>(await tix(page,'t1')).dal).toBe('');
    expect((await tix(page,'t1')).due).toBe('2026-12-22');
    expect(page.errors).toEqual([]);
  });
});

test.describe('dipendente assegnato',()=>{
  test.use({db:noPunch(seed({as:EMP,docs:[...base,tx('t2','Impianto allarme','2026-12-11',{dal:'2026-12-10',dur:480})]}))});

  test('lavoro non finito: «Un giorno in più» aggiunge giorni, il primo giorno resta',async({page})=>{
    await page.clock.install({time:new Date('2026-12-14T10:00:00+01:00')});       // lunedì: scaduto venerdì 11
    await page.goto('/');
    const md=page.locator('.md');
    await expect(md.locator('h3')).toHaveText('⏰ Ticket scaduto');
    await expect(md).toContainText('gio 10/12 → ven 11/12 · 2 giorni');
    await md.getByRole('button',{name:/Un giorno in più · fino a lun 14/}).click();
    await expect.poll(async()=>(await tix(page,'t2')).due).toBe('2026-12-14');
    expect((await tix(page,'t2')).dal).toBe('2026-12-10');
    await expect(page.locator('#ov')).toHaveCount(0);
    // in Giornata compare tra gli appuntamenti di oggi
    await vai(page,'☀️ Giornata');
    await expect(page.locator('main')).toContainText('Appuntamenti di oggi (1)');
    // dal Posticipa: «➕ Estendi fino a» il giorno di lavoro dopo
    await page.locator('main .tr',{hasText:'Impianto allarme'}).click();
    await md.getByRole('button',{name:'📅 Posticipa al…'}).click();
    await md.getByRole('button',{name:/➕ Estendi fino a mar 15/}).click();
    await md.getByRole('button',{name:/Dal gio 10\/12 al mar 15\/12 · 4 giorni/}).click();
    await expect.poll(async()=>(await tix(page,'t2')).due).toBe('2026-12-15');
    expect((await tix(page,'t2')).dal).toBe('2026-12-10');
    expect(page.errors).toEqual([]);
  });
});
