// Richieste a schede e chiusure aziendali (ferie decise dalla ditta, con reperibilità)
const {test,expect,seed,EMP,ADMIN}=require('./fixture');
const r=(id,type,x={})=>({coll:'reqs',id,data:{uid:EMP.id,by:EMP.id,type,from:'2026-12-01',to:'2026-12-01',status:'pending',created:1,note:'nota '+id,...x}});
const rules=x=>({coll:'settings',id:'rules',data:{gps:true,...x}});
const apri=async(page,k)=>{await page.locator('nav').getByRole('button',{name:/Richieste/}).click();if(k)await page.locator('.rtabs').getByRole('button',{name:k}).click()};

test.describe('titolare',()=>{
  test.use({db:seed({as:ADMIN,docs:[rules(),r('f1','ferie'),r('p1','permesso',{kind:'rol',full:true}),r('m1','malattia',{status:'approved'}),r('v1','ferie',{from:'2026-12-22',to:'2026-12-22',status:'approved'})]})});
  test('ogni tipo ha la sua scheda e si apre su quella con richieste in attesa',async({page})=>{
    await page.clock.setFixedTime(new Date('2026-11-17T09:00:00+01:00'));
    await page.goto('/');await apri(page);
    const main=page.locator('main'),t=page.locator('.rtabs');
    await expect(t.locator('.on')).toContainText('Ferie');
    await expect(t.getByRole('button',{name:/Ferie/}).locator('i')).toHaveText('1');
    await expect(main).toContainText('nota f1');await expect(main).not.toContainText('nota p1');
    await t.getByRole('button',{name:/Permessi/}).click();
    await expect(main).toContainText('nota p1');await expect(main).not.toContainText('nota f1');
    await t.getByRole('button',{name:/Malattia/}).click();
    await expect(main).toContainText('nota m1');
    expect(page.errors).toEqual([]);
  });
  test('chiusura con reperibilità: ferie a tutti, niente doppio conteggio, modifica ed elimina',async({page})=>{
    await page.clock.setFixedTime(new Date('2026-12-15T09:00:00+01:00'));
    await page.goto('/');await apri(page,/Chiusure/);
    await page.getByRole('button',{name:'+ Nuova chiusura'}).click();
    const md=page.locator('.md');
    await md.locator('input').first().fill('Ferie di Natale');
    await md.locator('input[type=date]').nth(0).fill('2026-12-21');
    await md.locator('input[type=date]').nth(1).fill('2026-12-27');
    await expect(md.getByText('Chi è reperibile?')).toBeHidden();
    await md.locator('select').selectOption('1');
    await md.getByRole('button',{name:'Salva'}).click();
    await expect(page.locator('#toast')).toContainText('Scegli chi è reperibile');
    await md.getByLabel('Mario Dipendente').check();
    await md.getByRole('button',{name:'Salva'}).click();
    const docs=()=>page.fakeDb().then(s=>s.tables.docs),az=async()=>(await docs()).filter(d=>d.data.az);
    await expect.poll(async()=>(await az()).length).toBe(2);
    expect((await az()).find(d=>d.data.uid===EMP.id).data).toMatchObject({type:'ferie',from:'2026-12-21',to:'2026-12-27',status:'approved'});
    expect((await docs()).find(d=>d.id==='rules').data.gps).toBe(true);           // le altre regole restano
    const main=page.locator('main');
    await expect(main).toContainText('Reperibilità sì');await expect(main).toContainText('Reperibili: Mario Dipendente');
    // lun 21 – gio 24 = 32 h (25 e 26 festivi): il 22 Mario aveva già le sue ferie e non si conta due volte
    await expect.poll(()=>page.evaluate(id=>calc(id,2026,11).f,EMP.id)).toBe(32);
    await main.getByRole('button',{name:'✏️ Modifica'}).click();
    await md.locator('select').selectOption('0');
    await md.locator('input[type=date]').nth(1).fill('2026-12-22');
    await md.getByRole('button',{name:'Salva'}).click();
    await expect(main).toContainText('Reperibilità no');
    await expect.poll(async()=>(await az()).map(d=>d.data.to)).toEqual(['2026-12-22','2026-12-22']);
    await main.getByRole('button',{name:'Elimina chiusura'}).click();
    await md.getByRole('button',{name:'Elimina'}).click();
    await expect.poll(async()=>(await az()).length).toBe(0);
    await expect(main).toContainText('Nessuna chiusura in programma');
    expect(page.errors).toEqual([]);
  });
});

test.describe('dipendente reperibile',()=>{
  test.use({db:seed({as:EMP,docs:[rules({chiu:{c1:{name:'Ferie di Natale',from:'2026-12-21',to:'2026-12-24',rep:true,who:[EMP.id]}}}),r('az_c1_'+EMP.id,'ferie',{az:'c1',from:'2026-12-21',to:'2026-12-24',status:'approved',note:'Ferie di Natale'})]})});
  test('lo vede in Home e in Chiusure, senza poter modificare',async({page})=>{
    await page.clock.setFixedTime(new Date('2026-12-15T09:00:00+01:00'));
    await page.goto('/');
    await expect(page.locator('.hero')).toContainText('Ferie di Natale: lun 21/12 → gio 24/12 · 📞 sei reperibile');
    await page.evaluate(()=>close());
    await apri(page,/Chiusure/);
    await expect(page.locator('main')).toContainText('In questi giorni sei reperibile');
    await expect(page.getByRole('button',{name:/Nuova chiusura|Modifica|Elimina/})).toHaveCount(0);
    expect(page.errors).toEqual([]);
  });
});
