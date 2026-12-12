// Riquadro «📊 Risorse»: spazio usato e rimanente del piano gratuito (solo Proprietario e Admin)
const {test,expect,seed,EMP}=require('./fixture');
const db=seed({docs:[{coll:'settings',id:'company',data:{name:'Prova',in:'09:00',out:'18:00',pause:60}}]});
db.rpc.uso_risorse={db:52428800,file:104857600,nfile:12,vocali:12,utenti:5,attivi:4,mese:3,tabelle:[{t:'docs',b:31457280},{t:'tix_log',b:1048576}]};

test.describe('con i dati',()=>{
 test.use({db});
 test('mostra usato, rimanente e cosa non si può leggere',async({page})=>{
  await page.goto('/');
  await page.locator('nav').getByRole('button',{name:'Impostazioni'}).click();
  await page.getByRole('button',{name:'📊 Risorse'}).click();
  const m=page.locator('.md');
  await expect(m.locator('.uso',{hasText:'Spazio database'})).toContainText('Usato 50,0 MB su 500,0 MB · rimangono 450,0 MB');
  await expect(m.locator('.uso',{hasText:'Spazio file'})).toContainText('Usato 100,0 MB su 1,00 GB');
  await expect(m.locator('.uso',{hasText:'Spazio file'})).toContainText('12 vocali');
  await expect(m.locator('.uso',{hasText:'Utenti attivi'})).toContainText('Usato 3 su 50.000 · rimangono 49.997 · 4 account attivi su 5');
  await expect(m).toContainText('Dati dell\'app (timbrature, richieste, ticket, preventivi)');
  await expect(m).toContainText('Non leggibili dall\'app');
  await expect(m.getByRole('link',{name:'Apri l\'utilizzo su Supabase'})).toHaveAttribute('href',/supabase\.com\/dashboard\/org\/_\/usage/);
  expect((await page.fakeDb()).calls.some(c=>c.rpc==='uso_risorse')).toBe(true);
  expect(page.errors).toEqual([]);
 });
});

test.describe('dipendente',()=>{
 test.use({db:seed({as:EMP,docs:[{coll:'settings',id:'company',data:{name:'Prova',in:'09:00',out:'18:00',pause:60}}]})});
 test('non vede il pulsante',async({page})=>{
  await page.goto('/');
  await expect(page.locator('nav')).toBeVisible();
  const t=page.locator('nav').getByRole('button',{name:'Impostazioni'});
  if(await t.count())await t.click();
  await expect(page.getByRole('button',{name:'📊 Risorse'})).toHaveCount(0);
 });
});
