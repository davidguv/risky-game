import { newState, applyAction, dealInitialState, PHASE } from '../src/rules.js';
import { planReinforce, planTurn } from '../src/bot.js';
import { TERRITORY_IDS } from '../src/board.js';
const s = newState('d');
s.players = [{id:'p0',name:'A',hand:[]},{id:'p1',name:'B',hand:[]}];
applyAction(s, { type:'start', ...dealInitialState(s, 1037) });
for (let t=0;t<400;t++) {
  const me = s.players[s.turn].id;
  for (const a of planReinforce(s,me,'normal')) applyAction(s,a);
  for (const a of planTurn(s,me,'normal')) applyAction(s,a);
  let elim=null;
  for (const p of s.players) if (p.id!==me && TERRITORY_IDS.every(x=>s.territories[x].owner!==p.id)) elim=p.id;
  applyAction(s,{type:'endTurn',eliminated:elim});
  if (t%80===0) {
    const per = s.players.map(p=>({ n:p.name, t: TERRITORY_IDS.filter(x=>s.territories[x].owner===p.id).length, tr: TERRITORY_IDS.filter(x=>s.territories[x].owner===p.id).reduce((a,x)=>a+s.territories[x].troops,0) }));
    console.log('turno', t, JSON.stringify(per));
  }
  if (s.phase===PHASE.DONE) { console.log('fin en', t, 'gana', s.winner); break; }
}
