import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport:{width:390,height:844}, deviceScaleFactor:2 });
const errs=[]; p.on('pageerror',e=>errs.push(e.message.slice(0,120)));
await p.goto(process.env.URL || 'http://127.0.0.1:8097/', { waitUntil:'domcontentloaded' });
await p.waitForTimeout(3500);
await p.fill('input[placeholder="Tu general"]', 'David');
await p.click('text=Jugar solo contra la máquina');
await p.waitForTimeout(1200);
await p.click('text=A conquistar el mundo');
await p.waitForTimeout(7000);
await p.screenshot({ path:'/tmp/juez-tablero.png' });
const est = await p.evaluate(()=>({
  fase: window.__risky?.state?.phase,
  zoom: +(window.__risky?.board?.cam?.zoom ?? 0).toFixed(2),
  sprites: window.__risky?.board?.sprites3d?.children?.length ?? 0,
  ejércitos3d: [...(window.__risky?.board?.armyByTerritory?.values()??[])].filter(a=>a.label==='army3d').length
}));
console.log('estado:', JSON.stringify(est), 'errores:', errs.length?errs:'ninguno');
await b.close();
