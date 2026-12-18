// Durante il lavoro in corso (Home) e nel ticket aperto: lavorazioni eseguite, foto dalla fotocamera e materiale con seriali.
// Tutto va nel campo rep del ticket: al completamento è già scritto e finisce nel rapporto PDF.
const {test,expect,seed,ADMIN}=require('./fixture');
const URL0='https://script.google.com/macros/s/AKfyProva123/exec',KEY='a1b2c3d4e5f60718293a4b5c6d7e8f9012ab';
const PNG='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const company={coll:'settings',id:'company',data:{name:'Prova',in:'09:00',out:'18:00',pause:60,fotoUrl:URL0,fotoKey:KEY}};
const clienti={coll:'prev',id:'clienti',data:{v:[{nome:'Pizzeria Mare',tipo:'azienda',email:'info@mare.it'}]}};
const entrato={coll:'days',id:ADMIN.id+'_2026-11-17',data:{uid:ADMIN.id,date:'2026-11-17',in:'08:55',out:'',pause:0,in_src:'server'}};
const ticket={coll:'tix',id:'t1',data:{uid:ADMIN.id,title:'Forno non scalda',status:'Fare',prio:'normale',due:'2026-11-17',assignees:[ADMIN.id],created:1,cliente:{nome:'Pizzeria Mare',email:''}}};
const tix=page=>page.fakeDb().then(s=>s.tables.docs.find(d=>d.id==='t1').data);
const works=page=>page.fakeDb().then(s=>s.tables.docs.filter(d=>d.coll==='work').map(d=>d.data));
async function drive(page){let id=0;await page.route(/script\.google\.com/,async r=>{const q=JSON.parse(r.request().postData()||'{}');
  const j=q.op==='up'?{ok:true,id:'drv'+(++id)}:q.op==='th'||q.op==='get'?{ok:true,m:'image/png',b:PNG}:{ok:true};
  await r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(j)})})}

test.use({db:seed({docs:[company,clienti,entrato,ticket]})});

test('lavoro in corso: scrivo le lavorazioni, faccio una foto, segno il materiale con i seriali, poi fermo e chiudo',async({page})=>{
  await drive(page);
  await page.clock.install({time:new Date('2026-11-17T09:00:00+01:00')});
  await page.goto('/');
  await page.clock.fastForward(2000);await page.locator('.md').getByRole('button',{name:'Più tardi'}).click();
  const v=page.locator('#v'),md=page.locator('.md');
  await v.locator('#hq').fill('piz');await v.locator('button.hit',{hasText:'Pizzeria Mare'}).first().click();
  await md.getByRole('button',{name:'✓ Scegli'}).click();
  await v.getByRole('button',{name:'▶ Inizia lavoro'}).click();
  await expect(v).toContainText('🟢 Lavoro in corso');
  const act=v.locator('.wact');
  // lavorazioni
  await act.getByRole('button',{name:/✍️ Lavorazioni/}).click();
  await md.locator('textarea').fill('Sostituita la resistenza del forno');
  await md.getByRole('button',{name:'💾 Salva'}).click();
  await expect.poll(async()=>(await tix(page)).rep?.lav).toBe('Sostituita la resistenza del forno');
  await expect(act.getByRole('button',{name:'✍️ Lavorazioni ✓'})).toBeVisible();
  // foto: il tasto apre direttamente la fotocamera
  await expect(act.locator('input[type=file]')).toHaveAttribute('capture','environment');
  await act.locator('input[type=file]').setInputFiles({name:'foto.png',mimeType:'image/png',buffer:Buffer.from(PNG,'base64')});
  await expect.poll(async()=>((await tix(page)).foto||[]).map(f=>f.id)).toEqual(['drv1']);
  await expect(act.getByRole('button',{name:'📸 Foto · 1'})).toBeVisible();
  // materiale con seriali
  await act.getByRole('button',{name:/📦 Materiale/}).click();
  await md.getByPlaceholder('Materiale (es. cavo di rete)').fill('Resistenza forno 2000W');
  await md.getByPlaceholder('Q.tà').fill('1');
  await md.getByPlaceholder('Seriali (facoltativi, separati da virgola)').fill('SN123');
  await md.getByRole('button',{name:'💾 Salva'}).click();
  await expect.poll(async()=>(await tix(page)).rep?.mat).toEqual([{d:'Resistenza forno 2000W',q:'1',sn:'SN123'}]);
  await expect(act.getByRole('button',{name:'📦 Materiale · 1'})).toBeVisible();
  expect((await tix(page)).rep.lav).toBe('Sostituita la resistenza del forno');   // il materiale non cancella le lavorazioni
  // fermo: la domanda sul materiale è già «Sì» e non serve riscriverlo
  await page.clock.fastForward(30*60000);
  await v.getByRole('button',{name:'⏹ Ferma'}).click();
  await expect(md).toContainText('Già segnato durante il lavoro: 1 riga');
  await md.getByRole('button',{name:'✅ Chiudi ticket'}).click();
  await md.getByRole('button',{name:'Conferma'}).click();
  await expect.poll(async()=>(await tix(page)).status).toBe('Fatto');
  const r=(await tix(page)).rep;
  expect(r).toMatchObject({lav:'Sostituita la resistenza del forno',mat:[{d:'Resistenza forno 2000W',q:'1',sn:'SN123'}]});
  expect(r.noMat).toBeUndefined();
  await expect.poll(async()=>(await works(page))[0].mat).toEqual({used:true,txt:'Resistenza forno 2000W · 1 (S/N SN123)'});
  expect(page.errors).toEqual([]);
});

test('nel ticket aperto ci sono «✍️ Lavorazioni», «📦 Materiale e seriali» e «📸 Scatta foto»',async({page})=>{
  await drive(page);
  await page.goto('/');
  await page.locator('nav').getByRole('button',{name:'Ticket'}).click();await page.getByRole('button',{name:'📋 Elenco'}).click();
  await page.getByText('Forno non scalda').first().click();
  const md=page.locator('.md');await md.getByRole('button',{name:'Apri'}).click();
  await expect(md.getByRole('button',{name:'📸 Scatta foto'})).toBeVisible();
  await expect(md.locator('.fbox input[capture=environment]')).toHaveCount(1);
  await md.getByRole('button',{name:'✍️ Lavorazioni'}).click();
  await md.locator('textarea').fill('Controllato il termostato');
  await md.getByRole('button',{name:'💾 Salva'}).click();
  await expect.poll(async()=>(await tix(page)).rep?.lav).toBe('Controllato il termostato');
  await expect(page.locator('.md')).toContainText('Lavorazioni eseguite:');            // si torna al ticket, che lo mostra
  await expect(page.locator('.md')).toContainText('Controllato il termostato');
  expect((await tix(page)).status).toBe('Fare');
  expect(page.errors).toEqual([]);
});
