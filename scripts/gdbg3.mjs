import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 420, height: 880 } });
await p.goto('http://127.0.0.1:8097/?s=abc12', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(6000);
const r = await p.evaluate(() => {
  const a = window.__risky;
  let err = null;
  try { a.persist(); } catch (e) { err = e.message; }
  return {
    room: a.state.room, solo: !!a.solo, logLen: a.log?.length,
    keys: Object.keys(localStorage).filter(k=>k.startsWith('risky:')),
    err,
    openLobbyExists: typeof a.openLobby,
  };
});
console.log(JSON.stringify(r));
await b.close();
