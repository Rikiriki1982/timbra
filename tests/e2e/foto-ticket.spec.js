// Foto dei ticket su Google Drive (step16): il Proprietario collega lo script di Google, i tecnici aggiungono le foto,
// nel database resta solo l'elenco. Lo script di Google qui è finto: nessuna chiamata a Google.
const {test,expect,seed,ADMIN,EMP}=require('./fixture');
const URL0='https://script.google.com/macros/s/AKfyProva123/exec';
const PNG='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const png=()=>({name:'foto.png',mimeType:'image/png',buffer:Buffer.from(PNG,'base64')});
// script di Google finto: risponde come quello vero e annota le richieste
async function finto(page,o={}){const calls=[];let rete=o.rete!==false,id=0;
  await page.route(/script\.google\.com/,async r=>{if(!rete)return r.abort();const q=JSON.parse(r.request().postData()||'{}');calls.push(q);
    const j=q.k!==o.key?{error:'Chiave non valida'}:q.op==='ping'?{ok:true,cartella:'https://drive.google.com/drive/folders/cartella1'}:q.op==='up'?{ok:true,id:'drv'+(++id)}:q.op==='th'||q.op==='get'?{ok:true,m:'image/png',b:PNG}:{ok:true};
    await r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(j)})});
  return{calls,rete:v=>{rete=v}}}
const KEY='a1b2c3d4e5f60718293a4b5c6d7e8f9012ab';
const conDrive=extra=>seed({as:extra?.as||ADMIN,docs:[{coll:'settings',id:'company',data:{name:'Prova',in:'09:00',out:'18:00',pause:60,fotoUrl:URL0,fotoKey:KEY}},
  {coll:'tix',id:'t1',data:{uid:ADMIN.id,title:'Caldaia in blocco',status:'Fare',prio:'normale',due:'2026-11-17',assignees:[EMP.id],created:Date.parse('2026-11-16T08:00:00Z')}}]});
const apri=async page=>{await page.goto('/');await page.locator('nav').getByRole('button',{name:'Ticket'}).click();await page.getByRole('button',{name:'📋 Elenco'}).click();await page.getByText('Caldaia in blocco').first().click();await page.locator('.md').getByRole('button',{name:'Apri'}).click()};

test.describe('collegamento',()=>{
  test.use({db:seed({docs:[{coll:'settings',id:'company',data:{name:'Prova',in:'09:00',out:'18:00',pause:60}}]})});
  test('il Proprietario copia lo script, incolla il link e la prova salva il collegamento',async({page})=>{
    await page.goto('/');
    await page.locator('nav').getByRole('button',{name:'Impostazioni'}).click();
    await page.getByRole('button',{name:'📷 Foto su Drive'}).click();
    const md=page.locator('.md');
    await md.getByRole('button',{name:'📋 Copia il codice'}).click();
    const code=await md.locator('textarea').inputValue();
    const key=/const CHIAVE = '([0-9a-f]{36})'/.exec(code)[1];
    expect(()=>new Function(code)).not.toThrow();           // lo script da incollare è JavaScript valido
    expect(code).toContain('function doPost(e)');
    await finto(page,{key});
    await md.locator('input[type=url]').fill('https://drive.google.com/drive/folders/x');
    await md.getByRole('button',{name:'Prova e salva'}).click();
    await expect(md).toContainText('/exec');
    await md.locator('input[type=url]').fill(URL0);
    await md.getByRole('button',{name:'Prova e salva'}).click();
    await expect(page.locator('.md')).toContainText('Google Drive collegato');
    await expect(page.getByRole('link',{name:'📁 Apri la cartella «Timbra foto»'})).toHaveAttribute('href','https://drive.google.com/drive/folders/cartella1');
    const c=(await page.fakeDb()).tables.docs.find(d=>d.coll==='settings'&&d.id==='company').data;
    expect(c).toMatchObject({name:'Prova',fotoUrl:URL0,fotoKey:key});
    expect(page.errors).toEqual([]);
  });
});

test.describe('tecnico',()=>{
  test.use({db:conDrive({as:EMP})});
  test('il tecnico assegnato aggiunge due foto: vanno su Drive, nel ticket resta solo l\'elenco; poi ne elimina una',async({page})=>{
    const g=await finto(page,{key:KEY});
    await apri(page);
    const md=page.locator('.md');
    await expect(md).toContainText('Nessuna foto.');
    await expect(md.locator('.fbox')).not.toContainText('null');
    await md.locator('.fbox input[type=file][multiple]').setInputFiles([png(),{...png(),name:'foto2.png'}]);
    const tix=()=>page.fakeDb().then(s=>s.tables.docs.find(d=>d.id==='t1').data);
    await expect.poll(async()=>((await tix()).foto||[]).map(f=>f.id)).toEqual(['drv1','drv2']);
    const up=g.calls.filter(q=>q.op==='up');
    expect(up).toHaveLength(2);
    expect(up[0]).toMatchObject({t:'t1',tt:'Caldaia in blocco',k:KEY});
    expect(up[0].b.length).toBeGreaterThan(50);              // la foto va a Google, ridotta in JPEG
    expect(JSON.stringify(await tix())).not.toContain(up[0].b); // nel database non c'è l'immagine
    expect((await tix()).foto[0].by).toBe(EMP.id);
    await expect(md.locator('.fgrid img')).toHaveCount(2);
    await expect(md.locator('.fgrid img').first()).toHaveAttribute('src',/^data:image\/png;base64,/);
    await md.locator('.fgrid img').first().click();
    await expect(page.locator('.md img[src^="data:image"]')).toHaveCount(1);
    await page.locator('.md').getByRole('button',{name:/Annulla|Chiudi/}).first().click();
    await apri(page);
    await page.locator('.md .fgrid').getByTitle('Elimina foto').first().click();
    await page.locator('.md').getByRole('button',{name:'Elimina'}).click();
    await expect.poll(async()=>((await tix()).foto||[]).map(f=>f.id)).toEqual(['drv2']);
    expect(g.calls.find(q=>q.op==='del')).toMatchObject({id:'drv1'});
    expect(page.errors).toEqual([]);
  });

  test('senza internet la foto resta in attesa sul telefono e parte quando torna la rete',async({page})=>{
    const g=await finto(page,{key:KEY,rete:false});
    await apri(page);
    const md=page.locator('.md');
    await md.locator('.fbox input[type=file][multiple]').setInputFiles(png());
    await expect(md).toContainText('1 foto in attesa');
    const tix=()=>page.fakeDb().then(s=>s.tables.docs.find(d=>d.id==='t1').data);
    expect((await tix()).foto).toBeUndefined();
    g.rete(true);
    await page.evaluate(()=>dispatchEvent(new Event('online')));
    await expect.poll(async()=>((await tix()).foto||[]).length,{timeout:10000}).toBe(1);
    await expect(md).not.toContainText('in attesa');
    await expect(md.locator('.fgrid img')).toHaveCount(1);
    expect(page.errors).toEqual([]);
  });
});

test.describe('nuovo ticket',()=>{
  test.use({db:conDrive()});
  test('le foto scelte nel nuovo ticket finiscono su Drive dopo il salvataggio',async({page})=>{
    const g=await finto(page,{key:KEY});
    await page.goto('/');
    await page.locator('nav').getByRole('button',{name:'Ticket'}).click();
    await page.getByRole('button',{name:/Nuovo/}).first().click();
    const md=page.locator('.md');
    await md.locator('label.f:has-text("Titolo") input').fill('Quadro elettrico');
    await md.locator('label.f:has-text("Foto") input[type=file]').setInputFiles(png());
    await md.getByRole('button',{name:'Salva'}).click();
    await expect.poll(async()=>{const d=(await page.fakeDb()).tables.docs.find(x=>x.data.title==='Quadro elettrico');return d&&(d.data.foto||[]).length}).toBe(1);
    const d=(await page.fakeDb()).tables.docs.find(x=>x.data.title==='Quadro elettrico');
    expect(d.data.photo||'').toBe('');
    expect(g.calls.find(q=>q.op==='up')).toMatchObject({t:d.id,tt:'Quadro elettrico'});
    expect(page.errors).toEqual([]);
  });
});

test.describe('risorse',()=>{
  const d=conDrive();d.rpc.uso_risorse={db:52428800,file:1048576,nfile:1,vocali:1,utenti:2,attivi:2,mese:2,tabelle:[]};
  test.use({db:d});
  test('il riquadro Risorse mostra lo spazio di Google Drive',async({page})=>{
    await page.route(/script\.google\.com/,r=>{const q=JSON.parse(r.request().postData());
      r.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(q.op==='spazio'?{ok:true,usato:2*1024**3,limite:15*1024**3,foto:42,fotoB:12*1024**2}:{error:'?'})})});
    await page.goto('/');
    await page.locator('nav').getByRole('button',{name:'Impostazioni'}).click();
    await page.getByRole('button',{name:'📊 Risorse'}).click();
    const r=page.locator('.md .uso',{hasText:'Google Drive'});
    await expect(r).toContainText('Usato 2,00 GB su 15,00 GB');
    await expect(r).toContainText('42 foto di Timbra (12,0 MB)');
    expect(page.errors).toEqual([]);
  });
  test('con lo script vecchio chiede di aggiornarlo',async({page})=>{
    await page.route(/script\.google\.com/,r=>r.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({error:'Foto non trovata'})}));
    await page.goto('/');
    await page.locator('nav').getByRole('button',{name:'Impostazioni'}).click();
    await page.getByRole('button',{name:'📊 Risorse'}).click();
    await page.locator('.md').getByRole('button',{name:'🔄 Aggiorna lo script'}).click();
    await expect(page.locator('.md')).toContainText('Gestisci deployment');
    expect(page.errors).toEqual([]);
  });
});
