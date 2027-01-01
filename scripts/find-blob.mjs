import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport:{width:420,height:880}, deviceScaleFactor:3 });
await p.goto('http://127.0.0.1:8097/?fast=1&test=1',{waitUntil:'domcontentloaded'});
await p.waitForTimeout(2000);
await p.evaluate(()=>window.__risky.startSolo(2,'normal',{mapId:'world'}));
await p.waitForTimeout(3200);
await p.evaluate(()=>{
  const bd = window.__risky.board;
  const id = [...bd.armyByTerritory.keys()][0];
  const i = bd.territories.findIndex(t=>t.id===id);
  const c = bd.centerOf(i);
  bd.cam.zoom = 2.6; bd.cam.x = 210 - c.x*bd.cam.zoom; bd.cam.y = 480 - c.y*bd.cam.zoom;
});
await p.waitForTimeout(500);
// listar todos los sprites 3D que no son árboles/pinos en un radio cercano
const info = await p.evaluate(()=>{
  const bd = window.__risky.board;
  const out = [];
  for (const sp of bd.sprites3d.children) {
    const s = bd.worldToScreenPoint(sp.x, sp.y);
    if (s.x < -100 || s.x > 520 || s.y < -100 || s.y > 980) continue;
    out.push({ x: Math.round(s.x), y: Math.round(s.y), tex: sp.texture?.width });
  }
  return out.slice(0, 40);
});
console.log('sprites visibles:', info.length);
// ¿hay Graphics rojos? revisar el contenedor de fx
const fx = await p.evaluate(()=>{
  const bd = window.__risky.board;
  return { fx: bd.fx?.children.length ?? 0, deco: bd.deco?.children.length ?? 0, marks: bd.marks?.children.length ?? 0 };
});
console.log(JSON.stringify(fx));
await b.close();
