// Home: «Da fare oggi» e «Recenti»; un tocco apre l'anteprima che ha già il tasto «🧭 Naviga»
const {test,expect,seed,ADMIN,EMP}=require('./fixture');
const tk=(id,data)=>({coll:'tix',id,data:{status:'Fare',prio:'normale',uid:ADMIN.id,assignees:[EMP.id],created:Date.parse('2026-11-16T10:00:00+01:00'),...data}});
const docs=[
  tk('a',{title:'Allarme in negozio',due:'2026-11-17',time:'10:00',addr:'Via Roma 1, Pieve del Cairo'}),
  tk('b',{title:'Router da cambiare',due:'2026-11-16'}),                              // scaduto: resta tra le cose da fare
  tk('c',{title:'Cablaggio ufficio',due:'2026-11-25'}),                               // più avanti: tra i recenti
  tk('d',{title:'Stampante sistemata',due:'2026-11-15',status:'Fatto',doneAt:Date.parse('2026-11-16T18:00:00+01:00')}),
  tk('e',{title:'Ticket di un altro',due:'2026-11-17',assignees:[ADMIN.id]})];
test.use({db:seed({as:EMP,docs})});

test('Home mostra i ticket da fare oggi e i recenti; dall\'anteprima si naviga',async({page})=>{
  await page.clock.setFixedTime(new Date('2026-11-17T09:00:00+01:00'));
  await page.goto('/');
  const h=page.locator('#htix');
  const da=h.locator('.htix').nth(0),rc=h.locator('.htix').nth(1);
  await expect(da).toContainText('Da fare oggi (2)');
  await expect(da).toContainText('Allarme in negozio');
  await expect(da).toContainText('Router da cambiare');
  await expect(rc).toContainText('Stampante sistemata');
  await expect(rc).toContainText('Cablaggio ufficio');
  await expect(h).not.toContainText('Ticket di un altro');            // il dipendente vede solo i suoi
  await da.getByText('Allarme in negozio').click();
  const md=page.locator('.md');
  const nav=md.getByRole('link',{name:'🧭 Naviga'});
  await expect(nav).toHaveAttribute('href','https://www.google.com/maps/dir/?api=1&destination=Via%20Roma%201%2C%20Pieve%20del%20Cairo');
  await expect(nav).toHaveAttribute('target','_blank');
  await md.getByRole('button',{name:'Apri'}).click();
  await expect(page.locator('.md')).toContainText('📍 Indirizzo: Via Roma 1, Pieve del Cairo');
  await page.locator('.md').getByRole('button',{name:'Chiudi'}).click();
  await da.getByText('Router da cambiare').click();
  await expect(page.locator('.md')).not.toContainText('Naviga');      // senza indirizzo niente tasto
  expect(page.errors).toEqual([]);
});
