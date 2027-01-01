import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 400, height: 820 } });
await p.goto('http://127.0.0.1:8097/?fast=1&test=1', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2200);
const r = await p.evaluate(() => {
  const a = window.__risky;
  a.startSolo(1,'normal');
  const bd = a.board;
  // ¿alaska toca a ucrania en el mapa dibujado?
  const ra = bd.territories.findIndex(t => t.id === 'alaska');
  const ru = bd.territories.findIndex(t => t.id === 'ucrania');
  const visual = (bd.adjacent[ra] ?? []).has?.(ru) ?? [...(bd.adjacent[ra] ?? [])].includes(ru);
  // ¿lo dicen las reglas?
  const reglas = a.legalTargetsFor('alaska').includes('ucrania') || false;
  const nb = a.legalTargetsFor('alaska');
  return { visualAlaskaUcrania: visual, reglasLoPermiten: nb.includes('ucrania'), vecinosReglas: nb.slice(0,8) };
});
console.log(JSON.stringify(r));
await b.close();
