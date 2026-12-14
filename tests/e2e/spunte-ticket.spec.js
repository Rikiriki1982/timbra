// ticket uniti: ogni ticket diventa una spunta; spuntando l'app chiede «Invia report ora» o «Alla fine del ticket»
const {test,expect,seed,ADMIN}=require('./fixture');
const company={coll:'settings',id:'company',data:{name:'Prova',in:'09:00',out:'18:00',pause:60}};
const entrato={coll:'days',id:ADMIN.id+'_2026-11-17',data:{uid:ADMIN.id,date:'2026-11-17',in:'08:55',out:'',pause:0,in_src:'server'}};
const T=(id,title,desc,c)=>({coll:'tix',id,data:{uid:ADMIN.id,title,desc,status:'Fare',prio:'normale',due:'2026-11-18',assignees:[ADMIN.id],created:c,cliente:{nome:'Farmacia Centrale',email:'farmacia@esempio.it'}}});
const doc=(page,id)=>page.fakeDb().then(s=>s.tables.docs.find(d=>d.id===id)?.data);
async function apri(page){await page.clock.install({time:new Date('2026-11-17T09:00:00+01:00')});await page.goto('/');
  await page.clock.fastForward(2000);await page.locator('.md').getByRole('button',{name:'Più tardi'}).click()}

test.describe('Spunte nei ticket uniti',()=>{
  test.use({db:seed({docs:[company,entrato,T('t1','Stampante etichette','Non stampa',1),T('t2','Wifi magazzino','Cade spesso',2),T('t3','Centralino','Cambiare tasti',3)]})});

  test('unisci → spunte; spunta con report subito o alla fine; completa segna il resto',async({page})=>{
    await page.setViewportSize({width:390,height:844});            // telefono
    await apri(page);
    await page.locator('nav').getByRole('button',{name:'Ticket'}).click();
    await page.getByRole('button',{name:'📋 Elenco'}).click();
    const v=page.locator('#v'),md=page.locator('.md');
    await v.getByRole('button',{name:'☑ Seleziona'}).click();
    for(const n of ['Stampante etichette','Wifi magazzino','Centralino'])await v.locator('.tr',{hasText:n}).click();
    await page.locator('.selbar').getByRole('button',{name:'🔗 Unisci'}).click();
    await expect(md).toContainText('☐ Wifi magazzino: Cade spesso');
    await expect(md).toContainText('Ogni ticket diventa una spunta');
    await md.getByRole('button',{name:'🔗 Unisci'}).click();
    await expect.poll(async()=>(await doc(page,'t1')).chk?.length).toBe(3);
    // elenco: contatore spunte
    const r=v.locator('.tr',{hasText:'Stampante etichette + Wifi magazzino + Centralino'});
    await expect(r).toContainText('☑ 0/3');
    await r.locator('.todo').click();
    await expect(md).toContainText('☐ Stampante etichette');
    await md.getByRole('button',{name:'Apri'}).click();
    const box=md.locator('.chkb');
    await expect(box).toContainText('0/3 fatti');
    const bh=await box.locator('button.chk').first().boundingBox();expect(bh.height).toBeGreaterThanOrEqual(44);
    // 1) alla fine del ticket
    await box.locator('button.chk',{hasText:'Stampante etichette'}).click();
    await expect(md.locator('h3')).toHaveText('✅ Stampante etichette');
    await page.screenshot({scale:'device',path:'test-results/spunte-1-domanda.png'});
    await md.getByRole('button',{name:'⏳ Alla fine del ticket'}).click();
    await expect(md.locator('.chkb')).toContainText('1/3 fatti');
    await expect(md.locator('.chkb')).toContainText('rapporto alla fine del ticket');
    expect((await doc(page,'t1')).chk[0]).toMatchObject({done:true,by:ADMIN.id});
    // 2) report subito: si apre il rapporto della sola parte
    await md.locator('.chkb button.chk',{hasText:'Wifi magazzino'}).click();
    await md.locator('textarea').fill('Spostato access point');
    await md.getByRole('button',{name:'📄 Invia report ora'}).click();
    await expect(md.locator('h3')).toHaveText('📄 Rapporto di intervento');
    await expect(md).toContainText('Rapporto solo di questa parte');
    await expect(md.locator('input').nth(1)).toHaveValue('farmacia@esempio.it');
    await expect(md.locator('input').nth(2)).toHaveValue(/Wifi magazzino/);
    await page.screenshot({scale:'device',path:'test-results/spunte-2-report.png'});
    const dl=page.waitForEvent('download');
    await md.getByRole('button',{name:'⬇️ Scarica PDF'}).click();
    expect((await dl).suggestedFilename()).toBe('Rapporto intervento - Wifi magazzino.pdf');
    await expect.poll(async()=>(await doc(page,'t1')).chk[1].nt).toBe('Spostato access point');
    // togli spunta
    await md.getByRole('button',{name:'Chiudi'}).click();
    await v.locator('.tr',{hasText:'Centralino'}).locator('.todo').click();
    await md.getByRole('button',{name:'Apri'}).click();
    await page.screenshot({scale:'device',path:'test-results/spunte-3-ticket.png'});
    await md.locator('.chkb button.chk',{hasText:'Stampante etichette'}).click();
    await md.getByRole('button',{name:'Togli la spunta'}).click();
    await expect(md.locator('.chkb')).toContainText('1/3 fatti');
    // completa: le parti non spuntate diventano fatte
    await md.getByRole('button',{name:'→ Fatto'}).click();
    await expect(md).toContainText('2 parti non sono ancora spuntate');
    await md.locator('.ch').getByRole('button',{name:'No'}).click();
    await md.locator('input[type=number]').first().fill('2');
    await md.getByRole('button',{name:'✓ Completa'}).click();
    await expect.poll(async()=>(await doc(page,'t1')).status).toBe('Fatto');
    expect((await doc(page,'t1')).chk.every(x=>x.done)).toBe(true);
    expect(page.errors).toEqual([]);
  });
});
