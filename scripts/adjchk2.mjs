import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 400, height: 820 } });
await p.goto('http://127.0.0.1:8097/?fast=1&test=1', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2400);
const r = await p.evaluate(() => {
  const bd = window.__risky.board;
  const degs = bd.territories.map((t, r) => [...(bd.adjacent[r] ?? [])].length);
  const alaska = bd.territories.findIndex(t => t.id === 'alaska');
  return {
    territorios: bd.territories.length,
    grados: { min: Math.min(...degs), max: Math.max(...degs), media: (degs.reduce((a,b)=>a+b,0)/degs.length).toFixed(2) },
    alaskaVecinos: [...(bd.adjacent[alaska] ?? [])].length,
    // ¿las reglas ven lo mismo?
    reglasAlaska: window.__risky.legalTargetsFor('alaska').length,
    reglasTotal: bd.territories.reduce((s,t)=>s+window.__risky.legalTargetsFor(t.id).length,0),
  };
});
console.log(JSON.stringify(r, null, 1));
await b.close();
