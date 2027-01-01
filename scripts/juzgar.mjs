import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
// MÓVIL real, la web de producción, como un jugador
const p = await b.newPage({ viewport:{width:390,height:844}, deviceScaleFactor:2 });
await p.goto('https://davidguv.github.io/risky-game/', { waitUntil:'domcontentloaded' });
await p.waitForTimeout(4000);
await p.screenshot({ path:'/tmp/juez-1-portada.png' });
console.log('portada ok');
// jugar en solitario como haría cualquiera: tocar el botón
const btns = await p.$$('button, .btn, .card');
console.log('botones:', btns.length);
await b.close();
