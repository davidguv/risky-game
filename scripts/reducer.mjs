import { newState, applyAction, neighbors } from '../src/rules.js';
const s = newState('x');
s.players=[{id:'a',name:'A',hand:[],stats:{}},{id:'b',name:'B',hand:[],stats:{}}];
for (const t of ['alaska','alberta','ontario']) s.territories[t]={owner:'a',troops:1};
s.territories.alaska={owner:'a',troops:4};
s.territories.alberta={owner:'b',troops:1};
s.phase='attack'; s.turn=0;
// simular 5 rondas como hace la app
for (let i=0;i<5;i++){
  const before = { a: s.territories.alaska.troops, b: s.territories.alberta.troops, owner: s.territories.alberta.owner };
  const r = { lostDef: 1, lostAtk: 0 };  // el atacante gana la ronda
  const err = applyAction(s, { type:'attack', from:'alaska', to:'alberta', dice:[r.lostDef, r.lostAtk] });
  console.log(`ronda ${i+1}: ${before.a}v${before.b} (${before.owner}) → ${s.territories.alaska.troops}v${s.territories.alberta.troops} (${s.territories.alberta.owner}) err=${err?.error ?? 'ok'}`);
}
