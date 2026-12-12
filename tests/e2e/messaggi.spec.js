// Pagina «💬 Messaggi»: pulsante in alto con i messaggi nuovi, due chat separate (Timbrature e Interna)
const {test,expect,seed,ADMIN,EMP}=require('./fixture');
const m=(id,chat,from,body,at,to=null)=>({id,chat,from_user:from,to_user:to,body,created_at:at});
const db0=seed({as:EMP,docs:[{coll:'settings',id:'company',data:{name:'Prova',in:'09:00',out:'18:00',pause:60}}]});
db0.tables.msgs=[
  m(101,'timbrature',EMP.id,'🟢 Mario Dipendente ha timbrato l\'entrata alle 08:58','2026-12-10T07:58:00Z'),
  m(102,'timbrature',null,'⏰ Timbra l\'uscita: il tuo orario è finito alle 18:00','2026-12-10T17:05:00Z',EMP.id),
  m(103,'interna',ADMIN.id,'Domani riunione alle 9','2026-12-10T16:00:00Z')];
db0.rpc.msg_unread={timbrature:1,interna:1};
db0.rpc.team_list=[{id:ADMIN.id,name:ADMIN.name,active:true},{id:EMP.id,name:EMP.name,active:true}];
test.use({db:db0});

test('pulsante 💬 con i nuovi, chat interna e chat timbrature separate',async({page})=>{
  await page.goto('/');
  await expect(page.locator('#msgb')).toHaveText('💬 2');
  await page.locator('#msgb').click();
  await expect(page).toHaveURL(/\/messaggi\/$/);
  // si apre la chat interna: messaggio del titolare con il nome, casella per scrivere
  await expect(page.locator('#t-interna')).toHaveClass(/on/);
  await expect(page.locator('.msg').first()).toContainText('Titolare Prova');
  await expect(page.locator('.msg').first()).toContainText('Domani riunione alle 9');
  await page.locator('#txt').fill('Ci sarò');
  await page.getByRole('button',{name:'Invia'}).click();
  await expect(page.locator('.msg.me')).toContainText('Ci sarò');
  const s=await page.fakeDb();
  expect(s.tables.msgs.filter(x=>x.chat==='interna'&&x.from_user===EMP.id).map(x=>x.body)).toEqual(['Ci sarò']);
  expect(s.calls.some(c=>c.rpc==='msg_seen'&&c.args.p_chat==='interna')).toBe(true);
  // chat timbrature: solo avvisi, niente casella per scrivere, niente messaggi della chat interna
  await expect(page.locator('#t-timbrature i')).toHaveText('1');
  await page.locator('#t-timbrature').click();
  await expect(page.locator('.av')).toHaveCount(2);
  await expect(page.locator('.av').last()).toContainText('Timbra l\'uscita');
  await expect(page.locator('#list')).not.toContainText('riunione');
  await expect(page.locator('#f')).toBeHidden();
  await expect(page.locator('#flt')).toBeHidden();          // il filtro per persona è solo per Proprietario e Admin
  // torna all'app
  await page.getByRole('link',{name:'← Timbra'}).click();
  await expect(page.locator('#msgb')).toBeVisible();
  expect(page.errors).toEqual([]);
});

test.describe('titolare',()=>{
  const db1=seed({as:ADMIN,docs:[{coll:'settings',id:'company',data:{name:'Prova',in:'09:00',out:'18:00',pause:60}}]});
  db1.tables.msgs=[m(101,'timbrature',EMP.id,'🟢 Mario ha timbrato l\'entrata alle 08:58','2026-12-10T07:58:00Z'),
    m(102,'timbrature',ADMIN.id,'🟢 Titolare ha timbrato l\'entrata alle 08:30','2026-12-10T07:30:00Z')];
  test.use({db:db1});
  test('vede le timbrature di tutti e può filtrare per persona',async({page})=>{
    await page.goto('/messaggi/?chat=timbrature');
    await expect(page.locator('.av')).toHaveCount(2);
    await page.locator('#who').selectOption({label:EMP.name});
    await expect(page.locator('.av')).toHaveCount(1);
    await expect(page.locator('.av')).toContainText('Mario');
    expect(page.errors).toEqual([]);
  });
});
