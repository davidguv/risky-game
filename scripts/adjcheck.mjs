import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 420, height: 860 } });
p.on('pageerror', e => console.log('ERR', e.message));
await p.goto('http://127.0.0.1:8097/', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2500);
const r = await p.evaluate(async () => {
  const board = await import('./app.js').catch(() => null);
  void board;
  const bd = window.__risky.board;
  const nb = await import('./board.js').catch(() => null);
  void nb;
  // comprobar por la API de la app: legalTargetsFor de cada territorio propio
  const a = window.__risky;
  a.startSolo(2, 'normal');
  const deg = bd.territories.map((t, r) => ({ id: t.id, visual: (bd.adjacent[r] || []).size }));
  const min = Math.min(...deg.map(d => d.visual));
  const max = Math.max(...deg.map(d => d.visual));
  const isolated = deg.filter(d => d.visual === 0).map(d => d.id);
  const avg = (deg.reduce((s, d) => s + d.visual, 0) / deg.length).toFixed(2);
  // ¿coincide con lo que dicen las reglas?
  let mismatch = 0;
  for (const t of bd.territories) {
    const ruleN = a.legalTargetsFor(t.id).length;
    const vis = (bd.adjacent[bd.territories.findIndex(x => x.id === t.id)] || []).size;
    if (ruleN > vis) mismatch += 1;
  }
  return { min, max, avg, isolated, mismatch };
});
console.log(JSON.stringify(r));
await b.close();
