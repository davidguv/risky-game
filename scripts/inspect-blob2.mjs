import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport:{width:420,height:880}, deviceScaleFactor:3 });
await p.goto('http://127.0.0.1:8097/?fast=1&test=1',{waitUntil:'domcontentloaded'});
await p.waitForTimeout(2000);
await p.evaluate(()=>window.__risky.startSolo(2,'normal',{mapId:'world'}));
await p.waitForTimeout(3200);
const r = await p.evaluate(()=>{
  const bd = window.__risky.board;
  const target = { x: 163, y: 313 };
  const out = [];
  for (const sp of bd.sprites3d.children) {
    const pos = sp.getGlobalPosition();
    const d = Math.hypot(pos.x - target.x, pos.y - target.y);
    if (d > 60) continue;
    out.push({ d: Math.round(d), escala: +sp.scale.x.toFixed(3), anchoTex: sp.texture.width, altoTex: sp.texture.height, tint: sp.tint });
  }
  out.sort((a,b)=>a.d-b.d);
  return out;
});
console.log(JSON.stringify(r.slice(0,6), null, 1));
await b.close();
