// Modifica presenza (Admin): oltre a entrata/uscita/pausa si possono registrare non lavorato, ferie, malattia e permesso
const {test,expect,seed,EMP,ADMIN}=require('./fixture');
const doc=(coll,id,data)=>({coll,id,data});

test.use({db:seed({as:ADMIN,docs:[
  doc('days',EMP.id+'_2026-11-17',{uid:EMP.id,date:'2026-11-17',in:'09:00',out:'18:00',pause:60,in_src:'server',out_src:'server'})
]})});

const apri=async(page,giorno)=>{
  await page.locator('nav').getByRole('button',{name:'Calendario'}).click();
  await page.locator('select.sel').selectOption(EMP.id);
  await page.locator('.cal .cell').filter({has:page.locator('span',{hasText:new RegExp('^'+giorno+'$')})}).click();
  await page.getByRole('button',{name:'✏️ Modifica presenza'}).click();
  return page.locator('.md');
};
const reqs=async page=>(await page.fakeDb()).tables.docs.filter(d=>d.coll==='reqs').map(d=>d.data);
const day=async(page,dt)=>(await page.fakeDb()).tables.docs.find(d=>d.coll==='days'&&d.id===EMP.id+'_'+dt)?.data;

test('ferie al posto della timbratura',async({page})=>{
  await page.clock.setFixedTime(new Date('2026-11-21T12:00:00+01:00'));
  await page.goto('/');
  const md=await apri(page,17);
  await md.locator('select').first().selectOption('ferie');
  await expect(md.locator('input[type=time]').first()).toBeHidden();
  await expect(md).toContainText('La timbratura di questo giorno (09:00 → 18:00) verrà eliminata');
  await md.getByRole('button',{name:'Salva'}).click();
  await expect.poll(()=>reqs(page)).toEqual([expect.objectContaining({uid:EMP.id,type:'ferie',from:'2026-11-17',to:'2026-11-17',status:'approved',by:ADMIN.id})]);
  await expect.poll(()=>day(page,'2026-11-17')).toBeUndefined();
  await expect(page.locator('main')).toContainText('📝 Ferie');
  expect(page.errors).toEqual([]);
});

test('permesso a ore con presenza e malattia su più giorni',async({page})=>{
  await page.clock.setFixedTime(new Date('2026-11-21T12:00:00+01:00'));
  await page.goto('/');
  let md=await apri(page,17);
  await md.locator('select').first().selectOption('permesso');
  await md.locator('select').nth(2).selectOption('vis');
  const t=md.locator('input[type=time]');
  await t.nth(1).fill('16:00');            // uscita
  await t.nth(2).fill('16:00');            // permesso dalle
  await t.nth(3).fill('18:00');            // alle
  await md.getByRole('button',{name:'Salva'}).click();
  await expect.poll(()=>reqs(page)).toEqual([expect.objectContaining({type:'permesso',kind:'vis',hin:'16:00',hout:'18:00',hours:2,status:'approved'})]);
  await expect.poll(()=>day(page,'2026-11-17')).toMatchObject({in:'09:00',out:'16:00'});

  md=await apri(page,18);
  await md.locator('select').first().selectOption('malattia');
  await md.locator('input[type=date]').fill('2026-11-20');
  await md.getByRole('button',{name:'Salva'}).click();
  await expect.poll(async()=>(await reqs(page)).find(q=>q.type==='malattia')).toMatchObject({from:'2026-11-18',to:'2026-11-20',status:'approved'});

  md=await apri(page,19);
  await expect(md.locator('select').first()).toBeVisible();
  await md.locator('select').first().selectOption('off');
  await md.getByRole('button',{name:'Salva'}).click();
  await expect.poll(()=>day(page,'2026-11-19')).toMatchObject({off:true});
  expect(page.errors).toEqual([]);
});
