import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: 400, height: 820 } });
const errs=[]; p.on('pageerror', e=>errs.push(e.message.slice(0,120)));
p.on('console', m=>m.type()==='error' && errs.push(m.text().slice(0,120)));
await p.goto('http://127.0.0.1:8097/', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2000);
// jugar con clics: portada → solo → empezar (esto dispara sonidos reales)
await p.fill('#scene-root .card input.input','Snd');
await p.click('#scene-root .card .btn.good.big');
await p.waitForTimeout(600);
await p.locator('#scene-root .sheet button', { hasText: /^1$/ }).first().click();
await p.locator('#scene-root .sheet .btn.primary.big').click();
await p.waitForTimeout(2500);
await p.evaluate(()=>window.__risky.autoReinforce());
await p.waitForTimeout(800);
// atacar (sonidos de choque/conquista)
await p.evaluate(() => {
  const a = window.__risky;
  const f = Object.keys(a.state.territories).find(k=>a.state.territories[k].owner===a.myId && a.state.territories[k].troops>1 && a.legalTargetsFor(k).length);
  if (f) { a.tapTerritory(f); a.tapTerritory(a.legalTargetsFor(f)[0]); }
});
await p.waitForTimeout(4000);
console.log('errores de audio/JS:', errs.length ? errs.slice(0,3) : 'ninguno');
await b.close();
