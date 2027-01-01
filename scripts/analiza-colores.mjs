import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import { readdirSync } from 'node:fs';
const b = await chromium.launch({ executablePath: process.env.CHROME, args:['--no-sandbox'] });
const p = await b.newPage();
await p.setContent('<html></html>');
const ficheros = readdirSync('assets').filter(f=>f.endsWith('.base.png') || f.includes('.idle.') || f.includes('.attack.'));
const datos = {};
for (const f of ficheros) datos[f] = 'data:image/png;base64,'+readFileSync('assets/'+f).toString('base64');
const res = await p.evaluate(async (datos)=>{
  const out = {};
  for (const [nombre, url] of Object.entries(datos)) {
    const img = new Image(); img.src = url; await img.decode();
    const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
    const ctx = cv.getContext('2d'); ctx.drawImage(img,0,0);
    const d = ctx.getImageData(0,0,img.width,img.height).data;
    let r=0,g=0,bl=0,n=0;
    for (let i=0;i<d.length;i+=4){ if (d[i+3]<40) continue; r+=d[i]; g+=d[i+1]; bl+=d[i+2]; n++; }
    out[nombre] = n ? { r:Math.round(r/n), g:Math.round(g/n), b:Math.round(bl/n), px:n } : {px:0};
  }
  return out;
}, datos);
for (const [f,v] of Object.entries(res)) {
  const dominanteRojo = v.px>0 && v.r > v.g*1.6 && v.r > v.b*1.6;
  console.log((dominanteRojo?'ROJO ':'ok   ') + f.padEnd(24), 'r'+v.r, 'g'+v.g, 'b'+v.b);
}
await b.close();
