// Due appuntamenti alla stessa ora per lo stesso tecnico: l'app chiede «Vuoi inserirlo lo stesso?» e, con OK, lo salva
const {test,expect,seed,ADMIN,EMP}=require('./fixture');
const AI={titolo:'Allarme Bianchi',descrizione:'Controllo allarme',cliente:'Bianchi',indirizzo:'Via Po 1, Voghera',data:'2026-11-18',ora:'10:30',durata:60,urgenza:'normale',tecnici:['Mario Dipendente']};
const db=()=>{const s=seed({docs:[
  {coll:'settings',id:'company',data:{name:'Prova',in:'09:00',out:'18:00',pause:60}},
  {coll:'tix',id:'t1',data:{uid:ADMIN.id,title:'Caldaia Rossi',desc:'',status:'Fare',prio:'normale',due:'2026-11-18',time:'10:00',dur:60,assignees:[EMP.id],created:1}}]});s.fn={'capisci-ticket':AI};return s};
test.use({db:db()});
const tix=page=>page.fakeDb().then(s=>s.tables.docs.filter(d=>d.coll==='tix'));
const apri=async page=>{
  await page.clock.setFixedTime(new Date('2026-11-17T09:00:00+01:00'));
  await page.goto('/');
  await page.locator('nav').getByRole('button',{name:'Ticket'}).click();
};
const domande=(page,risp)=>{const d=[];page.removeAllListeners('dialog');page.on('dialog',x=>{d.push(x.message());risp(d.length)?x.accept():x.dismiss()});return d};

test('nuovo ticket alla stessa ora: chiede conferma, «Annulla» non salva, «OK» salva',async({page})=>{
  await apri(page);
  await page.getByRole('button',{name:'+ Nuovo',exact:true}).click();
  const md=page.locator('.md');
  await md.locator('label.f:has-text("Titolo") input').fill('Antenna Verdi');
  await md.locator('label.f:has-text("Scadenza") input').fill('2026-11-18');
  await md.locator('label.f:has-text("Ora") input').fill('10:00');
  await md.locator('label.tgl:has-text("Mario Dipendente") input').check();
  await expect(md).toContainText('quando salvi ti chiedo conferma');
  const d=domande(page,n=>n>1);                                    // prima volta Annulla, poi OK
  await md.getByRole('button',{name:'Salva'}).click();
  await expect.poll(()=>d.length).toBe(1);
  expect(d[0]).toContain('C\'è già un appuntamento a quest\'ora');
  expect(d[0]).toContain('10:00 · Caldaia Rossi (Mario Dipendente)');
  expect(d[0]).toContain('Vuoi inserirlo lo stesso?');
  await expect(md).toBeVisible();
  expect((await tix(page)).length).toBe(1);
  await md.getByRole('button',{name:'Salva'}).click();
  await expect.poll(async()=>(await tix(page)).length).toBe(2);
  expect((await tix(page)).find(t=>t.data.title==='Antenna Verdi').data).toMatchObject({due:'2026-11-18',time:'10:00',assignees:[EMP.id]});
  expect(page.errors).toEqual([]);
});

test('orari diversi che non si toccano: nessuna domanda',async({page})=>{
  await apri(page);
  await page.getByRole('button',{name:'+ Nuovo',exact:true}).click();
  const md=page.locator('.md');
  await md.locator('label.f:has-text("Titolo") input').fill('Pomeriggio');
  await md.locator('label.f:has-text("Scadenza") input').fill('2026-11-18');
  await md.locator('label.f:has-text("Ora") input').fill('15:00');
  await md.locator('label.tgl:has-text("Mario Dipendente") input').check();
  const d=domande(page,()=>true);
  await md.getByRole('button',{name:'Salva'}).click();
  await expect.poll(async()=>(await tix(page)).length).toBe(2);
  expect(d).toEqual([]);
  expect(page.errors).toEqual([]);
});

test('ticket dettato che si accavalla: chiede conferma prima di crearlo',async({page})=>{
  await apri(page);
  await page.getByRole('button',{name:'🎤 Detta'}).click();
  const md=page.locator('.md');
  await md.locator('textarea').fill('Domani alle 10 e mezza da Bianchi, Mario');
  await md.getByRole('button',{name:'Avanti'}).click();
  await expect(md.locator('h3')).toHaveText('✅ Controlla e conferma');
  const d=domande(page,n=>n>1);
  await md.getByRole('button',{name:'✅ Conferma e crea'}).click();
  await expect.poll(()=>d.length).toBe(1);
  expect(d[0]).toContain('Caldaia Rossi');
  expect((await tix(page)).length).toBe(1);
  await md.getByRole('button',{name:'✅ Conferma e crea'}).click();
  await expect.poll(async()=>(await tix(page)).length).toBe(2);
  expect(page.errors).toEqual([]);
});
