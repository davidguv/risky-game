import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--renderer-process-limit=1'] });
const p = await b.newPage({ viewport:{width:390,height:844}, deviceScaleFactor:2 });
await p.goto('http://127.0.0.1:8097/?test=1',{waitUntil:'domcontentloaded'});
await p.waitForTimeout(2500);
await p.evaluate(()=>{try{localStorage.setItem('risky:tutorial','done')}catch(e){}});
await p.evaluate(()=>window.__risky.startSolo(3,'normal',{mapId:'world'}));
await p.waitForTimeout(4000);
// alejar un poco para ver el conjunto
await p.evaluate(()=>{ const bd=window.__risky.board; bd.cam.zoom=0.42; bd.didFit=true; });
await p.waitForTimeout(600);
await p.screenshot({path:'/tmp/ahora.png'});
const m = await p.evaluate(()=>({zoom:+window.__risky.board.cam.zoom.toFixed(2), sprites:window.__risky.board.sprites3d.children.length}));
console.log(JSON.stringify(m));
await b.close();
