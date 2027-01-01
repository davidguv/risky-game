import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: process.env.CHROME, args:['--no-sandbox'] });
const p = await b.newPage();
await p.setContent('<html></html>');
const r = await p.evaluate(() => ({ a: Infinity, b: -Infinity, c: 1 >= -2 && -Infinity <= 424 }));
console.log(JSON.stringify(r));
await b.close();
