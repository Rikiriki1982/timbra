// Pagina Clienti: «Cerca dati» compila ragione sociale, P.IVA, indirizzo, CAP e provincia (funzione cerca-azienda dei preventivi)
const {test,expect,seed}=require('./fixture');
const company={coll:'settings',id:'company',data:{name:'Lumia Network srl',in:'09:00',out:'18:00',pause:60}};
const db=()=>{const s=seed({docs:[company]});s.fn={'cerca-azienda':{risultati:[{nome:'Rossi Impianti Srl',piva:'01234567890',indirizzo:'Via Emilia 12 \n27058 Voghera Pv',pec:'rossi@pec.it',sdi:'',fonte:'VIES (registro europeo)',punteggio:1}],nota:''}};return s};
const archivio=page=>page.fakeDb().then(s=>(s.tables.docs.find(d=>d.coll==='prev'&&d.id==='clienti')||{data:{v:[]}}).data.v);

test.describe('cerca dati cliente',()=>{
  test.use({db:db()});
  test('dal nome si compilano i campi e si salva',async({page})=>{
    await page.goto('/');
    await page.locator('nav').getByRole('button',{name:'Ticket'}).click();
    await page.locator('main').getByRole('button',{name:'👥 Clienti'}).click();
    await page.locator('#v').getByRole('button',{name:'+ Nuovo cliente'}).click();
    const md=page.locator('.md');
    await md.getByRole('button',{name:'🔎 Cerca dati'}).click();
    await expect(md).toContainText('almeno 3 lettere');
    await md.locator('label.f:has-text("Ragione sociale") input').fill('rossi impianti');
    await md.getByRole('button',{name:'🔎 Cerca dati'}).click();
    await expect(md).toContainText('Dati trovati');
    await expect(md.locator('label.f:has-text("Ragione sociale") input')).toHaveValue('Rossi Impianti Srl');
    await expect(md.locator('label.f:has-text("Partita IVA") input')).toHaveValue('01234567890');
    await expect(md.locator('label.f:has-text("Indirizzo (via") input')).toHaveValue('Via Emilia 12, 27058 Voghera');
    await expect(md.locator('label.f:has-text("CAP") input')).toHaveValue('27058');
    await expect(md.locator('label.f:has-text("Provincia") input')).toHaveValue('PV');
    await expect(md.locator('label.f:has-text("Email") input')).toHaveValue('rossi@pec.it');
    await expect(md.locator('label.f:has-text("Tipo di cliente") select')).toHaveValue('azienda');
    const call=(await page.fakeDb()).calls.find(c=>c.fn==='cerca-azienda');
    expect(call.body).toEqual({q:'rossi impianti'});
    await md.getByRole('button',{name:'Salva'}).click();
    await expect.poll(async()=>(await archivio(page)).length).toBe(1);
    expect((await archivio(page))[0]).toMatchObject({nome:'Rossi Impianti Srl',tipo:'azienda',piva:'01234567890',cap:'27058',prov:'PV'});
    expect(page.errors).toEqual([]);
  });
  test('con la partita IVA scritta cerca per partita IVA; più risultati da scegliere',async({page})=>{
    await page.goto('/');
    await page.evaluate(()=>{const s=JSON.parse(localStorage.getItem('__fake_db'));s.fn['cerca-azienda']={risultati:[{nome:'Comune di Pavia',piva:'00296180185',indirizzo:'Piazza Municipio 2, 27100 Pavia',sdi:'UFABCD',pec:'',fonte:'IPA',punteggio:0.6},{nome:'Altro',piva:'',indirizzo:'',fonte:'IPA',punteggio:0.5}],nota:''};localStorage.setItem('__fake_db',JSON.stringify(s))});
    await page.locator('nav').getByRole('button',{name:'Ticket'}).click();
    await page.locator('main').getByRole('button',{name:'👥 Clienti'}).click();
    await page.locator('#v').getByRole('button',{name:'+ Nuovo cliente'}).click();
    const md=page.locator('.md');
    await md.locator('label.f:has-text("Partita IVA") input').fill('00296 180185');
    await md.getByRole('button',{name:'🔎 Cerca dati'}).click();
    await expect(md).toContainText(/tocca quello giusto/i);
    await md.getByRole('button',{name:/Comune di Pavia/}).click();
    await expect(md.locator('label.f:has-text("Codice SDI") input')).toHaveValue('UFABCD');
    await expect(md.locator('label.f:has-text("CAP") input')).toHaveValue('27100');
    await expect(md.locator('label.f:has-text("Provincia") input')).toHaveValue('');
    expect((await page.fakeDb()).calls.find(c=>c.fn==='cerca-azienda').body).toEqual({q:'00296180185'});
    expect(page.errors).toEqual([]);
  });
  test('Home: «Crea» apre la scheda, cerca subito i dati e sceglie il cliente col nome giusto',async({page})=>{
    await page.goto('/');
    const v=page.locator('#v'),md=page.locator('#ov');
    await v.locator('#hq').fill('rossi impianti');
    await v.locator('button.hit.new').first().click();
    await expect(md).toContainText('Dati trovati');
    await expect(md.locator('label.f:has-text("CAP") input')).toHaveValue('27058');
    await md.getByRole('button',{name:'Salva'}).click();
    await expect(v.locator('.hchip').first()).toContainText('Rossi Impianti Srl');
    await expect.poll(async()=>(await archivio(page)).find(c=>c.nome==='Rossi Impianti Srl')).toMatchObject({piva:'01234567890',prov:'PV',tipo:'azienda'});
    expect(page.errors).toEqual([]);
  });
  test('Preventivi: «Cerca dati» usa il server con la P.IVA, e col solo nome cerca per nome',async({page})=>{
    await page.goto('/preventivi/');
    await expect(page.locator('#syncSt')).toContainText('Salvato');
    await page.locator('#c_piva').fill('01234567890');
    await page.locator('#bVies').click();
    await expect(page.locator('#viesMsg')).toContainText('Dati trovati');
    await expect(page.locator('#c_nome')).toHaveValue('Rossi Impianti Srl');
    expect((await page.fakeDb()).calls.filter(c=>c.fn==='cerca-azienda').map(c=>c.body)).toEqual([{q:'01234567890'}]);
    await page.locator('#c_piva').fill('');
    await page.locator('#c_nome').fill('rossi');
    await page.locator('#bVies').click();
    await expect.poll(async()=>(await page.fakeDb()).calls.filter(c=>c.fn==='cerca-azienda').map(c=>c.body)).toEqual([{q:'01234567890'},{q:'rossi'}]);
    expect(page.errors).toEqual([]);
  });
});
