// Link alla cartella dei backup (Google Drive): lo imposta il Proprietario, il pulsante lo vedono Proprietario e Admin
const {test,expect,seed}=require('./fixture');
test.use({db:seed({docs:[{coll:'settings',id:'company',data:{name:'Prova',in:'09:00',out:'18:00',pause:60}}]})});

test('il Proprietario salva il link e compare il pulsante «Cartella backup»',async({page})=>{
  await page.goto('/');
  await page.locator('nav').getByRole('button',{name:'Impostazioni'}).click();
  await expect(page.getByRole('link',{name:'📁 Cartella backup'})).toHaveCount(0);
  await page.getByRole('button',{name:'🏢 Dati ditta e logo'}).click();
  const f=page.locator('.md label.f:has-text("Cartella dei backup") input');
  await f.fill('drive.google.com/x');
  await page.locator('.md').getByRole('button',{name:'Salva'}).click();
  await expect(page.locator('#toast')).toContainText('deve iniziare con https://');
  await f.fill('https://drive.google.com/drive/folders/abc123');
  await page.locator('.md').getByRole('button',{name:'Salva'}).click();
  const l=page.getByRole('link',{name:'📁 Cartella backup'});
  await expect(l).toHaveAttribute('href','https://drive.google.com/drive/folders/abc123');
  await expect(l).toHaveAttribute('target','_blank');
  const c=(await page.fakeDb()).tables.docs.find(d=>d.coll==='settings'&&d.id==='company').data;
  expect(c).toMatchObject({name:'Prova',backupUrl:'https://drive.google.com/drive/folders/abc123'});
  expect(page.errors).toEqual([]);
});

test('le FAQ spiegano dove sono i backup e come ripristinare',async({page})=>{
  await page.goto('/');
  await page.locator('nav').getByRole('button',{name:'Impostazioni'}).click();
  await page.locator('main').getByRole('button',{name:'❓ FAQ'}).click();
  const q=page.locator('.faq summary',{hasText:'Come ripristino Timbra se qualcosa si rompe?'});
  await expect(q).toHaveCount(1);
  await q.click();
  await expect(page.locator('.faq details[open] p')).toContainText('RIPRISTINA.html');
  await expect(page.locator('.faq summary',{hasText:'Dove sono i backup?'})).toHaveCount(1);
  await expect(page.locator('.faq summary',{hasText:'L\'app non funziona: cosa faccio?'})).toHaveCount(1);
  expect(page.errors).toEqual([]);
});
