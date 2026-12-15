// Ticket scaduti: all'apertura l'app chiede cosa fare (continua il giorno lavorativo successivo, un giorno in più, altra data, fatto, modifica, cancella)
const {test,expect,seed,ADMIN,EMP}=require('./fixture');

// senza timbrature: qui non interessano le giornate mancanti
const noPunch=d=>{d.tables.profiles.forEach(p=>p.can_punch=false);return d};
const tx=(id,title,due,o)=>({coll:'tix',id,data:{uid:ADMIN.id,title,status:'Fare',prio:'normale',due,assignees:[EMP.id],created:Date.parse('2026-11-20T08:00:00Z'),...o}});

test.describe('dipendente assegnato',()=>{
  test.use({db:noPunch(seed({as:EMP,docs:[
    {coll:'settings',id:'company',data:{name:'Prova',in:'09:00',out:'18:00',pause:60,hol:[]}},
    {coll:'staff',id:EMP.id,data:{email:EMP.email,name:EMP.name,calSync:false}},
    tx('t1','Caldaia in blocco','2026-12-04'),                // venerdì: il giorno lavorativo dopo è lunedì 7
    tx('t2','Cancello automatico','2026-12-03'),
    tx('t3','Già fatto','2026-12-01',{status:'Fatto'}),
    tx('t4','Più avanti','2026-12-20')]}))});

  test('ripianifica al giorno lavorativo successivo o a un altro giorno',async({page})=>{
    await page.clock.install({time:new Date('2026-12-05T10:00:00+01:00')});       // sabato
    await page.goto('/');
    const md=page.locator('.md'),tix=id=>page.fakeDb().then(s=>s.tables.docs.find(d=>d.id===id).data);
    await expect(md.locator('h3')).toHaveText('⏰ 2 ticket scaduti');
    await expect(md).toContainText('Caldaia in blocco');
    await expect(md).not.toContainText('Già fatto');
    await expect(md).not.toContainText('Più avanti');
    // l'assegnato non può modificare né cancellare un ticket di altri, ma può ripianificarlo
    await expect(md.getByRole('button',{name:'🗑 Cancella'})).toHaveCount(0);
    await md.getByRole('button',{name:/Continua il lun 07/}).first().click();
    await expect.poll(async()=>(await tix('t2')).due).toBe('2026-12-07');
    await expect(md.locator('h3')).toHaveText('⏰ Ticket scaduto');
    await md.getByRole('button',{name:'🗓 Scegli la data'}).click();
    // si apre il calendario «Posticipa al…»: tocco il giorno 10 e «Sposta»
    await expect(md.locator('h3')).toHaveText('📅 Posticipa al…');
    await md.locator('.pgr .pd',{hasText:/^10$/}).click();
    await md.getByRole('button',{name:/Sposta a gio 10/}).click();
    await expect.poll(async()=>(await tix('t1')).due).toBe('2026-12-10');
    await expect(page.locator('#ov')).toHaveCount(0);
    expect(page.errors).toEqual([]);
  });

  test('«più tardi» non lo richiede di nuovo oggi',async({page})=>{
    await page.clock.install({time:new Date('2026-12-05T10:00:00+01:00')});
    await page.goto('/');
    const md=page.locator('.md');
    await expect(md.locator('h3')).toHaveText('⏰ 2 ticket scaduti');
    await md.getByRole('button',{name:'Più tardi'}).click();
    await page.reload();
    await page.waitForTimeout(2500);
    await expect(page.locator('#ov')).toHaveCount(0);
    expect(page.errors).toEqual([]);
  });
});

test.describe('titolare',()=>{
  test.use({db:noPunch(seed({as:ADMIN,docs:[
    {coll:'settings',id:'company',data:{name:'Prova',in:'09:00',out:'18:00',pause:60,hol:[]}},
    {coll:'staff',id:ADMIN.id,data:{email:ADMIN.email,name:ADMIN.name,calSync:false,role:'super'}},
    tx('t1','Caldaia in blocco','2026-12-07'),
    tx('t2','Intervento serale','2026-12-07',{time:'17:30',dur:120})]}))});

  test('scade a fine giornata, salta il festivo; cancella dal riquadro',async({page})=>{
    await page.clock.install({time:new Date('2026-12-07T18:05:00+01:00')});      // lunedì, dopo le 18
    await page.goto('/');
    const md=page.locator('.md');
    // «Caldaia» scade alle 18; l'altro finisce alle 19:30 e non è ancora scaduto
    await expect(md.locator('h3')).toHaveText('⏰ Ticket scaduto');
    await expect(md).toContainText('Caldaia in blocco');
    // martedì 8 dicembre è festivo (Immacolata): si propone mercoledì 9
    await expect(md.getByRole('button',{name:/Continua il mer 09/})).toBeVisible();
    await md.getByRole('button',{name:'🗑 Cancella'}).click();
    await page.locator('.md').getByRole('button',{name:'Cancella'}).click();
    await expect.poll(async()=>(await page.fakeDb()).tables.docs.some(d=>d.id==='t1')).toBe(false);
    await expect(page.locator('#ov')).toHaveCount(0);
    expect(page.errors).toEqual([]);
  });
});
