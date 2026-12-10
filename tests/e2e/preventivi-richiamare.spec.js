// Preventivi inviati da più di 7 giorni senza risposta: «📞 da richiamare» nell'archivio
const {test,expect,seed}=require('./fixture');
const pq=(id,numero,nome,at,stato='inviato')=>({coll:'prevq',id,data:{id,numero,data:'2026-11-01',validita:'60',tipo:'lavoro',stato,salvato:true,oggetto:'Rete',righe:[],cliente:{nome},statoStoria:[{s:stato,at}]}});
test.use({db:seed({docs:[pq('a','1','Pizzeria Mare','2026-11-05T10:00:00Z'),pq('b','2','Comune Nuovo','2026-11-15T10:00:00Z'),pq('c','3','Bar Sole','2026-11-02T10:00:00Z','accettato')]})});

test('l\'archivio segnala chi richiamare e li filtra',async({page})=>{
  await page.clock.setFixedTime(new Date('2026-11-17T09:00:00+01:00'));
  await page.goto('/preventivi/');
  await expect(page.locator('[data-v="archive"]')).toHaveText('Archivio · 📞 1');
  await page.locator('[data-v="archive"]').click();
  await expect(page.locator('#arcRich')).toContainText('1 preventivo inviato da più di 7 giorni è ancora senza risposta');
  await expect(page.locator('#arcTable tr',{hasText:'Pizzeria Mare'})).toContainText('📞 da richiamare');
  await expect(page.locator('#arcTable tr',{hasText:'Comune Nuovo'})).not.toContainText('da richiamare');
  await page.locator('#arcRichShow').click();
  await expect(page.locator('#arcTable')).toContainText('Pizzeria Mare');
  await expect(page.locator('#arcTable')).not.toContainText('Comune Nuovo');
  expect(page.errors).toEqual([]);
});
