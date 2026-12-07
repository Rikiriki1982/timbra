// Meno dati scaricati: dopo una modifica si ricarica solo la raccolta toccata; il controllo periodico solo ad app in primo piano
const {test,expect,seed,EMP}=require('./fixture');
test.use({db:seed({as:EMP})});
const letture=page=>page.fakeDb().then(s=>s.calls.filter(c=>c.op==='select').length);

test('una timbratura non fa riscaricare tutte le raccolte',async({page})=>{
  await page.clock.setFixedTime(new Date('2026-11-17T09:02:00+01:00'));
  await page.goto('/');
  await expect(page.getByRole('button',{name:/Timbra entrata/})).toBeVisible();
  await page.waitForTimeout(500);
  const prima=await letture(page);
  await page.getByRole('button',{name:/Timbra entrata/}).click();
  await expect(page.locator('.hero')).toContainText('09:02');
  await page.waitForTimeout(500);
  // prima erano 8 raccolte riscaricate più la lettura del documento; ora la lettura del documento e la sola raccolta delle giornate
  expect(await letture(page)-prima).toBeLessThanOrEqual(3);
  expect(page.errors).toEqual([]);
});

test('controllo ogni 2 minuti solo con l\'app in primo piano',async({page})=>{
  await page.clock.install({time:new Date('2026-11-17T09:02:00+01:00')});
  await page.goto('/');
  await expect(page.getByRole('button',{name:/Timbra entrata/})).toBeVisible();
  await page.clock.runFor(1000);
  let n=await letture(page);
  await page.clock.runFor(60000);
  expect(await letture(page)).toBe(n);                 // nessun ricaricamento nel primo minuto
  await page.clock.runFor(65000);
  expect(await letture(page)).toBeGreaterThan(n);      // dopo 2 minuti sì
  // app in secondo piano: niente ricaricamenti
  await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true})});
  n=await letture(page);
  await page.clock.runFor(5*60000);
  expect(await letture(page)).toBe(n);
  expect(page.errors).toEqual([]);
});
