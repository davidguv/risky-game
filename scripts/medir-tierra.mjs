import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--renderer-process-limit=1'] });
const p = await b.newPage({ viewport:{width:390,height:844} });
await p.goto('http://127.0.0.1:8097/?test=1',{waitUntil:'domcontentloaded'});
await p.waitForTimeout(2200);
// medir en varias semillas/partidas
const res = [];
for (let intento=0; intento<4; intento++) {
  await p.evaluate(()=>window.__risky.startSolo(2,'normal',{mapId:'world'}));
  await p.waitForTimeout(2600);
  const m = await p.evaluate(()=>{
    const bd=window.__risky.board, W=window.innerWidth, H=window.innerHeight;
    // muestrear una rejilla de puntos de la zona visible y ver si caen en tierra
    let tierra=0, agua=0, fuera=0;
    const arriba=96, abajo=210;
    for (let px=10; px<W; px+=20) {
      for (let py=arriba+10; py<H-abajo; py+=20) {
        // pantalla -> casilla
        const t = bd.screenToTile(px, py);
        if (!t || t.x<0||t.y<0||t.x>=64||t.y>=64) { fuera++; continue; }
        const tile = bd.worldData.tiles[t.y*64+t.x];
        if (!tile) { fuera++; continue; }
        if (tile.type==='water') agua++; else tierra++;
      }
    }
    const total = tierra+agua;
    return { zoom:+bd.cam.zoom.toFixed(2), pctTierra: total? +(tierra/total*100).toFixed(1):0, muestras: total, fuera };
  });
  res.push(m);
}
console.log(JSON.stringify(res,null,1));
await b.close();
