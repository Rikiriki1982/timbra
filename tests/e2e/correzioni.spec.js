// Correzioni di presenza: niente doppioni per lo stesso giorno, e l'amministratore le approva tutte insieme
const {test,expect,seed,ADMIN,EMP}=require('./fixture');
const req=(id,from,inn,created)=>({coll:'reqs',id,data:{uid:EMP.id,by:EMP.id,type:'modifica',as:'work',from,to:from,in:inn,out:'18:00',pause:60,note:'',status:'pending',created}});

test.describe('dipendente',()=>{
  test.use({db:seed({as:EMP,docs:[{coll:'settings',id:'company',data:{name:'Prova',in:'09:00',out:'18:00',pause:60}},req('r1','2026-11-16','09:00',1)]})});
  test('una seconda richiesta per lo stesso giorno sostituisce la prima',async({page})=>{
    await page.clock.install({time:new Date('2026-11-17T10:00:00+01:00')});
    await page.goto('/');
    await expect(page.locator('main')).toBeVisible();
    await page.evaluate(()=>{close();chgModal('2026-11-16')});
    const md=page.locator('.md');
    await md.locator('input[type=time]').first().fill('08:30');
    await md.getByRole('button',{name:'Invia richiesta'}).click();
    await expect(md).toContainText('Hai già chiesto una correzione per il 16 novembre');
    await md.getByRole('button',{name:'Sostituisci'}).click();
    await expect.poll(async()=>(await page.fakeDb()).tables.docs.filter(d=>d.coll==='reqs').map(d=>d.data.in)).toEqual(['08:30']);
    expect(page.errors).toEqual([]);
  });
});

test.describe('amministratore',()=>{
  test.use({db:seed({as:ADMIN,docs:[{coll:'settings',id:'company',data:{name:'Prova',in:'09:00',out:'18:00',pause:60}},
    req('r1','2026-11-12','09:00',1),req('r2','2026-11-13','08:45',2),
    {coll:'reqs',id:'f1',data:{uid:EMP.id,by:EMP.id,type:'ferie',from:'2026-12-01',to:'2026-12-01',status:'pending',created:3}}]})});
  test('approva tutte le correzioni con un tasto; le ferie restano da decidere',async({page})=>{
    await page.clock.install({time:new Date('2026-11-17T10:00:00+01:00')});
    await page.goto('/');
    await page.locator('nav').getByRole('button',{name:/Richieste/}).click();
    await page.getByRole('button',{name:'✔ Approva tutte le correzioni'}).click();
    await page.locator('.md').getByRole('button',{name:'✔ Approva tutte'}).click();
    const db=()=>page.fakeDb().then(s=>s.tables.docs);
    await expect.poll(async()=>(await db()).filter(d=>d.coll==='reqs').map(d=>d.id+':'+d.data.status).sort()).toEqual(['f1:pending','r1:approved','r2:approved']);
    expect((await db()).find(d=>d.id===EMP.id+'_2026-11-13').data).toMatchObject({in:'08:45',out:'18:00'});
    expect(page.errors).toEqual([]);
  });
});
