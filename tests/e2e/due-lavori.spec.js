// Due lavori nello stesso momento: «➕ Inizia un altro lavoro» chiede se mettere in pausa l'altro oppure no;
// toccando il cronometro del lavoro si modifica l'ora di inizio
const {test,expect,seed,ADMIN}=require('./fixture');
const T0=new Date('2026-11-17T09:40:00+01:00').getTime();
const tk=(id,title,nome,x)=>({coll:'tix',id,data:{uid:ADMIN.id,title,status:'Fare',prio:'normale',due:'2026-11-17',assignees:[ADMIN.id],created:1,cliente:{nome,email:''},...x}});
const docs=[{coll:'settings',id:'company',data:{name:'Prova',in:'09:00',out:'18:00',pause:60}},
  {coll:'prev',id:'clienti',data:{v:[{nome:'Pizzeria Mare',tipo:'azienda'},{nome:'Farmacia Centrale',tipo:'azienda'}]}},
  {coll:'days',id:ADMIN.id+'_2026-11-17',data:{uid:ADMIN.id,date:'2026-11-17',in:'08:55',out:'',pause:0,in_src:'server'}},
  tk('t1','Rete ufficio','Pizzeria Mare',{clk:{[ADMIN.id]:{ms:0,on:T0}}}),tk('t2','Cassa bloccata','Farmacia Centrale'),
  {coll:'work',id:'w1',data:{uid:ADMIN.id,date:'2026-11-17',t0:T0,cli:'Pizzeria Mare',tix:'t1',tixT:'Rete ufficio',start:T0,on:T0,ms:0}}];
const doc=(page,f)=>page.fakeDb().then(s=>s.tables.docs.filter(f).map(d=>({...d.data,id:d.id})));
const work=async(page,cli)=>(await doc(page,d=>d.coll==='work'&&d.data.cli===cli))[0];
const tix=async(page,id)=>(await doc(page,d=>d.id===id))[0];
async function apri(page){await page.clock.install({time:new Date('2026-11-17T10:00:00+01:00')});await page.goto('/');
  await page.clock.fastForward(2000);await page.locator('.md').getByRole('button',{name:'Più tardi'}).click()}
async function secondo(page,cerca,nome){const v=page.locator('#v');await v.getByRole('button',{name:'➕ Inizia un altro lavoro'}).click();
  await v.locator('#hq').fill(cerca);await v.locator('button.hit',{hasText:nome}).first().click();
  await page.locator('.md').getByRole('button',{name:'✓ Scegli'}).click()}
test.use({db:seed({docs})});

test('tocco il cronometro e modifico l\'inizio',async({page})=>{
  await apri(page);const c=page.locator('#v button.crono');
  await expect(c).toContainText('0:20:');
  expect((await c.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await c.click();const md=page.locator('.md');await expect(md).toContainText('Modifica inizio');
  await md.locator('input[type=time]').fill('09:00');await md.getByRole('button',{name:'Salva'}).click();
  await expect.poll(async()=>(await page.fakeDb()).calls.filter(x=>x.rpc==='lavoro_inizio').map(x=>x.args)).toEqual([{p_work:'w1',p_ms:new Date('2026-11-17T09:00:00+01:00').getTime()}]);
  expect(page.errors).toEqual([]);
});

test('senza pausa: i due lavori vanno avanti insieme e si fermano uno per volta',async({page})=>{
  await apri(page);const v=page.locator('#v'),md=page.locator('.md');
  await secondo(page,'far','Farmacia Centrale');
  await v.getByRole('button',{name:'▶ Inizia lavoro'}).click();
  await expect(md).toContainText('Metto in pausa l\'altro lavoro?');await expect(md).toContainText('Pizzeria Mare');
  expect(await work(page,'Farmacia Centrale')).toBeUndefined();                  // niente parte prima della risposta
  await md.getByRole('button',{name:'▶ No, vanno avanti insieme'}).click();
  await expect(v.locator('.work')).toHaveCount(2);
  await expect(v.locator('.work.paused')).toHaveCount(0);
  await expect(v).toContainText('vanno avanti insieme');
  await expect.poll(async()=>!!(await tix(page,'t2')).clk?.[ADMIN.id]?.on).toBe(true);
  expect((await work(page,'Pizzeria Mare')).on).toBe(T0);
  expect((await tix(page,'t1')).clk[ADMIN.id].on).toBe(T0);
  await page.clock.fastForward(60000);
  await expect(v.locator('.work',{hasText:'Pizzeria Mare'}).locator('.crono')).toContainText('0:21:');
  await expect(v.locator('.work',{hasText:'Farmacia Centrale'}).locator('.crono')).toContainText('0:01:');
  await v.locator('.work',{hasText:'Farmacia Centrale'}).getByRole('button',{name:'⏹ Ferma'}).click();
  await md.getByRole('button',{name:'⏸ Resta aperto'}).click();await md.getByRole('button',{name:'No',exact:true}).click();
  await md.getByRole('button',{name:'Conferma'}).click();
  await expect(v.locator('.work')).toHaveCount(1);
  expect((await work(page,'Pizzeria Mare')).on).toBe(T0);
  expect(page.errors).toEqual([]);
});

test('con pausa: il primo si ferma, e «Riprendi» fa la stessa domanda',async({page})=>{
  await apri(page);const v=page.locator('#v'),md=page.locator('.md');
  await secondo(page,'far','Farmacia Centrale');
  await v.getByRole('button',{name:'▶ Inizia lavoro'}).click();
  await md.getByRole('button',{name:'⏸ Sì, metti in pausa'}).click();
  await expect(v.locator('.work.paused')).toContainText('Pizzeria Mare');
  await expect(v.locator('.work:not(.paused)')).toContainText('Farmacia Centrale');
  await expect.poll(async()=>(await tix(page,'t1')).clk[ADMIN.id].on||null).toBeNull();
  await v.locator('.work.paused').getByRole('button',{name:'▶ Riprendi'}).click();
  await expect(md).toContainText('Farmacia Centrale');
  await md.getByRole('button',{name:'⏸ Sì, metti in pausa'}).click();
  await expect(v.locator('.work.paused')).toContainText('Farmacia Centrale');
  await expect(v.locator('.work:not(.paused)')).toContainText('Pizzeria Mare');
  await expect.poll(async()=>!!(await tix(page,'t1')).clk[ADMIN.id].on).toBe(true);
  expect(page.errors).toEqual([]);
});

test('Annulla non fa partire niente; il ticket già in lavorazione non si sceglie due volte',async({page})=>{
  await apri(page);const v=page.locator('#v'),md=page.locator('.md');
  await secondo(page,'piz','Pizzeria Mare');
  await expect(v.locator('#hsec2 .htk').first()).not.toContainText('Rete ufficio');
  await v.getByRole('button',{name:'▶ Inizia lavoro'}).click();
  await md.getByRole('button',{name:'Annulla'}).click();
  expect((await doc(page,d=>d.coll==='work')).length).toBe(1);
  await v.getByRole('button',{name:'✕ Non iniziare un altro lavoro'}).click();
  await expect(v.locator('#hsec2')).toHaveCount(0);
  expect(page.errors).toEqual([]);
});
