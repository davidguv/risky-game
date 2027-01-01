import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 420, height: 880 } });
const errs=[]; p.on('pageerror', e=>errs.push(e.message));
await p.goto('http://127.0.0.1:8097/?fast=1', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2000);
const r = await p.evaluate(async () => {
  const a = window.__risky;
  a.startSolo(2,'normal',{fog:true});
  await new Promise(r=>setTimeout(r,600));
  const bd = a.board;
  // llamar directamente y capturar el resultado
  let err = null;
  try { bd.paintFog(); } catch(e) { err = e.message + ' | ' + e.stack?.slice(0,200); }
  return { children: bd.fogLayer?.children?.length, memory: bd.fogMemory?.size ?? -1, err, fog: !!a.state.settings?.fog, me: bd.me };
});
console.log(JSON.stringify(r), errs.slice(0,2));
await b.close();
