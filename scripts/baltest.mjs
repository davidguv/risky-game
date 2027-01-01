import { generateIsland } from '../src/island.js';
const w = generateIsland(1);
const GRID = 64;
const owner = new Array(GRID*GRID).fill(-1);
w.territories.forEach((t,i)=>t.cells.forEach(c=>owner[c]=i));
const size = new Array(42).fill(0);
owner.forEach(o=>{ if(o>=0) size[o]++; });
const total = size.reduce((a,b)=>a+b,0), avg = total/42;
const lo = Math.max(4, Math.round(avg*0.79)), hi = Math.round(avg*1.42);
console.log('total', total, 'avg', avg.toFixed(1), 'lo', lo, 'hi', hi);
console.log('grandes', size.filter(n=>n>hi).length, 'pequeñas', size.filter(n=>n>0&&n<lo).length);
// ¿hay casillas cedibles? comprobar una grande
const big = size.indexOf(Math.max(...size));
let bordes = 0;
for (let i=0;i<owner.length;i++){ if(owner[i]!==big) continue; const x=i%GRID,y=Math.floor(i/GRID);
  for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,ny=y+dy; if(nx<0||ny<0||nx>=GRID||ny>=GRID)continue; const o=owner[ny*GRID+nx]; if(o>=0&&o!==big&&size[o]<hi) bordes++;}}
console.log('región más grande', big, 'tamaño', size[big], 'bordes cedibles', bordes);
