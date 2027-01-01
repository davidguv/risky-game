import { newState, applyAction, dealInitialState, PHASE, tradeValue, reinforcementsFor } from '../src/rules.js';
import { planReinforce, planTurn } from '../src/bot.js';
import { TERRITORY_IDS, neighbors } from '../src/board.js';

// Estrés de casos límite: cartas, jugadores que caen, reconexión de fase, etc.
let errs = 0;
const bad = (m) => { console.log('  ✗', m); errs++; };

// 1) cambio de cartas en todos los valores
{
  const s = newState('c');
  s.players = [{id:'a',name:'A',color:'carmesi',hand:[]},{id:'b',name:'B',color:'cobalto',hand:[]}];
  applyAction(s,{type:'start',...dealInitialState(s,5)});
  for (let i=0;i<9;i++) {
    const me = s.players[0];
    me.hand = [{id:'alaska'},{id:'peru'},{id:'india'}];
    const before = s.pending;
    const r = applyAction(s,{type:'trade',cards:['alaska','peru','india']});
    if (r?.error) bad('trade #'+i+': '+r.error);
    if (s.pending !== before + tradeValue(i)) bad('trade #'+i+' dio '+(s.pending-before)+' esperaba '+tradeValue(i));
    if (me.hand.length !== 0) bad('trade no consumió cartas');
  }
}

// 2) comodines: máximo uno
{
  const s = newState('w');
  s.players = [{id:'a',name:'A',hand:[{id:'comodin'},{id:'comodin'},{id:'peru'}]}];
  s.territories.alaska={owner:'a',troops:1};
  const r = applyAction(s,{type:'trade',cards:['comodin','comodin','peru']});
  if (!r?.error) bad('aceptó dos comodines');
}

// 3) refuerzos: mínimo 3 siempre, con 1 territorio
{
  const s = newState('r');
  s.players=[{id:'a',name:'A',hand:[]}];
  for (const t of TERRITORY_IDS) s.territories[t]={owner:null,troops:0};
  s.territories.alaska={owner:'a',troops:1};
  const r = reinforcementsFor(s,'a');
  if (r !== 3) bad('refuerzos con 1 territorio: '+r+' esperaba 3');
}

// 4) eliminar al último rival termina la partida
{
  const s = newState('e');
  s.players=[{id:'a',name:'A',hand:[]},{id:'b',name:'B',hand:[]}];
  for (const t of TERRITORY_IDS) s.territories[t]={owner:'a',troops:2};
  s.turn=0; s.phase=PHASE.MOVE;
  applyAction(s,{type:'endTurn',eliminated:'b'});
  if (s.phase!==PHASE.DONE) bad('no terminó al quedarse uno');
  if (s.winner!=='a') bad('ganador incorrecto: '+s.winner);
}

// 5) no se puede atacar a través de territorios no vecinos
{
  const s = newState('n');
  s.players=[{id:'a',name:'A',hand:[]},{id:'b',name:'B',hand:[]}];
  for (const t of TERRITORY_IDS) s.territories[t]={owner:'a',troops:2};
  s.territories.alaska={owner:'a',troops:5};
  s.territories.brasil={owner:'b',troops:1};
  s.phase=PHASE.ATTACK; s.turn=0;
  const r = applyAction(s,{type:'attack',from:'alaska',to:'brasil',dice:[1,0]});
  if (!r?.error) bad('permitió atacar sin ser vecinos');
}

// 6) muchísimas partidas con 2..6 jugadores: ninguna debe romper
const sizes = {2:0,3:0,4:0,5:0,6:0};
for (let g=1; g<=60; g++) {
  const n = 2 + (g % 5);
  sizes[n]++;
  const s = newState('s'+g);
  s.players = Array.from({length:n},(_,i)=>({id:'p'+i,name:'P'+i,color:['carmesi','cobalto','verde','ambar','violeta','turquesa'][i],hand:[]}));
  const d = dealInitialState(s, g*97);
  const e = applyAction(s,{type:'start',...d});
  if (e?.error) { bad('start '+n+'j: '+e.error); continue; }
  // tropas iniciales correctas
  const total = TERRITORY_IDS.reduce((a,t)=>a+s.territories[t].troops,0);
  const expected = {2:21,3:35,4:30,5:25,6:20}[n]*n;
  if (total !== expected) bad(`reparto ${n}j: ${total} tropas, esperaba ${expected}`);
  let turns=0;
  while (s.phase!==PHASE.DONE && turns<600) {
    const me=s.players[s.turn].id;
    for (const a of planReinforce(s,me,'normal')) applyAction(s,a);
    for (const a of planTurn(s,me,'normal')) applyAction(s,a);
    let elim=null; for (const p of s.players) if (p.id!==me && TERRITORY_IDS.every(x=>s.territories[x].owner!==p.id)) elim=p.id;
    applyAction(s,{type:'endTurn',eliminated:elim});
    turns++;
    for (const t of TERRITORY_IDS) {
      const tt=s.territories[t];
      if (tt.owner && tt.troops<1) { bad(`turno ${turns}: ${t} con ${tt.troops} tropas`); turns=999; break; }
      if (!tt.owner && tt.troops!==0) { bad(`turno ${turns}: ${t} neutro con tropas`); turns=999; break; }
    }
    if (turns===999) break;
  }
}
console.log('partidas por número de jugadores:', JSON.stringify(sizes));
console.log(errs ? `✗ ${errs} PROBLEMAS` : '✓ CASOS LÍMITE OK');
process.exit(errs?1:0);
