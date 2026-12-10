// Piccoli errori di battitura: intervento di notte, ferie con nota «permesso»
const {test,expect,seed,EMP}=require('./fixture');
test.use({db:seed({as:EMP,docs:[{coll:'settings',id:'company',data:{name:'Prova',in:'09:00',out:'18:00',pause:60}}]})});

test('ticket alle 04:30: l\'app chiede conferma e propone le 16:30',async({page})=>{
  const msgs=[];page.removeAllListeners('dialog');page.on('dialog',d=>{msgs.push(d.message());d.dismiss()});
  await page.clock.setFixedTime(new Date('2026-11-17T09:00:00+01:00'));
  await page.goto('/');
  await page.locator('.md').getByRole('button',{name:'Più tardi'}).click().catch(()=>{});
  await page.locator('nav').getByRole('button',{name:'Ticket'}).click();
  await page.getByRole('button',{name:'+ Nuovo',exact:true}).click();
  const md=page.locator('.md');
  await md.locator('label.f:has-text("Titolo") input').fill('Dicorato');
  await md.locator('label.f:has-text("Ora") input').fill('04:30');
  await md.getByRole('button',{name:'Salva'}).click();
  await expect.poll(()=>msgs.length).toBe(1);
  expect(msgs[0]).toContain('forse volevi le 16:30');
  expect((await page.fakeDb()).tables.docs.filter(d=>d.coll==='tix')).toHaveLength(0);   // non salvato: si corregge
  await md.locator('label.f:has-text("Ora") input').fill('16:30');
  await md.getByRole('button',{name:'Salva'}).click();
  await expect.poll(async()=>(await page.fakeDb()).tables.docs.filter(d=>d.coll==='tix').map(d=>d.data.time)).toEqual(['16:30']);
  expect(msgs).toHaveLength(1);
});

test('ferie con nota «permesso»: l\'app chiede conferma',async({page})=>{
  const msgs=[];page.removeAllListeners('dialog');page.on('dialog',d=>{msgs.push(d.message());d.dismiss()});
  await page.clock.setFixedTime(new Date('2026-11-17T09:00:00+01:00'));
  await page.goto('/');
  await page.locator('.md').getByRole('button',{name:'Più tardi'}).click().catch(()=>{});
  await page.evaluate(()=>reqModal());
  const md=page.locator('.md');
  await md.locator('input[type=date]').nth(0).fill('2026-11-20');
  await md.locator('input[type=date]').nth(1).fill('2026-11-20');
  await md.locator('label.f:has-text("Note") textarea, label.f:has-text("Note") input').first().fill('Permesso per motivi familiari');
  await md.locator('.row.end .btn').last().click();
  await expect.poll(()=>msgs.length).toBe(1);
  expect(msgs[0]).toContain('nella nota c\'è scritto «permesso»');
  expect((await page.fakeDb()).tables.docs.filter(d=>d.coll==='reqs')).toHaveLength(0);
});
