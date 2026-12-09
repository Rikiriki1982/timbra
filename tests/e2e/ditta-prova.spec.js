// Ditta in prova: si può spegnere (spenta:true) o far scadere (scade:"AAAA-MM-GG") da config.js
const {test,expect}=require('./fixture');
const fs=require('fs'),path=require('path');
const CONF=fs.readFileSync(path.join(__dirname,'..','..','config.js'),'utf8');
const URL0='url:"https://abcdefghijkl.supabase.co",key:"eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoiYW5vbiJ9.firma-di-prova-lunga"';
const conProve=CONF.replace(/\n};/,`\n  spenta:{${URL0},spenta:true},\n  scaduta:{${URL0},scade:"2020-01-31"},\n  attiva:{${URL0},scade:"2099-12-31"},\n};`);
test.beforeEach(async({page})=>{await page.route(/\/config\.js/,r=>r.fulfill({body:conProve,contentType:'text/javascript'}))});

for(const d of['spenta','scaduta'])test(`ditta ${d}: mostra solo «Periodo di prova terminato»`,async({page})=>{
  await page.goto('/?ditta='+d);
  await expect(page.locator('#ptp-spenta')).toContainText('Periodo di prova terminato');
  await expect(page.locator('#ptp-spenta')).toBeVisible();
  await expect(page.locator('nav')).toBeHidden();
  await page.goto('/preventivi/?ditta='+d);
  await expect(page.locator('#ptp-spenta')).toBeVisible();
});

test('ditta con scadenza futura: funziona normalmente',async({page})=>{
  await page.goto('/?ditta=attiva');
  expect(await page.evaluate(()=>!!window.PTP_SPENTA)).toBe(false);
  await expect(page.locator('#ptp-spenta')).toHaveCount(0);
});

test('Lumia non è toccata dalle ditte in prova',async({page})=>{
  await page.goto('/');
  await expect(page.locator('nav')).toContainText('Oggi');
  await expect(page.locator('#ptp-spenta')).toHaveCount(0);
});
