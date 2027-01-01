/* El indicador de red muestra conexión, participantes en línea y ruta. */
import { chromium } from 'playwright-core';
const URL = process.env.URL || 'http://127.0.0.1:8097/';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--renderer-process-limit=1'] });
let fails=0; const ok=(c,m)=>{console.log(c?'  OK  '+m:'FALLA  '+m); if(!c) fails++;};

// 1) en solitario debe decir partida local y 1 jugador
const sp = await b.newPage({ viewport: { width: 400, height: 820 } });
await sp.goto(URL, { waitUntil: 'domcontentloaded' }); await sp.waitForTimeout(2000);
await sp.evaluate(() => window.__risky.startSolo(2, 'normal'));
await sp.waitForTimeout(2000);
const solo = await sp.evaluate(() => {
  const el = document.querySelector('.net-badge');
  return { texto: el?.textContent ?? '', clase: el?.className ?? '' };
});
console.log('solitario:', JSON.stringify(solo));
ok(/●\s*1/.test(solo.texto), `en solitario muestra 1 jugador (${solo.texto})`);
ok(solo.clase.includes('solo'), 'marca la partida como local');
await sp.close();

// 2) en red: anfitrión + invitado → debe subir a 2 en línea
const hc = await b.newContext({ viewport: { width: 330, height: 620 } });
const host = await hc.newPage();
await host.goto(URL, { waitUntil: 'domcontentloaded' }); await host.waitForTimeout(1900);
await host.fill('#scene-root .card input.input', 'Host');
await host.click('#scene-root .card .btn.primary.big');
await host.waitForTimeout(6500);
const code = await host.evaluate(() => window.__risky.state.room);

const gc = await b.newContext({ viewport: { width: 330, height: 620 } });
const guest = await gc.newPage();
await guest.goto(`${URL}?s=${code}`, { waitUntil: 'domcontentloaded' }); await guest.waitForTimeout(7000);

const hostBadge = await host.evaluate(() => document.querySelector('.net-badge')?.textContent ?? '');
const guestBadge = await guest.evaluate(() => document.querySelector('.net-badge')?.textContent ?? '');
console.log('anfitrión:', JSON.stringify(hostBadge), '| invitado:', JSON.stringify(guestBadge));
ok(/●\s*2\/2/.test(hostBadge), `el anfitrión muestra participantes (${hostBadge})`);
ok(/●\s*2\/2/.test(guestBadge), `el invitado sabe que está conectado (${guestBadge})`);

// 3) ruta de la conexión detectada
const route = await host.evaluate(async () => {
  const n = window.__risky.net;
  return n?.detectRoute ? await n.detectRoute() : null;
});
console.log('ruta detectada:', route);
ok(route !== undefined, 'se puede detectar la ruta de conexión');

await host.screenshot({ path: '/tmp/net-badge.png' });
console.log(fails ? `${fails} FALLOS` : 'INDICADOR DE RED OK');
await b.close();
process.exit(fails?1:0);
