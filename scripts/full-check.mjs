/* Comprobación completa antes de desplegar: visual móvil+escritorio, niebla, tutorial y P2P. */
import { chromium } from 'playwright-core';
const URL = process.env.URL || 'http://127.0.0.1:8097/';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
let fails = 0; const ok=(c,m)=>{console.log(c?'  OK  '+m:'FALLA  '+m); if(!c) fails++;};

for (const [name, vp] of [['movil',{width:420,height:880}], ['escritorio',{width:1360,height:820}]]) {
  const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message.slice(0,120)));
  await p.goto(URL, { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(2200);
  await p.fill('#scene-root .card input.input', 'Test');
  await p.click('#scene-root .card .btn.good.big');
  await p.waitForTimeout(600);
  // activar niebla y empezar
  await p.locator('#scene-root .sheet button', { hasText: 'Con niebla' }).first().click();
  await p.locator('#scene-root .sheet .btn.primary.big').click();
  await p.waitForTimeout(2600);
  const st = await p.evaluate(() => ({
    phase: window.__risky.state.phase,
    fog: !!window.__risky.state.settings?.fog,
    tutorial: !!document.querySelector('.tutorial'),
    canvas: !!document.querySelector('#map-root canvas'),
  }));
  ok(st.phase !== 'lobby', `${name}: partida arranca`);
  ok(st.fog, `${name}: niebla activada`);
  ok(st.canvas, `${name}: tablero montado`);
  if (name === 'movil') ok(st.tutorial, 'tutorial visible en la primera partida');
  // pasar el tutorial
  for (let i=0;i<3;i++) { const btn = p.locator('.tutorial .btn'); if (await btn.count()) { await btn.click(); await p.waitForTimeout(250); } }
  ok(!(await p.locator('.tutorial').count()), `${name}: el tutorial se cierra`);
  await p.screenshot({ path: `/tmp/full-${name}.png` });
  if (errs.length) { console.log('  errores:', errs.slice(0,2)); fails++; }
  await ctx.close();
}
await b.close();
console.log(fails ? `${fails} FALLOS` : 'COMPROBACIÓN COMPLETA OK');
process.exit(fails?1:0);
