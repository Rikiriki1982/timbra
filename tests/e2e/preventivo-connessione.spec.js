// Preventivo di connessione: seconda cella accanto al servizio larga 1/3 della descrizione; spunta per mostrare/nascondere il listino VoIP
const {test,expect}=require('./fixture');

test('connessione: colonna dettaglio a 1/3 e listino VoIP attivabile',async({page})=>{
  await page.goto('/preventivi/');
  await expect(page.locator('#syncSt')).toContainText('Salvato');
  await page.locator('#q_tipo').selectOption('conn');
  await page.locator('#connRows [data-k=titolo]').first().fill('LTE - linea bck - In caso di disservizio sulla linea ftth entra in funzione');
  await page.locator('#connRows [data-k=dett]').first().fill('Ip continuity');
  const dt=page.locator('#sheet table.cn td.dt').first();
  await expect(dt).toHaveText('Ip continuity');
  const [ds,d]=await dt.evaluate(e=>[e.previousElementSibling.offsetWidth,e.offsetWidth]);
  expect(Math.abs(d/(ds+d)-1/3)).toBeLessThan(0.03); // un terzo dello spazio di servizio + dettaglio

  // a capo scritti nel modulo si vedono anche nel documento (servizio, dettaglio, oggetto)
  await page.locator('#q_oggetto').fill('Proposta di abbonamento\nservizi di telecomunicazioni');
  await expect(page.locator('#sheet .ogg')).toContainText('Proposta di abbonamento');
  expect(await page.locator('#sheet .ogg').innerHTML()).toContain('Proposta di abbonamento<br>servizi di telecomunicazioni');
  await page.locator('#connRows [data-k=dett]').first().fill('Ip\ncontinuity');
  expect(await dt.innerHTML()).toBe('Ip<br>continuity');

  // listino VoIP: visibile di base, si toglie e si rimette con la spunta
  await expect(page.locator('#q_voipVis')).toBeChecked();
  await expect(page.locator('#sheet')).toContainText('LISTINO VOIP');
  await page.locator('#q_voipVis').uncheck();
  await expect(page.locator('#sheet')).not.toContainText('LISTINO VOIP');
  await expect(page.locator('#voipRows .row-card').first()).toBeVisible(); // le tariffe restano
  await page.locator('#q_voipVis').check();
  await expect(page.locator('#sheet')).toContainText('LISTINO VOIP');
});
