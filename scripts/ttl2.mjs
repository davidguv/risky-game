/* ¿Cuánto tarda REALMENTE el broker en liberar el id cuando el navegador cierra la pestaña? */
import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const id = 'risky-ttl2' + Math.random().toString(36).slice(2,6);
// contexto 1: abre el peer y se CIERRA el contexto entero (como cerrar la pestaña)
const c1 = await b.newContext();
const p1 = await c1.newPage();
await p1.goto('http://127.0.0.1:8097/', { waitUntil:'domcontentloaded' });
await p1.waitForTimeout(1800);
await p1.evaluate(async (pid) => {
  await window.PeerJsReady;
  const peer = new window.Peer(pid, { debug: 0 });
  await new Promise((res, rej) => { peer.on('open', res); peer.on('error', rej); });
  window.__keep = peer;
}, id);
console.log('peer abierto en contexto 1');
const t0 = Date.now();
await c1.close();
console.log('contexto cerrado');

// sondear desde otro contexto hasta que el id esté libre
const c2 = await b.newContext();
const p2 = await c2.newPage();
await p2.goto('http://127.0.0.1:8097/', { waitUntil:'domcontentloaded' });
await p2.waitForTimeout(1500);
const r = await p2.evaluate(async (pid) => {
  await window.PeerJsReady;
  const t0 = Date.now();
  for (let i = 0; i < 40; i++) {
    const ok = await new Promise((res) => {
      const p = new window.Peer(pid, { debug: 0 });
      const t = setTimeout(() => { try{p.destroy();}catch{} res(false); }, 5000);
      p.on('open', () => { clearTimeout(t); p.destroy(); res(true); });
      p.on('error', () => { clearTimeout(t); try{p.destroy();}catch{} res(false); });
    });
    if (ok) return { libreTras: Math.round((Date.now() - t0) / 1000) + 's', intentos: i + 1 };
    await new Promise(r => setTimeout(r, 2000));
  }
  return { libreTras: 'nunca (80 s)' };
}, id);

console.log(JSON.stringify(r));
await b.close();
