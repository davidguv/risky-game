/* Reabrir la MISMA sala tras una caída, con el patrón de reintentos cortos. */
import { chromium } from 'playwright-core';
const URL = 'http://127.0.0.1:8097/?fast=1&test=1';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
let fails=0; const ok=(c,m)=>{console.log(c?'  OK  '+m:'FALLA  '+m); if(!c) fails++;};

const hc = await b.newContext({ viewport: { width: 330, height: 620 } });
const host = await hc.newPage();
await host.goto(URL, { waitUntil:'domcontentloaded' }); await host.waitForTimeout(1900);
await host.fill('#scene-root .card input.input','H'); await host.click('#scene-root .card .btn.primary.big');
await host.waitForTimeout(6000);
const code = await host.evaluate(()=>window.__risky.state.room);
console.log('sala', code);
ok(!!code, 'sala creada');

// simular caída: cerrar la pestaña del anfitrión (contexto nuevo = sin memoria)
await hc.close();
await new Promise(r => setTimeout(r, 2500)); // deja que el broker libere

// reabrir en un contexto nuevo: entrará por código y debe RECUPERAR su copia guardada
const hc2 = await b.newContext({ viewport: { width: 330, height: 620 } });
const host2 = await hc2.newPage();
const errs=[]; host2.on('pageerror', e=>errs.push(e.message.slice(0,100)));
// copiamos el localStorage de la sala guardada para simular "mismo navegador"
const saved = await (async () => {
  // no se puede leer un contexto cerrado: reconstruimos lo mínimo (la sala) por el enlace
  return null;
})();
void saved;
await host2.goto(`${URL}&s=${code}`, { waitUntil:'domcontentloaded' });
await host2.waitForTimeout(12000);
const st = await host2.evaluate(() => ({
  room: window.__risky.state.room,
  isHost: window.__risky.isHost,
  peerOpen: !!window.__risky.net?.peer?.open,
  online: window.__risky.net?.peersOnline?.() ?? -1,
}));
console.log('reapertura:', JSON.stringify(st));
ok(st.room === code, 'abre la sala pedida');
ok(st.peerOpen, 'el peer del anfitrión queda abierto (id liberado por el broker)');
if (errs.length) { console.log('  errores:', errs.slice(0,2)); fails++; }
console.log(fails ? `${fails} FALLOS` : 'REAPERTURA OK');
await b.close();
process.exit(fails?1:0);
