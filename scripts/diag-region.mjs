import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport:{width:390,height:844} });
await p.goto('http://127.0.0.1:8097/?fast=1&test=1',{waitUntil:'domcontentloaded'});
await p.waitForTimeout(2000);
await p.evaluate(()=>window.__risky.startSolo(2,'normal',{mapId:'world'}));
await p.waitForTimeout(3000);
const r = await p.evaluate(()=>{
  const bd = window.__risky.board;
  const out = [];
  for (const id of ['alberta','alaska','ontario']) {
    const idx = bd.territories.findIndex(t=>t.id===id);
    if (idx<0) { out.push({id, nota:'no existe'}); continue; }
    const t = bd.territories[idx];
    const c = bd.centerOf(idx);
    const reg = bd.regionAt(c.x, c.y);
    const tile = bd.screenToTile(c.x, c.y);
    out.push({ id, idx, centro:[Math.round(c.x),Math.round(c.y)], regionAt: reg, tile, celda: t.cells[0] ? [t.cells[0]%64, Math.floor(t.cells[0]/64)] : null });
  }
  return out;
});
console.log(JSON.stringify(r, null, 1));
await b.close();
