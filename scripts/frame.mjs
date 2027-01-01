import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
for (const vp of [{width:420,height:880,name:'movil'},{width:1280,height:800,name:'escritorio'}]) {
  const p = await b.newPage({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 2 });
  await p.goto('http://127.0.0.1:8097/', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(2200);
  await p.evaluate(() => window.__risky.startSolo(2,'normal'));
  await p.waitForTimeout(2400);
  await p.evaluate(() => window.__risky.autoReinforce());
  await p.waitForTimeout(600);
  const info = await p.evaluate(() => {
    const bd = window.__risky.board;
    const b = bd.landBounds();
    const z = bd.cam.zoom;
    return { zoom: +z.toFixed(3), landPx: { w: Math.round(b.w*z), h: Math.round(b.h*z) }, screen: [bd.host.clientWidth, bd.host.clientHeight], fill: +( (b.w*z*b.h*z) / (bd.host.clientWidth*bd.host.clientHeight)).toFixed(2) };
  });
  console.log(vp.name, JSON.stringify(info));
  await p.screenshot({ path: `/tmp/frame-${vp.name}.png` });
  await p.close();
}
await b.close();
