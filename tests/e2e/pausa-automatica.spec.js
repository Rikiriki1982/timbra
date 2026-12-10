// Ticket lunghi (tutto il giorno o più giorni): quando il tecnico timbra l'uscita il suo cronometro va in pausa da solo,
// e quando timbra l'entrata il giorno dopo l'app gli chiede se riprendere il lavoro
const {test,expect,seed,ADMIN,EMP}=require('./fixture');
const on=Date.parse('2026-11-17T09:00:00+01:00');

test.describe('uscita',()=>{
  test.use({db:seed({as:EMP,docs:[
    {coll:'settings',id:'company',data:{name:'Prova',in:'09:00',out:'18:00',pause:60}},
    {coll:'days',id:EMP.id+'_2026-11-17',data:{uid:EMP.id,date:'2026-11-17',in:'09:00',out:'',pause:0,in_src:'server'}},
    {coll:'tix',id:'t1',data:{uid:ADMIN.id,title:'Cablaggio capannone',status:'Fare',prio:'normale',due:'2026-11-18',assignees:[EMP.id],created:on,clk:{[EMP.id]:{ms:0,on}}}},
    {coll:'tix',id:'t2',data:{uid:ADMIN.id,title:'Già finito',status:'Fatto',prio:'normale',due:'2026-11-16',assignees:[EMP.id],created:on,clk:{[EMP.id]:{ms:3600000,end:true}}}}]})});
  test('timbrando l\'uscita il lavoro in corso va in pausa',async({page})=>{
    await page.clock.install({time:new Date('2026-11-17T17:50:00+01:00')});
    await page.goto('/');
    await page.getByRole('button',{name:'🔴 Timbra uscita'}).click();
    await page.locator('.md').getByRole('button',{name:'Salva uscita'}).click();
    const tix=id=>page.fakeDb().then(s=>s.tables.docs.find(d=>d.id===id).data);
    await expect.poll(async()=>(await tix('t1')).clk[EMP.id].on||null).toBeNull();
    expect((await tix('t1')).clk[EMP.id].ms).toBeGreaterThan(8*3600000);        // le ore fatte restano
    expect((await tix('t1')).status).toBe('Fare');                               // il ticket resta aperto
    await expect(page.locator('body')).toContainText('Lavoro in pausa fino a domani: Cablaggio capannone');
    expect(page.errors).toEqual([]);
  });
});

test.describe('entrata del giorno dopo',()=>{
  test.use({db:seed({as:EMP,docs:[
    {coll:'settings',id:'company',data:{name:'Prova',in:'09:00',out:'18:00',pause:60}},
    {coll:'tix',id:'t1',data:{uid:ADMIN.id,title:'Cablaggio capannone',status:'Fare',prio:'normale',due:'2026-11-18',assignees:[EMP.id],created:on,clk:{[EMP.id]:{ms:8*3600000}}}}]})});
  test('timbrando l\'entrata l\'app chiede se riprendere il lavoro in pausa',async({page})=>{
    await page.clock.install({time:new Date('2026-11-18T08:58:00+01:00')});
    await page.goto('/');
    const md=page.locator('.md');
    await md.getByRole('button',{name:'Più tardi'}).click();                // giorni passati senza timbratura: non c'entrano
    await page.getByRole('button',{name:'🟢 Timbra entrata'}).click();
    await expect(md).toContainText('⏸ Lavori in pausa');
    await expect(md).toContainText('Cablaggio capannone · fatto finora 8 h');
    await md.getByRole('button',{name:'▶ Riprendi'}).click();
    await expect.poll(async()=>!!(await page.fakeDb()).tables.docs.find(d=>d.id==='t1').data.clk[EMP.id].on).toBe(true);
    expect(page.errors).toEqual([]);
  });
});
