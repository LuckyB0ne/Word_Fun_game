// Исчерпывающий тест движка: прогоняет КАЖДОЕ действие/UI-путь вручную
// (не случайно, как боты в simulate.mjs) через строгую имитацию Firebase:
// пустые объекты/массивы и null-ключи исчезают, массивы становятся объектами.
// Запуск: node tests/exhaustive.mjs [seed ...]
import { initialRoom, reduce, playersList, countriesList, list, randomProfile, rngOf } from '../js/engine.js';
import { ACTIONS } from '../js/data.js';

// Верный Firebase round-trip: значение либо сохраняется, либо ключа нет вовсе.
function fb(v) {
  if (v === null || v === undefined) return undefined;
  if (Array.isArray(v)) {
    const o = {};
    v.forEach((item, i) => { const sv = fb(item); if (sv !== undefined) o[i] = sv; });
    const keys = Object.keys(o).sort((a, b) => Number(a) - Number(b));
    if (!keys.length) return undefined;
    const dense = keys.every((k, i) => Number(k) === i);
    return dense ? keys.map((k) => o[k]) : o;
  }
  if (typeof v === 'object') {
    const o = {};
    for (const [k, val] of Object.entries(v)) { const sv = fb(val); if (sv !== undefined) o[k] = sv; }
    return Object.keys(o).length ? o : undefined;
  }
  return v;
}

const MAJOR_ORDER = ['spy', 'investigate', 'clones', 'bunker', 'coup', 'war', 'specop', 'sanctions', 'compliment', 'developArmy', 'economy', 'social', 'propaganda', 'space', 'repress', 'decree'];
const CONSENT = ['pact', 'trade', 'help', 'transfer', 'summit'];

let spyPrivateSeen = false;

function runGame(seed, turnSeconds) {
  const rng = rngOf(seed, 'exhaustive');
  let now = 1700000000000;
  let room = fb(initialRoom('WGEXH1', 'phost1111111', now, { totalTurns: 5, turnSeconds, totalCountries: 8, mapSeed: seed })) || {};
  const step = (action) => {
    now += 100;
    let next;
    try {
      next = reduce(room, action, now);
    } catch (err) {
      console.error(`CRASH seed=${seed} turnSec=${turnSeconds} action=${JSON.stringify(action)} phase=${room.phase} turn=${room.turn}`);
      throw err;
    }
    if (next !== undefined) room = fb(next) || {};
    if (room.privateNews && Object.values(room.privateNews).some((m) => m && Object.keys(m).length)) spyPrivateSeen = true;
    return next !== undefined;
  };
  const countries = () => countriesList(room);
  const humans = () => countries().filter((c) => c.owner === 'human' && c.alive && !c.automated);
  const botId = () => countries().find((c) => c.owner === 'bot' && c.alive)?.id;
  const otherHumanId = (cid) => countries().find((c) => c.owner === 'human' && c.alive && c.id !== cid)?.id;

  const HOST = 'phost1111111', P2 = 'psecond222222', SPEC = 'pspect3333333';
  step({ type: 'join', pid: HOST, nick: 'Хост', realName: 'Дима' });
  step({ type: 'join', pid: P2, nick: 'Друг', realName: 'Аня' });
  for (const [pid, nick] of [[HOST, 'Хост'], [P2, 'Друг']]) {
    const prof = randomProfile(rngOf(seed, pid), nick);
    step({ type: 'setProfile', pid, profile: prof, nick, realName: '' });
  }
  if (!step({ type: 'start', pid: HOST })) throw new Error('start не прошёл');
  if (room.phase !== 'planning') throw new Error('после старта не planning: ' + room.phase);

  const playTurn = (turnIdx) => {
    if (room.phase !== 'planning') return;
    // turn 1: зритель присоединяется посреди игры + политики автоматики + чат
    if (turnIdx === 1) {
      step({ type: 'join', pid: SPEC, nick: 'Зритель', realName: '' });
      const policies = ['safe', 'smart', 'pass'];
      humans().forEach((c, i) => step({ type: 'setTimeoutPolicy', pid: c.pid, policy: policies[(seed + i + turnIdx) % 3], allowWar: (i + seed) % 2 === 0 }));
    }
    // чаты: общий, боту с ключевыми словами, человеку, от зрителя
    const hostC = humans()[0];
    if (hostC) {
      step({ type: 'chat', pid: hostC.pid, text: 'Привет, мир! Объявляю дружбу и торговлю.', toCountryId: null });
      step({ type: 'chat', pid: hostC.pid, text: 'война! Сейчас будет война, если не заплатите!', toCountryId: botId() });
      const oh = otherHumanId(hostC.id);
      if (oh) step({ type: 'chat', pid: hostC.pid, text: 'Друг, мирный договор?', toCountryId: oh });
    }
    step({ type: 'chat', pid: SPEC, text: 'Я просто смотрю 👀', toCountryId: null });
    // зритель голосует в событии первого человека (путь spectatorVoteEvent)
    if (turnIdx === 1 && hostC) {
      const pe = list(hostC.pendingEvents)[0];
      if (pe) step({ type: 'spectatorVoteEvent', pid: SPEC, countryId: hostC.id, eventUid: pe.uid, opt: 1 });
      step({ type: 'voteWorld', pid: SPEC, opt: 1, second: false });
      if (room.worldEvent2) step({ type: 'voteWorld', pid: SPEC, opt: 0, second: true });
    }
    // consent-предложения: боту и второму человеку по кругу
    for (const c of [...humans()]) {
      CONSENT.forEach((kind, i) => {
        if (room.phase !== 'planning') return;
        const targetId = i % 2 === 0 ? botId() : otherHumanId(c.id);
        if (targetId) step({ type: 'submitAction', pid: c.pid, action: kind, targetId });
      });
    }
    // крупные действия: каждое из каталога, цели — бот и человек
    for (const c of [...humans()]) {
      for (const kind of MAJOR_ORDER) {
        if (room.phase !== 'planning') break;
        const def = ACTIONS[kind];
        if (!def || def.consent) continue;
        if (def.needTarget) {
          const tb = botId();
          if (tb) step({ type: 'submitAction', pid: c.pid, action: kind, targetId: tb });
          if (room.phase !== 'planning') break;
          const th = otherHumanId(c.id);
          if (th) step({ type: 'submitAction', pid: c.pid, action: kind, targetId: th });
        } else {
          step({ type: 'submitAction', pid: c.pid, action: kind, targetId: null });
        }
      }
    }
    if (room.phase !== 'planning') return;
    // ответы на входящие предложения (от людей и ботов)
    for (const c of [...humans()]) {
      for (const prop of list(room.proposals).filter((p) => p.toCid === c.id && p.status === 'pending')) {
        step({ type: 'respondProposal', pid: c.pid, proposalId: prop.id, accept: rng() < 0.7 });
        if (room.phase !== 'planning') return;
      }
    }
    // личные события и мировые голоса — в конце, чтобы раньше не разблокировать авто-резолв
    for (const c of [...humans()]) {
      for (const pe of [...list(c.pendingEvents)]) {
        step({ type: 'chooseEvent', pid: c.pid, eventUid: pe.uid, opt: rng() < 0.5 ? 0 : 1 });
        if (room.phase !== 'planning') return;
      }
      step({ type: 'voteWorld', pid: c.pid, opt: turnIdx % 2, second: false });
      if (room.phase !== 'planning') return;
      if (room.worldEvent2) { step({ type: 'voteWorld', pid: c.pid, opt: 1, second: true }); if (room.phase !== 'planning') return; }
    }
    // finishPlanning только хосту в нечётных ходах (иначе — дедлайн/хост)
    if (turnIdx % 2 === 1 && room.phase === 'planning') step({ type: 'finishPlanning', pid: HOST });
    if (room.phase !== 'planning') return;
    if (turnSeconds === 0) {
      if (!step({ type: 'hostEndPlanning', pid: HOST })) throw new Error('hostEndPlanning не сработал');
    } else {
      now = (room.phaseDeadline || now) + 1000;
      step({ type: 'tick' });
      if (room.phase !== 'results') throw new Error(`тик по дедлайну не разрешил ход (phase=${room.phase})`);
    }
  };

  let guard = 0;
  while (room.phase !== 'finished' && guard++ < 40) {
    playTurn(room.turn);
    if (room.phase === 'results') {
      for (const p of playersList(room)) step({ type: 'readyNext', pid: p.id, ready: true });
      if (room.phase === 'results') { now += 26000; step({ type: 'tick' }); }
    }
  }
  if (room.phase !== 'finished') throw new Error('партия не дошла до финала');
  if (!room.winnerId) throw new Error('нет победителя');
  return { step, get room() { return room; }, HOST, setRoom: (r) => { room = r; } };
}

const seeds = process.argv.slice(2).map(Number);
const listSeeds = seeds.length ? seeds : [42, 1, 7, 99, 2026, 555];
for (const seed of listSeeds) {
  const turnSeconds = seed % 2 === 0 ? 0 : 60;
  const g = runGame(seed, turnSeconds);
  // реванш тем же хостом: finished -> rematch (lobby) -> старт -> backToLobby после быстрого финала недоступен без 5 ходов, проверяем rematch+старт
  const roomNow = g.room;
  if (roomNow.phase !== 'finished') throw new Error('ожидался finished');
  let now2 = 1800000000000;
  const wrapped = (action) => {
    now2 += 100;
    const next = reduce(g.room, action, now2);
    if (next !== undefined) g.setRoom(fb(next) || {});
    return next !== undefined;
  };
  if (!wrapped({ type: 'rematch', pid: g.HOST })) throw new Error('rematch не сработал');
  if (g.room.phase !== 'lobby') throw new Error('после rematch не lobby: ' + g.room.phase);
  if (!wrapped({ type: 'start', pid: g.HOST })) throw new Error('старт после rematch не прошёл');
  console.log(`seed ${seed} (turnSec=${turnSeconds}) OK: партия до финала + rematch + старт`);
}
console.log(`spyPrivateSeen=${spyPrivateSeen} (путь pushPrivate у шпиона пройден: ${spyPrivateSeen ? 'ДА' : 'нет'}`);
console.log('EXHAUSTIVE_OK');
