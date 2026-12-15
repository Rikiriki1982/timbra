// Lavoro in squadra: chi inizia sceglie i colleghi («👥 Chi lavora con te?»), Pausa/Ferma valgono per tutti,
// «✏️ Modifica» corregge l'ora di inizio, il collega ferma solo il suo lavoro
const {test,expect,seed,ADMIN,EMP}=require('./fixture');
const company={coll:'settings',id:'company',data:{name:'Prova',in:'09:00',out:'18:00',pause:60}};
const clienti={coll:'prev',id:'clienti',data:{v:[{nome:'Pizzeria Mare',tipo:'azienda'}]}};
const entrato=u=>({coll:'days',id:u.id+'_2026-11-17',data:{uid:u.id,date:'2026-11-17',in:'08:55',out:'',pause:0,in_src:'server'}});
const tix={coll:'tix',id:'t1',data:{uid:ADMIN.id,title:'Rete ufficio',status:'Fare',prio:'normale',due:'2026-11-17',assignees:[ADMIN.id],created:1,cliente:{nome:'Pizzeria Mare',email:''}}};
const T0=new Date('2026-11-17T09:40:00+01:00').getTime();
const calls=(page,n)=>page.fakeDb().then(s=>s.calls.filter(c=>c.rpc===n));
const works=page=>page.fakeDb().then(s=>s.tables.docs.filter(d=>d.coll==='work').map(d=>({...d.data,id:d.id})));
async function apri(page){await page.clock.install({time:new Date('2026-11-17T10:00:00+01:00')});await page.goto('/');
  await page.clock.fastForward(2000);await page.locator('.md').getByRole('button',{name:'Più tardi'}).click()}

test.describe('scelgo i colleghi e inizio',()=>{
  const db=seed({docs:[company,clienti,tix,entrato(ADMIN)]});db.rpc.lavoro_squadra={added:[EMP.id],busy:[]};
  test.use({db});
  test('il lavoro parte anche per Mario',async({page})=>{
    await apri(page);const v=page.locator('#v');
    await v.locator('#hq').fill('piz');await v.locator('button.hit',{hasText:'Pizzeria Mare'}).first().click();
    await page.locator('.md').getByRole('button',{name:'✓ Scegli'}).click();
    await expect(v).toContainText('👥 Chi lavora con te?');
    await v.locator('.hsq').getByRole('button',{name:'Mario Dipendente'}).click();
    await expect(v.locator('.hsq')).toContainText('1 collega');
    await v.getByRole('button',{name:'▶ Inizia lavoro'}).click();
    await expect(v).toContainText('🟢 Lavoro in corso');
    await expect.poll(async()=>(await calls(page,'lavoro_squadra')).length).toBe(1);
    const w=(await works(page))[0],c=(await calls(page,'lavoro_squadra'))[0];
    expect(c.args).toEqual({p_work:w.id,p_uids:[EMP.id]});
    await expect(page.locator('#toast, .toast').first()).toContainText('con Mario Dipendente');
    expect(page.errors).toEqual([]);
  });
});

test.describe('chi ha iniziato: pausa per tutti e modifica dell\'inizio',()=>{
  test.use({db:seed({docs:[company,clienti,tix,entrato(ADMIN),
    {coll:'work',id:'w1',data:{uid:ADMIN.id,date:'2026-11-17',t0:T0,cli:'Pizzeria Mare',tix:'t1',tixT:'Rete ufficio',start:T0,on:T0,ms:0,sq:[EMP.id]}}]})});
  test('Pausa chiama la squadra, Modifica sposta l\'inizio alle 09:00',async({page})=>{
    await apri(page);const v=page.locator('#v');
    await expect(v).toContainText('👥 Con Mario Dipendente');
    await expect(v).not.toContainText('➕ Aggiungi collega');                    // non ci sono altri colleghi
    await v.getByRole('button',{name:'⏸ Pausa'}).click();
    await expect.poll(async()=>(await calls(page,'lavoro_azione')).map(c=>c.args)).toEqual([{p_work:'w1',p_do:'pause'}]);
    await v.getByRole('button',{name:'✏️ Modifica inizio'}).click();
    const md=page.locator('.md');await expect(md).toContainText('anche per Mario Dipendente');
    await md.locator('input[type=time]').fill('09:00');
    await md.getByRole('button',{name:'Salva'}).click();
    await expect.poll(async()=>(await calls(page,'lavoro_inizio')).map(c=>c.args)).toEqual([{p_work:'w1',p_ms:new Date('2026-11-17T09:00:00+01:00').getTime()}]);
    await v.getByRole('button',{name:'✏️ Modifica inizio'}).click();
    await md.locator('input[type=time]').fill('11:30');                             // nel futuro: non si può
    await md.getByRole('button',{name:'Salva'}).click();
    await expect(md).toBeVisible();
    expect((await calls(page,'lavoro_inizio')).length).toBe(1);
    expect(page.errors).toEqual([]);
  });
});

test.describe('il collega',()=>{
  test.use({db:seed({as:EMP,docs:[company,clienti,tix,entrato(EMP),
    {coll:'work',id:'w2',data:{uid:EMP.id,date:'2026-11-17',t0:T0,cli:'Pizzeria Mare',tix:'t1',tixT:'Rete ufficio',start:T0,on:T0,ms:0,grp:'w1',by:ADMIN.id}}]})});
  test('vede chi ha iniziato e ferma solo il suo lavoro, senza domande sul ticket',async({page})=>{
    await apri(page);const v=page.locator('#v');
    await expect(v).toContainText('👥 Lavoro iniziato da Titolare Prova');
    await expect(v).not.toContainText('➕ Aggiungi collega');
    await v.getByRole('button',{name:'⏹ Ferma'}).click();
    const md=page.locator('.md');await expect(md).toContainText('Fermi il tuo lavoro?');
    await md.getByRole('button',{name:'⏹ Ferma il mio lavoro'}).click();
    await expect.poll(async()=>(await works(page))[0].end).toBeTruthy();
    expect((await calls(page,'lavoro_azione')).length).toBe(0);
    expect(page.errors).toEqual([]);
  });
});

test.describe('ticket scelto dopo',()=>{
  test.use({db:seed({docs:[company,clienti,tix,entrato(ADMIN),
    {coll:'work',id:'w3',data:{uid:ADMIN.id,date:'2026-11-17',t0:T0,cli:'Pizzeria Mare',start:T0,on:T0,ms:0,sq:[EMP.id]}}]})});
  test('«🎫 Scegli il ticket» collega il ticket a lavoro iniziato',async({page})=>{
    await apri(page);const v=page.locator('#v');
    await expect(v).toContainText('Senza ticket');
    await v.getByRole('button',{name:'🎫 Scegli il ticket'}).click();
    const md=page.locator('.md');await expect(md).toContainText('conta anche sul ticket, per te e per Mario Dipendente');
    await expect(md.getByRole('button',{name:'Collega'})).toBeDisabled();
    await md.getByRole('button',{name:'Rete ufficio'}).click();
    await md.getByRole('button',{name:'Collega'}).click();
    await expect.poll(async()=>(await calls(page,'lavoro_ticket')).map(c=>c.args)).toEqual([{p_work:'w3',p_tix:['t1']}]);
    expect(page.errors).toEqual([]);
  });
});
