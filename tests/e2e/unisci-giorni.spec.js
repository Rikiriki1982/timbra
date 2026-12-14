// unire ticket in giorni diversi: mantieni tutti i giorni, tutto in un giorno, oppure scegli il giorno di ogni spunta
const {test,expect,seed,ADMIN}=require('./fixture');
const company={coll:'settings',id:'company',data:{name:'Prova',in:'09:00',out:'18:00',pause:60}};
const entrato={coll:'days',id:ADMIN.id+'_2026-11-17',data:{uid:ADMIN.id,date:'2026-11-17',in:'08:55',out:'',pause:0,in_src:'server'}};
const T=(id,title,due,time,c)=>({coll:'tix',id,data:{uid:ADMIN.id,title,status:'Fare',prio:'normale',due,time,assignees:[ADMIN.id],created:c,cliente:{nome:'Farmacia Centrale',email:''}}});
const doc=(page,id)=>page.fakeDb().then(s=>s.tables.docs.find(d=>d.id===id)?.data);
async function unisci(page){await page.setViewportSize({width:390,height:844});
  await page.clock.install({time:new Date('2026-11-17T09:00:00+01:00')});await page.goto('/');
  await page.clock.fastForward(2000);await page.locator('.md').getByRole('button',{name:'Più tardi'}).click();
  await page.locator('nav').getByRole('button',{name:'Ticket'}).click();
  await page.getByRole('button',{name:'📋 Elenco'}).click();
  const v=page.locator('#v');await v.getByRole('button',{name:'☑ Seleziona'}).click();
  for(const n of ['Stampante','Wifi','Centralino'])await v.locator('.tr',{hasText:n}).click();
  await page.locator('.selbar').getByRole('button',{name:'🔗 Unisci'}).click();
  await expect(page.locator('.md')).toContainText('I ticket sono in giorni diversi');}
const tick=[company,entrato,T('t1','Stampante','2026-11-18','09:00',1),T('t2','Wifi','2026-11-20','14:00',2),T('t3','Centralino','2026-11-24','',3)];

test.describe('Unisci ticket in giorni diversi',()=>{
  test.use({db:seed({docs:tick})});

  test('mantieni tutti i giorni: il ticket compare solo nei giorni delle spunte',async({page})=>{
    await unisci(page);const md=page.locator('.md');
    await page.screenshot({path:'test-results/giorni-1-scelta.png'});
    await md.getByRole('button',{name:'🔗 Unisci'}).click();
    await expect.poll(async()=>(await doc(page,'t1')).dal).toBe('2026-11-18');
    const d=await doc(page,'t1');expect(d).toMatchObject({due:'2026-11-24',time:'09:00'});
    expect(d.chk.map(x=>x.due)).toEqual(['2026-11-18','2026-11-20','2026-11-24']);
    const gg=await page.evaluate(()=>['2026-11-18','2026-11-19','2026-11-20','2026-11-23','2026-11-24'].filter(x=>tOn(S.tix.t1,x)));
    expect(gg).toEqual(['2026-11-18','2026-11-20','2026-11-24']);
    await page.locator('#v .tr',{hasText:'Centralino'}).locator('.todo').click();
    await md.getByRole('button',{name:'Apri'}).click();
    await expect(md.locator('.chkb')).toContainText('📅 ven 20/11 14:00');
    await page.screenshot({path:'test-results/giorni-2-ticket.png'});
    expect(page.errors).toEqual([]);
  });

  test('tutto in un giorno',async({page})=>{
    await unisci(page);const md=page.locator('.md');
    await md.getByRole('button',{name:'📅 Tutto in un giorno'}).click();
    await md.locator('input[type=date]').fill('2026-11-20');
    await md.getByRole('button',{name:'🔗 Unisci'}).click();
    await expect.poll(async()=>(await doc(page,'t1')).due).toBe('2026-11-20');
    const d=await doc(page,'t1');expect(d).toMatchObject({dal:'',time:'14:00'});expect(d.chk.every(x=>!x.due)).toBe(true);
    expect(page.errors).toEqual([]);
  });

  test('scegli i giorni di ogni spunta',async({page})=>{
    await unisci(page);const md=page.locator('.md');
    await md.getByRole('button',{name:'✏️ Scegli i giorni'}).click();
    const di=md.locator('input[type=date]');await expect(di).toHaveCount(3);
    await di.nth(1).fill('2026-11-18');await di.nth(2).fill('2026-11-19');
    await page.screenshot({path:'test-results/giorni-3-scegli.png'});
    await md.getByRole('button',{name:'🔗 Unisci'}).click();
    await expect.poll(async()=>(await doc(page,'t1')).due).toBe('2026-11-19');
    const d=await doc(page,'t1');expect(d.dal).toBe('2026-11-18');
    expect(d.chk.map(x=>x.due+' '+(x.time||''))).toEqual(['2026-11-18 09:00','2026-11-18 ','2026-11-19 ']);
    expect(page.errors).toEqual([]);
  });
});

// ticket già unito prima (spunte senza giorno) + ticket di un altro giorno: la domanda deve comparire lo stesso
test.describe('Unisci un ticket già unito',()=>{
  const U={coll:'tix',id:'u1',data:{uid:ADMIN.id,title:'A + B',desc:'',status:'Fare',prio:'normale',due:'2026-11-18',time:'10:00',assignees:[ADMIN.id],created:1,cliente:{nome:'Farmacia Centrale',email:''},
    chk:[{id:'c1',t:'A',d:''},{id:'c2',t:'B',d:''}],merged:['x']}};
  test.use({db:seed({docs:[company,entrato,U,T('t2','Wifi','2026-11-20','14:00',2)]})});
  test('le spunte senza giorno prendono quello del ticket',async({page})=>{
    await page.setViewportSize({width:390,height:844});
    await page.clock.install({time:new Date('2026-11-17T09:00:00+01:00')});await page.goto('/');
    await page.clock.fastForward(2000);await page.locator('.md').getByRole('button',{name:'Più tardi'}).click();
    await page.locator('nav').getByRole('button',{name:'Ticket'}).click();
    await page.getByRole('button',{name:'📋 Elenco'}).click();
    const v=page.locator('#v'),md=page.locator('.md');await v.getByRole('button',{name:'☑ Seleziona'}).click();
    for(const n of ['A + B','Wifi'])await v.locator('.tr',{hasText:n}).click();
    await page.locator('.selbar').getByRole('button',{name:'🔗 Unisci'}).click();
    await expect(md).toContainText('I ticket sono in giorni diversi');
    await expect(md).toContainText('📅 mer 18/11 10:00 · A');
    await md.getByRole('button',{name:'🔗 Unisci'}).click();
    await expect.poll(async()=>(await doc(page,'u1')).dal).toBe('2026-11-18');
    expect((await doc(page,'u1')).chk.map(x=>x.due)).toEqual(['2026-11-18','2026-11-18','2026-11-20']);
    expect(page.errors).toEqual([]);
  });
});
