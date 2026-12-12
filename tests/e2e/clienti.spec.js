// Pagina Clienti (privati, aziende, reseller) e lavoro interno della ditta nei ticket
const {test,expect,seed,ADMIN,EMP,scegli}=require('./fixture');
const company={coll:'settings',id:'company',data:{name:'Lumia Network srl',in:'09:00',out:'18:00',pause:60}};
const archivio=page=>page.fakeDb().then(s=>(s.tables.docs.find(d=>d.coll==='prev'&&d.id==='clienti')||{data:{v:[]}}).data.v);
const tix=page=>page.fakeDb().then(s=>s.tables.docs.filter(d=>d.coll==='tix'));

test.describe('pagina Clienti',()=>{
  test.use({db:seed({docs:[company,
    {coll:'prev',id:'clienti',data:{v:[{nome:'Pizzeria Mare',piva:'01234567890',legale:'Via Roma 1, Pavia',tel:'0382 1'},{nome:'Mario Bianchi',tipo:'privato',tel:'333 1'}]}},
    {coll:'tix',id:'t0',data:{uid:EMP.id,title:'Router',status:'Fare',prio:'normale',assignees:[],created:1,addr:'Via Po 3, Voghera',cliente:{nome:'Bar Sport',email:''}}}]})});

  test('elenco diviso per tipo, cliente dei ticket da completare, salvataggio nell\'archivio',async({page})=>{
    await page.goto('/');
    await page.locator('nav').getByRole('button',{name:'Ticket'}).click();
    await page.locator('main').getByRole('button',{name:'👥 Clienti'}).click();
    const v=page.locator('#v');
    await expect(v.getByRole('heading',{name:'👥 Clienti'})).toBeVisible();
    await expect(v.getByRole('button',{name:'Tutti (3)'})).toBeVisible();
    await expect(v.getByRole('button',{name:'⚠️ Da completare (2)'})).toBeVisible();   // Bar Sport (dai ticket) e Pizzeria Mare (senza tipo)
    await v.getByRole('button',{name:'👤 Privati (1)'}).click();
    await expect(v.locator('.ctr:not(.h):not(.add)')).toHaveCount(1);
    await expect(v.locator('.ctr:not(.h):not(.add)')).toContainText('Mario Bianchi');
    await v.getByRole('button',{name:/^Tutti/}).click();
    await v.locator('input[type=search]').fill('voghera');
    await expect(v.locator('.ctr:not(.h):not(.add)')).toHaveCount(1);
    await v.locator('.ctr:not(.h):not(.add)').click();
    await page.locator('.md').getByRole('button',{name:'Apri'}).click();
    const md=page.locator('.md');
    await expect(md).toContainText('Cliente scritto in un ticket');
    await md.locator('label.f:has-text("Tipo di cliente") select').selectOption('reseller');
    await md.locator('label.f:has-text("Telefono") input').fill('0383 22');
    await md.getByRole('button',{name:'Salva'}).click();
    await expect.poll(async()=>(await archivio(page)).length).toBe(3);
    expect((await archivio(page)).find(c=>c.nome==='Bar Sport')).toMatchObject({tipo:'reseller',tel:'0383 22',esecutiva:'Via Po 3, Voghera'});
    await expect(v.getByRole('button',{name:'🤝 Reseller (1)'})).toBeVisible();
    // l'azienda già nell'archivio: il tipo proposto è Azienda (ha la P.IVA), gli altri dati restano
    await v.locator('input[type=search]').fill('pizzeria');
    await v.locator('.ctr:not(.h):not(.add)').click();
    await page.locator('.md').getByRole('button',{name:'Apri'}).click();
    await expect(md.locator('label.f:has-text("Tipo di cliente") select')).toHaveValue('azienda');
    await md.getByRole('button',{name:'Salva'}).click();
    await expect.poll(async()=>(await archivio(page)).find(c=>c.nome==='Pizzeria Mare')?.tipo).toBe('azienda');
    expect((await archivio(page)).find(c=>c.nome==='Pizzeria Mare')).toMatchObject({piva:'01234567890',legale:'Via Roma 1, Pavia'});
    // nuovo cliente privato: niente partita IVA
    await v.getByRole('button',{name:'+ Nuovo cliente'}).click();
    await md.locator('label.f:has-text("Tipo di cliente") select').selectOption('privato');
    await expect(md.locator('label.f:has-text("Partita IVA")')).toBeHidden();
    await md.locator('label.f:has-text("Nome e cognome") input').fill('Anna Verdi');
    await md.getByRole('button',{name:'Salva'}).click();
    await expect.poll(async()=>(await archivio(page)).length).toBe(4);
    expect(page.errors).toEqual([]);
  });

  test('si può eliminare un cliente con storico: i ticket restano, ricompare solo con un ticket nuovo',async({page})=>{
    await page.goto('/');
    await page.locator('nav').getByRole('button',{name:'Ticket'}).click();
    await page.locator('main').getByRole('button',{name:'👥 Clienti'}).click();
    const v=page.locator('#v'),md=page.locator('.md');
    await expect(v.getByRole('button',{name:'Tutti (3)'})).toBeVisible();
    await v.locator('.ctr',{hasText:'Bar Sport'}).click();
    await page.locator('.md').getByRole('button',{name:'Apri'}).click();
    await md.getByRole('button',{name:'Elimina'}).click();
    await expect(md).toContainText('1 ticket resta');
    await md.getByRole('button',{name:'Elimina'}).click();
    await expect(v.getByRole('button',{name:'Tutti (2)'})).toBeVisible();
    await expect(v.locator('.ctr',{hasText:'Bar Sport'})).toHaveCount(0);
    expect((await tix(page))[0].data.cliente.nome).toBe('Bar Sport');
    // ricaricando resta nascosto
    await page.reload();
    await page.locator('nav').getByRole('button',{name:'Ticket'}).click();
    await page.locator('main').getByRole('button',{name:'👥 Clienti'}).click();
    await expect(v.getByRole('button',{name:'Tutti (2)'})).toBeVisible();
    // ticket nuovo per Bar Sport: il cliente torna nell'elenco
    await v.getByRole('button',{name:'← Ticket'}).click();
    await page.getByRole('button',{name:'+ Nuovo',exact:true}).click();
    await md.locator('label.f:has-text("Titolo") input').fill('Stampante');
    await scegli(page,'Bar Sport');
    await md.getByRole('button',{name:'Salva'}).click();
    await expect.poll(async()=>(await archivio(page)).some(c=>c.nome==='Bar Sport')).toBe(true);
    await page.locator('main').getByRole('button',{name:'👥 Clienti'}).click();
    await expect(v.locator('.ctr',{hasText:'Bar Sport'})).toContainText('2');
    // cliente dell'archivio con ticket: tolto davvero, non ricompare «da completare»
    await v.locator('.ctr',{hasText:'Bar Sport'}).click();
    await page.locator('.md').getByRole('button',{name:'Apri'}).click();
    await md.getByRole('button',{name:'Elimina'}).click();
    await md.getByRole('button',{name:'Elimina'}).click();
    await expect.poll(async()=>(await archivio(page)).some(c=>c.nome==='Bar Sport')).toBe(false);
    await expect(v.locator('.ctr',{hasText:'Bar Sport'})).toHaveCount(0);
    expect((await tix(page)).length).toBe(2);
    expect(page.errors).toEqual([]);
  });

  test('un cliente nuovo scritto nel ticket entra da solo nell\'elenco',async({page})=>{
    await page.goto('/');
    await page.locator('nav').getByRole('button',{name:'Ticket'}).click();
    await page.getByRole('button',{name:'+ Nuovo',exact:true}).click();
    const md=page.locator('.md');
    await md.locator('label.f:has-text("Titolo") input').fill('Centralino');
    await scegli(page,'Hotel Lago');
    await md.locator('label.f:has-text("Indirizzo") input').fill('Via Lago 2, Como');
    await md.getByRole('button',{name:'Salva'}).click();
    await expect.poll(async()=>(await archivio(page)).find(c=>c.nome==='Hotel Lago')).toMatchObject({tipo:'',esecutiva:'Via Lago 2, Como'});
    expect(page.errors).toEqual([]);
  });
});

test.describe('lavoro interno',()=>{
  const db=()=>{const s=seed({docs:[company]});s.fn={'capisci-ticket':{titolo:'Sistemare magazzino',descrizione:'Riordinare il magazzino.',cliente:'Lumianetwork',indirizzo:'',data:'2026-11-18',ora:'09:00',durata:0,urgenza:'',tecnici:['Mario Dipendente']}};return s};
  test.use({db:db()});

  test('ticket dettato per Lumianetwork: è interno, non chiede il cliente e non lo mette tra i clienti',async({page})=>{
    await page.clock.setFixedTime(new Date('2026-11-17T09:00:00+01:00'));
    await page.goto('/');
    await page.locator('nav').getByRole('button',{name:'Ticket'}).click();
    await page.getByRole('button',{name:'🎤 Detta'}).click();
    const md=page.locator('.md');
    await md.locator('textarea').fill('Domani alle 9 in Lumianetwork Mario sistema il magazzino');
    await md.getByRole('button',{name:'Avanti'}).click();
    await expect(md).toContainText('🏠 Lavoro interno (Lumia Network srl)');
    await expect(md).toContainText('Mancano: luogo');
    await expect(md).not.toContainText('cliente');
    await md.getByRole('button',{name:'⏭ Salta tutte e salva'}).click();
    await expect.poll(async()=>(await tix(page)).length).toBe(1);
    const d=(await tix(page))[0].data;
    expect(d.interno).toBe(true);
    expect(d.cliente).toBeUndefined();
    expect(d.desc).toContain('Lavoro interno');
    expect(await archivio(page)).toEqual([]);
    await page.getByRole('button',{name:'📋 Elenco'}).click();
    await expect(page.locator('main')).toContainText('🏠 Lavoro interno');
    // nel modulo la spunta è già messa
    await page.locator('main').getByText('Sistemare magazzino').click();
    await page.locator('.md').getByRole('button',{name:'Apri'}).click();
    await expect(md).toContainText('🏠 Lavoro interno (Lumia Network srl)');
    expect(page.errors).toEqual([]);
  });

  test('nel modulo: scrivere il nome della ditta come cliente mette la spunta «Lavoro interno»',async({page})=>{
    await page.goto('/');
    await page.locator('nav').getByRole('button',{name:'Ticket'}).click();
    await page.getByRole('button',{name:'+ Nuovo',exact:true}).click();
    const md=page.locator('.md');
    await md.locator('label.f:has-text("Titolo") input').fill('Backup server');
    await scegli(page,'lumia network');
    await expect(md.locator('label.tgl:has-text("Lavoro interno") input')).toBeChecked();
    await md.getByRole('button',{name:'Salva'}).click();
    await expect.poll(async()=>(await tix(page)).length).toBe(1);
    expect((await tix(page))[0].data).toMatchObject({interno:true});
    expect((await tix(page))[0].data.cliente).toBeUndefined();
    expect(page.errors).toEqual([]);
  });
});
