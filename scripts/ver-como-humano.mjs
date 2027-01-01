import { chromium } from 'playwright-core';
// SIN ?test=1, SIN forzar cámara, SIN tocar localStorage. Como un jugador de verdad.
const b = await chromium.launch({ executablePath: process.env.CHROME, args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--renderer-process-limit=1'] });
const ctx = await b.newContext({ viewport:{width:390,height:844}, deviceScaleFactor:2, isMobile:true, hasTouch:true });
const p = await ctx.newPage();
const errs=[]; p.on('pageerror',e=>errs.push(e.message.slice(0,100)));
await p.goto('https://davidguv.github.io/risky-game/', { waitUntil:'domcontentloaded' });
await p.waitForTimeout(3000);
await p.screenshot({ path:'/tmp/humano-1-portada.png' });
// jugar tocando, como cualquiera
await p.fill('input[placeholder="Tu general"]', 'David').catch(()=>{});
await p.click('text=Jugar solo contra la máquina');
await p.waitForTimeout(1200);
await p.click('text=A conquistar el mundo');
await p.waitForTimeout(6000);
await p.screenshot({ path:'/tmp/humano-2-juego.png' });
const est = await p.evaluate(()=>({
  zoom:+(window.__risky?.board?.cam?.zoom ?? 0).toFixed(2),
  fase: window.__risky?.state?.phase,
  tutorial: !!document.querySelector('.tutorial'),
  turno: document.querySelector('.hud-top .stat b')?.textContent,
}));
console.log(JSON.stringify(est));
console.log('errores:', errs.length?errs:'ninguno');
await b.close();
