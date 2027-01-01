import { chromium } from 'playwright-core';
const URL = 'http://127.0.0.1:8097/?fast=1&test=1';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const hc = await b.newContext({ viewport: { width: 330, height: 620 } });
const host = await hc.newPage();
await host.goto(URL, { waitUntil: 'domcontentloaded' }); await host.waitForTimeout(1900);
await host.fill('#scene-root .card input.input','H'); await host.click('#scene-root .card .btn.primary.big');
await host.waitForTimeout(6000);
const code = await host.evaluate(()=>window.__risky.state.room);
console.log('sala', code);

const gc = await b.newContext({ viewport: { width: 330, height: 620 } });
const g = await gc.newPage();
g.on('console', m => { const t=m.text(); if (/RECON|peer|Peer/.test(t)) console.log('G:', t.slice(0,130)); });
await g.goto(`${URL}&s=${code}`, { waitUntil:'domcontentloaded' }); await g.waitForTimeout(6000);

// instrumentar el reintento
await g.evaluate(() => {
  const a = window.__risky;
  const net = a.net;
  const orig = net.reconnectToHost.bind(net);
  net.reconnectToHost = async () => {
    const diag = { peerExists: !!net.peer, destroyed: net.peer?.destroyed, disconnected: net.peer?.disconnected, peerId: net.peer?.id, code: net.code };
    const r = await orig();
    console.log('RECON', JSON.stringify(diag), '→', r);
    return r;
  };
});

await hc.close();  // muere el anfitrión
await g.waitForTimeout(1000);
await g.evaluate(()=>{ try{window.__risky.net?.hostConn?.close();}catch{} });
console.log('anfitrión caído, esperando reintentos…');
await g.waitForTimeout(25000);
console.log('final:', JSON.stringify(await g.evaluate(()=>({ online: window.__risky.hostOnline(), peerDisc: window.__risky.net?.peer?.disconnected, peerDestroyed: window.__risky.net?.peer?.destroyed }))));
await b.close();
