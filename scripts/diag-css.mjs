import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport:{width:390,height:844} });
await p.goto('http://127.0.0.1:8097/?fast=1&test=1',{waitUntil:'domcontentloaded'});
await p.waitForTimeout(1500);
await p.evaluate(()=>window.__risky.startSolo(2,'normal',{mapId:'world'}));
await p.waitForTimeout(3000);
const r = await p.evaluate(()=>{
  const stats = document.querySelector('.hud-top .stats');
  const hijos = [...(stats?.children ?? [])];
  return {
    existeStats: !!stats,
    estilo: stats ? { display:getComputedStyle(stats).display, gap:getComputedStyle(stats).gap, justify:getComputedStyle(stats).justifyContent } : null,
    hijos: hijos.map(h=>({ clase:h.className, texto:h.textContent.trim().slice(0,18), ancho:Math.round(h.getBoundingClientRect().width) })),
    htmlStats: stats?.outerHTML?.slice(0,300),
  };
});
console.log(JSON.stringify(r, null, 1));
await b.close();
