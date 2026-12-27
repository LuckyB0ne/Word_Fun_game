// ENGINE v2 — чистая логика «Мирового беспредела», без DOM (браузер + Node-тесты).
// Карта — полигоны стран (динамические границы через power-diagram по сидам-столицам).
// Состояние — объектами-словарями (дружит с Firebase).

import { CONFIG } from './config.js';
import {
  GOVS, GOV_IDS, ACTIONS, EVENTS, WORLD_EVENTS, BOT_LEADERS, BOT_PHRASES, BOT_KEYWORDS,
  FUNNY_DECREES, COUNTRY_COLORS, COUNTRY_NAME_PARTS, CAPITAL_NAMES, CROWN_FORMS, CROWN_GEMS, TIMEOUT_POLICIES,
} from './data.js';
import {
  DEFAULT_AVATAR, DEFAULT_FLAG, sanitizeAvatar, sanitizeFlag,
  SKINS, HAIR_STYLES, HAIR_COLORS, EYE_STYLES, EYE_COLORS, EAR_STYLES, NOSE_STYLES, MOUTH_STYLES,
  FACIAL_HAIR, TOP_STYLES, TOP_COLORS, BOTTOM_STYLES, BOTTOM_COLORS, HAT_STYLES, HAT_COLORS,
  GLASSES_STYLES, GLASSES_COLORS, EARRING_STYLES, NECK_STYLES, NECK_COLORS, FLAG_SHAPES,
} from './visuals.js';

export const list = (v) => (Array.isArray(v) ? v : v && typeof v === 'object' ? Object.values(v) : []);
export const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
export const cleanStr = (s, max = 40) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
let uidCounter = 0;
export const uid = () => 'x' + Date.now().toString(36) + (++uidCounter).toString(36) + Math.random().toString(36).slice(2, 6);

export function hashSeed(...parts) {
  let h = 2166136261;
  const str = parts.join('|');
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const rngOf = (...parts) => mulberry32(hashSeed(...parts));
function pick(rng, arr) { return arr[Math.floor(rng() * arr.length) % arr.length]; }
function shuffle(rng, arr) { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const idsOf = (arr) => arr.map((x) => (typeof x === 'string' ? x : x.id));

export function settingsOf(room) {
  const st = room?.settings || {};
  const oneOf = (v, opts, fb) => (opts.includes(Number(v)) ? Number(v) : fb);
  return {
    totalTurns: oneOf(st.totalTurns, CONFIG.turnsOptions, CONFIG.defaults.totalTurns),
    turnSeconds: oneOf(st.turnSeconds, CONFIG.turnSecondsOptions, CONFIG.defaults.turnSeconds),
    totalCountries: oneOf(st.totalCountries, CONFIG.countriesOptions, CONFIG.defaults.totalCountries),
    mapSeed: Number.isFinite(Number(st.mapSeed)) ? Math.floor(Number(st.mapSeed)) : 777,
  };
}
export const playersList = (room) => list(room?.players).sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
export const countriesList = (room) => list(room?.countries).sort((a, b) => (a.idx || 0) - (b.idx || 0));
export const humanCountry = (room, pid) => { const p = room?.players?.[pid]; return p?.countryId ? room.countries?.[p.countryId] || null : null; };
export const isHost = (room, pid) => !!room && room.hostId === pid;
export const relOf = (c, otherId) => (c ? (c.relations?.[otherId] ?? 0) : 0);
export const suggestedCountries = (room) => {
  const n = Object.keys(room?.players || {}).length;
  if (n <= 2) return 8; if (n <= 4) return 12; return 16;
};

// ---------- Карта: геометрия ----------
export function polygonArea(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a / 2);
}
export function pointInPolygon(x, y, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i].x, yi = pts[i].y, xj = pts[j].x, yj = pts[j].y;
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function pointsOf(blob) {
  const raw = blob?.points || {};
  const keys = Object.keys(raw).sort((a, b) => Number(a) - Number(b));
  return keys.map((k) => raw[k]);
}
function clipHalfPlane(poly, si, sj) {
  if (!poly.length) return poly;
  const val = (p) => (p.x - si.x) ** 2 + (p.y - si.y) ** 2 - ((p.x - sj.x) ** 2 + (p.y - sj.y) ** 2);
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const cur = poly[i], prev = poly[(i + poly.length - 1) % poly.length];
    const vc = val(cur), vp = val(prev);
    const curIn = vc <= 0, prevIn = vp <= 0;
    if (curIn !== prevIn) {
      const t = vp / (vp - vc);
      out.push({ x: prev.x + (cur.x - prev.x) * t, y: prev.y + (cur.y - prev.y) * t });
    }
    if (curIn) out.push(cur);
  }
  return out;
}
export function computePolygons(s, overrides = {}) {
  const result = {};
  const cs = countriesList(s);
  for (const c of cs) {
    if (!c.alive) { result[c.id] = { points: [], area: 0 }; continue; }
    const blob = s.land?.[c.mapBlob];
    if (!blob) { result[c.id] = { points: [], area: 0 }; continue; }
    let poly = pointsOf(blob);
    const mySeed = overrides[c.id] || { x: c.mapX, y: c.mapY };
    for (const o of cs) {
      if (o.id === c.id || o.mapBlob !== c.mapBlob || !o.alive) continue;
      const oSeed = overrides[o.id] || { x: o.mapX, y: o.mapY };
      poly = clipHalfPlane(poly, mySeed, oSeed);
      if (!poly.length) break;
    }
    result[c.id] = { points: poly, area: polygonArea(poly) };
  }
  return result;
}
export function totalLandArea(s) {
  return list(s.land).reduce((a, b) => a + polygonArea(pointsOf(b)), 0) || 1;
}
export function areaPercentOf(s, cid, polys) {
  const p = polys || computePolygons(s);
  return ((p[cid]?.area || 0) / totalLandArea(s)) * 100;
}
function blobCentroid(pts) {
  const cx = pts.reduce((a, p) => a + p.x, 0) / pts.length;
  const cy = pts.reduce((a, p) => a + p.y, 0) / pts.length;
  return { x: cx, y: cy };
}
function clampToBlob(s, blobId, pt) {
  const pts = pointsOf(s.land[blobId]);
  if (pointInPolygon(pt.x, pt.y, pts)) return pt;
  const cen = blobCentroid(pts);
  let cur = { ...pt };
  for (let i = 0; i < 8; i++) { cur = { x: (cur.x + cen.x) / 2, y: (cur.y + cen.y) / 2 }; if (pointInPolygon(cur.x, cur.y, pts)) return cur; }
  return cen;
}
function tryShiftBorder(s, winnerId, loserId, strength = 1, allowElimination = true) {
  const w = s.countries[winnerId], l = s.countries[loserId];
  if (!w?.alive || !l?.alive || w.mapBlob !== l.mapBlob) return { shifted: false };
  const before = computePolygons(s);
  const beforeArea = before[loserId]?.area || 0;
  if (beforeArea <= 0) return { shifted: false };
  const dist = Math.hypot(l.mapX - w.mapX, l.mapY - w.mapY) || 1;
  const move = (from, to, rate) => ({ x: from.x + (to.x - from.x) * rate, y: from.y + (to.y - from.y) * rate });
  const wSeed = { x: w.mapX, y: w.mapY }, lSeed = { x: l.mapX, y: l.mapY };
  const rateA = Math.min(0.12, CONFIG.war.seedMoveRate * strength);
  const rateL = Math.min(0.1, CONFIG.war.seedMoveRate * 0.7 * strength);
  const away = { x: lSeed.x + ((lSeed.x - wSeed.x) / dist) * dist * rateL, y: lSeed.y + ((lSeed.y - wSeed.y) / dist) * dist * rateL };
  const trial = {
    [winnerId]: clampToBlob(s, w.mapBlob, move(wSeed, lSeed, rateA)),
    [loserId]: clampToBlob(s, l.mapBlob, away),
  };
  const after = computePolygons(s, trial);
  const afterArea = after[loserId]?.area || 0;
  if (afterArea >= beforeArea * 0.99) return { shifted: false };
  const afterPct = (afterArea / totalLandArea(s)) * 100;
  if (!allowElimination && afterPct < 1.2) return { shifted: false };
  if (s.turn < CONFIG.war.noEliminationBeforeTurn && afterPct < CONFIG.war.minAreaPercentEarly) {
    return { shifted: false, protectedEarly: true };
  }
  w.mapX = Math.round(trial[winnerId].x); w.mapY = Math.round(trial[winnerId].y);
  l.mapX = Math.round(trial[loserId].x); l.mapY = Math.round(trial[loserId].y);
  const eliminated = allowElimination && s.turn >= CONFIG.war.noEliminationBeforeTurn && (afterPct < 1.2 || (after[loserId]?.points?.length || 0) < 3);
  if (eliminated) { l.alive = false; l.pendingEvents = {}; }
  return { shifted: true, eliminated, percent: afterPct };
}

function generateWorld(seed, metas) {
  const rng = rngOf(seed, 'world');
  const blobDefs = [
    { id: 'main', kind: 'main', cx: 330, cy: 255, rx: 265, ry: 185 },
    { id: 'ne', kind: 'island', cx: 682, cy: 108, rx: 98, ry: 60 },
    { id: 'se', kind: 'island', cx: 688, cy: 398, rx: 100, ry: 60 },
  ];
  const land = {};
  for (const b of blobDefs) {
    const segs = 16;
    const raw = Array.from({ length: segs }, () => 0.74 + rng() * 0.44);
    const pts = {};
    for (let i = 0; i < segs; i++) {
      const f = (raw[(i + segs - 1) % segs] + raw[i] * 2 + raw[(i + 1) % segs]) / 4;
      const a = (i / segs) * Math.PI * 2;
      pts[i] = {
        x: Math.round(clamp(b.cx + Math.cos(a) * b.rx * f, 18, 782)),
        y: Math.round(clamp(b.cy + Math.sin(a) * b.ry * f, 18, 482)),
      };
    }
    land[b.id] = { id: b.id, kind: b.kind, points: pts };
  }
  const total = metas.length;
  const islandTotal = total >= 12 ? 4 : total >= 10 ? 3 : 2;
  const slots = [];
  for (let i = 0; i < total - islandTotal; i++) slots.push('main');
  for (let i = 0; i < Math.ceil(islandTotal / 2); i++) slots.push('ne');
  for (let i = 0; i < islandTotal - Math.ceil(islandTotal / 2); i++) slots.push('se');
  const shuffledSlots = shuffle(rng, slots);
  const byBlob = { main: [], ne: [], se: [] };
  metas.forEach((m, i) => byBlob[shuffledSlots[i]].push(m.id));
  const seedOf = {};
  for (const b of blobDefs) {
    const ids = byBlob[b.id];
    if (!ids.length) continue;
    const pts = pointsOf(land[b.id]);
    const cen = blobCentroid(pts);
    const sample = () => {
      for (let t = 0; t < 200; t++) {
        const x = b.cx - b.rx + rng() * b.rx * 2, y = b.cy - b.ry + rng() * b.ry * 2;
        if (pointInPolygon(x, y, pts)) return { x, y };
      }
      return cen;
    };
    const chosen = [];
    for (const cid of ids) {
      const meta = metas.find((m) => m.id === cid);
      let best = null, bestScore = -1;
      for (let t = 0; t < 70; t++) {
        const cand = sample();
        const minD = chosen.length ? Math.min(...chosen.map((k) => Math.hypot(k.x - cand.x, k.y - cand.y))) : 60;
        const radial = Math.hypot(cand.x - cen.x, cand.y - cen.y) / ((b.rx + b.ry) / 2);
        let pref = 1;
        if (meta.gov === 'monarchy' && radial > 0.72) pref = 1.3;
        if (meta.gov === 'dictatorship' && radial < 0.55) pref = 1.3;
        if (meta.gov === 'socialism' && radial > 0.42 && radial < 0.85) pref = 1.18;
        if (meta.gov === 'democracy' && radial > 0.58) pref = 1.15;
        const score = minD * pref + rng() * 12;
        if (score > bestScore) { bestScore = score; best = cand; }
      }
      chosen.push(best);
      seedOf[cid] = { blob: b.id, x: Math.round(best.x), y: Math.round(best.y) };
    }
  }
  return { land, seedOf };
}

// ---------- Профиль / санитизация ----------
export function sanitizeGovCustom(input, gov) {
  const g = input || {};
  const titleOptions = (GOVS[gov]?.titleOptions || ['Лидер']);
  const gem = CROWN_GEMS.find((x) => x.id === g.gem) || CROWN_GEMS[0];
  const hex = (v, fb) => (/^#[0-9a-f]{6}$/i.test(v || '') ? v : fb);
  return {
    motto: cleanStr(g.motto, 60),
    title: titleOptions.includes(g.title) ? g.title : titleOptions[0],
    timeoutPolicy: TIMEOUT_POLICIES.some((t) => t.id === g.timeoutPolicy) ? g.timeoutPolicy : 'pass',
    allowWar: !!g.allowWar,
    crownForm: CROWN_FORMS.some((c) => c.id === g.crownForm) ? g.crownForm : 'classic',
    crownColor: hex(g.crownColor, '#f6c343'),
    gem: gem.id, gemColor: gem.color,
    accentColor: hex(g.accentColor, '#c0392b'),
    monument: ['statue', 'factory', 'rocket', 'columns'].includes(g.monument) ? g.monument : 'statue',
  };
}
function randomAvatar(rng) {
  return sanitizeAvatar({
    gender: rng() < 0.5 ? 'f' : 'm', body: Math.round(rng() * 100),
    skin: pick(rng, SKINS), hair: pick(rng, idsOf(HAIR_STYLES)), hairColor: pick(rng, HAIR_COLORS),
    eyes: pick(rng, idsOf(EYE_STYLES)), eyeColor: pick(rng, EYE_COLORS), ears: pick(rng, idsOf(EAR_STYLES)),
    nose: pick(rng, idsOf(NOSE_STYLES)), mouth: pick(rng, idsOf(MOUTH_STYLES)), facialHair: pick(rng, idsOf(FACIAL_HAIR)),
    features: { freckles: rng() < .25, mole: rng() < .2, wrinkles: rng() < .2, scar: rng() < .12, blush: rng() < .2, dimples: rng() < .2 },
    top: pick(rng, idsOf(TOP_STYLES)), topColor: pick(rng, TOP_COLORS),
    bottom: pick(rng, idsOf(BOTTOM_STYLES)), bottomColor: pick(rng, BOTTOM_COLORS),
    hat: rng() < .35 ? pick(rng, idsOf(HAIR_STYLES).length ? idsOf(HAT_STYLES) : []) : 'none',
    hatColor: pick(rng, HAT_COLORS), glasses: pick(rng, idsOf(GLASSES_STYLES)), glassesColor: pick(rng, GLASSES_COLORS),
    earrings: rng() < .4 ? pick(rng, idsOf(EARRING_STYLES)) : 'none',
    necklace: pick(rng, idsOf(NECK_STYLES)), necklaceColor: pick(rng, NECK_COLORS),
  });
}
function randomFlag(rng) {
  const layers = [];
  const n = 2 + Math.floor(rng() * 3);
  for (let i = 0; i < n; i++) {
    layers.push({
      shape: pick(rng, idsOf(FLAG_SHAPES)), color: pick(rng, [...COUNTRY_COLORS, '#ffffff']),
      x: 25 + Math.round(rng() * 50), y: 25 + Math.round(rng() * 50),
      size: 25 + Math.round(rng() * 60), rot: Math.round(rng() * 180 - 90),
    });
  }
  return sanitizeFlag({ bg: pick(rng, COUNTRY_COLORS), layers });
}
export function randomProfile(rng, nick) {
  const gov = pick(rng, GOV_IDS);
  const part = pick(rng, COUNTRY_NAME_PARTS);
  return {
    leaderFirst: nick || 'Правитель', leaderLast: '', leaderPatronymic: '',
    countryName: part[0] + part[1], capitalName: pick(rng, CAPITAL_NAMES),
    gov, govCustom: sanitizeGovCustom({}, gov), avatar: randomAvatar(rng), flag: randomFlag(rng),
  };
}

export function initialRoom(code, hostId, now, settings) {
  return {
    v: 2, kind: 'world-game', code, hostId,
    phase: 'lobby', createdAt: now, startedAt: null, finishedAt: null,
    settings: { totalTurns: CONFIG.defaults.totalTurns, turnSeconds: CONFIG.defaults.turnSeconds, totalCountries: CONFIG.defaults.totalCountries, mapSeed: Math.floor(Math.random() * 100000), ...(settings || {}) },
    players: {}, countries: {}, land: {}, proposals: {}, carryProposals: {},
    queue: {}, eventChoices: {}, spectatorVotes: {}, chat: {}, news: {}, privateNews: {},
    worldEvent: null, worldEvent2: null, olympicsDone: false,
    turn: 0, resolvedTurn: 0, phaseDeadline: null, winnerId: null,
  };
}

// ---------- Вспомогательное ----------
function clampRes(c) {
  c.res.gold = clamp(Math.round(c.res.gold || 0), 0, 99999);
  c.res.army = clamp(Math.round(c.res.army || 0), 0, 9999);
  c.res.influence = clamp(Math.round(c.res.influence || 0), 0, 99999);
  c.res.happy = clamp(Math.round(c.res.happy || 0), 0, 100);
}
function addRel(s, aId, bId, delta) {
  const a = s.countries[aId], b = s.countries[bId];
  if (!a || !b) return;
  a.relations ||= {}; b.relations ||= {};
  a.relations[bId] = clamp((a.relations[bId] ?? 0) + delta, -100, 100);
  b.relations[aId] = clamp((b.relations[aId] ?? 0) + delta, -100, 100);
}
function pushNews(s, kind, text, cid) {
  s.news ||= {};
  const id = uid();
  s.news[id] = { id, turn: Math.max(1, s.turn || s.resolvedTurn || 1), at: Date.now(), kind, text, cid: cid || null };
  const keys = Object.keys(s.news);
  if (keys.length > CONFIG.news.maxItems) keys.slice(0, keys.length - CONFIG.news.maxItems).forEach((k) => delete s.news[k]);
}
function pushPrivate(s, pid, text) {
  if (!pid) return;
  s.privateNews ||= {};
  if (!s.privateNews[pid]) s.privateNews[pid] = {};
  const id = uid();
  s.privateNews[pid][id] = { id, turn: s.turn, text };
  const keys = Object.keys(s.privateNews[pid]);
  if (keys.length > 25) keys.slice(0, keys.length - 25).forEach((k) => delete s.privateNews[pid][k]);
}
function addEffect(c, kind, withId, turns) {
  c.effects ||= {};
  const id = uid();
  c.effects[id] = { id, kind, with: withId || null, turnsLeft: turns };
}
function effectCount(c, kind) { return list(c.effects).filter((e) => e.kind === kind).length; }
function pushChat(s, msg) {
  s.chat ||= {};
  const id = uid();
  s.chat[id] = { id, at: Date.now(), ...msg };
  const keys = Object.keys(s.chat);
  if (keys.length > CONFIG.chat.maxMessages) keys.slice(0, keys.length - CONFIG.chat.maxMessages).forEach((k) => delete s.chat[k]);
}
function botSay(s, botCountry, otherCountry, category) {
  if (!botCountry || botCountry.owner !== 'bot' || !botCountry.alive) return;
  const phrases = BOT_PHRASES[category] || BOT_PHRASES.unknown;
  const rng = rngOf(s.settings.mapSeed, botCountry.id, category, s.turn, otherCountry?.id || '');
  pushChat(s, { fromCountry: botCountry.id, fromName: botCountry.leaderName, toCountry: otherCountry?.id || null, toPid: otherCountry?.pid || null, text: pick(rng, phrases) });
}

// ---------- События ----------
function eligibleEvents(c) {
  return EVENTS.filter((e) => {
    if (e.when === 'scandal') return (c.scandal || 0) > 0 || c.hasClones;
    if (e.when === 'lowHappy') return c.res.happy < 50;
    if (e.when === 'armyBig') return c.res.army > 55;
    return true;
  });
}
function addPersonalEvent(s, c, rng) {
  const pool = eligibleEvents(c);
  if (!pool.length) return;
  c.pendingEvents ||= {};
  const evt = pick(rng, pool);
  const id = uid();
  c.pendingEvents[id] = { uid: id, eventId: evt.id };
}
function assignEvents(s, rng) {
  for (const c of countriesList(s)) {
    if (!c.alive) continue;
    c.pendingEvents = c.pendingEvents || {};
    if (!Object.keys(c.pendingEvents).length) addPersonalEvent(s, c, rng); // минимум одно личное событие
    if (rng() < CONFIG.events.secondPersonalChance) addPersonalEvent(s, c, rng);
  }
}
function makeWorldEvent(s, rng) {
  if (!s.olympicsDone && rng() < CONFIG.events.olympicsChance) {
    const alive = countriesList(s).filter((c) => c.alive);
    const humans = alive.filter((c) => c.owner === 'human');
    const host = humans.length ? pick(rng, humans) : pick(rng, alive);
    return { uid: uid(), kind: 'olympics', eventId: 'olympics', hostCid: host?.id || null, votes: {}, spectatorVotes: {} };
  }
  const evt = pick(rng, WORLD_EVENTS);
  return { uid: uid(), kind: 'vote', eventId: evt.id, hostCid: null, votes: {}, spectatorVotes: {} };
}
function setupWorldEvents(s, rng) {
  s.worldEvent = makeWorldEvent(s, rng);
  s.worldEvent2 = rng() < CONFIG.events.secondWorldChance ? makeWorldEvent(s, rng) : null;
}
function applyPersonalEvent(s, c, eventId, opt, rng, log) {
  const evt = EVENTS.find((e) => e.id === eventId);
  if (!evt) return;
  const o = evt.options[opt ? 1 : 0] || evt.options[0];
  const cr = c.res;
  const L = (txt) => log.push({ kind: 'event', cid: c.id, text: txt });
  switch (evt.id) {
    case 'refugees':
      if (opt === 0) { cr.influence += 5; cr.happy += 3; cr.gold -= 20; L(`📰 ${c.countryName}: беженцев приняли (${o.label.toLowerCase()}). Мир аплодирует, казна вздохнула.`); }
      else { cr.gold += 10; cr.influence -= 3; L(`📰 ${c.countryName}: беженцев ограничили. Соседи ворчат, бюджет сэкономил.`); }
      break;
    case 'journalist':
      if (opt === 0) {
        if (c.scandal > 0) { cr.influence -= 4; c.scandal = Math.max(0, c.scandal - 1); L(`📰 В ${c.countryName} открыто ответили журналистке. Честность хвалят, но осадок остался.`); }
        else { cr.influence += 5; L(`📰 ${c.countryName}: лидер открыто ответил журналистке. Смело и по-человечески.`); }
      } else if (rng() < 0.55) { cr.happy -= 9; cr.influence -= 3; c.scandal += 1; L(`📰 «Тихо разобраться» не вышло: волнения в ${c.countryName} только громче.`); }
      else { c.scandal = 0; L(`📰 В ${c.countryName} с журналистами «разобрались» тихо. Тема угасла… пока что.`); }
      break;
    case 'strike':
      if (opt === 0) { cr.gold -= 25; cr.happy += 9; L(`✊ Забастовку в ${c.countryName} уладили прибавкой. Народ доволен.`); }
      else { cr.happy -= 11; if (c.gov === 'dictatorship') cr.influence += 2; L(`✊ Забастовку в ${c.countryName} разогнали. Улицы тихие, настроение — нет.`); }
      break;
    case 'epidemic':
      if (opt === 0) { cr.happy += 6; cr.gold -= 15; L(`🦠 В ${c.countryName} ввели карантин и помогли врачам. Все кашляют, но благодарны.`); }
      else { cr.happy -= 7; L(`🦠 В ${c.countryName} эпидемию «решили не замечать». Она заметила.`); }
      break;
    case 'oil':
      if (opt === 0) { cr.gold -= 30; c.res.econLv = (c.res.econLv || 1) + 1; L(`🛢️ В ${c.countryName} вложились в добычу. Доход вырастет.`); }
      else { cr.influence += 7; L(`🛢️ ${c.countryName} потратила находку на пиар. О себе рассказали красиво.`); }
      break;
    case 'meme':
      if (opt === 0) { cr.happy += 6; cr.influence += 2; L(`😂 Мем о правителе ${c.countryName} посмеялись вместе со страной. Рейтинг вырос.`); }
      else { cr.happy -= 5; cr.influence -= 2; L(`😂 Запрет мемов в ${c.countryName} породил ещё больше мемов.`); }
      break;
    case 'parade':
      if (opt === 0) { cr.influence += 4; cr.happy += 4; cr.gold -= 15; L(`🎺 Парад в ${c.countryName}: танки, музыка и гордость.`); }
      else { cr.army = Math.max(0, cr.army - 3); L(`🎖️ В ${c.countryName} парад отменили. Генералы надулись.`); }
      break;
    case 'hack':
      if (opt === 0) { cr.influence += 3; L(`💻 Переписку правителя ${c.countryName} «слили». Он пошутил — и интернет его простил.`); }
      else { cr.influence -= 4; c.scandal += 1; L(`💻 Слив переписки в ${c.countryName} назвали происками соседей. Скандал набирает обороты.`); }
      break;
    case 'earthquake':
      if (opt === 0) { cr.gold -= 25; cr.happy += 8; cr.influence += 4; L(`🌋 ${c.countryName} пережила землетрясение и помогает пострадавшим. Сильно.`); }
      else { cr.happy -= 9; cr.influence -= 3; L(`🌋 После землетрясения в ${c.countryName} люди ждут помощи. Пока — только обещаний.`); }
      break;
    case 'pactOffer': {
      const others = countriesList(s).filter((x) => x.alive && x.id !== c.id);
      if (opt === 0 && others.length) {
        const nb = pick(rng, others);
        addRel(s, c.id, nb.id, 15); addEffect(c, 'pact', nb.id, 3); addEffect(nb, 'pact', c.id, 3);
        cr.influence += 3; L(`🕊️ ${c.countryName} и ${nb.countryName} начали дружить и праздновать вместе.`);
      } else L(`🕊️ ${c.countryName} вежливо отказалась от дружбы. «Нам и так хорошо».`);
      break;
    }
    default: L(`📰 В ${c.countryName}: ${o.label}.`);
  }
  clampRes(c);
}
function resolveWorldEvent(s, we, rng, log) {
  if (!we) return;
  we.votes ||= {}; we.spectatorVotes ||= {};
  const alive = countriesList(s).filter((c) => c.alive);
  if (we.kind === 'olympics') {
    const host = s.countries[we.hostCid];
    s.olympicsDone = true;
    if (host?.alive) {
      host.res.influence += 10; host.res.happy += 6; host.res.gold -= 20;
      addEffect(host, 'olympics', null, 2); host.stats.olympicsHosted = (host.stats.olympicsHosted || 0) + 1;
      clampRes(host);
      log.push({ kind: 'olympics', cid: host.id, text: `🏅 ОЛИМПИЙСКИЕ ИГРЫ в ${host.countryName}! Стадионы, медали и гордость страны. ${host.leaderName} принимает поздравления мира!` });
    }
    return;
  }
  const evt = WORLD_EVENTS.find((e) => e.id === we.eventId) || WORLD_EVENTS[0];
  // голоса ботов и автоматики
  for (const c of alive) {
    if (we.votes[c.id] === undefined && (c.owner === 'bot' || c.automated)) {
      we.votes[c.id] = rng() < 0.5 ? 0 : 1;
    }
  }
  const tally = [0, 0];
  for (const v of Object.values(we.votes || {})) tally[v ? 1 : 0]++;
  if (tally[0] + tally[1] === 0) for (const v of Object.values(we.spectatorVotes || {})) tally[v ? 1 : 0]++;
  const opt = tally[1] > tally[0] ? 1 : 0;
  const label = evt.options[opt].label;
  for (const c of alive) {
    if (evt.id === 'market') { if (opt === 0) { c.res.gold += 15; c.res.influence += 2; } else { c.res.gold -= 20; c.res.happy -= 4; } }
    if (evt.id === 'climate') { if (opt === 0) { c.res.gold -= 15; c.res.influence += 5; c.res.happy += 3; } else { c.res.influence -= 3; c.res.happy -= 2; } }
    if (evt.id === 'pandemic') { if (opt === 0) { c.res.gold -= 20; c.res.happy += 6; } else { c.res.happy -= 6; c.res.gold += 10; } }
    if (evt.id === 'spacerace') { if (opt === 0) { c.res.gold -= 25; c.res.influence += 8; } else c.res.influence -= 2; }
    clampRes(c);
  }
  log.push({ kind: 'world', cid: null, text: `${evt.icon} МИРОВОЕ СОБЫТИЕ «${evt.title.toUpperCase()}»: мир выбрал «${label.toLowerCase()}». ${evt.text}` });
}

// ---------- Предложения (согласие цели) ----------
function applyAcceptedProposal(s, prop, rng, log) {
  const from = s.countries[prop.fromCid], to = s.countries[prop.toCid];
  if (!from?.alive || !to?.alive) return;
  const R = CONFIG.relation;
  const who = `📢 ${from.leaderName} (${from.countryName})`;
  switch (prop.kind) {
    case 'pact':
      addEffect(from, 'pact', to.id, CONFIG.durations.pact); addEffect(to, 'pact', from.id, CONFIG.durations.pact);
      addRel(s, from.id, to.id, R.pact); from.res.influence += CONFIG.influenceGain.pact; to.res.influence += 2;
      from.stats.pacts++; log.push({ kind: 'diplomacy', cid: from.id, text: `🤝 ${who}: заключил мирный договор с ${to.countryName}!` }); break;
    case 'trade':
      addEffect(from, 'trade', to.id, CONFIG.durations.trade); addEffect(to, 'trade', from.id, CONFIG.durations.trade);
      addRel(s, from.id, to.id, R.trade); from.res.influence += CONFIG.influenceGain.trade; from.stats.trades++;
      log.push({ kind: 'diplomacy', cid: from.id, text: `📦 ${who}: торговые пути с ${to.countryName} налажены!` }); botSay(s, to, from, 'trade'); break;
    case 'help':
      to.res.happy += 8; addRel(s, from.id, to.id, R.help); from.res.influence += CONFIG.influenceGain.help; from.stats.good++;
      log.push({ kind: 'diplomacy', cid: from.id, text: `🎁 ${who}: отправил помощь ${to.countryName}. Народ благодарен.` }); clampRes(to); break;
    case 'transfer': {
      const res = tryShiftBorder(s, to.id, from.id, 0.55, false);
      if (res.shifted) { addRel(s, from.id, to.id, 16); from.res.influence += 3; to.res.influence += 4; log.push({ kind: 'diplomacy', cid: to.id, text: `🗺️ ${from.countryName} мирно передала кусок территории ${to.countryName}. Граница сдвинулась!` }); }
      else log.push({ kind: 'diplomacy', cid: to.id, text: `🗺️ Передача территории от ${from.countryName} к ${to.countryName} не состоялась: земли не разделить.` });
      break;
    }
    case 'summit':
      addRel(s, from.id, to.id, R.summit); from.res.influence += CONFIG.influenceGain.summit; to.res.influence += 3; to.res.happy += 2;
      log.push({ kind: 'diplomacy', cid: from.id, text: `✈️ ${who}: встретился на саммите с лидером ${to.countryName}. Руки пожали, камеры щёлкнули.` });
      clampRes(to); break;
    default: break;
  }
  clampRes(from); clampRes(to);
}
function botAcceptsProposal(s, prop, rng) {
  const to = s.countries[prop.toCid];
  if (!to || (to.owner !== 'bot' && !to.automated)) return false;
  const rel = relOf(s.countries[prop.fromCid], to.id);
  const P = to.personality || { diplo: 0.5 };
  switch (prop.kind) {
    case 'pact': return rel > -30 && rng() < 0.35 + P.diplo * 0.5;
    case 'trade': return rel > -20 && rng() < 0.5 + P.diplo * 0.4;
    case 'help': return rng() < 0.65;
    case 'summit': return rel > -20 && rng() < 0.7;
    case 'transfer': return rel > 40 && rng() < 0.3;
    default: return false;
  }
}

// ---------- Боты и автоматика ----------
function botDecide(s, c, rng, allowWar) {
  const alive = countriesList(s).filter((x) => x.alive && x.id !== c.id);
  if (!alive.length) return { majors: [], offers: [] };
  const P = c.personality || { aggro: 0.5, diplo: 0.5, econ: 0.5, sneak: 0.5 };
  const pickTarget = (pred) => { const pool = alive.filter(pred || (() => true)); return pool.length ? pick(rng, pool) : pick(rng, alive); };
  const majors = [], offers = [];
  let gold = c.res.gold;
  const apUse = Math.min(CONFIG.actionPointsPerTurn, c.ap || 0);
  const addMajor = (action, target) => {
    const cost = CONFIG.actionCosts[action] || 0;
    if (gold < cost || majors.length >= apUse) return false;
    gold -= cost;
    const id = uid();
    majors.push({ uid: id, actor: c.id, action, target: target ? target.id : null });
    return true;
  };
  const enemy = alive.find((x) => relOf(c, x.id) < -40);
  const hated = alive.find((x) => relOf(c, x.id) < -25);
  for (let ap = 0; ap < apUse; ap++) {
    const options = [];
    const w = (id, weight) => options.push([id, weight]);
    if (allowWar && enemy && c.res.army > 30) w(rng() < 0.5 ? 'war' : 'specop', 2 + P.aggro * 3);
    if (c.res.army < 45) w('developArmy', 1.5 + P.aggro);
    if (c.res.gold < 90 || rng() < P.econ * 0.5) w('economy', 1.5);
    if (c.res.happy < 45) w('social', 2);
    if (hated) w('sanctions', 1.2);
    if (P.sneak > 0.55 && !c.hasClones && c.res.gold > 90) w('clones', 0.9);
    if (P.sneak > 0.45) w('spy', 1.1);
    const coupTarget = alive.find((x) => (c.spies?.[x.id] || 0) >= 2 && P.sneak > 0.6);
    if (coupTarget) w('coup', 0.8);
    if (alive.some((x) => x.hasClones || x.hasBunker)) w('investigate', 1.2);
    w('decree', 0.7); w('propaganda', 0.8); w('compliment', 0.7);
    let total = options.reduce((a, [, x]) => a + x, 0);
    let roll = rng() * total, chosen = options[0][0];
    for (const [id, weight] of options) { roll -= weight; if (roll <= 0) { chosen = id; break; } }
    const def = ACTIONS[chosen];
    let target = null;
    if (def.needTarget) {
      if (chosen === 'war' || chosen === 'specop') target = enemy || pickTarget((x) => relOf(c, x.id) < 0);
      else if (chosen === 'sanctions') target = hated || pickTarget();
      else if (chosen === 'coup') target = coupTarget || pickTarget();
      else if (chosen === 'spy' || chosen === 'investigate') target = pickTarget((x) => x.owner === 'human' || rng() < 0.4);
      else target = pickTarget((x) => relOf(c, x.id) > -20);
    }
    if (!addMajor(chosen, target)) addMajor('compliment', pickTarget());
  }
  // одно дипломатическое предложение на следующий ход через раз
  if (rng() < 0.25 + P.diplo * 0.55) {
    const kind = pick(rng, ['pact', 'trade', 'trade', 'help', 'summit']);
    const target = pickTarget((x) => relOf(c, x.id) > -25);
    const cost = CONFIG.actionCosts[kind] || 0;
    if (target && gold >= cost) {
      gold -= cost;
      if (kind === 'summit') { /* саммит у бота спишет очко в majors-пуле условно */ }
      const id = uid();
      offers.push({ id, fromCid: c.id, toCid: target.id, kind, status: 'pending', turn: s.turn + 1, fromBot: true });
    }
  }
  return { majors, offers };
}

// ---------- Действия ----------
function battle(s, atk, def, isSpecop, rng, log) {
  const W = CONFIG.war;
  const gp = CONFIG.govWarPower[atk.gov] || 1;
  const pA = (atk.res.army + 12) * gp * (1 + (rng() * 2 - 1) * W.randomSpread);
  const pD = (def.res.army + 14) * (def.hasBunker ? 1.18 : 1) * (1 + (rng() * 2 - 1) * W.randomSpread);
  if (pA > pD) {
    atk.res.army *= (1 - W.attackerLossWin);
    def.res.army *= (1 - W.defenderLossWin);
    atk.res.influence += W.captureInfluence + (isSpecop ? W.specopInfluence : W.warInfluence);
    atk.stats.conquests++;
    const shift = tryShiftBorder(s, atk.id, def.id, 1, true);
    if (shift.eliminated) {
      log.push({ kind: 'war', cid: atk.id, text: `⚔️ ${atk.leaderName} (${atk.countryName}) прорвался вглубь и ПОГЛОТИЛ ${def.countryName}! Страна пала.` });
      // поглощённая страна: её столица-сид переходит победителю визуально (полигон пуст)
    } else if (shift.shifted) {
      log.push({ kind: 'war', cid: atk.id, text: `⚔️ ${atk.leaderName} (${atk.countryName}) ${isSpecop ? 'провёл спецоперацию и откусил' : 'в войне откусил'} кусок территории ${def.countryName}! Теперь у нападающего ${areaPercentOf(s, atk.id).toFixed(1)}% мира.` });
    } else if (shift.protectedEarly) {
      log.push({ kind: 'war', cid: atk.id, text: `⚔️ ${atk.countryName} атаковала ${def.countryName}, но столица устояла — страна ещё слишком живая для финала.` });
    } else {
      log.push({ kind: 'war', cid: atk.id, text: `⚔️ ${atk.countryName} победила ${def.countryName} в поле, но закрепиться на чужой земле не смогла.` });
    }
    if (def.hasBunker && (shift.eliminated || shift.protectedEarly)) def.hasBunker = def.hasBunker && !shift.eliminated;
  } else {
    atk.res.army *= (1 - W.attackerLossLose);
    def.res.army *= (1 - W.defenderLossLose);
    def.res.influence += 3;
    if (isSpecop) { atk.res.influence -= 3; addRel(s, atk.id, def.id, CONFIG.relation.failedSpecopExtra); }
    log.push({ kind: 'war', cid: def.id, text: `🛡️ Атака ${atk.countryName} на ${def.countryName} отбита! ${def.leaderName} празднует, ${atk.leaderName} — потери.` });
  }
  addRel(s, atk.id, def.id, isSpecop ? CONFIG.relation.specop : CONFIG.relation.war);
  clampRes(atk); clampRes(def);
}

function applyAction(s, entry, rng, log) {
  const c = s.countries[entry.actor];
  if (!c || !c.alive) return;
  const t = entry.target ? s.countries[entry.target] : null;
  const def = ACTIONS[entry.action];
  if (!def || def.consent) return;
  if (def.needTarget && (!t || !t.alive || t.id === c.id)) return;
  const who = `📢 ${c.leaderName} (${c.countryName})`;
  const targetName = t ? ` → ${t.countryName}` : '';
  const announce = (extra) => { if (!def.secret) log.push({ kind: 'action', cid: c.id, text: `${who}: ${def.label.toLowerCase()}${targetName}.${extra ? ' ' + extra : ''}` }); };
  const R = CONFIG.relation, G = CONFIG.gains;
  switch (entry.action) {
    case 'compliment':
      addRel(s, c.id, t.id, R.compliment); c.res.influence += CONFIG.influenceGain.compliment; t.res.happy += 2;
      announce('Сказал приятное на весь мир. Приятно!'); clampRes(t); break;
    case 'sanctions':
      addEffect(t, 'sanctions', c.id, CONFIG.durations.sanctions);
      addRel(s, c.id, t.id, R.sanctions); t.res.influence -= 2; c.stats.sanctions++;
      announce('Санкции введены. Бумаги подписаны строго.'); botSay(s, t, c, 'threat'); clampRes(t); break;
    case 'war': case 'specop':
      c.stats.wars++;
      announce(entry.action === 'war' ? 'Война объявлена! Время покажет, кто был прав.' : 'Ничего особенного, обычная прогулка армии.');
      battle(s, c, t, entry.action === 'specop', rng, log);
      if (entry.action === 'war') botSay(s, t, c, 'war');
      break;
    case 'developArmy':
      c.res.army += G.developArmy; c.res.influence += CONFIG.influenceGain.developArmy;
      announce(`Армия усилена: +${G.developArmy}.`); break;
    case 'economy':
      c.res.econLv = (c.res.econLv || 1) + 1; c.res.happy += 2; c.res.influence += CONFIG.influenceGain.economy;
      announce('Заводы гудят, экономика растёт.'); break;
    case 'social':
      c.res.happy += G.socialHappy; announce('Социальная поддержка: народ вздохнул свободнее.'); break;
    case 'propaganda':
      c.res.happy += G.propagandaHappy; c.res.influence += G.propagandaInfluence;
      announce('Пиар-кампания гремит по всем каналам.'); break;
    case 'space':
      c.res.influence += G.spaceInfluence; c.res.happy += G.spaceHappy;
      announce('Наша ракета! Гордость страны — в космосе. 🚀'); break;
    case 'spy': {
      c.stats.spies++;
      const countered = CONFIG.govCounterIntel.includes(t.gov);
      const chance = CONFIG.secrets.spyExposeChance * (countered ? CONFIG.secrets.counterIntelMultiplier : 1);
      if (rng() < chance) {
        c.res.influence -= 4; t.res.influence += 3; t.stats.caughtSpies++; c.scandal += 1;
        addRel(s, c.id, t.id, -20);
        log.push({ kind: 'scandal', cid: t.id, text: `🕵️ Шпиона ${c.countryName} поймали в ${t.countryName}! Скандал века, дипломаты в шоке.` });
      } else {
        (c.spies ||= {})[t.id] = (c.spies[t.id] || 0) + 1;
        pushPrivate(s, c.pid, `🕵️ Шпион в ${t.countryName} добыл досье: армия ≈ ${Math.round(t.res.army)}, казна ≈ ${t.res.gold}, счастье ≈ ${Math.round(t.res.happy)}, территория ≈ ${areaPercentOf(s, t.id).toFixed(1)}% мира.`);
        if (c.owner === 'bot') log.push({ kind: 'secret-ok', cid: c.id, text: `🕵️ В ${t.countryName} что-то готовят. Очень тихо.` });
      }
      break;
    }
    case 'investigate': {
      let found = false;
      if (t.hasClones && rng() < CONFIG.secrets.investigateExposesClones) {
        t.hasClones = false; t.res.influence -= 8; t.scandal += 2; found = true;
        log.push({ kind: 'scandal', cid: c.id, text: `🔍 Расследование ${c.countryName} разоблачило двойников в ${t.countryName}!` });
      }
      if (t.hasBunker && !found && rng() < 0.5) {
        t.hasBunker = false; t.res.influence -= 4; t.scandal += 1; found = true;
        log.push({ kind: 'scandal', cid: c.id, text: `🔍 Журналисты нашли бункер лидера ${t.countryName}. Бункер был красивый, но да.` });
      }
      if (!found && (t.scandal || 0) > 0 && rng() < 0.65) {
        t.scandal = Math.max(0, t.scandal - 1); t.res.influence -= 3; found = true;
        log.push({ kind: 'scandal', cid: c.id, text: `🔍 Расследование ${c.countryName} раскопало старые скандалы ${t.countryName}.` });
      }
      if (!found) {
        if (rng() < 0.4) { c.res.influence -= 2; announce('Расследование против соседа ничего не нашло. Стыдно получилось.'); }
        else announce('Провёл расследование. Пока тихо.');
      }
      c.stats.investigations++; clampRes(t);
      break;
    }
    case 'clones':
      if (!c.hasClones) { c.hasClones = true; c.stats.clonesEver = true; c.res.influence += G.clonesInstantInfluence; }
      break;
    case 'bunker':
      if (!c.hasBunker) c.hasBunker = true;
      break;
    case 'coup': {
      const spies = c.spies?.[t.id] || 0;
      let chance = CONFIG.secrets.coupBaseChance + spies * 0.08 + (t.res.happy < 45 ? 0.12 : 0) + ((t.scandal || 0) > 0 ? 0.12 : 0) - (t.hasBunker ? 0.1 : 0);
      chance = clamp(chance, 0.05, 0.65);
      if (rng() < chance) {
        t.puppetOf = c.id; t.title = c.title; t.leaderName = c.leaderName; t.avatar = c.avatar;
        t.res.happy -= 12; t.res.influence -= 5; t.res.army *= 0.6;
        c.res.influence += 10; c.stats.coups++; addRel(s, c.id, t.id, CONFIG.relation.coupFail);
        log.push({ kind: 'coup', cid: c.id, text: `💥 ПЕРЕВОРОТ в ${t.countryName}! ${c.leaderName} посадил своего человека. Мир в шоке, дворец — в новом хозяине.` });
      } else {
        c.res.influence -= 6; c.scandal += 1; addRel(s, c.id, t.id, CONFIG.relation.coupFail);
        log.push({ kind: 'scandal', cid: t.id, text: `💥 Заговор ${c.countryName} против ${t.countryName} раскрыт! Попытка переворота провалилась громко.` });
      }
      clampRes(t);
      break;
    }
    case 'repress': {
      if ((c.scandal || 0) > 0) {
        if (rng() < 0.65) { c.scandal = 0; c.res.happy -= 3; announce('С журналистами «разобрались». Тишина… подозрительная.'); }
        else { c.scandal += 1; c.res.happy -= 10; c.res.influence -= 3; log.push({ kind: 'riots', cid: c.id, text: `🤐 В ${c.countryName} решили «разобраться» с журналистами — и получили беспорядки. Классика.` }); }
      } else {
        c.res.happy -= 5; c.res.influence -= 2;
        if (rng() < 0.45) { c.scandal += 1; log.push({ kind: 'riots', cid: c.id, text: `🤐 Право ${c.countryName} решили «разобраться» с журналистами на ровном месте. Зачем — теперь разбирается народ.` }); }
        else announce('Журналисты притихли. Пока.');
      }
      break;
    }
    case 'decree': {
      const text = pick(rng, FUNNY_DECREES);
      const roll = rng();
      if (roll < 0.4) { c.res.influence += 6; c.res.happy += 3; }
      else if (roll < 0.7) { c.res.influence += 4; c.res.happy -= 3; }
      else { c.res.influence -= 2; c.res.happy += 6; }
      log.push({ kind: 'decree', cid: c.id, text: `🎪 ${who}: ${text}` });
      break;
    }
    default: break;
  }
  clampRes(c);
}

function upkeep(s, rng, log) {
  const polys = computePolygons(s);
  const total = totalLandArea(s);
  for (const c of countriesList(s)) {
    if (!c.alive) continue;
    const govPer = (CONFIG.govBonus[c.gov] || {}).perTurn || {};
    const pct = ((polys[c.id]?.area || 0) / total) * 100;
    let income = pct * CONFIG.income.basePerAreaPercent * (0.75 + 0.15 * (c.res.econLv || 1));
    income += effectCount(c, 'trade') * CONFIG.income.tradePerTurn;
    income += effectCount(c, 'sanctions') * CONFIG.income.sanctionsPerTurn;
    c.res.gold += Math.round(income) + (govPer.gold || 0);
    c.res.army += govPer.army || 0;
    c.res.influence += govPer.influence || 0;
    if (effectCount(c, 'olympics') > 0) c.res.influence += 2;
    c.res.happy += (55 - c.res.happy) * 0.08 + (govPer.happy || 0);
    if (c.hasClones) {
      c.res.influence += CONFIG.secrets.clonesInfluencePerTurn;
      if (rng() < CONFIG.secrets.clonesCaughtPerTurn) {
        c.hasClones = false; c.res.influence -= 6; c.scandal += 2;
        log.push({ kind: 'scandal', cid: c.id, text: `🎭 Двойников лидера ${c.countryName} рассекретили! Один из них дал интервью.` });
      }
    }
    if (c.res.happy < CONFIG.upkeep.riotBelow) {
      c.res.gold -= 20; c.res.influence -= 4; c.res.happy += 8;
      log.push({ kind: 'riots', cid: c.id, text: `✊ В ${c.countryName} вспыхнули беспорядки. Правительство выпустило пар и обещания.` });
    } else if (c.res.happy > CONFIG.upkeep.goldenAbove && rng() < 0.35) {
      c.res.influence += 2;
      log.push({ kind: 'good', cid: c.id, text: `😊 В ${c.countryName} золотой век: народ счастлив, мир завидует.` });
    }
    if ((c.scandal || 0) > 0 && rng() < 0.22) c.scandal = Math.max(0, c.scandal - 1);
    for (const e of list(c.effects)) { e.turnsLeft--; if (e.turnsLeft <= 0) delete c.effects[e.id]; }
    c.stats.turnsSurvived = (c.stats.turnsSurvived || 0) + 1;
    clampRes(c);
  }
}

// ---------- Очки и финал ----------
export function scoreOf(s, c) {
  const sc = CONFIG.score;
  const pct = areaPercentOf(s, c.id);
  const breakdown = {
    influence: Math.round((c.res.influence || 0) * sc.influence),
    territory: Math.round(pct * sc.territoryPercent),
    army: Math.round((c.res.army || 0) * sc.army),
    happy: Math.round((c.res.happy || 0) * sc.happy),
    gold: Math.round((c.res.gold || 0) * sc.gold),
  };
  breakdown.total = Object.values(breakdown).reduce((a, b) => a + b, 0);
  return breakdown;
}
function assignEpithets(s) {
  const cs = countriesList(s);
  const maxBy = (fn) => cs.reduce((best, c) => (fn(c) > fn(best) ? c : best), cs[0]);
  const golden = maxBy((c) => c.stats.conquests || 0);
  const peacemaker = maxBy((c) => (c.stats.pacts || 0) + (c.stats.trades || 0) + (c.stats.good || 0));
  const spyMaster = maxBy((c) => c.stats.spies || 0);
  for (const c of cs) {
    if (!c.alive) c.epithet = '💀 Пал, но красиво';
    else if (c.id === golden.id && (c.stats.conquests || 0) >= 2) c.epithet = '👑 Мировой гегемон';
    else if (c.id === spyMaster.id && (c.stats.spies || 0) >= 3) c.epithet = '🕵️ Шпиономастер';
    else if (c.stats.clonesEver) c.epithet = '🎭 Король двойников';
    else if (c.id === peacemaker.id && (c.stats.wars || 0) === 0) c.epithet = '🕊️ Миротворец';
    else if (c.res.happy >= 72) c.epithet = '😊 Народный любимец';
    else c.epithet = '🎲 Игрок настроения';
    c.score = scoreOf(s, c);
  }
  const alive = cs.filter((c) => c.alive);
  const pool = alive.length ? alive : cs;
  s.winnerId = pool.reduce((best, c) => (c.score.total > best.score.total ? c : best), pool[0])?.id || null;
  for (const c of cs) if (c.id === s.winnerId && c.alive) c.epithet = '🏆 ' + c.epithet;
}

// ---------- Фазы ----------
function setupPlanning(s, now, rng) {
  s.phase = 'planning';
  const st = settingsOf(s);
  s.phaseDeadline = st.turnSeconds > 0 ? now + st.turnSeconds * 1000 : null;
  for (const c of countriesList(s)) {
    if (!c.alive) continue;
    c.ap = Math.min(CONFIG.actionPointsCap, (c.ap || 0) + CONFIG.actionPointsPerTurn);
    c.pendingEvents = {};
    c.offersMade = {};
  }
  s.queue = {};
  s.eventChoices = {};
  s.spectatorVotes = {};
  s.proposals = s.carryProposals || {};
  s.carryProposals = {};
  for (const p of Object.values(s.players || {})) { p.readyNext = false; p.donePlanning = false; }
  assignEvents(s, rng);
  setupWorldEvents(s, rng);
}
function resolveTurn(s, now) {
  if (s.phase !== 'planning') return;
  const turn = s.turn;
  const st = settingsOf(s);
  const rng = rngOf(s.settings.mapSeed, 'resolve', turn);
  const log = [];
  // 0. активность и автоматика
  const halfMiss = Math.floor(st.totalTurns / 2);
  for (const c of countriesList(s)) {
    if (c.owner !== 'human' || !c.alive) continue;
    if (c.lastActiveTurn === turn) c.missedTurns = 0;
    else {
      c.missedTurns = (c.missedTurns || 0) + 1;
      if (c.missedTurns > halfMiss && !c.automated) {
        c.automated = true;
        log.push({ kind: 'system', cid: c.id, text: `🤖 ${c.countryName} слишком долго молчала и перешла под управление автоматики.` });
      }
    }
  }
  // 1. предложения людей: принятые применяем, висящие — авто-решение ботов или истекают
  for (const prop of list(s.proposals)) {
    const from = s.countries[prop.fromCid];
  const to = s.countries[prop.toCid];
    if (!from?.alive || !to?.alive) continue;
    if (prop.status === 'accepted') { applyAcceptedProposal(s, prop, rng, log); continue; }
    if (prop.status === 'rejected') {
      if (prop.kind === 'help') from.res.gold += CONFIG.actionCosts.help || 0;
      log.push({ kind: 'diplomacy', cid: to.id, text: `🙅 ${to.countryName} отклонила предложение (${ACTIONS[prop.kind]?.short || prop.kind}) от ${from.countryName}.` });
      continue;
    }
    // pending
    let accept = false;
    if (to.owner === 'bot' || to.automated) accept = botAcceptsProposal(s, prop, rng);
    else if (prop.kind === 'help') { /* человек не ответил — помощь не уходит */ accept = false; }
    if (accept) applyAcceptedProposal(s, prop, rng, log);
    else {
      if (prop.kind === 'help') from.res.gold += CONFIG.actionCosts.help || 0;
      if (to.owner === 'bot' || to.automated) log.push({ kind: 'diplomacy', cid: to.id, text: `🙅 ${to.countryName} не приняла предложение (${ACTIONS[prop.kind]?.short || prop.kind}) от ${from.countryName}.` });
    }
  }
  s.proposals = {};
  // 2. мировые события
  resolveWorldEvent(s, s.worldEvent, rng, log);
  if (s.worldEvent2) resolveWorldEvent(s, s.worldEvent2, rng, log);
  // 3. личные события
  for (const c of countriesList(s)) {
    if (!c.alive) continue;
    for (const pe of list(c.pendingEvents)) {
      const key = c.id + ':' + pe.uid;
      const choice = s.eventChoices[key];
      let opt;
      if (choice) opt = choice.opt;
      else if (c.owner === 'bot' || c.automated) opt = rng() < 0.55 ? 0 : 1;
      else {
        const specVotes = list(s.spectatorVotes[key]);
        if (specVotes.length) {
          const tally1 = specVotes.filter((v) => v.opt === 1).length;
          opt = tally1 > specVotes.length / 2 ? 1 : 0;
          log.push({ kind: 'event', cid: c.id, text: `👀 Зрители подсказали ${c.countryName} решение события.` });
        } else { opt = c.timeoutPolicy === 'pass' ? 0 : 0; }
      }
      applyPersonalEvent(s, c, pe.eventId, opt, rng, log);
    }
    c.pendingEvents = {};
  }
  // 4. действия людей + ботов/автоматики
  const actions = list(s.queue);
  const newOffers = {};
  for (const c of countriesList(s)) {
    if (!c.alive) continue;
    const isBot = c.owner === 'bot';
    const isAuto = c.owner === 'human' && c.automated;
    const isInactive = c.owner === 'human' && !c.automated && c.lastActiveTurn !== turn;
    if (isBot || isAuto) {
      const allowWar = isBot ? true : (c.timeoutPolicy === 'smart' && c.allowWar);
      const dec = botDecide(s, c, rng, allowWar || isBot);
      c.ap = Math.max(0, (c.ap || 0) - dec.majors.length);
      for (const m of dec.majors) { c.res.gold -= CONFIG.actionCosts[m.action] || 0; }
      actions.push(...dec.majors);
      for (const o of dec.offers) { newOffers[o.id] = o; c.res.gold -= CONFIG.actionCosts[o.kind] || 0; }
      clampRes(c);
    } else if (isInactive && c.timeoutPolicy === 'safe') {
      const cost = CONFIG.actionCosts.economy || 0;
      if (c.res.gold >= cost && (c.ap || 0) > 0) {
        c.res.gold -= cost; c.ap -= 1;
        actions.push({ uid: uid(), actor: c.id, action: c.res.army < 35 ? 'developArmy' : 'economy', target: null });
      }
    } else if (isInactive && c.timeoutPolicy === 'smart') {
      const dec = botDecide(s, c, rng, !!c.allowWar);
      // умная автоматика без войны, если не разрешено: фильтруем боевые
      const filtered = c.allowWar ? dec.majors : dec.majors.filter((m) => !['war', 'specop', 'coup'].includes(m.action));
      c.ap = Math.max(0, (c.ap || 0) - filtered.length);
      for (const m of filtered) c.res.gold -= CONFIG.actionCosts[m.action] || 0;
      actions.push(...filtered);
      clampRes(c);
    }
  }
  if (Object.keys(newOffers).length) s.carryProposals = { ...(s.carryProposals || {}), ...newOffers };
  const shuffled = shuffle(rng, actions);
  for (const a of shuffled) applyAction(s, a, rng, log);
  // 5. содержание
  upkeep(s, rng, log);
  if (!log.length) log.push({ kind: 'quiet', cid: null, text: '📰 Тихий ход: никто ничего особенного не сделал. Подозрительно тихо.' });
  for (const item of log) pushNews(s, item.kind, item.text, item.cid);
  s.resolvedTurn = turn;
  s.phase = 'results';
  s.phaseDeadline = now + CONFIG.resultsSeconds * 1000;
  s.queue = {};
  s.eventChoices = {}; s.spectatorVotes = {};
  s.worldEvent = null; s.worldEvent2 = null;
}
function advanceFromResults(s, now) {
  if (s.phase !== 'results') return;
  const st = settingsOf(s);
  if (s.resolvedTurn >= st.totalTurns) {
    s.phase = 'finished'; s.finishedAt = now; s.phaseDeadline = null;
    assignEpithets(s);
    const w = s.countries[s.winnerId];
    if (w) pushNews(s, 'final', `🏆 Победитель мира: ${w.leaderName} (${w.countryName})! ${w.epithet}`, w.id);
  } else {
    s.turn = s.resolvedTurn + 1;
    setupPlanning(s, now, rngOf(s.settings.mapSeed, 'events', s.turn));
    pushNews(s, 'system', `📜 Ход ${s.turn} из ${st.totalTurns} начался!`, null);
  }
}
function hasBlockers(s, c) {
  // личные события без выбора
  for (const pe of list(c.pendingEvents)) {
    if (!s.eventChoices?.[c.id + ':' + pe.uid]) return true;
  }
  // входящие предложения без ответа
  if (list(s.proposals).some((p) => p.toCid === c.id && p.status === 'pending')) return true;
  // мировое событие без голоса
  for (const we of [s.worldEvent, s.worldEvent2]) {
    if (we && we.kind === 'vote' && we.votes?.[c.id] === undefined) return true;
  }
  return false;
}
function allHumansDone(s) {
  const humans = countriesList(s).filter((c) => c.alive && c.owner === 'human' && !c.automated);
  if (!humans.length) return false;
  return humans.every((c) => {
    const readyAction = (c.ap || 0) <= 0 || !!s.players?.[c.pid]?.donePlanning;
    return readyAction && !hasBlockers(s, c);
  });
}
function allHumansReady(s) {
  const ps = playersList(s).filter((p) => p.countryId && s.countries[p.countryId]?.alive && !s.countries[p.countryId]?.automated);
  return ps.length > 0 && ps.every((p) => p.readyNext);
}

// ---------- Старт партии ----------
function startGame(s, now) {
  const st = settingsOf(s);
  const humans = playersList(s);
  const total = Math.max(st.totalCountries, humans.length);
  const rng = rngOf(st.mapSeed, 'start');
  const metas = [];
  const countryByPid = {};
  humans.forEach((p, i) => {
    const cid = 'c' + (i + 1);
    if (!p.profile) p.profile = randomProfile(rng, p.nick);
    metas.push({ id: cid, gov: GOV_IDS.includes(p.profile.gov) ? p.profile.gov : 'democracy' });
    countryByPid[p.id] = cid;
  });
  const botsMeta = [];
  const botPool = shuffle(rng, BOT_LEADERS);
  for (let i = 0; i < total - humans.length; i++) {
    const cid = 'c' + (humans.length + i + 1);
    const b = botPool[i % botPool.length];
    const gov = pick(rng, GOV_IDS);
    metas.push({ id: cid, gov });
    botsMeta.push({ id: cid, leader: b.leader, country: b.country, gov });
  }
  const world = generateWorld(st.mapSeed, metas);
  s.land = world.land;
  s.countries = {};
  metas.forEach((m, idx) => {
    const bot = botsMeta.find((b) => b.id === m.id);
    const human = humans.find((p) => countryByPid[p.id] === m.id);
    const prof = human ? human.profile : null;
    const govCustom = sanitizeGovCustom(isBotPlayer(bot) ? null : prof?.govCustom, m.gov);
    const names = isBotPlayer(bot) ? bot.leader : cleanStr(((prof?.leaderFirst || '') + ' ' + (prof?.leaderLast || '') + ' ' + (prof?.leaderPatronymic || '')).trim() || human?.nick || 'Правитель', 48);
    const leaderName = cleanStr(`${govCustom.title} ${names}`, 56);
    const countryName = isBotPlayer(bot) ? bot.country : cleanStr(prof?.countryName || ((human?.nick || 'Страна') + 'ия'), 32);
    const capitalName = isBotPlayer(bot) ? pick(rng, CAPITAL_NAMES) : cleanStr(prof?.capitalName || CAPITAL_NAMES[idx % CAPITAL_NAMES.length], 28);
    const startRes = { ...CONFIG.start, econLv: 1 };
    const gb = (CONFIG.govBonus[m.gov] || {}).start || {};
    for (const [k, v] of Object.entries(gb)) if (k in startRes) startRes[k] += v;
    const seedPos = world.seedOf[m.id];
    s.countries[m.id] = {
      id: m.id, idx, owner: isBotPlayer(bot) ? 'bot' : 'human', pid: human ? human.id : null,
      nick: human ? human.nick : null, realName: human ? (human.realName || '') : '',
      leaderName, namesOnly: names, title: govCustom.title, countryName, capitalName, gov: m.gov, govCustom,
      timeoutPolicy: govCustom.timeoutPolicy, allowWar: govCustom.allowWar,
      avatar: isBotPlayer(bot) ? randomAvatar(rng) : sanitizeAvatar(prof?.avatar),
      flag: isBotPlayer(bot) ? randomFlag(rng) : sanitizeFlag(prof?.flag),
      color: isBotPlayer(bot) ? '#9aa5b1' : COUNTRY_COLORS[idx % COUNTRY_COLORS.length],
      personality: isBotPlayer(bot) ? { aggro: rng(), diplo: rng(), econ: rng(), sneak: rng() } : null,
      mapBlob: seedPos.blob, mapX: seedPos.x, mapY: seedPos.y,
      res: startRes, ap: 0, alive: true, automated: false, missedTurns: 0, lastActiveTurn: 0,
      relations: {}, effects: {}, spies: {}, pendingEvents: {}, offersMade: {},
      hasClones: false, hasBunker: false, scandal: 0, puppetOf: null,
      stats: { wars: 0, pacts: 0, trades: 0, sanctions: 0, good: 0, spies: 0, caughtSpies: 0, investigations: 0, conquests: 0, clonesEver: false, coups: 0, olympicsHosted: 0, turnsSurvived: 0 },
      epithet: null, score: null,
    };
    clampRes(s.countries[m.id]);
  });
  function isBotPlayer(bot) { return !!bot; }
  for (const c of countriesList(s)) for (const o of countriesList(s)) if (o.id !== c.id) c.relations[o.id] = 0;
  for (const p of humans) p.countryId = countryByPid[p.id];
  s.turn = 1; s.resolvedTurn = 0; s.startedAt = now;
  s.news = {}; s.privateNews = {}; s.chat = s.chat || {}; s.proposals = {}; s.carryProposals = {};
  s.olympicsDone = false;
  pushNews(s, 'system', `🌍 Мир создан! ${countriesList(s).length} стран, ${humans.length} игроков и почётные боты. Ход 1 — вперёд!`, null);
  setupPlanning(s, now, rngOf(st.mapSeed, 'events', 1));
  return true;
}

// ---------- Reducer ----------
// Firebase не хранит пустые объекты/массивы: после чтения их ключей может не быть.
// Нормализуем состояние в начале каждой транзакции, чтобы движок не падал на undefined.
function normalizeState(s) {
  s.players ||= {}; s.countries ||= {}; s.land ||= {}; s.queue ||= {};
  s.chat ||= {}; s.news ||= {}; s.privateNews ||= {};
  s.proposals ||= {}; s.carryProposals ||= {};
  s.eventChoices ||= {}; s.spectatorVotes ||= {};
  for (const we of [s.worldEvent, s.worldEvent2]) {
    if (we) { we.votes ||= {}; we.spectatorVotes ||= {}; }
  }
  for (const prop of Object.values(s.proposals)) prop.status ||= 'pending';
  s.settings = { totalTurns: CONFIG.defaults.totalTurns, turnSeconds: CONFIG.defaults.turnSeconds, totalCountries: CONFIG.defaults.totalCountries, mapSeed: 777, ...(s.settings || {}) };
  for (const p of Object.values(s.players)) {
    p.profileComplete = !!p.profileComplete;
    p.readyNext = !!p.readyNext;
    p.donePlanning = !!p.donePlanning;
    if (p.profile) {
      p.profile.avatar = sanitizeAvatar(p.profile.avatar);
      p.profile.flag = sanitizeFlag(p.profile.flag);
      p.profile.govCustom = sanitizeGovCustom(p.profile.govCustom, p.profile.gov);
    }
  }
  const defaultStats = { wars: 0, pacts: 0, trades: 0, sanctions: 0, good: 0, spies: 0, caughtSpies: 0, investigations: 0, conquests: 0, clonesEver: false, coups: 0, olympicsHosted: 0, turnsSurvived: 0 };
  for (const c of Object.values(s.countries)) {
    c.relations ||= {}; c.effects ||= {}; c.spies ||= {};
    c.pendingEvents ||= {}; c.offersMade ||= {};
    c.res = { ...CONFIG.start, econLv: 1, ...(c.res || {}) };
    c.stats = { ...defaultStats, ...(c.stats || {}) };
    c.avatar = sanitizeAvatar(c.avatar);
    c.flag = sanitizeFlag(c.flag);
    c.govCustom = sanitizeGovCustom(c.govCustom, c.gov);
    c.alive = c.alive !== false;
    if (!TIMEOUT_POLICIES.some((t) => t.id === c.timeoutPolicy)) c.timeoutPolicy = c.govCustom?.timeoutPolicy || TIMEOUT_POLICIES[0]?.id || 'safe';
    c.ap = c.ap || 0;
    c.missedTurns = c.missedTurns || 0;
    c.lastActiveTurn = c.lastActiveTurn || 0;
  }
  return s;
}
function markActive(s, c) { if (c) c.lastActiveTurn = s.turn; }
export function reduce(room, action, now) {
  if (!room || !action || !action.type) return undefined;
  const s = normalizeState(JSON.parse(JSON.stringify(room)));
  switch (action.type) {
    case 'join': {
      const pid = cleanStr(action.pid, 40);
      const nick = cleanStr(action.nick, 20);
      if (!pid || !nick) return undefined;
      if (!s.players[pid]) {
        s.players[pid] = { id: pid, nick, realName: cleanStr(action.realName, 24), joinedAt: now, profile: null, profileComplete: false, countryId: null, readyNext: false };
      } else {
        s.players[pid].nick = nick;
        s.players[pid].realName = cleanStr(action.realName ?? s.players[pid].realName, 24);
      }
      return s;
    }
    case 'setProfile': {
      const p = s.players[action.pid];
      if (!p || s.phase !== 'lobby') return undefined;
      const prof = action.profile || {};
      const gov = GOV_IDS.includes(prof.gov) ? prof.gov : 'democracy';
      p.profile = {
        leaderFirst: cleanStr(prof.leaderFirst, 20),
        leaderLast: cleanStr(prof.leaderLast, 24),
        leaderPatronymic: cleanStr(prof.leaderPatronymic, 24),
        countryName: cleanStr(prof.countryName, 28),
        capitalName: cleanStr(prof.capitalName, 28),
        gov,
        govCustom: sanitizeGovCustom(prof.govCustom, gov),
        avatar: sanitizeAvatar(prof.avatar),
        flag: sanitizeFlag(prof.flag),
      };
      p.profileComplete = !!(p.profile.leaderFirst && p.profile.countryName);
      if (action.nick) p.nick = cleanStr(action.nick, 20) || p.nick;
      if (action.realName !== undefined) p.realName = cleanStr(action.realName, 24);
      return s;
    }
    case 'setTimeoutPolicy': {
      const c = humanCountry(s, action.pid);
      if (!c) return undefined;
      if (TIMEOUT_POLICIES.some((t) => t.id === action.policy)) c.timeoutPolicy = action.policy;
      if (action.allowWar !== undefined) c.allowWar = !!action.allowWar;
      return s;
    }
    case 'setSettings': {
      if (!isHost(s, action.pid) || s.phase !== 'lobby') return undefined;
      const st = settingsOf(s);
      const upd = action.settings || {};
      if (CONFIG.turnsOptions.includes(Number(upd.totalTurns))) st.totalTurns = Number(upd.totalTurns);
      if (CONFIG.turnSecondsOptions.includes(Number(upd.turnSeconds))) st.turnSeconds = Number(upd.turnSeconds);
      if (CONFIG.countriesOptions.includes(Number(upd.totalCountries))) st.totalCountries = Number(upd.totalCountries);
      if (upd.mapSeed !== undefined && Number.isFinite(Number(upd.mapSeed))) st.mapSeed = Math.floor(Number(upd.mapSeed));
      s.settings = st;
      return s;
    }
    case 'start': {
      if (!isHost(s, action.pid) || s.phase !== 'lobby') return undefined;
      if (!Object.keys(s.players).length) return undefined;
      return startGame(s, now) ? s : undefined;
    }
    case 'submitAction': {
      if (s.phase !== 'planning') return undefined;
      s.queue ||= {}; s.proposals ||= {};
      const c = humanCountry(s, action.pid);
      if (!c || !c.alive || c.automated) return undefined;
      const def = ACTIONS[action.action];
      if (!def) return undefined;
      if (s.phaseDeadline && now > s.phaseDeadline) return undefined;
      let target = null;
      if (def.needTarget) {
        target = s.countries[action.targetId];
        if (!target || !target.alive || target.id === c.id) return undefined;
      }
      const cost = CONFIG.actionCosts[action.action] || 0;
      if (c.res.gold < cost) return undefined;
      if (def.ap) {
        if ((c.ap || 0) <= 0) return undefined;
        c.ap -= 1;
      }
      c.res.gold -= cost;
      markActive(s, c);
      if (def.consent) {
        c.offersMade = c.offersMade || {};
        const dupKey = action.action + ':' + (target ? target.id : '');
        if (c.offersMade[dupKey]) { c.res.gold += cost; if (def.ap) c.ap += 1; return undefined; }
        const offersCount = Object.keys(c.offersMade).length;
        if (offersCount >= CONFIG.proposalsPerTurn) { c.res.gold += cost; if (def.ap) c.ap += 1; return undefined; }
        c.offersMade[dupKey] = true;
        const id = uid();
        s.proposals[id] = { id, fromCid: c.id, toCid: target.id, kind: action.action, status: 'pending', turn: s.turn };
        if (allHumansDone(s)) resolveTurn(s, now);
        return s;
      }
      const id = uid();
      s.queue[id] = { uid: id, actor: c.id, action: action.action, target: target ? target.id : null };
      if (allHumansDone(s)) resolveTurn(s, now);
      return s;
    }
    case 'respondProposal': {
      if (s.phase !== 'planning') return undefined;
      const prop = s.proposals[action.proposalId];
      if (!prop || prop.status !== 'pending') return undefined;
      const myCountry = humanCountry(s, action.pid);
      if (!myCountry || myCountry.id !== prop.toCid) return undefined;
      prop.status = action.accept ? 'accepted' : 'rejected';
      prop.decidedBy = action.pid;
      markActive(s, myCountry);
      if (allHumansDone(s)) resolveTurn(s, now);
      return s;
    }
    case 'chooseEvent': {
      if (s.phase !== 'planning') return undefined;
      const c = humanCountry(s, action.pid);
      const pe = c?.pendingEvents?.[action.eventUid];
      if (!c || !pe) return undefined;
      s.eventChoices ||= {};
      s.eventChoices[c.id + ':' + pe.uid] = { opt: action.opt ? 1 : 0, at: now };
      markActive(s, c);
      if (allHumansDone(s)) resolveTurn(s, now);
      return s;
    }
    case 'spectatorVoteEvent': {
      if (s.phase !== 'planning') return undefined;
      const p = s.players[action.pid];
      if (!p) return undefined;
      const owner = humanCountry(s, action.pid);
      if (owner && action.countryId === owner.id) return undefined;
      const key = action.countryId + ':' + action.eventUid;
      s.spectatorVotes ||= {};
      if (!s.spectatorVotes[key]) s.spectatorVotes[key] = {};
      s.spectatorVotes[key][action.pid] = { pid: action.pid, opt: action.opt ? 1 : 0, at: now };
      return s;
    }
    case 'voteWorld': {
      if (s.phase !== 'planning') return undefined;
      const we = action.second ? s.worldEvent2 : s.worldEvent;
      if (!we || we.kind !== 'vote') return undefined;
      const c = humanCountry(s, action.pid);
      if (c) {
        if (!c.alive || c.automated) return undefined;
        we.votes = we.votes || {};
        we.votes[c.id] = action.opt ? 1 : 0;
        markActive(s, c);
        if (allHumansDone(s)) resolveTurn(s, now);
      } else {
        we.spectatorVotes = we.spectatorVotes || {};
        we.spectatorVotes[action.pid] = action.opt ? 1 : 0;
      }
      return s;
    }
    case 'chat': {
      const text = cleanStr(action.text, CONFIG.chat.maxLen);
      if (!text) return undefined;
      const fromPlayer = s.players[action.pid];
      if (!fromPlayer) return undefined;
      const myCountry = s.countries[fromPlayer.countryId];
      const toCountry = action.toCountryId ? s.countries[action.toCountryId] : null;
      pushChat(s, {
        fromPid: action.pid, fromCountry: myCountry?.id || null,
        fromName: myCountry ? myCountry.leaderName : fromPlayer.nick,
        toCountry: toCountry ? toCountry.id : null, toPid: toCountry?.pid || null,
        text,
      });
      if (toCountry && toCountry.owner === 'bot') {
        const low = text.toLowerCase();
        let cat = 'unknown';
        for (const [kw, k] of BOT_KEYWORDS) if (low.includes(kw)) { cat = k; break; }
        if (cat === 'threat' && /войн/.test(low)) cat = 'war';
        botSay(s, toCountry, myCountry, cat);
      }
      return s;
    }
    case 'finishPlanning': {
      if (s.phase !== 'planning') return undefined;
      const p = s.players[action.pid];
      const c = humanCountry(s, action.pid);
      if (!p || !c) return undefined;
      p.donePlanning = true;
      markActive(s, c);
      if (allHumansDone(s)) resolveTurn(s, now);
      return s;
    }
    case 'hostEndPlanning': {
      if (s.phase !== 'planning' || !isHost(s, action.pid)) return undefined;
      resolveTurn(s, now);
      return s;
    }
    case 'tutorialDone': {
      const p = s.players[action.pid];
      if (!p) return undefined;
      p.tutorialDone = true;
      return s;
    }
    case 'readyNext': {
      if (s.phase !== 'results') return undefined;
      const p = s.players[action.pid];
      if (!p) return undefined;
      p.readyNext = action.ready !== false;
      if (allHumansReady(s)) advanceFromResults(s, now);
      return s;
    }
    case 'tick': {
      let changed = false;
      if (s.phase === 'planning') {
        if (s.phaseDeadline && now >= s.phaseDeadline) { resolveTurn(s, now); changed = true; }
        else if (allHumansDone(s)) { resolveTurn(s, now); changed = true; }
      } else if (s.phase === 'results') {
        if ((s.phaseDeadline && now >= s.phaseDeadline) || allHumansReady(s)) { advanceFromResults(s, now); changed = true; }
      }
      return changed ? s : undefined;
    }
    case 'rematch': {
      if (!isHost(s, action.pid) || s.phase !== 'finished') return undefined;
      const keepPlayers = s.players;
      const keepSettings = settingsOf(s);
      const fresh = initialRoom(s.code, s.hostId, s.createdAt, { ...keepSettings, mapSeed: Math.floor(now % 100000) });
      fresh.players = keepPlayers;
      for (const p of Object.values(fresh.players)) { p.countryId = null; p.readyNext = false; }
      return fresh;
    }
    case 'backToLobby': {
      if (!isHost(s, action.pid) || s.phase !== 'finished') return undefined;
      return reduce(room, { type: 'rematch', pid: action.pid }, now);
    }
    default: return undefined;
  }
}
export { GOVS, GOV_IDS };
{ GOVS, GOV_IDS };
