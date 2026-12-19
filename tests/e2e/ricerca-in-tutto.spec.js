// Home: se il nome non si trova, la ricerca cerca in tutto (pezzi di parola, indirizzo, telefono, un errore di battitura)
// e nei ticket aperti, anche quelli senza cliente; scelto il ticket, il lavoro parte con quel ticket
const {test,expect,seed,ADMIN,EMP}=require('./fixture');
const company={coll:'settings',id:'company',data:{name:'Prova',in:'09:00',out:'18:00',pause:60}};
const clienti={coll:'prev',id:'clienti',data:{v:[{nome:'Farmacia Centrale',tipo:'azienda',legale:'Via Emilia 12, Voghera',tel:'0383 41'},{nome:'Rete Nord',tipo:'reseller'},{nome:'Bar Sport',tipo:'azienda',rsl:'Rete Nord'}]}};
const entrato=u=>({coll:'days',id:u.id+'_2026-11-17',data:{uid:u.id,date:'2026-11-17',in:'08:55',out:'',pause:0,in_src:'server'}});
const T=(id,title,extra)=>({coll:'tix',id,data:{uid:ADMIN.id,title,status:'Fare',prio:'normale',due:'2026-11-18',assignees:[ADMIN.id,EMP.id],created:1,...extra}});
const tix=[T('t1','Antenna sul tetto',{desc:'Puntare verso il ripetitore'}),T('t2','Router da cambiare',{rsl:{nome:'Rete Nord'},cliente:{nome:'Bar Sport',email:''}}),T('t3','Chiuso',{status:'Fatto',desc:'antenna vecchia'})];
const works=page=>page.fakeDb().then(s=>s.tables.docs.filter(d=>d.coll==='work').map(d=>d.data));
async function apri(page){await page.clock.install({time:new Date('2026-11-17T09:00:00+01:00')});await page.goto('/');
  await page.clock.fastForward(2000);await page.locator('.md').getByRole('button',{name:'Più tardi'}).click()}

test.describe('Ricerca in tutto (Titolare)',()=>{
  test.use({db:seed({docs:[company,clienti,entrato(ADMIN),...tix]})});
  test('nome non trovato: cerca negli indirizzi, con un errore e nei ticket senza cliente',async({page})=>{
    await apri(page);const v=page.locator('#v'),md=page.locator('.md');
    await v.locator('#hq').fill('voghera');                                              // dall'indirizzo
    await expect(v).toContainText('ho cercato in tutto');
    await expect(v.locator('button.hit:not(.new)')).toHaveCount(1);
    await expect(v.locator('button.hit:not(.new)')).toContainText('Farmacia Centrale');
    await v.locator('#hq').fill('farmacai');                                             // errore di battitura
    await expect(v.locator('button.hit:not(.new)',{hasText:'Farmacia Centrale'})).toHaveCount(1);
    await v.locator('#hq').fill('ripetitore');                                           // dalla descrizione del ticket
    await expect(v.locator('.hgrp',{hasText:'Ticket aperti'})).toContainText('1');
    const it=v.locator('button.hit',{hasText:'Antenna sul tetto'});
    await expect(it).toContainText('Senza cliente');
    await it.click();await md.getByRole('button',{name:'✓ Scegli'}).click();
    await expect(v.locator('.hchip')).toContainText('Senza cliente');
    await expect(v.locator('.htk button.on')).toHaveText('✓ Antenna sul tetto');
    await v.getByRole('button',{name:'▶ Inizia lavoro'}).click();
    await expect(v).toContainText('🟢 Lavoro in corso');
    await expect.poll(async()=>(await works(page)).length).toBe(1);
    expect((await works(page))[0]).toMatchObject({cli:'',tix:'t1'});
    expect(page.errors).toEqual([]);
  });
  test('ticket di un reseller: si sceglie già con reseller e cliente finale; i ticket chiusi no',async({page})=>{
    await apri(page);const v=page.locator('#v'),md=page.locator('.md');
    await v.locator('#hq').fill('router');
    await expect(v.locator('button.hit:not(.new)')).toHaveCount(1);
    await v.locator('button.hit',{hasText:'Router da cambiare'}).click();
    await expect(md).toContainText('Bar Sport · reseller Rete Nord');
    await md.getByRole('button',{name:'✓ Scegli'}).click();
    await expect(v.locator('.hchip').first()).toContainText('Rete Nord');
    await expect(v.locator('.hchip').nth(1)).toContainText('Bar Sport');
    await expect(v.locator('.htk button.on')).toHaveText('✓ Router da cambiare');
    await v.locator('.hchip').first().getByRole('button').click();                       // ricomincia
    await v.locator('#hq').fill('vecchia');                                              // solo nel ticket chiuso
    await expect(v).toContainText('nemmeno cercando in tutto');
    expect(page.errors).toEqual([]);
  });
});
test.describe('Ricerca in tutto (dipendente)',()=>{
  test.use({db:seed({as:EMP,docs:[company,clienti,entrato(EMP),...tix]})});
  test('il dipendente trova il suo ticket senza cliente scrivendo una parola',async({page})=>{
    await apri(page);const v=page.locator('#v');
    await v.locator('#hq').fill('tetto');
    await expect(v.locator('button.hit',{hasText:'Antenna sul tetto'})).toHaveCount(1);
    expect(page.errors).toEqual([]);
  });
});
test.describe('Report aziende con lavori senza cliente',()=>{
  const W=(id,date,extra)=>({coll:'work',id,data:{uid:EMP.id,date,t0:1,start:Date.parse(date+'T09:00:00+01:00'),ms:90*60000,end:Date.parse(date+'T10:30:00+01:00'),...extra}});
  test.use({db:seed({docs:[company,clienti,W('w1','2026-11-17',{cli:'Farmacia Centrale'}),W('w2','2026-11-16',{cli:'',tix:'t1',tixT:'Antenna sul tetto'})]})});
  test('il lavoro senza cliente compare in «Senza cliente» e si può scaricare',async({page})=>{
    await page.clock.setFixedTime(new Date('2026-11-17T12:00:00+01:00'));await page.goto('/');
    await page.locator('nav').getByRole('button',{name:'Report aziende'}).click();
    const v=page.locator('#v'),md=page.locator('.md');
    await expect(v.getByRole('heading',{name:'Farmacia Centrale'})).toBeVisible();
    const c=v.locator('.card',{has:page.getByRole('heading',{name:'Senza cliente'})});
    await expect(c).toContainText('Antenna sul tetto');
    await expect(c).toContainText('1 h 30');
    await c.getByRole('button',{name:'Invia solo questo'}).click();
    await expect(md.locator('textarea')).toHaveValue(/^Buongiorno,/);
    const dl=page.waitForEvent('download');await md.getByRole('button',{name:'⬇️ Scarica PDF'}).click();
    expect((await dl).suggestedFilename()).toBe('Report lavori - Senza cliente.pdf');
    expect(page.errors).toEqual([]);
  });
});
test.describe('Report aziende: lavori dello stesso cliente riuniti per giorno',()=>{
  const W=(id,date,uid,min,extra)=>({coll:'work',id,data:{uid,date,t0:1,start:Date.parse(date+'T09:00:00+01:00'),ms:min*60000,end:Date.parse(date+'T12:00:00+01:00'),cli:'Comune di Prova',...extra}});
  test.use({db:seed({docs:[company,
    W('a1','2026-11-16',ADMIN.id,60,{tixT:'Antenna'}),W('a2','2026-11-16',EMP.id,60,{tixT:'Antenna',by:ADMIN.id}),W('a3','2026-11-16',ADMIN.id,0),W('a4','2026-11-16',ADMIN.id,30,{tixT:'Router'}),
    W('a5','2026-11-17',ADMIN.id,45,{tixT:'Antenna'})]})});
  test('una riga per giorno con ticket, tecnici e ore sommate; anche nel PDF',async({page})=>{
    await page.clock.setFixedTime(new Date('2026-11-17T15:00:00+01:00'));await page.goto('/');
    await page.locator('nav').getByRole('button',{name:'Report aziende'}).click();
    const v=page.locator('#v'),md=page.locator('.md'),c=v.locator('.card',{hasText:'Comune di Prova'});
    await expect(c.locator('.wr')).toHaveCount(2);
    const r16=c.locator('.wr',{hasText:'16/11'});
    await expect(r16).toContainText('🎫 Antenna + Router');
    await expect(r16).toContainText('Titolare Prova, Mario Dipendente');
    await expect(r16).toContainText('2 h 30 min');
    await expect(c.locator('h3 + .mu')).toHaveText('3 h 15 min');
    await v.getByLabel('Seleziona lavoro del 16/11/2026').check();
    await expect(v.locator('.bar')).toContainText('4 selezionati · 2 h 30 min');
    await r16.getByRole('button',{name:'Invia solo questo'}).click();
    await expect(md).toContainText('1 giorno · 2 h 30 min');
    await md.getByRole('button',{name:'Chiudi'}).click();
    await v.getByLabel('Seleziona lavoro del 17/11/2026').check();
    await c.getByRole('button',{name:/✉️ Invia \(/}).click();
    await expect(md).toContainText('2 giorni · 3 h 15 min');
    expect(page.errors).toEqual([]);
  });
});
test.describe('Report aziende: anche i ticket chiusi dalla pagina Ticket',()=>{
  const at=Date.parse('2026-11-16T15:00:00+01:00');
  const W=(id,date,min,extra)=>({coll:'work',id,data:{uid:ADMIN.id,date,t0:1,start:Date.parse(date+'T09:00:00+01:00'),ms:min*60000,end:Date.parse(date+'T12:00:00+01:00'),cli:'Comune di Garlasco',...extra}});
  const TX=(id,title,extra)=>({coll:'tix',id,data:{uid:ADMIN.id,title,status:'Fatto',prio:'normale',due:'2026-11-16',assignees:[EMP.id],created:1,...extra}});
  test.use({db:seed({docs:[company,W('w1','2026-11-16',60,{tix:'x2',tixT:'Antenna'}),
    TX('x1','Router nuovo',{cliente:{nome:'Comune di Garlasco',email:''},rep:{min:45,by:EMP.id,at,mat:[{d:'Router',q:1}]}}),
    TX('x2','Antenna',{cliente:{nome:'Comune di Garlasco',email:''},rep:{min:60,by:ADMIN.id,at}}),
    TX('x3','Wifi bar',{cliente:{nome:'Bar Sport',email:''},rsl:{nome:'Rete Nord'},rep:{min:30,by:EMP.id,at}}),
    TX('x4','Aperto',{status:'Fare',cliente:{nome:'Comune di Garlasco',email:''},rep:{min:99,by:EMP.id,at}})]})});
  test('il ticket chiuso con le ore entra nel giorno del cliente, senza contare due volte',async({page})=>{
    await page.clock.setFixedTime(new Date('2026-11-17T15:00:00+01:00'));await page.goto('/');
    await page.locator('nav').getByRole('button',{name:'Report aziende'}).click();
    const v=page.locator('#v'),md=page.locator('.md'),c=v.locator('.card',{hasText:'Comune di Garlasco'});
    await expect(c.locator('.wr')).toHaveCount(1);
    await expect(c.locator('.wr')).toContainText('Router nuovo + Antenna');
    await expect(c.locator('.wr')).toContainText('1 h 45 min');                          // 60 del lavoro + 45 del ticket; x2 non conta due volte, x4 è aperto
    await expect(v.locator('.card',{hasText:'Rete Nord'})).toContainText('Bar Sport');
    await c.getByRole('button',{name:'Invia solo questo'}).click();
    await md.getByRole('button',{name:'✉️ Email'}).click();
    await expect.poll(async()=>(await page.fakeDb()).tables.docs.find(d=>d.id==='x1')?.data.azInv?.via).toBe('email');
    expect(page.errors).toEqual([]);
  });
});
