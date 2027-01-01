import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport:{width:390,height:844} });
p.on('console', m => { const t=m.text(); if (t.includes('error')||t.includes('Error')) console.log('CONSOLA:', t.slice(0,150)); });
p.on('pageerror', e => console.log('PAGEERROR:', e.message.slice(0,200)));
await p.goto('http://127.0.0.1:8097/?fast=1&test=1',{waitUntil:'domcontentloaded'});
await p.waitForTimeout(2000);
await p.evaluate(()=>window.__risky.startSolo(2,'normal',{mapId:'world'}));
await p.waitForTimeout(3000);
const antes = await p.evaluate(()=>({
  pending: window.__risky.state.pending,
  fase: window.__risky.state.phase,
  turno: window.__risky.state.players[window.__risky.state.turn]?.name,
  myId: window.__risky.myId,
  mine: Object.values(window.__risky.state.territories).filter(t=>t.owner===window.__risky.myId).length
}));
console.log('ANTES:', JSON.stringify(antes));
await p.click('text=Repartir');
await p.waitForTimeout(1500);
const despues = await p.evaluate(()=>({
  pending: window.__risky.state.pending,
  fase: window.__risky.state.phase,
  mode: window.__risky.mode
}));
console.log('DESPUÉS:', JSON.stringify(despues));
await b.close();
