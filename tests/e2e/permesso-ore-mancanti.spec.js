// Permesso a ore: se si lavora di più, conta solo il permesso che manca per arrivare all'orario previsto (8 h)
const {test,expect,seed,EMP}=require('./fixture');
const doc=(coll,id,data)=>({coll,id,data});
const perm=(id,dt)=>doc('reqs',id,{uid:EMP.id,type:'permesso',kind:'rol',from:dt,to:dt,hin:'14:00',hout:'18:00',hours:4,status:'approved'});
const day=(dt,i,o,p)=>doc('days',EMP.id+'_'+dt,{uid:EMP.id,date:dt,in:i,out:o,pause:p,in_src:'server',out_src:'server'});

test.use({db:seed({as:EMP,docs:[
  perm('a','2026-11-17'),day('2026-11-17','09:00','15:00',60),   // lavorate 5 h → permesso 3 h
  perm('b','2026-11-18'),day('2026-11-18','09:00','13:00',0),    // lavorate 4 h → permesso 4 h
  perm('c','2026-11-19'),day('2026-11-19','08:00','18:00',60),   // lavorate 9 h → permesso 0 h
  perm('d','2026-11-20'),                                         // non ancora timbrato → permesso 4 h
]})});
test('il permesso conta solo le ore che mancano alle 8 ore',async({page})=>{
  await page.clock.setFixedTime(new Date('2026-11-25T12:00:00+01:00'));
  await page.goto('/');
  await expect(page.locator('main')).toBeVisible();
  const r=await page.evaluate(u=>({a:pDay(u,'2026-11-17').h,b:pDay(u,'2026-11-18').h,c:pDay(u,'2026-11-19').h,d:pDay(u,'2026-11-20').h,mese:calc(u,2026,10).p,tot:reqH(S.reqs.a)}),EMP.id);
  expect(r).toEqual({a:3,b:4,c:0,d:4,mese:11,tot:3});
  expect(page.errors).toEqual([]);
});
