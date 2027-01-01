import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 900, height: 800 } });
p.on('pageerror', e => console.log('ERR', e.message));
await p.goto('http://127.0.0.1:8097/', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2000);
const r = await p.evaluate(() => {
  const a = window.__risky;
  a.startSolo(1, 'normal');
  let g = 0;
  while (a.state.pending > 0 && g++ < 40) {
    const own = Object.keys(a.state.territories).find(k => a.state.territories[k].owner === a.myId);
    a.act({ type: 'reinforce', territories: [own], armies: 1 });
  }
  const id = Object.keys(a.state.territories).find(k => a.state.territories[k].owner === a.myId && a.state.territories[k].troops > 1);
  a.tapTerritory(id);
  return {
    id,
    selected: a.selected,
    boardSelector: a.board.selector,
    hasCursorObj: !!a.board.cursor,
    geom: a.board.cursor?.geometry?.graphicsData?.length ?? -1,
    findIdx: a.board.territories.findIndex(t => t.id === id),
    marksChildren: a.board.marks.children.length,
  };
});
console.log(JSON.stringify(r, null, 1));
await b.close();
