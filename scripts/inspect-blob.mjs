import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport:{width:420,height:880}, deviceScaleFactor:3 });
await p.goto('http://127.0.0.1:8097/?fast=1&test=1',{waitUntil:'domcontentloaded'});
await p.waitForTimeout(2000);
await p.evaluate(()=>window.__risky.startSolo(2,'normal',{mapId:'world'}));
await p.waitForTimeout(3200);
// apuntar a la mancha: aprox x=490/3, y=940/3 en pantalla CSS -> (163, 313)
const near = await p.evaluate(()=>{
  const bd = window.__risky.board;
  const target = { x: 163, y: 313 };
  const res = [];
  const scan = (cont, nombre) => {
    for (const ch of cont.children) {
      const pos = ch.toGlobal ? ch.getGlobalPosition?.() : null;
      if (!pos) continue;
      const d = Math.hypot(pos.x - target.x, pos.y - target.y);
      if (d < 60) res.push({ capa: nombre, d: Math.round(d), tipo: ch.constructor.name, label: ch.label ?? '' });
    }
  };
  scan(bd.marks, 'marks'); scan(bd.deco, 'deco'); scan(bd.sprites3d, 'sprites3d'); scan(bd.terrain, 'terrain');
  return res;
});
console.log(JSON.stringify(near.slice(0,10), null, 1));
await b.close();
