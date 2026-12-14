// Home nuova (grafica scura): ricerca per iniziali, crea solo clienti, più ticket nello stesso lavoro, diario GPS,
// unisci ticket, scheda al tocco, coordinate nel report
const {test,expect,seed,ADMIN,scegli}=require('./fixture');
const company={coll:'settings',id:'company',data:{name:'Prova',in:'09:00',out:'18:00',pause:60}};
const clienti={coll:'prev',id:'clienti',data:{v:[{nome:'Farmacia Centrale',tipo:'azienda',legale:'Via Emilia 12, Voghera',tel:'0383 41'},{nome:'Rete Nord',tipo:'reseller'},{nome:'Bar Centrale',tipo:'azienda',rsl:'Rete Nord'},{nome:'Hotel Lago',tipo:'azienda'}]}};
const entrato={coll:'days',id:ADMIN.id+'_2026-11-17',data:{uid:ADMIN.id,date:'2026-11-17',in:'08:55',out:'',pause:0,in_src:'server'}};
const T=(id,title,cli,extra)=>({coll:'tix',id,data:{uid:ADMIN.id,title,status:'Fare',prio:'normale',due:'2026-11-18',assignees:[ADMIN.id],created:id==='t1'?1:2,cliente:{nome:cli,email:''},...extra}});
const works=page=>page.fakeDb().then(s=>s.tables.docs.filter(d=>d.coll==='work').map(d=>({...d.data,id:d.id})));
const doc=(page,id)=>page.fakeDb().then(s=>s.tables.docs.find(d=>d.id===id)?.data);
async function apri(page){await page.clock.install({time:new Date('2026-11-17T09:00:00+01:00')});await page.goto('/');
  await page.clock.fastForward(2000);await page.locator('.md').getByRole('button',{name:'Più tardi'}).click()}

test.describe('Home',()=>{
  test.use({db:seed({docs:[company,clienti,entrato,T('t1','Stampante etichette','Farmacia Centrale',{desc:'Non stampa'}),T('t2','Wifi magazzino','Farmacia Centrale',{desc:'Cade spesso'}),T('t3','Centralino','Hotel Lago')]})});

  test('iniziali, scheda con «Scegli», due ticket nello stesso lavoro, punti GPS, Ferma per ogni ticket',async({page})=>{
    await page.context().grantPermissions(['geolocation']);await page.context().setGeolocation({latitude:45.123456,longitude:9.654321,accuracy:8});
    await apri(page);
    const v=page.locator('#v'),md=page.locator('.md');
    await expect(v.locator('.hclk')).toHaveText(/^\d\d:\d\d:\d\d$/);                     // orologio con i secondi
    await expect(v.locator('.hpill')).toContainText('In servizio');
    await v.locator('#hq').fill('fc');                                                   // Farmacia Centrale per iniziali
    await expect(v.locator('button.hit:not(.new)')).toHaveCount(1);
    await expect(v.locator('button.hit:not(.new)')).toContainText('2 ticket aperti');
    await v.locator('button.hit:not(.new)').click();
    await expect(md).toContainText('Via Emilia 12, Voghera');                            // la scheda mostra i dati
    await expect(md).toContainText('Stampante etichette · Wifi magazzino');
    await md.getByRole('button',{name:'✓ Scegli'}).click();
    await expect(v.locator('.hchip')).toContainText('Farmacia Centrale');
    await v.locator('.htk').getByRole('button',{name:'Stampante etichette'}).click();
    await v.locator('.htk').getByRole('button',{name:'Wifi magazzino'}).click();
    await expect(v.locator('.htk button.on')).toHaveCount(2);
    await v.getByRole('button',{name:'📍 Segna coordinate'}).click();                   // GPS spento: il pulsante c'è lo stesso
    await expect(v.locator('.pt')).toHaveCount(1);
    await v.locator('.pt input').fill('Sede 2');await v.locator('.pt input').blur();
    await expect(v.locator('.pt a')).toHaveAttribute('href',/maps.*45\.123456,9\.654321/);
    await v.getByRole('button',{name:'▶ Inizia lavoro'}).click();
    await expect(v).toContainText('🟢 Lavoro in corso');
    await expect.poll(async()=>(await works(page)).length).toBe(1);
    expect((await works(page))[0]).toMatchObject({cli:'Farmacia Centrale',tix:'t1',tixs:['t1','t2'],tixT:'Stampante etichette + Wifi magazzino',cos:[{lat:45.123456,lng:9.654321,nt:'Sede 2'}]});
    await expect.poll(async()=>(await doc(page,'t2')).clk?.[ADMIN.id]?.on).toBeTruthy();  // partono i cronometri di tutti e due
    await v.getByRole('button',{name:/Segna coordinate/}).click();                       // secondo punto durante il lavoro
    await expect.poll(async()=>(await works(page))[0].cos?.length).toBe(2);
    await page.clock.fastForward(30*60000);
    await v.getByRole('button',{name:'⏹ Ferma'}).click();
    await expect(md.locator('.q')).toHaveCount(3);                                       // 2 ticket + materiale
    await md.locator('.q',{hasText:'Stampante etichette'}).getByRole('button',{name:'✅ Chiudi ticket'}).click();
    await expect(md.getByRole('button',{name:'Conferma'})).toBeDisabled();
    await md.locator('.q',{hasText:'Wifi magazzino'}).getByRole('button',{name:'⏸ Resta aperto'}).click();
    await md.getByRole('button',{name:'No',exact:true}).click();
    await md.getByRole('button',{name:'Conferma'}).click();
    await expect.poll(async()=>(await doc(page,'t1')).status).toBe('Fatto');
    expect((await doc(page,'t2')).status).toBe('Fare');
    expect((await works(page))[0]).toMatchObject({tixDone:true,tixDn:{t1:true,t2:false},mat:{used:false}});
    expect(page.errors).toEqual([]);
  });

  test('dalla ricerca si crea solo un cliente: senza reseller o con un reseller che c\'è',async({page})=>{
    await apri(page);
    const v=page.locator('#v');
    await v.locator('#hq').fill('Zeta Impianti');
    await expect(v.locator('button.hit.new')).toHaveCount(2);
    await expect(v.locator('button.hit.new').nth(1)).toContainText('con un reseller');
    await v.locator('button.hit.new').nth(1).click();
    const ov=page.locator('#ovp');
    await expect(ov.locator('button.opt.new')).toHaveCount(0);                            // il reseller non si crea da qui
    await ov.locator('button.opt',{hasText:'Rete Nord'}).click();
    await page.locator('#ov').getByRole('button',{name:'Salva'}).click();                // Admin: scheda del cliente (con «Cerca dati»), poi Salva
    await expect(v.locator('.hchip').first()).toContainText('Rete Nord');
    await expect(v.locator('.hchip').nth(1)).toContainText('Zeta Impianti');
    const arc=await doc(page,'clienti');expect(arc.v.find(c=>c.nome==='Zeta Impianti')).toMatchObject({rsl:'Rete Nord'});
    // nel modulo del ticket la tendina Reseller non crea reseller nuovi
    await page.locator('nav').getByRole('button',{name:'Ticket'}).click();
    await page.getByRole('button',{name:'+ Nuovo',exact:true}).click();
    await page.locator('.md').getByRole('button',{name:'Tramite reseller'}).click();
    await page.locator('.md label.f',{hasText:'Reseller'}).locator('button.dd').click();
    await ov.locator('input[type=search]').fill('Nuovo Reseller');
    await expect(ov).toContainText('I reseller nuovi si aggiungono dalla pagina Clienti');
    await expect(ov.locator('button.opt.new')).toHaveCount(0);
    expect(page.errors).toEqual([]);
  });

  test('ticket: ditta in grande, scheda al tocco con «Apri», unisci ticket dello stesso cliente',async({page})=>{
    await apri(page);
    await page.locator('nav').getByRole('button',{name:'Ticket'}).click();
    await expect(page.locator('nav').getByRole('button',{name:'Ticket'})).toContainText('3');   // ticket aperti miei
    await page.getByRole('button',{name:'📋 Elenco'}).click();
    const v=page.locator('#v'),md=page.locator('.md');
    const r=v.locator('.tr',{hasText:'Wifi magazzino'});
    await expect(r.locator('.big1')).toHaveText('Farmacia Centrale');
    await expect(r.locator('.todo')).toHaveText('Wifi magazzino');
    await r.locator('.todo').click();
    await expect(md).toContainText('Cade spesso');
    await md.getByRole('button',{name:'Apri'}).click();
    await expect(md.locator('h3')).toHaveText('Wifi magazzino');
    await md.getByRole('button',{name:'Chiudi'}).last().click();
    // stesso cliente con 2 aperti: proposta di unirli
    const sug=v.locator('.sug');
    await expect(sug).toContainText('Farmacia Centrale ha 2 ticket aperti');
    // cliente diverso: non si uniscono
    await v.getByRole('button',{name:'☑ Seleziona'}).click();
    await v.locator('.tr',{hasText:'Centralino'}).click();await v.locator('.tr',{hasText:'Wifi magazzino'}).click();
    await page.locator('.selbar').getByRole('button',{name:'🔗 Unisci'}).click();
    await expect(page.locator('#toast')).toContainText('stesso cliente');
    await v.getByRole('button',{name:'✕ Fine selezione'}).click();
    await sug.getByRole('button',{name:'🔗 Unisci'}).click();
    await expect(md).toContainText('Stampante etichette + Wifi magazzino');
    await md.getByRole('button',{name:'🔗 Unisci'}).click();
    await expect.poll(async()=>(await doc(page,'t2')).status).toBe('Fatto');
    expect(await doc(page,'t1')).toMatchObject({title:'Stampante etichette + Wifi magazzino',desc:'',status:'Fare',merged:['t2'],chk:[{t:'Stampante etichette',d:'Non stampa'},{t:'Wifi magazzino',d:'Cade spesso'}]});
    expect((await doc(page,'t2')).mergedInto).toBe('t1');
    await expect(sug).toHaveCount(0);
    expect(page.errors).toEqual([]);
  });

  test('clienti in tabella compatta, scheda al tocco; testo più grande con A+',async({page})=>{
    await apri(page);
    await page.locator('nav').getByRole('button',{name:'Clienti'}).click();
    const v=page.locator('#v'),md=page.locator('.md');
    await expect(v.locator('.ctr.h')).toContainText('Ticket');
    await expect(v.locator('.ctr.sub')).toHaveText(/Bar Centrale/);
    await v.locator('.ctr',{hasText:'Farmacia Centrale'}).click();
    await expect(md).toContainText('0383 41');
    await md.getByRole('button',{name:'Apri'}).click();
    await expect(md.locator('h3')).toContainText('Farmacia Centrale');
    await md.getByRole('button',{name:'Annulla'}).click();
    await page.locator('#aa').click();
    await expect.poll(()=>page.evaluate(()=>getComputedStyle(document.getElementById('v')).getPropertyValue('--zm').trim())).toBe('1.12');
    expect(page.errors).toEqual([]);
  });
});

test.describe('Report aziende con GPS',()=>{
  const W={coll:'work',id:'w1',data:{uid:ADMIN.id,date:'2026-11-17',t0:1,start:Date.parse('2026-11-17T09:00:00+01:00'),ms:3600000,end:Date.parse('2026-11-17T10:00:00+01:00'),cli:'Hotel Lago',cos:[{lat:45.8,lng:9.08,at:Date.parse('2026-11-17T09:05:00+01:00'),nt:'Antenna'}]}};
  test.use({db:seed({docs:[company,clienti,W]})});
  test('coordinate nel PDF solo se scelte per questo invio, come link a Maps',async({page})=>{
    await page.clock.setFixedTime(new Date('2026-11-17T12:00:00+01:00'));
    await page.goto('/');
    await page.locator('nav').getByRole('button',{name:'Report aziende'}).click();
    const v=page.locator('#v'),md=page.locator('.md');
    await expect(v).toContainText('📍 1 punto');
    await v.getByRole('button',{name:'Invia solo questo'}).click();
    const cb=md.getByLabel(/Includi coordinate GPS/);
    await expect(cb).not.toBeChecked();                                                  // di partenza spento (Impostazioni)
    const pdf=async()=>{const dl=page.waitForEvent('download');await md.getByRole('button',{name:'⬇️ Scarica PDF'}).click();return require('fs').readFileSync(await (await dl).path(),'latin1')};
    expect(await pdf()).not.toContain('/URI');
    await cb.check();
    const p=await pdf();
    expect(p).toContain('/URI (https://www.google.com/maps/search/?api=1&query=45.8,9.08)');
    expect(p).toContain(Buffer.from('Antenna','latin1').toString('hex'));
    expect(page.errors).toEqual([]);
  });
});
