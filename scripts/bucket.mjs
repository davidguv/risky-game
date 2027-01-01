import { newState, applyAction, dealInitialState, PHASE } from '../src/rules.js';
import { planReinforce, planTurn } from '../src/bot.js';
import { TERRITORY_IDS } from '../src/board.js';
const buckets = { rapida: 0, media: 0, larga: 0, atascada: 0 };
const turnsList = [];
for (let g = 1; g <= 30; g++) {
  const s = newState('b'+g);
  const n = 2 + (g % 3);
  s.players = Array.from({length:n},(_,i)=>({id:'p'+i,name:'P'+i,hand:[]}));
  applyAction(s,{type:'start',...dealInitialState(s, 1000+g*37)});
  let t=0;
  while (s.phase!==PHASE.DONE && t<800) {
    const me=s.players[s.turn].id;
    for (const a of planReinforce(s,me,'normal')) applyAction(s,a);
    for (const a of planTurn(s,me,'normal')) applyAction(s,a);
    let elim=null; for (const p of s.players) if (p.id!==me && TERRITORY_IDS.every(x=>s.territories[x].owner!==p.id)) elim=p.id;
    applyAction(s,{type:'endTurn',eliminated:elim});
    t++;
  }
  turnsList.push({g,n,t,done:s.phase===PHASE.DONE});
  if (s.phase!==PHASE.DONE) buckets.atascada++;
  else if (t<80) buckets.rapida++;
  else if (t<250) buckets.media++;
  else buckets.larga++;
}
console.log(JSON.stringify(buckets));
console.log('atascadas:', JSON.stringify(turnsList.filter(x=>!x.done).map(x=>x.g+':'+x.n+'j')));
