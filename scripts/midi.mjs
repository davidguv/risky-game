import { newState, applyAction, dealInitialState, PHASE, reinforcementsFor } from '../src/rules.js';
import { planReinforce, planTurn } from '../src/bot.js';
import { TERRITORY_IDS } from '../src/board.js';
// mide cuánto tarda en morir un jugador y qué hace el que va ganando
const s = newState('m');
s.players=[{id:'a',name:'A',hand:[]},{id:'b',name:'B',hand:[]}];
applyAction(s,{type:'start',...dealInitialState(s,1037)});
let prevTerr = null;
for (let t=0;t<600;t++) {
  const me=s.players[s.turn].id;
  for (const a of planReinforce(s,me,'normal')) applyAction(s,a);
  const acts = planTurn(s,me,'normal');
  for (const a of acts) applyAction(s,a);
  const terr = s.players.map(p=>TERRITORY_IDS.filter(x=>s.territories[x].owner===p.id).length);
  if (t%50===0) console.log('t',t,'territorios',JSON.stringify(terr),'acciones',acts.length);
  prevTerr=terr;
  let elim=null; for (const p of s.players) if (p.id!==me && TERRITORY_IDS.every(x=>s.territories[x].owner!==p.id)) elim=p.id;
  applyAction(s,{type:'endTurn',eliminated:elim});
  if (s.phase===PHASE.DONE){console.log('FIN t',t,'gana',s.winner,'territorios',JSON.stringify(prevTerr));break;}
}
