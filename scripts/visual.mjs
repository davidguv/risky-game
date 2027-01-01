/* Prueba visual: captura estados clave para revisar que se ve bien (móvil y escritorio). */
import { chromium } from 'playwright-core';
const URL = process.env.URL || 'http://127.0.0.1:8097/';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
for (const [name, vp] of [['movil', {width:420,height:880}], ['escritorio', {width:1360,height:820}]]) {
  const p = await b.newPage({ viewport: vp, deviceScaleFactor: 2 });
  const errs = []; p.on('pageerror', e => errs.push(e.message.slice(0,100)));
  await p.goto(URL, { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(2200);
  await p.screenshot({ path: `/tmp/v-${name}-portada.png` });
  await p.evaluate(() => window.__risky.startSolo(2, 'normal'));
  await p.waitForTimeout(2400);
  await p.evaluate(() => window.__risky.autoReinforce());
  await p.waitForTimeout(500);
  await p.screenshot({ path: `/tmp/v-${name}-tablero.png` });
  // menú y lista de jugadores
  await p.evaluate(() => window.__risky.openPlayers());
  await p.waitForTimeout(600);
  await p.screenshot({ path: `/tmp/v-${name}-jugadores.png` });
  await p.evaluate(() => { while (document.querySelector('#scene-root > *')) document.querySelector('#scene-root > *').remove(); });
  console.log(name, errs.length ? 'ERR: '+errs.join(' | ') : 'ok');
  await p.close();
}
await b.close();
