// Grafica: tema chiaro/scuro e calendario con casella = carico e badge = tipo. Solo aspetto, niente scritture.
const {test,expect,seed,ADMIN}=require('./fixture');
const company={coll:'settings',id:'company',data:{name:'Prova',in:'09:00',out:'18:00',pause:60}};
const T=(id,prio)=>({coll:'tix',id,data:{uid:ADMIN.id,title:'Ticket '+id,status:'Fare',prio,due:'2026-11-18',assignees:[ADMIN.id],created:1,cliente:{nome:'Bar Centrale'}}});
test.use({db:seed({docs:[company,T('a','normale'),T('b','normale'),T('c','normale')]})});
async function apri(page){await page.clock.install({time:new Date('2026-11-17T09:00:00+01:00')});await page.goto('/');
  await page.clock.fastForward(2000);const p=page.locator('.md').getByRole('button',{name:'Più tardi'});await p.click()}
const vai=async(page,k)=>{await page.evaluate(k=>navGo(k),k)};

test('il tema parte scuro, si può scegliere chiaro e resta dopo la riapertura',async({page})=>{
  await apri(page);const html=page.locator('html');
  await expect(html).toHaveAttribute('data-tema','dark');
  await vai(page,'set');await page.locator('.gtema').getByRole('button',{name:'Chiaro'}).click();
  await expect(html).toHaveAttribute('data-tema','light');
  await page.reload();await expect(html).toHaveAttribute('data-tema','light');
});

test('calendario e agenda: casella colorata per carico, badge con la quantità, nessuna scrittura',async({page})=>{
  await apri(page);const prima=JSON.stringify((await page.fakeDb()).tables.docs);
  await vai(page,'cal');const giorno=page.locator('.cal .cell').nth(17);
  await expect(giorno).toHaveClass(/k2/);await expect(giorno.locator('.gb[data-s=aperto]')).toHaveText('3');
  await expect(page.locator('.gleg')).toContainText('carico della giornata');
  await vai(page,'tix');await expect(page.locator('.mg .mc[data-d="2026-11-18"]')).toHaveClass(/k2/);
  expect(JSON.stringify((await page.fakeDb()).tables.docs)).toBe(prima);
});
