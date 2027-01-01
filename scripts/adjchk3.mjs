import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 400, height: 820 } });
await p.goto('http://127.0.0.1:8097/?fast=1&test=1', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2400);
const r = await p.evaluate(async () => {
  const a = window.__risky;
  const out = {};
  // ¿cuándo se sincronizó? comprobar el estado del grafo ahora mismo
  out.legalAhora = a.legalTargetsFor('alaska').length;
  // forzar una sincronización manual desde el tablero y volver a mirar
  const bd = a.board;
  const pairs = [];
  bd.territories.forEach((t, r) => { for (const n of bd.adjacent[r] ?? []) pairs.push([t.id, bd.territories[n].id]); });
  out.pares = pairs.length;
  return out;
});
console.log(JSON.stringify(r));
// ahora recargar el grafo desde el módulo accesible en el bundle
const r2 = await p.evaluate(async () => {
  const a = window.__risky;
  // llamar al método que usa el tablero al construir
  a.board.buildWorld(12345);
  return { legalTrasRebuild: a.legalTargetsFor('alaska').length };
});
console.log(JSON.stringify(r2));
await b.close();
