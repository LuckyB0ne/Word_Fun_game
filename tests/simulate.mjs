// Бот-симуляция: проходит партию целиком через чистый движок.
// Запуск: node tests/simulate.mjs [seed]
import { initialRoom, reduce, playersList, countriesList, computePolygons, totalLandArea, settingsOf, list, randomProfile, rngOf } from '../js/engine.js';

const seed = Number(process.argv[2] || 42);
const rng = rngOf(seed, 'simulate');
let now = 1700000000000;
let room = initialRoom('WGTEST', 'p1', now, { totalTurns: 5, turnSeconds: 60, totalCountries: 8, mapSeed: seed });

// Имитация Firebase: пустые объекты/массивы исчезают, массивы становятся объектами.
function firebaseStrip(v) {
  if (v === null || v === undefined) return undefined;
  if (Array.isArray(v)) {
    const o = {};
    v.forEach((item, i) => { const sv = firebaseStrip(item); if (sv !== undefined) o[i] = sv; });
    const keys = Object.keys(o).sort((a, b) => Number(a) - Number(b));
    if (!keys.length) return undefined;
    return keys.every((k, i) => Number(k) === i) ? keys.map((k) => o[k]) : o;
  }
  if (typeof v === 'object') {
    const o = {};
    for (const [k, val] of Object.entries(v)) { const sv = firebaseStrip(val); if (sv !== undefined) o[k] = sv; }
    return Object.keys(o).length ? o : undefined;
  }
  return v;
}
room = firebaseStrip(room) || {};
function step(action) {
  now += 10;
  const next = reduce(room, action, now);
  if (next !== undefined) room = firebaseStrip(next) || {};
  return next !== undefined;
}
function assertInvariants(tag) {
  for (const c of countriesList(room)) {
    const r = c.res;
    for (const k of ['gold', 'army', 'influence', 'happy']) {
      if (!Number.isFinite(r[k])) throw new Error(`${tag}: ${c.id}.${k}=${r[k]}`);
    }
    if (r.gold < 0 || r.army < 0 || r.happy < 0 || r.happy > 100) throw new Error(`${tag}: ${c.id} ресурсы вне нормы ${JSON.stringify(r)}`);
  }
  if (room.phase === 'planning' || room.phase === 'results') {
    const polys = computePolygons(room);
    const sum = Object.values(polys).reduce((a, p) => a + p.area, 0);
    const total = totalLandArea(room);
    if (Math.abs(sum - total) > total * 0.02) throw new Error(`${tag}: площади не бьются sum=${sum} total=${total}`);
  }
}

step({ type: 'join', pid: 'p1', nick: 'Boss', realName: 'Дима' });
step({ type: 'join', pid: 'p2', nick: 'Friend', realName: 'Аня' });
step({ type: 'join', pid: 'p3', nick: 'Third', realName: '' });
for (const p of playersList(room)) {
  const prof = randomProfile(rngOf(seed, p.id), p.nick);
  step({ type: 'setProfile', pid: p.id, profile: prof, nick: p.nick, realName: p.realName });
}
assertInvariants('lobby');
if (!step({ type: 'start', pid: 'p1' })) throw new Error('start не прошёл');
console.log(`Старт: phase=${room.phase} стран=${countriesList(room).length} ход=${room.turn}`);
assertInvariants('start');

const SAFE = ['economy', 'social', 'developArmy', 'propaganda', 'decree'];
const TARGETED = ['trade', 'pact', 'help', 'compliment', 'war', 'specop', 'spy', 'investigate', 'sanctions'];
let guard = 0;
while (room.phase !== 'finished' && guard++ < 300) {
  assertInvariants('loop ' + guard);
  if (room.phase === 'planning') {
    const humans = countriesList(room).filter((c) => c.owner === 'human' && c.alive && !c.automated);
    for (const c of humans) {
      const pid = c.pid;
      // отвечаем на личные события
      for (const pe of list(c.pendingEvents)) step({ type: 'chooseEvent', pid, eventUid: pe.uid, opt: Math.floor(rng() * 2) });
      // мировое событие
      if (room.worldEvent?.kind === 'vote') step({ type: 'voteWorld', pid, opt: 0, second: false });
      // предложения входящие — принимаем через раз
      for (const prop of list(room.proposals).filter((p) => p.toCid === c.id && p.status === 'pending')) {
        step({ type: 'respondProposal', pid, proposalId: prop.id, accept: rng() < 0.7 });
      }
      // крупные действия
      let tries = 0;
      while ((room.countries[c.id]?.ap || 0) > 0 && tries++ < 4 && room.phase === 'planning') {
        const useTarget = rng() < 0.45;
        const action = useTarget ? TARGETED[Math.floor(rng() * TARGETED.length)] : SAFE[Math.floor(rng() * SAFE.length)];
        const others = countriesList(room).filter((x) => x.alive && x.id !== c.id);
        const target = others.length ? others[Math.floor(rng() * others.length)].id : null;
        const before = JSON.stringify(room.queue) + JSON.stringify(room.proposals);
        step({ type: 'submitAction', pid, action, targetId: target });
        if (JSON.stringify(room.queue) + JSON.stringify(room.proposals) === before && tries > 1) break;
      }
    }
    if (room.phase === 'planning') {
      now += 61000;
      step({ type: 'tick' });
      if (room.phase === 'planning') throw new Error('planning не разрешился по таймеру');
    }
  } else if (room.phase === 'results') {
    for (const p of playersList(room)) step({ type: 'readyNext', pid: p.id, ready: true });
    if (room.phase === 'results') {
      now += 26000;
      step({ type: 'tick' });
    }
  }
}
assertInvariants('final');
console.log(`Финал: phase=${room.phase} winner=${room.winnerId} ходов прошло=${room.resolvedTurn}`);
for (const c of countriesList(room)) {
  console.log(` - ${c.countryName} (${c.leaderName}) ${c.alive ? 'жив' : 'ПАЛ'} gov=${c.gov} score=${c.score?.total} титул=${c.epithet} войны=${c.stats.wars} завоеваний=${c.stats.conquests}`);
}
if (room.phase !== 'finished') throw new Error('Партия не дошла до финала');
if (!room.winnerId) throw new Error('Нет победителя');
console.log('OK: симуляция партии пройдена, инварианты целы.');
