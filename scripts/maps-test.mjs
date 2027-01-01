import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
for (const id of ['world','galaxy','middle','asturias']) {
  const p = await b.newPage({ viewport: { width: 420, height: 880 }, deviceScaleFactor: 2 });
  const errs=[]; p.on('pageerror', e=>errs.push(e.message.slice(0,90)));
  await p.goto('http://127.0.0.1:8097/?fast=1&test=1', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(2000);
  const r = await p.evaluate(async (mapId) => {
    const a = window.__risky;
    a.applyMap(mapId, 4242);
    await new Promise(r=>setTimeout(r,300));
    a.startSolo(2, 'normal', { mapId });
    await new Promise(r=>setTimeout(r,600));
    return { terr: Object.keys(a.state.territories).length, regiones: new Set(Object.values(a.state.territories).map((t,i)=>null)).size, fase: a.state.phase };
  }, id);
  await p.waitForTimeout(1200);
  await p.screenshot({ path: `/tmp/map-${id}.png` });
  console.log(id, JSON.stringify(r), errs.length ? 'ERR '+errs[0] : 'ok');
  await p.close();
}
await b.close();
