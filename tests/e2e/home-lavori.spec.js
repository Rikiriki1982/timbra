// Nuova Home: timbra entrata/uscita + «Timbra per cliente o reseller» (lavori), Report aziende, interruttori RSL e GPS
const {test,expect,seed,ADMIN,EMP,scegli}=require('./fixture');
const company={coll:'settings',id:'company',data:{name:'Prova',in:'09:00',out:'18:00',pause:60}};
const clienti={coll:'prev',id:'clienti',data:{v:[{nome:'Pizzeria Mare',tipo:'azienda',email:'info@mare.it'},{nome:'Rete Nord',tipo:'reseller'},{nome:'Bar Centrale',tipo:'azienda',rsl:'Rete Nord'}]}};
const entrato=u=>({coll:'days',id:u.id+'_2026-11-17',data:{uid:u.id,date:'2026-11-17',in:'08:55',out:'',pause:0,in_src:'server'}});
const works=page=>page.fakeDb().then(s=>s.tables.docs.filter(d=>d.coll==='work').map(d=>({...d.data,id:d.id})));
// ricerca unica della Home: scrivo, tocco il nome, premo «✓ Scegli» nella scheda
async function cerca(page,testo,nome){const v=page.locator('#v');await v.locator('#hq').fill(testo);await v.locator('button.hit',{hasText:nome}).first().click();
  await page.locator('.md').getByRole('button',{name:'✓ Scegli'}).click()}
const archivio=page=>page.fakeDb().then(s=>s.tables.docs.find(d=>d.coll==='prev'&&d.id==='clienti').data.v);

test.describe('lavoro per cliente dalla Home',()=>{
  test.use({db:seed({docs:[company,clienti,entrato(ADMIN),
    {coll:'tix',id:'t1',data:{uid:ADMIN.id,title:'Forno non scalda',status:'Fare',prio:'normale',due:'2026-11-17',assignees:[ADMIN.id],created:1,cliente:{nome:'Pizzeria Mare',email:''}}}]})});

  test('cliente diretto con ticket: inizia, pausa, riprendi, ferma con le due domande',async({page})=>{
    await page.clock.install({time:new Date('2026-11-17T09:00:00+01:00')});
    await page.goto('/');
    await page.clock.fastForward(2000);await page.locator('.md').getByRole('button',{name:'Più tardi'}).click();   // giorni passati senza timbratura: non c'entrano
    const v=page.locator('#v');
    await expect(v).toContainText('🟢 Timbra entrata');
    await expect(v).toContainText('Timbra per cliente o reseller');
    await v.locator('#hq').fill('pm');                                                // iniziali: Pizzeria Mare
    await expect(v.locator('button.hit',{hasText:'Pizzeria Mare'})).toContainText('1 ticket aperto');
    await cerca(page,'piz','Pizzeria Mare');
    await expect(v.locator('.htk button.on')).toHaveText('✓ Forno non scalda');         // un solo ticket: si collega da solo
    await v.getByRole('button',{name:'▶ Inizia lavoro'}).click();
    await expect(v).toContainText('🟢 Lavoro in corso');
    await expect(v).toContainText('🎫 Forno non scalda');
    await expect.poll(async()=>(await works(page)).length).toBe(1);
    expect((await works(page))[0]).toMatchObject({uid:ADMIN.id,cli:'Pizzeria Mare',tix:'t1',date:'2026-11-17'});
    expect((await works(page))[0].start).toBeTruthy();
    await page.clock.fastForward(20*60000);
    await v.getByRole('button',{name:'⏸ Pausa'}).click();
    await expect(v).toContainText('⏸ In pausa');
    await page.clock.fastForward(15*60000);                                           // la pausa non conta
    await v.getByRole('button',{name:'▶ Riprendi'}).click();
    await page.clock.fastForward(10*60000);
    await v.getByRole('button',{name:'⏹ Ferma'}).click();
    const md=page.locator('.md');
    await expect(md).toContainText('Cosa vuoi fare?');
    await expect(md.getByRole('button',{name:'Conferma'})).toBeDisabled();            // le due domande sono obbligatorie
    await md.getByRole('button',{name:'✅ Chiudi ticket'}).click();
    await md.getByRole('button',{name:'Sì',exact:true}).click();
    await md.locator('textarea').fill('1 resistenza forno');
    await md.getByRole('button',{name:'Conferma'}).click();
    await expect.poll(async()=>(await works(page))[0].end).toBeTruthy();
    const w=(await works(page))[0];
    expect(Math.round(w.ms/60000)).toBe(30);
    expect(w).toMatchObject({mat:{used:true,txt:'1 resistenza forno'},tixDone:true});
    const t=()=>page.fakeDb().then(s=>s.tables.docs.find(d=>d.id==='t1').data);
    await expect.poll(async()=>(await t()).status).toBe('Fatto');
    expect((await t()).rep.mat).toEqual([{d:'1 resistenza forno'}]);
    expect((await t()).rep.min).toBe(30);
    await expect(v).toContainText('Cerca cliente o reseller');                          // si può iniziare il prossimo
    await expect(v.locator('.hgrp')).toContainText('Usati di recente');
    expect(page.errors).toEqual([]);
  });

  test('reseller senza cliente finale, poi cliente finale creato al volo sotto il reseller',async({page})=>{
    await page.clock.install({time:new Date('2026-11-17T09:00:00+01:00')});
    await page.goto('/');
    await page.clock.fastForward(2000);await page.locator('.md').getByRole('button',{name:'Più tardi'}).click();   // giorni passati senza timbratura: non c'entrano
    const v=page.locator('#v');
    await cerca(page,'rete','Rete Nord');
    await expect(v).toContainText('Cerca il cliente finale');
    await expect(v.locator('button.hit',{hasText:'Bar Centrale'})).toBeVisible();
    await v.locator('button.hit',{hasText:'Senza cliente finale'}).click();
    await v.getByRole('button',{name:'▶ Inizia lavoro'}).click();
    await expect(v).toContainText('↳ senza cliente finale');
    await expect.poll(async()=>(await works(page)).length).toBe(1);
    expect((await works(page))[0]).toMatchObject({rsl:'Rete Nord',fin:''});
    await v.getByRole('button',{name:'⏹ Ferma'}).click();
    const md=page.locator('.md');
    await expect(md).not.toContainText('Chiudi ticket');                                // senza ticket: solo la domanda sul materiale
    await md.getByRole('button',{name:'No',exact:true}).click();
    await md.getByRole('button',{name:'Conferma'}).click();
    await expect.poll(async()=>(await works(page))[0].mat).toEqual({used:false});
    // nuovo cliente finale scritto al volo: va sotto Rete Nord
    await cerca(page,'rn','Rete Nord');
    await v.locator('#hq').fill('Hotel Lago');
    await v.locator('button.hit',{hasText:'Crea «Hotel Lago»'}).click();
    await page.locator('#ov').getByRole('button',{name:'Salva'}).click();
    await expect.poll(async()=>(await archivio(page)).find(c=>c.nome==='Hotel Lago')).toMatchObject({rsl:'Rete Nord'});
    await v.getByRole('button',{name:'▶ Inizia lavoro'}).click();
    await expect.poll(async()=>(await works(page)).length).toBe(2);
    expect((await works(page)).find(w=>!w.end)).toMatchObject({rsl:'Rete Nord',fin:'Hotel Lago'});
    // nella pagina Clienti il cliente finale è sotto il reseller e si può spostare
    await page.locator('nav').getByRole('button',{name:'Clienti'}).click();
    await expect(v.locator('.ctr.sub')).toHaveCount(2);                                 // Bar Centrale e Hotel Lago sotto Rete Nord
    await v.locator('.ctr',{hasText:'Hotel Lago'}).click();
    await expect(md).toContainText('Cliente finale di Rete Nord');
    await md.getByRole('button',{name:'Apri'}).click();
    await md.locator('label.f:has-text("Tipo di cliente") select').selectOption('azienda');
    await expect(md.locator('label.f:has-text("Appartiene a") select')).toHaveValue('Rete Nord');
    await md.locator('label.f:has-text("Appartiene a") select').selectOption('');
    await md.getByRole('button',{name:'Salva'}).click();
    await expect.poll(async()=>(await archivio(page)).find(c=>c.nome==='Hotel Lago').rsl||'').toBe('');
    expect(page.errors).toEqual([]);
  });

  test('nel ticket la stessa scelta: reseller e cliente finale',async({page})=>{
    await page.goto('/');
    await page.locator('nav').getByRole('button',{name:'Ticket'}).click();
    await page.getByRole('button',{name:'+ Nuovo',exact:true}).click();
    const md=page.locator('.md');
    await md.locator('label.f:has-text("Titolo") input').fill('Wifi sala');
    await md.getByRole('button',{name:'Tramite reseller'}).click();
    await scegli(page,'Rete Nord','Reseller');
    await md.getByRole('button',{name:'Salva'}).click();                              // manca il cliente finale
    await expect(md.locator('button.dd.bad')).toHaveCount(1);
    await scegli(page,'Bar Centrale','Cliente finale');
    await md.getByRole('button',{name:'Salva'}).click();
    const t=()=>page.fakeDb().then(s=>s.tables.docs.filter(d=>d.coll==='tix'&&d.id!=='t1'));
    await expect.poll(async()=>(await t()).length).toBe(1);
    expect((await t())[0].data).toMatchObject({rsl:{nome:'Rete Nord'},cliente:{nome:'Bar Centrale'}});
    expect(page.errors).toEqual([]);
  });
});

test.describe('dipendente',()=>{
  const db=()=>{const s=seed({as:EMP,docs:[company,entrato(EMP)]});s.rpc.clienti_nomi=[{nome:'Pizzeria Mare',tipo:'azienda',rsl:''},{nome:'Rete Nord',tipo:'reseller',rsl:''}];return s};
  test.use({db:db()});
  test('vede i nomi dei clienti e inizia un lavoro, senza Report aziende',async({page})=>{
    await page.clock.install({time:new Date('2026-11-17T09:00:00+01:00')});
    await page.goto('/');
    await page.clock.fastForward(2000);await page.locator('.md').getByRole('button',{name:'Più tardi'}).click();   // giorni passati senza timbratura: non c'entrano
    const v=page.locator('#v');
    await cerca(page,'pi','Pizzeria Mare');
    await v.getByRole('button',{name:'▶ Inizia lavoro'}).click();
    await expect.poll(async()=>(await works(page)).length).toBe(1);
    expect((await works(page))[0]).toMatchObject({uid:EMP.id,cli:'Pizzeria Mare'});
    await expect(v.locator('#hsec')).toContainText('🟢 Lavoro in corso');
    await expect(page.locator('nav')).not.toContainText('Report aziende');
    expect((await page.fakeDb()).calls.some(c=>c.rpc==='clienti_nomi')).toBe(true);
    expect(page.errors).toEqual([]);
  });
});

test.describe('Report aziende',()=>{
  const W=(id,date,extra)=>({coll:'work',id,data:{uid:EMP.id,date,t0:1,start:Date.parse(date+'T09:00:00+01:00'),ms:60*60000,end:Date.parse(date+'T10:00:00+01:00'),...extra}});
  test.use({db:seed({docs:[company,clienti,
    W('w1','2026-11-17',{cli:'Pizzeria Mare',tixT:'Forno'}),
    W('w2','2026-11-16',{rsl:'Rete Nord',fin:'Bar Centrale'}),
    W('w3','2026-11-03',{rsl:'Rete Nord',fin:''})]})});

  test('raggruppato per chi paga, selezioni rapide, togli selezione, invio',async({page})=>{
    await page.clock.setFixedTime(new Date('2026-11-17T12:00:00+01:00'));
    await page.goto('/');
    await page.locator('nav').getByRole('button',{name:'Report aziende'}).click();
    const v=page.locator('#v');
    await expect(v.getByRole('heading',{name:'Pizzeria Mare'})).toBeVisible();
    await expect(v.getByRole('heading',{name:'🤝 Rete Nord'})).toBeVisible();
    await expect(v.locator('.card',{hasText:'Rete Nord'})).toContainText('2 h');
    await expect(v.locator('.card',{hasText:'Rete Nord'})).toContainText('senza cliente finale');
    const bar=v.locator('.bar');
    await v.getByRole('button',{name:'Oggi',exact:true}).click();
    await expect(bar).toContainText('1 selezionati');
    await v.getByRole('button',{name:'Settimana',exact:true}).click();
    await expect(bar).toContainText('2 selezionati');
    await v.getByRole('button',{name:'Mese',exact:true}).click();
    await expect(bar).toContainText('3 selezionati');
    await v.getByLabel('Seleziona lavoro del 03/11/2026').uncheck();                  // ognuno si può togliere
    await expect(bar).toContainText('2 selezionati');
    await v.getByRole('button',{name:'✕ Togli tutto'}).click();
    await expect(bar).toContainText('0 selezionati');
    await expect(v.getByRole('button',{name:'✉️ Invia selezionati'})).toBeDisabled();
    // invio di un solo lavoro: PDF da scaricare / email a chi paga
    await v.locator('.card',{hasText:'Pizzeria Mare'}).getByRole('button',{name:'Invia solo questo'}).click();
    const md=page.locator('.md');
    await expect(md).toContainText('✉️ Report a Pizzeria Mare');
    await expect(md.locator('input[type=email]')).toHaveValue('info@mare.it');
    const dl=page.waitForEvent('download');
    await md.getByRole('button',{name:'⬇️ Scarica PDF'}).click();
    expect((await dl).suggestedFilename()).toBe('Report lavori - Pizzeria Mare.pdf');
    // selezione di due paganti: un invio per ognuno
    await md.getByRole('button',{name:'Chiudi'}).click();
    await v.getByLabel('Seleziona lavoro del 17/11/2026').check();
    await v.getByLabel('Seleziona lavoro del 16/11/2026').check();
    await v.getByRole('button',{name:'✉️ Invia selezionati'}).click();
    await expect(md).toContainText('Un PDF per ognuno');
    await expect(md.locator('.li')).toHaveCount(2);
    expect(page.errors).toEqual([]);
  });
});

test.describe('interruttori in Impostazioni',()=>{
  test.use({db:seed({docs:[company,clienti]})});
  test('GPS acceso mostra il pulsante GPS; RSL spento lascia solo i pulsanti di timbratura',async({page})=>{
    await page.goto('/');
    const v=page.locator('#v'),nav=page.locator('nav');
    await nav.getByRole('button',{name:'Impostazioni'}).click();
    await expect(v.getByLabel('GPS automatico')).not.toBeChecked();                     // GPS spento di partenza
    await v.getByLabel('GPS automatico').check();
    await expect.poll(async()=>(await page.fakeDb()).tables.docs.find(d=>d.coll==='settings'&&d.id==='rules')?.data.gps).toBe(true);
    await v.getByLabel('Coordinate nei report').check();
    await expect.poll(async()=>(await page.fakeDb()).tables.docs.find(d=>d.coll==='settings'&&d.id==='rules')?.data.gpsRep).toBe(true);
    await nav.getByRole('button',{name:'Ticket'}).click();
    await page.getByRole('button',{name:'+ Nuovo',exact:true}).click();
    await expect(page.locator('.md').getByRole('button',{name:'📍 GPS attivo'})).toBeVisible();
    await page.locator('.md').getByRole('button',{name:'Annulla'}).click();
    await nav.getByRole('button',{name:'Impostazioni'}).click();
    await v.getByLabel('GPS automatico').uncheck();
    await v.getByLabel('Attiva RSL / reseller').uncheck();
    await expect.poll(async()=>(await page.fakeDb()).tables.docs.find(d=>d.coll==='settings'&&d.id==='rules')?.data).toMatchObject({gps:false,rsl:false});
    await expect(nav).not.toContainText('Report aziende');
    await nav.getByRole('button',{name:'Oggi'}).click();
    await expect(v).toContainText('🟢 Timbra entrata');
    await expect(v).not.toContainText('Timbra per cliente o reseller');
    // secondo avviso di uscita a tendina
    await nav.getByRole('button',{name:'Impostazioni'}).click();
    await v.locator('label.f:has-text("Secondo avviso uscita") select').selectOption('19:00');
    await expect.poll(async()=>(await page.fakeDb()).tables.docs.find(d=>d.coll==='settings'&&d.id==='rules')?.data.out2).toBe('19:00');
    expect(page.errors).toEqual([]);
  });

  test('sul telefono: menu «Altro» a quadretti',async({page})=>{
    await page.setViewportSize({width:390,height:844});
    await page.goto('/');
    const nav=page.locator('nav');
    await expect(nav.getByRole('button',{name:'Impostazioni'})).toBeHidden();
    await nav.getByRole('button',{name:'Altro'}).click();
    const g=page.locator('#v .grid');
    await expect(g.locator('.tile')).toHaveCount(10);
    await g.getByRole('button',{name:/Report aziende/}).click();
    await expect(page.locator('#v')).toContainText('🏢 Report aziende');
    const sw=await page.evaluate(()=>document.documentElement.scrollWidth);
    expect(sw).toBeLessThanOrEqual(390);
    expect(page.errors).toEqual([]);
  });
});
