// Ferie: il dipendente chiede, il titolare approva
const {test,expect,seed,EMP,ADMIN}=require('./fixture');
test.use({db:seed({as:EMP})});

test('richiesta ferie del dipendente e approvazione del titolare',async({page})=>{
  await page.clock.setFixedTime(new Date('2026-11-17T09:00:00+01:00'));
  await page.goto('/');
  await page.locator('nav').getByRole('button',{name:'Ferie'}).click();
  await page.getByRole('button',{name:'+ Nuova',exact:true}).click();
  const md=page.locator('.md');
  await expect(md.locator('select').first()).toHaveValue('ferie');
  await md.locator('input[type=date]').nth(0).fill('2026-12-01');
  await md.locator('input[type=date]').nth(1).fill('2026-12-02');
  await md.getByRole('button',{name:'Invia'}).click();
  await expect(page.locator('main')).toContainText('mar 01/12 → mer 02/12 · totale 16 h');
  await expect(page.locator('main')).toContainText('In attesa');
  const req=()=>page.fakeDb().then(s=>s.tables.docs.filter(d=>d.coll==='reqs'));
  expect(await req()).toHaveLength(1);
  expect((await req())[0].data).toMatchObject({uid:EMP.id,type:'ferie',from:'2026-12-01',to:'2026-12-02',status:'pending'});

  // ora entra il titolare
  await page.evaluate(a=>{const s=JSON.parse(localStorage.getItem('__fake_db'));s.session.user={id:a.id,email:a.email,user_metadata:{name:a.name}};localStorage.setItem('__fake_db',JSON.stringify(s))},ADMIN);
  await page.reload();
  await page.locator('nav').getByRole('button',{name:'Ferie'}).click();
  await expect(page.locator('main')).toContainText('Mario Dipendente · Ferie');
  await page.getByRole('button',{name:'✔ Approva'}).click();
  await expect.poll(async()=>(await req())[0].data.status).toBe('approved');
  await expect(page.locator('main')).not.toContainText('In attesa');
  expect(page.errors).toEqual([]);
});

test('il dipendente non vede i pulsanti per approvare',async({page})=>{
  await page.goto('/');
  await page.locator('nav').getByRole('button',{name:'Ferie'}).click();
  await page.getByRole('button',{name:'+ Nuova',exact:true}).click();
  await page.locator('.md').getByRole('button',{name:'Invia'}).click();
  await expect(page.locator('main')).toContainText('In attesa');
  await expect(page.getByRole('button',{name:'✔ Approva'})).toHaveCount(0);
});

test.describe('pagine separate',()=>{
  const r=(id,type,x={})=>({coll:'reqs',id,data:{uid:EMP.id,by:EMP.id,type,from:'2026-12-01',to:'2026-12-01',status:'pending',created:1,note:'nota '+id,...x}});
  test.use({db:seed({as:ADMIN,docs:[r('f1','ferie'),r('p1','permesso',{kind:'rol',full:true}),r('m1','malattia',{status:'approved'}),r('c1','modifica',{as:'ferie'})]})});
  test('le ferie stanno nella pagina Ferie, il resto in Richieste, ognuna col suo numero',async({page})=>{
    await page.clock.setFixedTime(new Date('2026-11-17T09:00:00+01:00'));
    await page.goto('/');
    const nav=page.locator('nav'),main=page.locator('main');
    await expect(nav.getByRole('button',{name:'Ferie'}).locator('i')).toHaveText('1');
    await expect(nav.getByRole('button',{name:'Richieste'}).locator('i')).toHaveText('2');
    await nav.getByRole('button',{name:'Ferie'}).click();
    await expect(main).toContainText('nota f1');
    for(const x of['p1','m1','c1'])await expect(main).not.toContainText('nota '+x);
    await nav.getByRole('button',{name:'Richieste'}).click();
    for(const x of['p1','m1','c1'])await expect(main).toContainText('nota '+x);
    await expect(main).not.toContainText('nota f1');
    // da Richieste si parte da «Permesso»; se si sceglie Ferie, dopo l'invio si apre la pagina Ferie
    await page.getByRole('button',{name:'+ Nuova',exact:true}).click();
    const ty=page.locator('.md label.f',{hasText:/^Tipo/}).first().locator('select');
    await expect(ty).toHaveValue('permesso');
    await ty.selectOption('ferie');
    await page.locator('.md').getByRole('button',{name:'Invia'}).click();
    await expect(main.locator('h2').first()).toHaveText('Ferie');
    await expect(main).toContainText('Titolare Prova · Ferie');
    expect(page.errors).toEqual([]);
  });
});
