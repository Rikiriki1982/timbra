// Promemoria di timbratura nell'app: entrata 5 minuti prima dell'orario, uscita 5 minuti dopo
const {test,expect,seed,EMP}=require('./fixture');
const doc=(coll,id,data)=>({coll,id,data});

test.describe('entrata',()=>{
  test.use({db:seed({as:EMP})});
  test('il promemoria di entrata arriva 5 minuti prima (8:55 per le 9:00)',async({page})=>{
    await page.clock.install({time:new Date('2026-11-02T08:53:00+01:00')});
    await page.goto('/');
    await expect(page.locator('main')).toBeVisible();
    await page.clock.fastForward(60000);                                  // 8:54: ancora niente
    await expect(page.locator('.md')).toHaveCount(0);
    await page.clock.fastForward(60000);                                  // 8:55
    const md=page.locator('.md');
    await expect(md).toContainText('Alle 09:00 inizia il tuo orario: ricordati di timbrare l\'entrata.');
    await md.getByRole('button',{name:'Timbra entrata'}).click();
    await expect.poll(async()=>(await page.fakeDb()).tables.docs.find(d=>d.coll==='days')?.data).toMatchObject({in:'08:55'});
    expect(page.errors).toEqual([]);
  });
});

test.describe('uscita',()=>{
  test.use({db:seed({as:EMP,docs:[doc('days',EMP.id+'_2026-11-02',{uid:EMP.id,date:'2026-11-02',in:'09:00',out:'',pause:0,in_src:'server'})]})});
  test('il promemoria di uscita arriva 5 minuti dopo (18:05 per le 18:00)',async({page})=>{
    await page.clock.install({time:new Date('2026-11-02T18:03:00+01:00')});
    await page.goto('/');
    await expect(page.locator('main')).toBeVisible();
    await page.clock.fastForward(60000);                                  // 18:04: ancora niente
    await expect(page.locator('.md')).toHaveCount(0);
    await page.clock.fastForward(60000);                                  // 18:05
    await expect(page.locator('.md')).toContainText('Timbra uscita');
    expect(page.errors).toEqual([]);
  });
  test('se l\'uscita manca ancora, secondo avviso 90 minuti dopo (19:30 per le 18:00)',async({page})=>{
    await page.clock.install({time:new Date('2026-11-02T18:04:00+01:00')});
    await page.goto('/');
    await expect(page.locator('main')).toBeVisible();
    await page.clock.fastForward(60000);                                  // 18:05: primo avviso
    const md=page.locator('.md');
    await expect(md).toContainText('Timbra uscita');
    await md.getByRole('button',{name:'Annulla'}).click();
    await expect(md).toHaveCount(0);
    await page.clock.fastForward(84*60000);                               // 19:29: ancora niente
    await expect(md).toHaveCount(0);
    await page.clock.fastForward(60000);                                  // 19:30: secondo avviso
    await expect(md).toContainText('Sei ancora al lavoro? Il tuo orario è finito alle 18:00');
    await expect(md.locator('input[type=time]')).toHaveValue('18:00');
    await md.getByRole('button',{name:'Salva uscita'}).click();
    await expect.poll(async()=>(await page.fakeDb()).tables.docs.find(d=>d.coll==='days')?.data).toMatchObject({out:'18:00'});
    await page.clock.fastForward(60*60000);                               // dopo: nessun altro avviso
    await expect(md).toHaveCount(0);
    expect(page.errors).toEqual([]);
  });
});

// già timbrato: il promemoria sul telefono non si mostra (arriva in ritardo) e quello rimasto si toglie
const oggi=new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Rome'});   // ora di Roma come il browser di prova: il computer dei controlli è in UTC
test.describe('già timbrato',()=>{
  test.use({serviceWorkers:'allow',db:seed({as:EMP,docs:[doc('days',EMP.id+'_'+oggi,{uid:EMP.id,date:oggi,in:'08:58',out:'',pause:0,in_src:'server'})]})});
  test('con l\'entrata già timbrata la notifica «Timbra l\'entrata» non compare',async({page,context})=>{
    const sw=context.serviceWorkers()[0]?Promise.resolve(context.serviceWorkers()[0]):context.waitForEvent('serviceworker');
    await page.goto('/');
    await expect(page.locator('main')).toBeVisible();
    await expect.poll(()=>page.evaluate(async()=>{const r=await (await caches.open('ptp-stato')).match('stato');return r?r.json():null})).toEqual({date:oggi,in:true,out:false});
    const w=await sw;
    expect(await w.evaluate(()=>giaTimbrato('in'))).toBe(true);           // entrata: non si mostra
    expect(await w.evaluate(()=>giaTimbrato('out'))).toBe(false);         // uscita non ancora timbrata: si mostra
    expect(await w.evaluate(()=>giaTimbrato('tix1'))).toBe(false);        // gli altri avvisi non cambiano
    expect(page.errors).toEqual([]);
  });
});

// iPhone: ogni notifica push deve comparire (anche con l'app aperta o già timbrato), altrimenti iOS toglie le notifiche
test.describe('iPhone: notifica sempre mostrata',()=>{
  test.use({serviceWorkers:'allow',db:seed({as:EMP,docs:[doc('days',EMP.id+'_'+oggi,{uid:EMP.id,date:oggi,in:'08:58',out:'',pause:0,in_src:'server'})]})});
  test('con l\'app aperta il promemoria compare anche come notifica',async({page,context})=>{
    const sw=context.serviceWorkers()[0]?Promise.resolve(context.serviceWorkers()[0]):context.waitForEvent('serviceworker');
    await page.goto('/');
    await expect(page.locator('main')).toBeVisible();
    await expect.poll(()=>page.evaluate(async()=>{const r=await (await caches.open('ptp-stato')).match('stato');return r?r.json():null})).toEqual({date:oggi,in:true,out:false});
    const w=await sw;
    expect(await w.evaluate(()=>IOS)).toBe(false);                       // su questo browser di prova (Chrome)…
    await w.evaluate(()=>{IOS=true});                                      // …facciamo finta di essere un iPhone
    const shown=await w.evaluate(async()=>{const t=[];self.registration.showNotification=(a,b)=>{t.push(b.tag);return Promise.resolve()};   // qui le notifiche vere non si possono mostrare: si contano
      await gestisciPush({title:'Timbra l\'uscita',body:'x',tag:'out'});        // app aperta: notifica comunque
      await gestisciPush({title:'Timbra l\'entrata',body:'x',tag:'in'});        // già timbrato: mostrata e tolta subito
      return t});
    expect(shown).toEqual(['out','in']);
    expect(page.errors).toEqual([]);
  });
});
