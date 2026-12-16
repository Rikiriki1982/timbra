// Ticket lavorato ma non chiuso: scade solo dopo l'ultimo giorno, resta nel calendario nei giorni in cui ci si è lavorato,
// il riquadro ⏰ propone «Un giorno in più» o «Continua il…»; se si accavalla con altri ticket chiede cosa fare.
const {test,expect,seed,ADMIN,EMP}=require('./fixture');

const noPunch=d=>{d.tables.profiles.forEach(p=>p.can_punch=false);return d};
const tx=(id,title,due,o)=>({coll:'tix',id,data:{uid:ADMIN.id,title,status:'Fare',prio:'normale',due,assignees:[EMP.id],assignUsers:[EMP.id],groups:[],created:Date.parse('2026-12-01T08:00:00Z'),...o}});
const ms=s=>Date.parse(s);
const base=[
  {coll:'settings',id:'company',data:{name:'Prova',in:'09:00',out:'18:00',pause:60,hol:[]}},
  {coll:'staff',id:EMP.id,data:{email:EMP.email,name:EMP.name,calSync:false}},
  tx('t1','Traliccio comune','2026-12-15',{dal:'2026-12-14',time:'10:30',dur:240}),
  // lavoro registrato oggi sul ticket
  {coll:'work',id:'w1',data:{uid:EMP.id,cli:'Comune',date:'2026-12-15',start:ms('2026-12-15T15:25:00+01:00'),t0:ms('2026-12-15T15:25:00+01:00'),end:ms('2026-12-15T17:40:00+01:00'),ms:8100000,tix:'t1'}}];
const tix=(page,id)=>page.fakeDb().then(s=>s.tables.docs.find(d=>d.id===id).data);
const vai=async(page,vista)=>{await page.locator('nav').getByRole('button',{name:'Ticket'}).click();await page.getByRole('button',{name:vista}).click()};

test.describe('senza altri ticket',()=>{
  test.use({db:noPunch(seed({as:EMP,docs:base}))});

  test('«Continua il…»: il ticket resta visibile oggi, dove ci avete lavorato',async({page})=>{
    await page.clock.install({time:new Date('2026-12-15T18:05:00+01:00')});      // martedì, ultimo giorno, dopo le 18
    await page.goto('/');
    const md=page.locator('.md');
    await expect(md.locator('h3')).toHaveText('⏰ Ticket scaduto');
    await expect(md).toContainText('Ci avete già lavorato');
    await md.getByRole('button',{name:/Continua il mer 16/}).click();
    await expect.poll(async()=>(await tix(page,'t1')).due).toBe('2026-12-16');
    expect((await tix(page,'t1')).dal).toBe('');
    await expect(page.locator('#ov')).toHaveCount(0);
    // oggi resta nel calendario, con la scritta «lavorato questo giorno»
    await vai(page,'☀️ Giornata');
    await expect(page.locator('main')).toContainText('Appuntamenti di oggi (1)');
    await expect(page.locator('main .tr',{hasText:'Traliccio comune'}).first()).toContainText('🛠 lavorato questo giorno');
    await page.getByRole('button',{name:'🗓 Settimana'}).click();
    await expect(page.locator('main .tr',{hasText:'Traliccio comune'})).toHaveCount(2);   // mar 15 (lavorato) e mer 16
    expect(page.errors).toEqual([]);
  });

  test('non scade prima dell\'ultimo giorno',async({page})=>{
    await page.clock.install({time:new Date('2026-12-14T18:30:00+01:00')});      // lunedì, primo dei due giorni
    await page.goto('/');
    await page.waitForTimeout(2000);
    await expect(page.locator('#ov')).toHaveCount(0);
    expect(page.errors).toEqual([]);
  });
});

test.describe('con un altro ticket il giorno dopo',()=>{
  test.use({db:noPunch(seed({as:EMP,docs:[...base,tx('t9','Antenna Garlasco','2026-12-16',{time:'09:00',dur:120})]}))});

  test('«Un giorno in più» si accavalla: si sceglie di spostare gli altri dopo',async({page})=>{
    await page.clock.install({time:new Date('2026-12-15T18:05:00+01:00')});
    await page.goto('/');
    const md=page.locator('.md');
    await expect(md.locator('h3')).toHaveText('⏰ Ticket scaduto');
    await md.getByRole('button',{name:/Un giorno in più · fino a mer 16/}).click();
    await expect(md.locator('h3')).toHaveText('⛔ Si accavalla con altri ticket');
    await expect(md).toContainText('Antenna Garlasco');
    await md.getByRole('button',{name:'➡️ Sposta gli altri dopo'}).click();
    await expect.poll(async()=>(await tix(page,'t1')).due).toBe('2026-12-16');
    expect((await tix(page,'t1')).dal).toBe('2026-12-14');
    await expect.poll(async()=>(await tix(page,'t9')).due).toBe('2026-12-17');
    await expect(page.locator('#ov')).toHaveCount(0);
    expect(page.errors).toEqual([]);
  });
});
