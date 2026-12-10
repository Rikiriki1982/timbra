// Notifiche: si segnano lette da sole (ticket aprendo Ticket, risposte aprendo Richieste, tutte dopo 7 giorni)
const {test,expect,seed,EMP}=require('./fixture');
const n=(id,kind,created)=>({id,kind,ref:'x',from_user:null,to_user:EMP.id,message:'Messaggio '+id,read:false,created_at:created});
const db0=seed({as:EMP,docs:[{coll:'settings',id:'company',data:{name:'Prova',in:'09:00',out:'18:00',pause:60}},
  {coll:'days',id:EMP.id+'_2026-11-17',data:{uid:EMP.id,date:'2026-11-17',in:'09:00',out:'',pause:0}}]});
db0.tables.notifications=[n('a','ticket','2026-11-17T08:00:00Z'),n('b','decision','2026-11-16T08:00:00Z'),n('c','ticket','2026-11-05T08:00:00Z')];
test.use({db:db0});

test('vecchie, ticket e risposte si segnano lette da sole',async({page})=>{
  await page.clock.install({time:new Date('2026-11-17T10:00:00+01:00')});
  await page.goto('/');
  const read=()=>page.fakeDb().then(s=>Object.fromEntries(s.tables.notifications.map(x=>[x.id,x.read])));
  await expect.poll(read).toEqual({a:false,b:false,c:true});                 // più vecchia di 7 giorni
  await expect(page.locator('#bell')).toHaveText('🔔 2');
  await page.locator('nav').getByRole('button',{name:'Ticket'}).click();
  await expect.poll(read).toEqual({a:true,b:false,c:true});
  await page.locator('nav').getByRole('button',{name:/Richieste/}).click();
  await expect.poll(read).toEqual({a:true,b:true,c:true});
  await expect(page.locator('#bell')).toHaveText('🔔');
  expect(page.errors).toEqual([]);
});
