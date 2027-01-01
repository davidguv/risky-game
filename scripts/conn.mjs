import { generateIsland } from '../src/island.js';
const w = generateIsland(1);
const GRID = 64;
const owner = new Array(GRID*GRID).fill(-1);
w.territories.forEach((t,i)=>t.cells.forEach(c=>owner[c]=i));
const nb = (i) => { const x=i%GRID, y=Math.floor(i/GRID), o=[]; for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,ny=y+dy; if(nx<0||ny<0||nx>=GRID||ny>=GRID)continue; o.push(ny*GRID+nx);} return o; };
const stays = (r, cell) => {
  const cells=[]; for(let i=0;i<owner.length;i++) if(owner[i]===r && i!==cell) cells.push(i);
  if (cells.length<=1) return true;
  const set=new Set(cells), start=cells[0], seen=new Set([start]), q=[start];
  while(q.length){const c=q.pop(); for(const n of nb(c)) if(set.has(n)&&!seen.has(n)){seen.add(n);q.push(n);}}
  return seen.size===set.size;
};
const big = owner.reduce((best,v,i)=>{ if(v<0) return best; const s=owner.filter(x=>x===v).length; return s>(best.s||0)?{v,s,i}:best; },{});
console.log('región grande', big.v, 'tamaño', big.s);
let ok=0, bad=0;
for (let i=0;i<owner.length;i++) if(owner[i]===big.v) { if (stays(big.v,i)) ok++; else bad++; }
console.log('casillas que pueden cederse:', ok, '| que romperían:', bad);
