import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 400, height: 820 } });
await p.goto('http://127.0.0.1:8097/?fast=1&test=1', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2200);
await p.evaluate(() => window.__risky.startSolo(1,'normal'));
await p.waitForTimeout(2400);
const r = await p.evaluate(() => {
  const a = window.__risky;
  const bd = a.board;
  const deg = bd.territories.map((t,r)=>[...(bd.adjacent[r]??[])].length);
  // contar pares del grafo de reglas recorriendo legalTargetsFor de TODOS (incluidos míos y enemigos)
  let rulePairs = 0;
  const ids = Object.keys(a.state.territories);
  for (const id of ids) {
    // neighbors() no está expuesto; usar el tablero como referencia y comparar
  }
  return {
    fases: a.state.phase,
    gradosTablero: { min: Math.min(...deg), max: Math.max(...deg) },
    alaskaVecinosTablero: [...(bd.adjacent[bd.territories.findIndex(t=>t.id==='alaska')]??[])].length,
    legalDesdeAlaska: a.legalTargetsFor('alaska').length,
    duenioAlaska: a.state.territories['alaska'].owner === a.myId ? 'mío' : 'ajeno',
  };
});
console.log(JSON.stringify(r, null, 1));
await b.close();
