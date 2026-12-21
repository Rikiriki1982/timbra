// Permesso dentro «Richiedi modifica»: si sceglie dalle che ora alle che ora (es. dalle 14), non solo le ore
const {test,expect,seed,EMP}=require('./fixture');

test.use({db:seed({as:EMP})});
test('richiesta di modifica con permesso dalle 14 alle 18',async({page})=>{
  await page.goto('/');
  await expect(page.locator('main')).toBeVisible();
  await page.evaluate(()=>chgModal('2026-11-17'));
  const md=page.locator('.md');
  await md.locator('select').first().selectOption('permesso');
  await md.getByLabel('Dalle',{exact:true}).fill('14:00');
  await md.getByLabel('Alle',{exact:true}).fill('18:00');
  await md.getByRole('button',{name:'Invia richiesta'}).click();
  await expect.poll(async()=>(await page.fakeDb()).tables.docs.find(d=>d.coll==='reqs')?.data).toMatchObject({type:'modifica',as:'permesso',hin:'14:00',hout:'18:00',hours:4});
  expect(page.errors).toEqual([]);
});
