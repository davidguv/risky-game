import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport:{width:390,height:844}, deviceScaleFactor:2 });
const errs=[]; p.on('pageerror',e=>errs.push(e.message.slice(0,120)));
await p.goto('https://davidguv.github.io/risky-game/', { waitUntil:'domcontentloaded' });
await p.waitForTimeout(3500);
// escribir nombre y jugar como un humano
await p.fill('input[placeholder="Tu general"]', 'David');
await p.click('text=Jugar solo contra la máquina');
await p.waitForTimeout(1500);
await p.screenshot({ path:'/tmp/juez-2-setup.png' });
// empezar
const empezar = await p.$('text=Empezar conquista');
if (empezar) await empezar.click(); else await p.click('text=Comenzar conquista').catch(()=>{});
await p.waitForTimeout(6000);
await p.screenshot({ path:'/tmp/juez-3-tablero.png' });
console.log('errores:', errs.length?errs:'ninguno');
const est = await p.evaluate(()=>({ fase: window.__risky?.state?.phase, mapId: window.__risky?.state?.settings?.mapId, zoom: window.__risky?.board?.cam?.zoom?.toFixed?.(2) }));
console.log('estado:', JSON.stringify(est));
await b.close();
