// APP — интерфейс «Мирового беспредела»: лендинг, лобби, мастер правителя,
// кабинет, карта, чат, новости, финал. Один экран на всех устройствах (#/room/КОД).

import { CONFIG } from './config.js';
import {
  GOVS, GOV_IDS, GOV_CUSTOM_NOTES, CROWN_FORMS, CROWN_GEMS, TIMEOUT_POLICIES,
  ACTIONS, ACTION_CATEGORIES, EVENTS, WORLD_EVENTS, OFFICE_DECOR,
  COUNTRY_NAME_PARTS, CAPITAL_NAMES, advisorTip, TUTORIAL_STEPS, HELP_TOPICS,
} from './data.js';
import {
  reduce, initialRoom, settingsOf, playersList, countriesList, humanCountry, isHost,
  computePolygons, totalLandArea, areaPercentOf, scoreOf, sanitizeGovCustom, randomProfile, suggestedCountries, list, cleanStr, rngOf, uid,
} from './engine.js';
import {
  avatarSvg, flagSvg, crownForCountry, sanitizeAvatar, sanitizeFlag,
  DEFAULT_AVATAR, DEFAULT_FLAG, GENDERS, SKINS, HAIR_STYLES, HAIR_COLORS, EYE_STYLES, EYE_COLORS,
  EAR_STYLES, NOSE_STYLES, MOUTH_STYLES, FACIAL_HAIR, FEATURES, TOP_STYLES, TOP_COLORS,
  BOTTOM_STYLES, BOTTOM_COLORS, HAT_STYLES, HAT_COLORS, GLASSES_STYLES, GLASSES_COLORS,
  EARRING_STYLES, NECK_STYLES, NECK_COLORS, FLAG_SHAPES,
} from './visuals.js';
import { createStore } from './store.js';

const appEl = document.getElementById('app');
const modalEl = document.getElementById('modal');
const toastEl = document.getElementById('toast');

let store = null, code = null, room = null, unsub = null, subToken = 0;
let missingTimer = null, roomMissing = false, toastTimer = null, tickBusy = false;
let pid = sessionStorage.getItem('wg_pid');
if (!pid) {
  pid = 'p' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-3);
  sessionStorage.setItem('wg_pid', pid);
}

const ui = {
  tab: 'office',
  nick: localStorage.getItem('wg_name') || '',
  realName: localStorage.getItem('wg_real') || '',
  joinCode: '',
  showEditor: false,
  draft: null,
  draftStep: 1,
  flagLayerIdx: 0,
  modal: null,
  chatDraft: '',
  chatTo: '',
  lastReadChatAt: 0,
};

function esc(s) { return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show', 2400), 2400);
}
function qrSvg(url) {
  if (typeof window.qrcode !== 'function') return '';
  try { const qr = window.qrcode(0, 'M'); qr.addData(url); qr.make(); return qr.createSvgTag(4, 2); } catch { return ''; }
}
const myPlayer = () => (room && pid ? room.players?.[pid] || null : null);
const myCountry = () => humanCountry(room, pid);
const clone = (v) => JSON.parse(JSON.stringify(v));
const getDeep = (o, path) => path.split('.').reduce((a, k) => (a == null ? undefined : a[k]), o);
function setDeep(o, path, val) { const ks = path.split('.'); let cur = o; ks.slice(0, -1).forEach((k) => { cur = cur[k]; }); cur[ks[ks.length - 1]] = val; }

function crownFromDraft(d) {
  if (!d || d.gov !== 'monarchy') return null;
  const gc = d.govCustom || {};
  return { form: gc.crownForm || 'classic', color: gc.crownColor || '#f6c343', gem: gc.gem || 'ruby', gemColor: gc.gemColor };
}
function avatarForCountry(c, cls = '') { return c ? avatarSvg(c.avatar, crownForCountry(c), cls) : '👤'; }
function titleOfGov(gov) { return GOVS[gov]?.label || gov; }

// ---------- Хранилище и маршруты ----------
function randomRoomCode() {
  let s = CONFIG.roomCodePrefix;
  for (let i = 0; i < CONFIG.roomCodeLen; i++) s += CONFIG.roomCodeAlphabet[Math.floor(Math.random() * CONFIG.roomCodeAlphabet.length)];
  return s;
}
function urlSettings() {
  const q = new URLSearchParams(location.search);
  const st = {};
  if (q.get('seed')) st.mapSeed = parseInt(q.get('seed'), 10) || undefined;
  if (q.get('turns')) st.totalTurns = Number(q.get('turns'));
  if (q.get('sec')) st.turnSeconds = Number(q.get('sec'));
  if (q.get('countries')) st.totalCountries = Number(q.get('countries'));
  return st;
}
async function createRoom() {
  for (let i = 0; i < 6; i++) {
    const c = randomRoomCode();
    const now = store.now();
    try {
      const res = await store.transact(c, (cur) => (cur && cur.kind === 'world-game' ? undefined : initialRoom(c, pid, now, urlSettings())));
      if (res && res.committed && res.snapshot && res.snapshot.createdAt === now) return c;
    } catch (err) { console.error('Не удалось создать комнату:', err); }
  }
  return null;
}
function detach() {
  subToken++;
  if (missingTimer) { clearTimeout(missingTimer); missingTimer = null; }
  if (unsub) { try { unsub(); } catch { /* ignore */ } unsub = null; }
  code = null; room = null; roomMissing = false;
}
async function dispatch(action) {
  if (!store || !code) return { committed: false };
  try {
    return await store.transact(code, (cur) => (cur ? reduce(cur, action, store.now()) : undefined));
  } catch (err) {
    console.error('Ошибка действия', action.type, err);
    const loc = (String(err?.stack || '').match(/[\w-]+\.js:\d+:\d+/) || [''])[0];
    toast(`Что-то пошло не так: ${String(err?.message || err).slice(0, 90)}${loc ? ' · ' + loc : ''}`);
    return { committed: false };
  }
}
async function subscribeRoom(c) {
  detach();
  const my = subToken;
  code = c; room = null; roomMissing = false;
  missingTimer = setTimeout(() => { if (my === subToken && !room) { roomMissing = true; render(); } }, 3000);
  render();
  let un;
  try {
    un = await store.subscribe(c, (state) => {
      if (my !== subToken) return;
      room = state || null;
      if (room) {
        roomMissing = false;
        if (missingTimer) { clearTimeout(missingTimer); missingTimer = null; }
        // автоподключение после формы на лендинге
        try {
          const pending = JSON.parse(sessionStorage.getItem('wg_pending') || 'null');
          if (pending && pending.code === c && !room.players?.[pid]) {
            sessionStorage.removeItem('wg_pending');
            dispatch({ type: 'join', pid, nick: pending.nick, realName: pending.realName });
          }
        } catch { /* ignore */ }
      }
      render();
    });
  } catch (err) {
    console.error('Ошибка подписки:', err);
    if (my === subToken) { roomMissing = true; render(); }
    return;
  }
  if (my !== subToken) { try { un && un(); } catch { /* ignore */ } } else unsub = un;
}
async function onRoute() {
  const raw = location.hash.replace(/^#\/?/, '');
  const parts = raw.split('/').filter(Boolean);
  if (parts[0] === 'room' && parts[1]) {
    await subscribeRoom(decodeURIComponent(parts[1]).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10));
    return;
  }
  detach();
  render();
}
window.addEventListener('hashchange', onRoute);

// ---------- Сохранение фокуса при перерисовке ----------
function captureFocus() {
  const el = document.activeElement;
  if (!el || !['INPUT', 'TEXTAREA'].includes(el.tagName)) return null;
  if (el.type === 'range' || el.type === 'color') return null;
  return { id: el.id, type: el.id, value: el.value, sel: el.selectionStart };
}
function restoreFocus(cap) {
  if (!cap || !cap.id) return;
  const el = document.getElementById(cap.id);
  if (!el) return;
  if (el.value !== cap.value) el.value = cap.value;
  try { el.focus(); if (cap.sel != null) el.setSelectionRange(cap.sel, cap.sel); } catch { /* ignore */ }
}

// ---------- Общие кусочки HTML ----------
function realNameHtml(c) {
  if (!c || c.owner !== 'human') return '';
  const nm = c.realName || c.nick || '';
  return nm ? ` <span class="realname">${esc(nm)}</span>` : '';
}
function ownerBadge(c) { return c.owner === 'bot' ? ' <span class="botbadge">🤖 БОТ</span>' : ''; }
function relBarHtml(c, otherId) {
  const rel = c?.relations?.[otherId] ?? 0;
  const pct = ((rel + 100) / 200) * 100;
  const col = rel > 25 ? '#2e9e57' : rel < -25 ? '#e8503f' : '#d9a521';
  return `<div class="rel-bar" title="Отношения: ${rel}"><div class="rel-fill" style="width:${pct}%;background:${col}"></div></div>`;
}
function fmtTime(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// ---------- Лендинг ----------
function renderLanding() {
  modalEl.innerHTML = '';
  const fb = store && store.kind === 'firebase';
  appEl.innerHTML = `
  <div class="landing-hero">
    <div class="logo-globe">🌍</div>
    <h1 class="land-title">Мировой<br><span>беспредел</span></h1>
    <p class="tagline">Компания правителей выдуманных стран: создай героя, страну и флаг — и за несколько ходов стань главным на планете. Войны, договоры, шпионы, двойники и Олимпиада — всё в одном хаосе на телефонах друзей.</p>
    <div class="gov-strip"><span class="gov-chip">🚩 Социализм</span><span class="gov-chip">🗳️ Демократия</span><span class="gov-chip">👑 Монархия</span><span class="gov-chip">🎖️ Диктатура</span></div>
  </div>
  <div class="land-grid">
    <div class="card">
      <span class="mode-badge ${fb ? '' : 'local'}">${fb ? '🛰️ Онлайн-комнаты: друзья с разных телефонов' : '📱 Локальный режим: несколько вкладок одного браузера'}</span>
      <h2>👑 Создать комнату</h2>
      <p class="hint">Ты — хост и администратор. Выберешь длину игры и время хода, а потом все соберутся по ссылке.</p>
      <label class="f-label" for="nickIn">Твой ник</label>
      <input type="text" id="nickIn" value="${esc(ui.nick)}" placeholder="Например, Босс" autocomplete="off">
      <label class="f-label" for="realIn">Настоящее имя <span class="hint">(друзья увидят его мелким ярким шрифтом у твоего правителя)</span></label>
      <input type="text" id="realIn" value="${esc(ui.realName)}" placeholder="Как обращаться по жизни" autocomplete="off">
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px">
        <button class="btn btn-gold btn-xl" data-act="create-room" style="flex:1">🎉 Создать комнату</button>
        <button class="btn btn-blue btn-xl" data-act="solo-room" style="flex:1">🤖 Соло с ботами</button>
      </div>
    </div>
    <div class="card">
      <h2>🔑 Войти в комнату</h2>
      <p class="hint">Код даёт хост. Ссылка вида …#/room/WGXXXX тоже подходит — код подхватится сам.</p>
      <label class="f-label" for="codeIn">Код комнаты</label>
      <input type="text" id="codeIn" class="code-input" value="${esc(ui.joinCode)}" placeholder="WGXXXX" autocomplete="off">
      <button class="btn btn-green btn-xl btn-block mt" data-act="join-room">🚪 Войти</button>
      <div class="steps" style="margin-top:16px">
        <div><div class="step-num">1</div><b>Собери правителя</b><div class="hint">Аватар, флаг слоями, имя и строй с короной.</div></div>
        <div><div class="step-num">2</div><b>Получи кусок мира</b><div class="hint">Карта случайная: страны, столицы и соседи-боты.</div></div>
        <div><div class="step-num">3</div><b>Ходи и интригуй</b><div class="hint">2 крупных действия за ход, итоги — в газетах.</div></div>
      </div>
    </div>
  </div>
  <p class="hint center mt">Работает на телефоне и компьютере. Ссылки на комнаты: друг открывает — и уже внутри.</p>`;
}

// ---------- Редактор (мастер правителя) ----------
const FLAG_PALETTE = ['#ffffff', '#111111', '#e74c3c', '#f39c12', '#ffd23f', '#2e8b57', '#1f5fa8', '#2e8bda', '#8e44ad', '#e06bb4', '#7b1e26', '#8a5a2b'];
function optChips(path, options, cur) {
  return `<div class="swatch-row">${options.map((o) => {
    const id = typeof o === 'string' ? o : o.id;
    const label = typeof o === 'string' ? o : o.label;
    return `<button type="button" class="chip opt-btn ${cur === id ? 'on' : ''}" data-setpath="${path}" data-value="${esc(id)}">${esc(label)}</button>`;
  }).join('')}</div>`;
}
function colorRow(path, colors, cur) {
  return `<div class="swatch-row">${colors.map((col) => `<button type="button" class="swatch ${cur === col ? 'on' : ''}" data-setpath="${path}" data-value="${col}" style="background:${col}" aria-label="${col}"></button>`).join('')}<label class="chip" title="Свой цвет">🎨 <input type="color" value="${cur}" data-colorpath="${path}" style="width:34px;height:26px;border:none;padding:0;background:none"></label></div>`;
}
function edSection(title, inner) { return `<h3 style="margin:12px 0 2px;font-size:16px">${title}</h3>${inner}`; }

// ---------- Лобби ----------
// ---------- Карта ----------
function mapSvg(polys, total) {
  const pctOf = {};
  for (const c of countriesList(room)) pctOf[c.id] = total ? ((polys[c.id]?.area || 0) / total) * 100 : 0;
  let cells = `<rect width="800" height="500" fill="#3aa7e0"/>`;
  cells += `<text x="30" y="52" font-size="26">🌴</text><text x="740" y="52" font-size="24">⛵</text><text x="52" y="462" font-size="24">🐙</text><text x="742" y="470" font-size="26">🌴</text><text x="390" y="42" font-size="20">☁️</text>`;
  for (const c of countriesList(room)) {
    if (!c.alive) continue;
    const poly = polys[c.id];
    if (!poly || !poly.points.length) continue;
    const pts = poly.points.map((p) => `${p.x},${p.y}`).join(' ');
    cells += `<g class="map-cell" data-map-cid="${c.id}"><title>${esc(c.countryName)} — ${esc(c.leaderName)} (${pctOf[c.id].toFixed(1)}% мира)</title><polygon points="${pts}" fill="${c.color}" stroke="#173042" stroke-width="3" stroke-linejoin="round"/></g>`;
  }
  for (const c of countriesList(room)) {
    if (!c.alive) continue;
    cells += `<g pointer-events="none"><circle cx="${c.mapX}" cy="${c.mapY}" r="15" fill="#fff" stroke="#173042" stroke-width="3"/><text x="${c.mapX}" y="${c.mapY + 6}" text-anchor="middle" font-size="16">⭐</text><text x="${c.mapX}" y="${c.mapY + 30}" text-anchor="middle" font-size="13" font-weight="900" fill="#fff" stroke="#173042" stroke-width="3.5" paint-order="stroke">${esc(c.capitalName || '')}</text></g>`;
  }
  return `<svg class="map-svg" viewBox="0 0 800 500" role="img" aria-label="Карта мира">${cells}</svg>`;
}
function countryCardHtml(c, polys, total, mine) {
  const pct = total ? (((polys?.[c.id]?.area || 0) / total) * 100).toFixed(1) : '0';
  return `<button type="button" class="country-card ${mine && c.id === mine.id ? 'mine' : ''}" data-act="open-country" data-cid="${c.id}">
    ${avatarForCountry(c)}
    <span style="min-width:0">
      <b>${esc(c.countryName)}</b> ${ownerBadge(c)}${!c.alive ? ' 💀' : ''}<br>
      <span class="hint">${esc(c.leaderName)} · ${GOVS[c.gov]?.icon || ''} ${esc(titleOfGov(c.gov))}</span>
      ${c.owner === 'human' ? `<br><span class="realname">${esc(c.realName || c.nick || '')}</span> <span class="hint">@${esc(c.nick || '')}</span>` : ''}
      <br><span class="hint">🗺️ ${pct}% мира · 🪖 ${c.res.army} · 💰 ${c.res.gold} · 😊 ${c.res.happy}</span>
      ${mine && c.id !== mine.id ? relBarHtml(mine, c.id) : ''}
    </span>
    <span style="margin-left:auto;flex:none">${flagSvg(c.flag, 'flag-small')}</span>
  </button>`;
}

// ---------- Игровой экран ----------
function eventDefOf(id) { return EVENTS.find((e) => e.id === id); }
function tallyText(votesObj) {
  const vs = list(votesObj);
  if (!vs.length) return '';
  const ones = vs.filter((v) => (typeof v === 'object' ? v.opt : v) === 1).length;
  return `👀 Советы зрителей: «да» ${vs.length - ones} · «альтернатива» ${ones}`;
}
function worldEventCardHtml(we, second) {
  if (!we) return '';
  const mine = myCountry();
  const me = myPlayer();
  const spectator = !mine;
  let inner = '';
  if (we.kind === 'olympics') {
    const host = room.countries[we.hostCid];
    inner = `<div style="font-size:34px;text-align:center">🏅</div><b>Олимпийские игры!</b><div class="hint">Хозяйка игр — ${esc(host?.countryName || '???')}. Медали, стадионы и +влияние хозяину.</div>`;
  } else {
    const evt = WORLD_EVENTS.find((e) => e.id === we.eventId) || WORLD_EVENTS[0];
    const myVote = mine ? we.votes?.[mine.id] : (me ? we.spectatorVotes?.[pid] : undefined);
    const tally = [0, 0];
    for (const v of Object.values(we.votes || {})) tally[v ? 1 : 0]++;
    const specTally = Object.values(we.spectatorVotes || {}).filter((v) => v === 1).length;
    const specTotal = Object.keys(we.spectatorVotes || {}).length;
    inner = `<div style="font-size:34px;text-align:center">${evt.icon}</div><b>🌍 Мировое событие: ${esc(evt.title)}</b><div class="hint">${esc(evt.text)}</div>
      <div class="event-opts" style="margin-top:8px">
        ${evt.options.map((o, i) => `<button type="button" class="btn ${myVote === i ? 'btn-gold' : ''}" data-act="world-vote" data-second="${second ? 1 : 0}" data-opt="${i}" ${mine && (mine.automated || !mine.alive) ? 'disabled' : ''}>${o.icon} ${esc(o.label)}${myVote === i ? ' ✓' : ''}</button>`).join('')}
      </div>
      <div class="hint mt">Голоса правителей: ${tally[0]} · ${tally[1]}${specTotal ? ` · зрители: ${specTotal - specTally} · ${specTally}` : ''}${spectator ? ' · ты голосуешь как зритель-советчик' : ''}</div>`;
  }
  return `<div class="card mb" style="background:#eaf6ff">${inner}</div>`;
}
function proposalsHtml(mine) {
  if (!mine || !mine.alive || mine.automated) {
    const outgoing = mine ? list(room.proposals).filter((p) => p.fromCid === mine.id && p.status === 'pending') : [];
    if (!outgoing.length) return '';
    return `<div class="card mb"><h3>📤 Твои предложения ждут ответа</h3>${outgoing.map((p) => `<div class="hint">→ ${esc(room.countries[p.toCid]?.countryName || '?')}: ${esc(ACTIONS[p.kind]?.label || p.kind)}</div>`).join('')}</div>`;
  }
  const incoming = list(room.proposals).filter((p) => p.toCid === mine.id && p.status === 'pending');
  const outgoing = list(room.proposals).filter((p) => p.fromCid === mine.id && p.status === 'pending');
  if (!incoming.length && !outgoing.length) return '';
  return `<div class="card mb" style="background:#fff6d9">
    ${incoming.map((p) => {
      const from = room.countries[p.fromCid];
      const def = ACTIONS[p.kind];
      return `<div style="margin-bottom:10px"><b>${def?.icon || '🤝'} ${esc(room.countries[p.fromCid]?.countryName || '')} предлагает: ${esc(def?.label || p.kind)}</b>
      <div class="hint">${esc(from?.leaderName || '')} ждёт твоего решения — это бесплатно и не тратит действие.</div>
      <div style="display:flex;gap:8px;margin-top:6px;flex-wrap:wrap"><button class="btn btn-green btn-small" data-act="respond-proposal" data-pid="${p.id}" data-accept="1">✅ Принять</button><button class="btn btn-red btn-small" data-act="respond-proposal" data-pid="${p.id}" data-accept="0">🙅 Отклонить</button></div></div>`;
    }).join('')}
    ${outgoing.length ? `<div class="hint">📤 Ждут ответа: ${outgoing.map((p) => `${esc(ACTIONS[p.kind]?.short || p.kind)} → ${esc(room.countries[p.toCid]?.countryName || '?')}`).join(', ')}</div>` : ''}
  </div>`;
}
function personalEventsHtml(mine) {
  const me = myPlayer();
  if (mine && mine.alive && !mine.automated) {
    const pend = list(mine.pendingEvents);
    if (!pend.length) return '';
    return pend.map((pe) => {
      const evt = eventDefOf(pe.eventId);
      if (!evt) return '';
      const key = mine.id + ':' + pe.uid;
      const myChoice = room.eventChoices?.[key];
      return `<div class="event-banner">
        <div class="event-icon">${evt.icon}</div>
        <div class="center"><b>«Событие» — ${esc(evt.title)}</b><div>${esc(evt.text)}</div></div>
        <div class="event-opts">
          ${evt.options.map((o, i) => `<button type="button" class="btn event-opt ${myChoice?.opt === i ? 'btn-gold' : ''}" data-act="event-choice" data-eventuid="${pe.uid}" data-opt="${i}">${o.icon}<br>${esc(o.label)}${myChoice?.opt === i ? ' ✓' : ''}</button>`).join('')}
        </div>
        <div class="hint center">${tallyText(room.spectatorVotes?.[key])}</div>
      </div>`;
    }).join('');
  }
  // зрители и остальные игроки советуют в событиях правителей
  const cards = countriesList(room).filter((c) => c.alive).flatMap((c) => list(c.pendingEvents).map((pe) => ({ c, pe })));
  if (!cards.length) return '';
  return `<div class="card mb"><h3>👀 События правителей — можно посоветовать</h3>${cards.map(({ c, pe }) => {
    const evt = eventDefOf(pe.eventId);
    if (!evt) return '';
    const key = c.id + ':' + pe.uid;
    const myVote = room.spectatorVotes?.[key]?.[pid]?.opt;
    return `<div style="border-top:2px solid #dbe7f3;padding:9px 0"><b>${evt.icon} ${esc(c.countryName)}</b> — ${esc(evt.title)}<div class="hint">${esc(evt.text)}</div>
      <div style="display:flex;gap:8px;margin-top:6px;flex-wrap:wrap">${evt.options.map((o, i) => `<button type="button" class="btn btn-small ${myVote === i ? 'btn-gold' : ''}" data-act="spec-event" data-cid="${c.id}" data-eventuid="${pe.uid}" data-opt="${i}">${o.icon} ${esc(o.label)}${myVote === i ? ' ✓' : ''}</button>`).join('')}</div>
      <div class="hint">${tallyText(room.spectatorVotes?.[key])}</div></div>`;
  }).join('')}</div>`;
}
function officeHtml(mine, polys, total) {
  const me = myPlayer();
  if (!mine) {
    return `<div class="card"><h2>👀 Ты зритель</h2><p class="hint">Партия уже идёт, но ты можешь советовать в событиях правителей и голосовать в мировых, а ещё болтать в общем чате. Своего места на карте пока нет — в следующей партии хост позовёт!</p></div>${personalEventsHtml(null)}`;
  }
  const decor = OFFICE_DECOR[mine.gov] || OFFICE_DECOR.democracy;
  const monumentIcon = { statue: '🗽', factory: '🏭', rocket: '🚀', columns: '🏛️' }[mine.govCustom?.monument] || '';
  const queued = list(room.queue).filter((q) => q.actor === mine.id);
  const pct = total ? (((polys?.[mine.id]?.area || 0) / total) * 100).toFixed(1) : '0';
  return `
  ${proposalsHtml(mine)}
  ${personalEventsHtml(mine)}
  <div class="office">
    <div class="office-wall" style="background:${decor.wall}">
      <div class="office-decor"><span>${decor.items[0]}</span><span>${decor.items[1]}</span><span>${decor.items[2]}</span></div>
      <div class="office-banner">${esc(mine.govCustom?.motto || `${mine.countryName} — вперёд!`)}</div>
      <div class="office-flag">${flagSvg(mine.flag)}</div>
      <div style="position:absolute;top:60px;right:16px;font-size:34px">${monumentIcon}</div>
      <div class="office-figure">${avatarForCountry(mine)}</div>
      <div class="office-desk"></div>
    </div>
  </div>
  <div class="advisor"><div class="adv-face">🤖</div><div><b>Советник:</b> ${esc(advisorTip(mine, countriesList(room)))}<div class="hint">🗺️ Твоя территория: ${pct}% мира · 🏛️ столица ${esc(mine.capitalName || '')}${mine.automated ? ' · 🤖 автоматика решает за тебя' : ''}</div></div></div>
  ${!mine.alive ? '<div class="event-banner center">💀 Ваша страна пала. Можно смотреть, советовать зрителям и болтать в чате.</div>' : ''}
  ${mine.automated && mine.alive ? '<div class="event-banner center">🤖 Страна под автоматикой: вы пропустили больше половины ходов. Смотрите и советуйте в событиях!</div>' : ''}
  <div class="ap-row">
    <span>Крупных действий:</span>
    ${Array.from({ length: Math.max(mine.ap || 0, 1) }).map(() => '<span class="ap-dot"></span>').join('')}
    <span class="hint">осталось: ${mine.ap || 0} (неизрасходованные переносятся, до ${CONFIG.actionPointsCap})</span>
  </div>
  ${queued.length ? `<div class="queue-chips mb">${queued.map((q) => `<span class="queue-chip">${ACTIONS[q.action]?.icon || ''} ${esc(ACTIONS[q.action]?.short || q.action)}${q.target ? ' → ' + esc(room.countries[q.target]?.countryName || '') : ''}</span>`).join('')}</div>` : ''}
  ${mine.alive && !mine.automated ? `
  <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">
    <button type="button" class="btn btn-gold" data-act="finish-planning" ${me?.donePlanning ? 'disabled' : ''}>${me?.donePlanning ? '✅ Ты всё сделал, ждём остальных' : '✅ Я всё сделал — дальше без меня'}</button>
    ${isHost(room, pid) && settingsOf(room).turnSeconds === 0 ? '<button type="button" class="btn btn-blue" data-act="host-end-planning">👑 Завершить ход для всех</button>' : ''}
  </div>
  <div class="act-grid">${ACTION_CATEGORIES.map((cat) => `<button type="button" class="act-cat ${cat.cls}" data-act="open-actions" data-cat="${cat.id}"><span class="cat-icon">${cat.icon}</span>${esc(cat.label)}</button>`).join('')}</div>
  <div class="card mt">
    <h3>🤖 Если ход истёк без тебя</h3>
    <div class="settings-grid">
      <div><label class="f-label" for="timeoutSel" style="margin-top:2px">Автодействие при таймауте</label>
      <select id="timeoutSel" data-timeout="policy">${TIMEOUT_POLICIES.map((t) => `<option value="${t.id}" ${mine.timeoutPolicy === t.id ? 'selected' : ''}>${esc(t.label)}</option>`).join('')}</select></div>
      <label style="display:flex;gap:8px;align-items:center;font-weight:800"><input type="checkbox" data-timeout="allowWar" ${mine.allowWar ? 'checked' : ''} style="width:22px;height:22px"> Автоматике можно войны без меня</label>
    </div>
  </div>` : ''}
  <div class="card mt"><h3>🗺️ Твоя страна на карте — ${pct}% мира</h3><div class="map-wrap" style="margin-top:8px">${mapSvg(polys, total)}</div></div>`;
}
const BOT_CHAT_PHRASES = [
  { text: 'Приветствую! 👋', emoji: '👋' }, { text: 'Предлагаю торговлю 📦', emoji: '📦' },
  { text: 'Подпишем мирный договор? 🕊️', emoji: '🕊️' }, { text: 'Спасибо за помощь 🙏', emoji: '🙏' },
  { text: 'Какая шутка! 😂', emoji: '😂' }, { text: 'Не доводи до войны 😤', emoji: '😤' },
  { text: 'Саммит? Летим встречаться ✈️', emoji: '✈️' },
];
function chatHtml(mine) {
  const me = myPlayer();
  const msgs = list(room.chat).sort((a, b) => a.at - b.at);
  const visible = msgs.filter((m) => {
    if (!m.toCountry) return true;
    if (me && m.fromPid === pid) return true;
    if (mine && (m.toCountry === mine.id || m.fromCountry === mine.id)) return true;
    return false;
  });
  const targetCountry = ui.chatTo ? room.countries[ui.chatTo] : null;
  const isBotTarget = targetCountry && targetCountry.owner === 'bot';
  return `
  <div class="card">
    <label class="f-label" for="chatToSel" style="margin-top:0">💬 Кому пишем</label>
    <select id="chatToSel">
      <option value="" ${!ui.chatTo ? 'selected' : ''}>🌍 Всем в общий чат</option>
      ${countriesList(room).filter((c) => c.alive).map((c) => `<option value="${c.id}" ${ui.chatTo === c.id ? 'selected' : ''}>${c.owner === 'bot' ? '🤖' : '👤'} ${esc(c.countryName)} — ${esc(c.leaderName)}</option>`).join('')}
    </select>
    <div class="chat-box mt" id="chatBox">
      ${visible.map((m) => {
        const fromC = m.fromCountry ? room.countries[m.fromCountry] : null;
        const isMine = m.fromPid === pid;
        const toC = m.toCountry ? room.countries[m.toCountry] : null;
        return `<div class="chat-msg ${isMine ? 'mine' : ''}">
          ${fromC ? avatarForCountry(fromC) : '<div style="font-size:28px">👤</div>'}
          <div class="chat-bubble"><span class="chat-name">${esc(m.fromName || '')}${fromC?.owner === 'human' && fromC.realName ? ` <span class="realname">${esc(fromC.realName)}</span>` : ''}${fromC?.owner === 'bot' ? ' 🤖' : ''}</span>${m.toCountry ? `<span class="chat-dm">→ ${esc(toC?.countryName || '')}</span>` : ''}${esc(m.text)}</div>
        </div>`;
      }).join('') || '<div class="hint center">Пока тихо. Напиши первым!</div>'}
    </div>
    ${isBotTarget ? `<p class="hint mt">🤖 Боту можно писать только заготовленными репликами — так игра понимает смысл без ИИ.</p>
    <div class="phrase-row">${BOT_CHAT_PHRASES.map((p) => `<button type="button" class="chip" data-act="bot-phrase" data-text="${esc(p.text)}">${p.emoji} ${esc(p.text)}</button>`).join('')}</div>` : `
    <div class="chat-input-row">
      <input type="text" id="chatInput" value="${esc(ui.chatDraft)}" placeholder="Сообщение…" maxlength="${CONFIG.chat.maxLen}">
      <button class="btn btn-blue" data-act="send-chat">➤</button>
    </div>`}
  </div>`;
}
function newsHtml(onlyTurn) {
  const items = list(room.news).sort((a, b) => b.at - a.at).filter((n) => !onlyTurn || n.turn === onlyTurn);
  return `<div class="news-list">${items.map((n) => {
    const c = n.cid ? room.countries[n.cid] : null;
    return `<div class="news-item"><span class="news-turn">ХОД ${n.turn}</span> ${c ? `<span style="display:inline-block;vertical-align:middle">${flagSvg(c.flag, 'flag-small')}</span> ` : ''}${esc(n.text)}</div>`;
  }).join('') || '<div class="hint">Новостей пока нет.</div>'}</div>`;
}
function resultsHtml(mine) {
  if (room.phase !== 'results') return '';
  const me = myPlayer();
  const st = settingsOf(room);
  return `<div class="results-panel">
    <h2 class="center">📜 Итоги хода ${room.resolvedTurn} из ${st.totalTurns}</h2>
    <p class="hint center">Так решили и сделали правители. Обращения, газеты и соцсети — всё ниже, полный архив — во вкладке «Новости».</p>
    <div style="max-height:300px;overflow-y:auto">${newsHtml(room.resolvedTurn)}</div>
    ${mine ? `<p class="center mt" style="font-weight:900">💰 ${mine.res.gold} · ⭐ ${mine.res.influence} · 🪖 ${mine.res.army} · 😊 ${mine.res.happy}</p>` : ''}
    ${me && me.countryId && room.countries[me.countryId]?.alive && !room.countries[me.countryId]?.automated ? `
      <button class="btn btn-green btn-xl btn-block mt" data-act="ready-next" ${me.readyNext ? 'disabled' : ''}>${me.readyNext ? '✅ Готов! Ждём остальных…' : '👍 Всё понятно — следующий ход'}</button>`
      : '<p class="hint center mt">Следующий ход начнётся сам через несколько секунд.</p>'}
  </div>`;
}
function finishedHtml() {
  const cs = countriesList(room).slice().sort((a, b) => ((b.score?.total ?? scoreOf(room, b).total) - (a.score?.total ?? scoreOf(room, a).total)));
  const polys = computePolygons(room);
  const total = totalLandArea(room);
  const medal = ['🥇', '🥈', '🥉'];
  return `
  <div class="card center">
    <div style="font-size:54px">🏆</div>
    <h1>Финал партии!</h1>
    ${room.winnerId && room.countries[room.winnerId] ? `<div class="mt">${avatarForCountry(room.countries[room.winnerId])}<div style="font-size:22px;font-weight:900">${esc(room.countries[room.winnerId].leaderName)} — ${esc(room.countries[room.winnerId].countryName)}</div><div class="hint">${esc(room.countries[room.winnerId].epithet || '')}</div></div>` : ''}
    <div class="podium">${cs.slice(0, 3).map((c, i) => `<div class="podium-card ${i === 0 ? 'first' : ''}"><div style="font-size:26px">${medal[i]}</div>${avatarForCountry(c)}<div><b>${esc(c.countryName)}</b></div><div class="hint">${esc(c.leaderName)}</div><div style="font-weight:900">${c.score?.total ?? scoreOf(room, c).total} очков</div></div>`).join('')}</div>
    ${isHost(room, pid) ? `<div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap"><button class="btn btn-green btn-xl" data-act="rematch">🔄 Новая партия (та же комната)</button><button class="btn btn-blue btn-xl" data-act="rematch">🎲 Реванш с новой картой</button></div>` : '<p class="hint mt">Хост может начать новую партию в этой комнате.</p>'}
    <button class="btn mt" data-act="go-home">🏠 На главную</button>
  </div>
  <div class="card mt">
    <h2>📊 Таблица успеха</h2>
    <div style="overflow-x:auto"><table class="score-table">
      <tr><th>#</th><th>Страна</th><th>Очки</th><th>Разбивка</th><th>Титул</th></tr>
      ${cs.map((c, i) => {
        const b = c.score || scoreOf(room, c);
        const pct = (total ? ((polys[c.id]?.area || 0) / total) * 100 : 0).toFixed(1);
        return `<tr><td><b>${i + 1}</b></td><td><b>${esc(c.countryName)}</b> ${ownerBadge(c)}${!c.alive ? ' 💀' : ''}<br><span class="hint">${esc(c.leaderName)}${c.owner === 'human' ? ` · <span class="realname">${esc(c.realName || c.nick || '')}</span>` : ''}</span></td><td><b>${b.total}</b></td><td class="score-break">⭐ влияние ${b.influence} · 🗺️ территория ${b.territory} (${pct}%)<br>🪖 армия ${b.army} · 😊 счастье ${b.happy} · 💰 казна ${b.gold}</td><td>${esc(c.epithet || '')}</td></tr>`;
      }).join('')}
    </table></div>
  </div>`;
}
function joinHereHtml() {
  return `<div class="card" style="max-width:520px;margin:40px auto">
    <h2 class="center">🌍 Комната ${esc(room?.code || code || '')}</h2>
    <label class="f-label" for="joinNick">Твой ник</label><input type="text" id="joinNick" value="${esc(ui.nick)}" placeholder="Например, Босс">
    <label class="f-label" for="joinReal">Настоящее имя (необязательно)</label><input type="text" id="joinReal" value="${esc(ui.realName)}" placeholder="Друзья узнают тебя по нему на карте">
    <button class="btn btn-green btn-xl btn-block mt" data-act="join-here">🚪 Войти в комнату</button>
    <button class="btn btn-block mt" data-act="go-home">← На главную</button>
  </div>`;
}

// ---------- Модалки ----------
function closeModal() { ui.modal = null; modalEl.innerHTML = ''; }
function renderModal() {
  if (!ui.modal) { modalEl.innerHTML = ''; return; }
  const mine = myCountry();
  let inner = '';
  if (ui.modal.kind === 'actions') {
    const cat = ACTION_CATEGORIES.find((c) => c.id === ui.modal.cat);
    const acts = Object.entries(ACTIONS).filter(([, a]) => a.cat === cat.id);
    inner = `<h2>${cat.icon} ${esc(cat.label)}</h2><p class="hint">${mine ? `Осталось крупных действий: ${mine.ap || 0}. Предложения о договорах, торговле и помощи — бесплатно.` : ''}</p>
    ${acts.map(([id, a]) => {
      const cost = CONFIG.actionCosts[id] || 0;
      return `<button type="button" class="action-row" data-act="pick-action" data-action="${id}"><span class="a-icon">${a.icon}</span><span><b>${esc(a.label)}</b> ${a.consent ? '<span class="botbadge">предложение</span>' : ''} ${a.ap === false ? '<span class="botbadge" style="background:#2e9e57">бесплатно</span>' : ''}<br><span class="hint">${esc(a.desc)}${cost ? ` · 💰 ${cost}` : ''}${a.needTarget ? ' · нужна страна-цель' : ''}</span></span></button>`;
    }).join('')}`;
  } else if (ui.modal.kind === 'targets') {
    const a = ACTIONS[ui.modal.action];
    const targets = countriesList(room).filter((c) => c.alive && (!mine || c.id !== mine.id));
    inner = `<h2>${a.icon} ${esc(a.label)}</h2><p class="hint">Выбери страну:</p>
    ${targets.map((c) => {
      const spies = mine?.spies?.[c.id] || 0;
      return `<button type="button" class="target-row" data-act="target-action" data-action="${ui.modal.action}" data-target="${c.id}">
        ${avatarForCountry(c)}
        <span><b>${esc(c.countryName)}</b> ${ownerBadge(c)}<br><span class="hint">${esc(c.leaderName)} · ${GOVS[c.gov]?.icon || ''} ${esc(titleOfGov(c.gov))}${c.owner === 'human' ? ` · <span class="realname">${esc(c.realName || c.nick || '')}</span>` : ''}</span><br><span class="hint">🗺️ 🪖 ${c.res.army} · 💰 ${c.res.gold} · 😊 ${c.res.happy}${spies ? ` · 🕵️ ваш шпион ×${spies}` : ''}</span>
        ${mine ? relBarHtml(mine, c.id) : ''}</span>
        <span style="margin-left:auto;flex:none">${flagSvg(c.flag, 'flag-small')}</span>
      </button>`;
    }).join('') || '<p class="hint">Живых стран-целей нет.</p>'}`;
  } else if (ui.modal.kind === 'country') {
    const c = room.countries[ui.modal.cid];
    if (!c) { closeModal(); return; }
    const polys = computePolygons(room);
    const total = totalLandArea(room);
    const pct = total ? (((polys[c.id]?.area || 0) / total) * 100).toFixed(1) : '0';
    const mineHere = mine && c.id === mine.id;
    inner = `<div style="display:flex;gap:12px;align-items:flex-start">${avatarForCountry(c)}<div>
      <h2>${esc(c.countryName)} ${ownerBadge(c)}</h2>
      <div><b>${esc(c.leaderName)}</b></div>
      <div class="hint">${GOVS[c.gov]?.icon || ''} ${esc(titleOfGov(c.gov))} · столица ${esc(c.capitalName || '—')}${c.owner === 'human' ? ` · <span class="realname">${esc(c.realName || c.nick || '')}</span>` : ''}</div>
      <div class="hint mt">🗺️ ${pct}% мира · 💰 ${c.res.gold} · ⭐ ${c.res.influence} · 🪖 ${c.res.army} · 😊 ${c.res.happy}</div>
      ${mine && !mineHere ? relBarHtml(mine, c.id) + `<div class="hint">Отношения с тобой: ${mine.relations[c.id] ?? 0}</div>` : ''}
      ${c.puppetOf ? `<div class="hint">🎭 Ставленник: ${esc(room.countries[c.puppetOf]?.countryName || '')}</div>` : ''}
      ${!mineHere && c.owner === 'human' && mine?.spies?.[c.id] ? `<div class="hint">🕵️ Твоих шпионов здесь: ${mine.spies[c.id]}</div>` : ''}
      ${!c.alive ? '<div class="hint mt">💀 Страна пала.</div>' : ''}
    </div><span style="margin-left:auto">${flagSvg(c.flag, 'flag-small')}</span></div>
    ${mine && !mineHere && c.alive && mine.alive && !mine.automated ? `
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px">
        <button class="btn btn-small btn-blue" data-act="chat-with" data-cid="${c.id}">💬 Написать</button>
        <button class="btn btn-small btn-green" data-act="quick-action" data-action="pact" data-target="${c.id}">🤝 Договор</button>
        <button class="btn btn-small btn-green" data-act="quick-action" data-action="trade" data-target="${c.id}">📦 Торг</button>
        <button class="btn btn-small btn-red" data-act="quick-action" data-action="war" data-target="${c.id}">⚔️ Война</button>
        <button class="btn btn-small btn-purple" data-act="quick-action" data-action="spy" data-target="${c.id}">🕵️ Шпион</button>
      </div>` : ''}`;
  }
  modalEl.innerHTML = `<div class="modal-overlay" data-act="modal-backdrop"><div class="modal-sheet">${inner}<button class="btn btn-block mt" data-act="close-modal">Закрыть</button></div></div>`;
}

// ---------- Рендер ----------
function render() {
  if (!store) { appEl.innerHTML = '<div class="loading"><span class="spinner">🌍</span><div>Загружаем мир…</div></div>'; return; }
  const cap = captureFocus();
  const scrollSave = [];
  document.querySelectorAll('[data-scrollsave]').forEach((el) => scrollSave.push([el.dataset.scrollsave, el.scrollTop, el.scrollLeft, ui.draftStep || 1]));
  const scrollY = window.scrollY;
  const hash = location.hash;
  if (hash.startsWith('#/room/')) {
    if (!room) {
      appEl.innerHTML = roomMissing
        ? `<div class="card center" style="max-width:520px;margin:40px auto"><div style="font-size:46px">🕳️</div><h2>Комната не найдена</h2><p class="hint">Проверь код или попроси хоста прислать ссылку ещё раз.</p><button class="btn btn-gold mt" data-act="go-home">🏠 На главную</button></div>`
        : '<div class="loading"><span class="spinner">🌍</span><div>Заходим в комнату…</div></div>';
      modalEl.innerHTML = '';
    } else {
      const me = myPlayer();
      if (!me) {
        appEl.innerHTML = joinHereHtml();
        modalEl.innerHTML = '';
      } else if (room.phase === 'lobby') {
        appEl.innerHTML = renderLobbyHtml(me);
        modalEl.innerHTML = '';
      } else if (room.phase === 'finished') {
        appEl.innerHTML = finishedHtml();
        modalEl.innerHTML = '';
      } else {
        appEl.innerHTML = gameHtml();
        if (ui.tab === 'chat') {
          const box = document.getElementById('chatBox');
          if (box) box.scrollTop = box.scrollHeight;
          ui.lastReadChatAt = list(room.chat).reduce((a, m) => Math.max(a, m.at || 0), 0);
        }
        renderModal();
      }
    }
  } else {
    renderLanding();
  }
  // восстановление прокрутки внутренних панелей (редактор, экраны игры, газета)
  for (const [key, top, left, stepAt] of scrollSave) {
    if (key === 'ed-opts' && stepAt !== (ui.draftStep || 1)) continue;
    const el = document.querySelector(`[data-scrollsave="${key}"]`);
    if (el) { el.scrollTop = top; el.scrollLeft = left; }
  }
  // восстановление фокуса и прокрутки — только если элемент на месте
  if (cap) restoreFocus(cap);
  if (document.activeElement === document.body && Math.abs(window.scrollY - scrollY) > 4 && cap) window.scrollTo(0, scrollY);
}
// renderLobby возвращает строку через обёртку (чтобы не ломать сигнатуру выше)
function renderLobbyHtml(me) {
  const prev = appEl.innerHTML;
  renderLobby(me);
  const html = appEl.innerHTML;
  appEl.innerHTML = prev;
  return html;
}

// ---------- Действия интерфейса ----------
function rememberName(nick, real) {
  ui.nick = nick; ui.realName = real;
  try { localStorage.setItem('wg_name', nick); localStorage.setItem('wg_real', real); } catch { /* ignore */ }
}
function flagPreset(kind) {
  const f = ui.draft.flag;
  const strip = (color, x, y, size, shape = 'stripH') => ({ shape, color, x, y, size, rot: 0 });
  if (kind === 'h3') f.layers = [strip('#2e8bda', 50, 17, 34), strip('#ffffff', 50, 50, 34), strip('#e74c3c', 50, 83, 34)];
  if (kind === 'v3') f.layers = [strip('#2e8b57', 17, 50, 34, 'stripV'), strip('#ffffff', 50, 50, 34, 'stripV'), strip('#e8862e', 83, 50, 34, 'stripV')];
  if (kind === 'cross') { f.bg = '#c0392b'; f.layers = [{ shape: 'plus', color: '#ffffff', x: 50, y: 50, size: 150, rot: 0 }]; }
  if (kind === 'circle') { f.bg = '#ffffff'; f.layers = [{ shape: 'circle', color: '#c0392b', x: 50, y: 50, size: 62, rot: 0 }]; }
  if (kind === 'nordic') { f.bg = '#2e6db4'; f.layers = [{ shape: 'plus', color: '#ffffff', x: 36, y: 50, size: 170, rot: 0 }, { shape: 'plus', color: '#e74c3c', x: 36, y: 50, size: 110, rot: 0 }]; }
  if (kind === 'sunny') { f.bg = '#ffd23f'; f.layers = [{ shape: 'circle', color: '#e8862e', x: 35, y: 50, size: 55, rot: 0 }, { shape: 'star', color: '#ffffff', x: 68, y: 50, size: 45, rot: 0 }]; }
  ui.flagLayerIdx = 0;
}
async function doAction(action, targetId) {
  const res = await dispatch({ type: 'submitAction', pid, action, targetId });
  closeModal();
  if (res && res.committed) toast(ACTIONS[action]?.consent ? '📨 Предложение отправлено! Цель решит до конца хода.' : '✅ Приказ отдан. Итоги — в конце хода!');
  else toast('Не получилось: нет действия, золота или цель недоступна.');
}

document.addEventListener('click', async (ev) => {
  const setBtn = ev.target.closest('[data-setpath]');
  if (setBtn && ui.draft) {
    if (setBtn.dataset.setpath === 'flaglayer.color') {
      const layers = list(ui.draft.flag.layers);
      if (layers[ui.flagLayerIdx]) layers[ui.flagLayerIdx].color = setBtn.dataset.value;
      ui.draft.flag.layers = layers;
    } else setDeep(ui.draft, setBtn.dataset.setpath, setBtn.dataset.value);
    if (setBtn.dataset.setpath === 'govCustom.gem') {
      const gem = CROWN_GEMS.find((g) => g.id === setBtn.dataset.value);
      if (gem) ui.draft.govCustom.gemColor = gem.color;
    }
    const y = window.scrollY;
    render();
    window.scrollTo(0, y);
    return;
  }
  const togBtn = ev.target.closest('[data-togglepath]');
  if (togBtn && ui.draft) {
    const p = togBtn.dataset.togglepath;
    setDeep(ui.draft, p, !getDeep(ui.draft, p));
    const y = window.scrollY;
    render();
    window.scrollTo(0, y);
    return;
  }
  const mapCell = ev.target.closest('[data-map-cid]');
  if (mapCell) { ui.modal = { kind: 'country', cid: mapCell.dataset.mapCid }; renderModal(); return; }
  const el = ev.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  if (act === 'modal-backdrop') { if (ev.target === el) closeModal(); return; }
  if (act === 'close-modal') { closeModal(); return; }
  if (act === 'go-home') { location.hash = '#/'; return; }
  if (act === 'create-room') { await enterFromLanding(false); return; }
  if (act === 'solo-room') { await enterFromLanding(true); return; }
  if (act === 'join-room') {
    const nick = cleanStr(document.getElementById('nickIn')?.value || ui.nick, 20);
    const real = cleanStr(document.getElementById('realIn')?.value || ui.realName, 24);
    const codeVal = cleanStr((document.getElementById('codeIn')?.value || ui.joinCode || '').toUpperCase().replace(/[^A-Z0-9]/g, ''), 10);
    if (!nick) { toast('Сначала напиши свой ник 👤'); return; }
    if (codeVal.length < 4) { toast('Введи код комнаты (например WGXXXX)'); return; }
    rememberName(nick, real);
    ui.joinCode = codeVal;
    sessionStorage.setItem('wg_pending', JSON.stringify({ code: codeVal, nick, realName: real }));
    location.hash = '#/room/' + codeVal;
    return;
  }
  if (act === 'join-here') {
    const nick = cleanStr(document.getElementById('joinNick')?.value || '', 20);
    const real = cleanStr(document.getElementById('joinReal')?.value || '', 24);
    if (!nick) { toast('Напиши ник 👤'); return; }
    rememberName(nick, real);
    await dispatch({ type: 'join', pid, nick, realName: real });
    return;
  }
  if (act === 'copy-link') {
    const url = `${location.origin}${location.pathname}#/room/${room.code}`;
    try { await navigator.clipboard.writeText(url); toast('🔗 Ссылка скопирована!'); }
    catch { toast(url); }
    return;
  }
  if (act === 'open-editor') { ui.draft = draftFromPlayer(myPlayer()); ui.draftStep = 1; ui.showEditor = true; render(); return; }
  if (act === 'ed-step') { ui.draftStep = Number(el.dataset.step); render(); return; }
  if (act === 'ed-back') { ui.draftStep = Math.max(1, ui.draftStep - 1); render(); return; }
  if (act === 'ed-next') { ui.draftStep = Math.min(4, ui.draftStep + 1); render(); return; }
  if (act === 'gen-country') {
    const part = COUNTRY_NAME_PARTS[Math.floor(Math.random() * COUNTRY_NAME_PARTS.length)];
    ui.draft.countryName = part[0] + part[1];
    const inp = document.getElementById('f_countryName'); if (inp) inp.value = ui.draft.countryName;
    return;
  }
  if (act === 'gen-capital') {
    ui.draft.capitalName = CAPITAL_NAMES[Math.floor(Math.random() * CAPITAL_NAMES.length)];
    const inp = document.getElementById('f_capitalName'); if (inp) inp.value = ui.draft.capitalName;
    return;
  }
  if (act === 'pick-gov') {
    ui.draft.gov = el.dataset.gov;
    ui.draft.govCustom = sanitizeGovCustom(ui.draft.govCustom, ui.draft.gov);
    const y = window.scrollY; render(); window.scrollTo(0, y);
    return;
  }
  if (act === 'save-profile') {
    const d = ui.draft;
    if (!d.leaderFirst?.trim() || !d.countryName?.trim()) { ui.draftStep = 1; render(); toast('Заполни имя правителя и название страны 📝'); return; }
    rememberName(cleanStr(d.nick || ui.nick, 20), cleanStr(d.realName || '', 24));
    const { nick, realName, ...profile } = d;
    const res = await dispatch({ type: 'setProfile', pid, profile, nick, realName });
    if (res?.committed) { ui.showEditor = false; render(); toast('🎉 Правитель сохранён! Теперь кнопка старта у хоста.'); }
    else toast('Не сохранилось — ты в лобби? Профиль меняется только до старта.');
    return;
  }
  if (act === 'flag-preset') { flagPreset(el.dataset.preset); const y = window.scrollY; render(); window.scrollTo(0, y); return; }
  if (act === 'flag-add') {
    const layers = list(ui.draft.flag.layers);
    const color = FLAG_PALETTE[layers.length % FLAG_PALETTE.length];
    layers.push({ shape: el.dataset.shape, color, x: 50, y: 50, size: 42, rot: 0 });
    ui.draft.flag.layers = layers;
    ui.flagLayerIdx = layers.length - 1;
    const y = window.scrollY; render(); window.scrollTo(0, y);
    return;
  }
  if (act === 'flag-select') { ui.flagLayerIdx = Number(el.dataset.idx); render(); return; }
  if (act === 'flag-duplicate') {
    const layers = list(ui.draft.flag.layers);
    const src = layers[ui.flagLayerIdx];
    if (src) { layers.splice(ui.flagLayerIdx + 1, 0, { ...src, x: clampNum(src.x + 8), y: clampNum(src.y + 8) }); ui.draft.flag.layers = layers; ui.flagLayerIdx++; }
    const y = window.scrollY; render(); window.scrollTo(0, y); return;
  }
  if (act === 'flag-delete') {
    const layers = list(ui.draft.flag.layers);
    layers.splice(ui.flagLayerIdx, 1);
    ui.draft.flag.layers = layers;
    ui.flagLayerIdx = Math.max(0, ui.flagLayerIdx - 1);
    const y = window.scrollY; render(); window.scrollTo(0, y); return;
  }
  if (act === 'flag-up' || act === 'flag-down') {
    const layers = list(ui.draft.flag.layers);
    const i = ui.flagLayerIdx;
    const j = act === 'flag-up' ? i + 1 : i - 1;
    if (layers[i] && layers[j]) { [layers[i], layers[j]] = [layers[j], layers[i]]; ui.flagLayerIdx = j; ui.draft.flag.layers = layers; }
    const y = window.scrollY; render(); window.scrollTo(0, y); return;
  }
  if (act === 'start-game') {
    const res = await dispatch({ type: 'start', pid });
    if (res?.committed) { ui.tab = 'office'; toast('🌍 Мир создан! Смотри кабинет и карту.'); }
    else toast('Старт не удался. Ты хост? Все в лобби?');
    return;
  }
  if (act === 'rematch') {
    const res = await dispatch({ type: 'rematch', pid });
    if (res?.committed) { ui.draft = null; ui.showEditor = false; toast('🔄 Новая партия! Соберитесь в лобби и стартуйте снова.'); }
    else toast('Новую партию может начать только хост.');
    return;
  }
  if (act === 'tab') {
    ui.tab = el.dataset.tab;
    if (ui.tab === 'chat') ui.lastReadChatAt = list(room.chat).reduce((a, m) => Math.max(a, m.at || 0), 0);
    render();
    return;
  }
  if (act === 'open-actions') { ui.modal = { kind: 'actions', cat: el.dataset.cat }; renderModal(); return; }
  if (act === 'pick-action') {
    const def = ACTIONS[el.dataset.action];
    if (def.needTarget) { ui.modal = { kind: 'targets', action: el.dataset.action }; renderModal(); }
    else await doAction(el.dataset.action, null);
    return;
  }
  if (act === 'target-action') { await doAction(el.dataset.action, el.dataset.target); return; }
  if (act === 'quick-action') { await doAction(el.dataset.action, el.dataset.target); return; }
  if (act === 'open-country') { ui.modal = { kind: 'country', cid: el.dataset.cid }; renderModal(); return; }
  if (act === 'chat-with') { ui.chatTo = el.dataset.cid; ui.tab = 'chat'; closeModal(); render(); return; }
  if (act === 'respond-proposal') {
    const res = await dispatch({ type: 'respondProposal', pid, proposalId: el.dataset.pid, accept: el.dataset.accept === '1' });
    toast(res?.committed ? (el.dataset.accept === '1' ? '✅ Принято! Эффект применится в итогах хода.' : '🙅 Предложение отклонено.') : 'Не получилось ответить.');
    return;
  }
  if (act === 'event-choice') {
    await dispatch({ type: 'chooseEvent', pid, eventUid: el.dataset.eventuid, opt: Number(el.dataset.opt) });
    return;
  }
  if (act === 'spec-event') {
    await dispatch({ type: 'spectatorVoteEvent', pid, countryId: el.dataset.cid, eventUid: el.dataset.eventuid, opt: Number(el.dataset.opt) });
    toast('👀 Совет учтён! Если правитель не успеет — сработает голос зрителей.');
    return;
  }
  if (act === 'world-vote') {
    await dispatch({ type: 'voteWorld', pid, opt: Number(el.dataset.opt), second: el.dataset.second === '1' });
    return;
  }
  if (act === 'finish-planning') {
    await dispatch({ type: 'finishPlanning', pid });
    toast('✅ Отмечено: ход для тебя завершён. Можно ещё ответить на предложения (ответы бесплатны).');
    return;
  }
  if (act === 'host-end-planning') { await dispatch({ type: 'hostEndPlanning', pid }); return; }
  if (act === 'ready-next') { await dispatch({ type: 'readyNext', pid, ready: true }); return; }
  if (act === 'send-chat') { sendChatCurrent(); return; }
  if (act === 'bot-phrase') {
    await dispatch({ type: 'chat', pid, text: el.dataset.text, toCountryId: ui.chatTo || null });
    return;
  }
});
function clampNum(v) { return Math.max(-20, Math.min(120, v)); }
async function sendChatCurrent() {
  const inp = document.getElementById('chatInput');
  const text = cleanStr(inp?.value || ui.chatDraft, CONFIG.chat.maxLen);
  if (!text) return;
  ui.chatDraft = '';
  await dispatch({ type: 'chat', pid, text, toCountryId: ui.chatTo || null });
}

document.addEventListener('input', (ev) => {
  const el = ev.target;
  if (el.id === 'chatInput') { ui.chatDraft = el.value; return; }
  if (el.dataset?.draftpath && ui.draft) { setDeep(ui.draft, el.dataset.draftpath, el.value); return; }
  if (el.dataset?.range && ui.draft) {
    setDeep(ui.draft, el.dataset.range, Number(el.value));
    const pv = document.getElementById('avatarPreview');
    if (pv) pv.innerHTML = avatarSvg(ui.draft.avatar, crownFromDraft(ui.draft));
    const bv = document.getElementById('bodyVal');
    if (bv) bv.textContent = el.value;
    return;
  }
  if (el.dataset?.colorpath && ui.draft) {
    const path = el.dataset.colorpath;
    if (path === 'flaglayer.color') {
      const layers = list(ui.draft.flag.layers);
      if (layers[ui.flagLayerIdx]) layers[ui.flagLayerIdx].color = el.value;
      ui.draft.flag.layers = layers;
    } else setDeep(ui.draft, path, el.value);
    const fp = document.getElementById('flagPreview');
    if (fp && path.startsWith('flag')) fp.innerHTML = flagSvg(ui.draft.flag, 'flag-big');
    const ap = document.getElementById('avatarPreview');
    if (ap && path.startsWith('avatar')) ap.innerHTML = avatarSvg(ui.draft.avatar, crownFromDraft(ui.draft));
    const gp = document.getElementById('govPreview');
    if (gp && path.startsWith('govCustom')) gp.innerHTML = avatarSvg(ui.draft.avatar, crownFromDraft(ui.draft));
    return;
  }
  if (el.dataset?.flagslider && ui.draft) {
    const layers = list(ui.draft.flag.layers);
    const L = layers[ui.flagLayerIdx];
    if (!L) return;
    L[el.dataset.flagslider] = Number(el.value);
    ui.draft.flag.layers = layers;
    const fp = document.getElementById('flagPreview');
    if (fp) fp.innerHTML = flagSvg(ui.draft.flag, 'flag-big');
    const lbl = { x: 'flxVal', y: 'flyVal', size: 'flsVal', rot: 'flrVal' }[el.dataset.flagslider];
    const span = lbl && document.getElementById(lbl);
    if (span) span.textContent = el.dataset.flagslider === 'rot' ? el.value + '°' : el.value;
    return;
  }
});
document.addEventListener('change', (ev) => {
  const el = ev.target;
  if (el.dataset?.setting && isHost(room, pid)) {
    const upd = {};
    upd[el.dataset.setting] = Number(el.value);
    dispatch({ type: 'setSettings', pid, settings: upd });
    return;
  }
  if (el.id === 'chatToSel') { ui.chatTo = el.value; render(); return; }
  if (el.dataset?.changepath && ui.draft) {
    setDeep(ui.draft, el.dataset.changepath, el.value);
    const y = window.scrollY; render(); window.scrollTo(0, y);
    return;
  }
  if (el.dataset?.checkpath && ui.draft) {
    setDeep(ui.draft, el.dataset.checkpath, el.checked);
    return;
  }
  if (el.dataset?.timeout) {
    const mine = myCountry();
    if (!mine) return;
    if (el.dataset.timeout === 'policy') dispatch({ type: 'setTimeoutPolicy', pid, policy: el.value });
    if (el.dataset.timeout === 'allowWar') dispatch({ type: 'setTimeoutPolicy', pid, allowWar: el.checked });
    return;
  }
  if (el.dataset?.flagslider) { render(); return; }
});
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Enter' && ev.target?.id === 'chatInput') { ev.preventDefault(); sendChatCurrent(); }
  if (ev.key === 'Escape') closeModal();
});

// ---------- Таймер и тики фаз ----------
function tickTimerDom() {
  const tEl = document.getElementById('timerText');
  const bEl = document.getElementById('timerBar');
  if (!tEl || !room) return;
  if (!room.phaseDeadline) { tEl.textContent = '∞'; if (bEl) bEl.style.width = '100%'; return; }
  const remain = room.phaseDeadline - store.now();
  tEl.textContent = fmtTime(remain);
  const st = settingsOf(room);
  const totalMs = room.phase === 'results' ? CONFIG.resultsSeconds * 1000 : st.turnSeconds * 1000;
  if (bEl && totalMs > 0) {
    const pct = Math.max(0, Math.min(100, (remain / totalMs) * 100));
    bEl.style.width = pct + '%';
    bEl.classList.toggle('low', remain < 10000);
  }
}
let lastEarlyTickAt = 0;
setInterval(async () => {
  if (!store || !room || !code) return;
  tickTimerDom();
  if (tickBusy) return;
  const byDeadline = (room.phase === 'planning' || room.phase === 'results') && room.phaseDeadline && store.now() >= room.phaseDeadline;
  let byDone = false;
  if (room.phase === 'planning') {
    const humans = countriesList(room).filter((c) => c.alive && c.owner === 'human' && !c.automated);
    byDone = humans.length > 0 && humans.every((c) => (c.ap || 0) <= 0 || !!room.players?.[c.pid]?.donePlanning);
  }
  if (byDeadline || byDone) {
    const nowMs = Date.now();
    if (!byDeadline && nowMs - lastEarlyTickAt < 3000) return;
    lastEarlyTickAt = nowMs;
    tickBusy = true;
    try { await dispatch({ type: 'tick' }); } finally { tickBusy = false; }
  }
}, 700);

// ---------- Тестовые хуки для ботов (невидимы игроку) ----------
window.gameApi = {
  state: () => room,
  me: () => pid,
  countries: () => countriesList(room),
  dispatch: (a) => dispatch(a),
  submit: (action, targetId) => dispatch({ type: 'submitAction', pid, action, targetId }),
  tick: () => dispatch({ type: 'tick' }),
  settings: () => (room ? settingsOf(room) : null),
};

// ---------- Старт ----------
(async () => {
  try {
    store = await createStore();
  } catch (err) {
    console.error('Не удалось запустить хранилище', err);
    store = null;
  }
  if (!store) {
    appEl.innerHTML = `<div class="card center" style="margin-top:40px"><h2>😕 Не удалось загрузиться</h2><p class="hint">Обнови страницу. Если ошибка повторяется — напиши об этом мне.</p></div>`;
    return;
  }
  // код из ?room=ТЕКСТ для удобства
  const q = new URLSearchParams(location.search);
  if (q.get('room') && !location.hash) location.hash = '#/room/' + q.get('room').toUpperCase();
  await onRoute();
})();


// ============================================================
// ПРОТОТИП 2 (v2 layout): экраны Clash Royale-стиля с нижней
// панелью и свайпом, редактор с закреплённым превью, обучение,
// автозасейв профиля. Функции ниже переопределяют старые
// (draftFromPlayer, enterFromLanding, editorHtml, renderLobby,
// gameHtml) — в JS побеждает последнее объявление.
// ============================================================

ui.edCat = ui.edCat || {};
ui.actCat = ui.actCat || 'all';
ui.pickAction = ui.pickAction || null;
ui.tutStep = ui.tutStep || 0;
ui.tutOpen = !!ui.tutOpen;
ui.helpTopic = ui.helpTopic || null;

// ---------- Бэкап профиля и автозасейв ----------
function v2ProfileBackupLoad() {
  try {
    const raw = localStorage.getItem('wg_last_profile');
    if (!raw) return null;
    const v = JSON.parse(raw);
    return v && v.profile ? v : null;
  } catch { return null; }
}
function v2ProfileBackupSave() {
  if (!ui.draft) return;
  try {
    const { nick, realName, ...profile } = ui.draft;
    localStorage.setItem('wg_last_profile', JSON.stringify({ nick: nick || ui.nick || '', realName: realName ?? ui.realName ?? '', profile }));
  } catch { /* ignore */ }
}
let v2SaveTimer = null;
function scheduleDraftSave() {
  if (!ui.showEditor || !ui.draft) return;
  v2ProfileBackupSave();
  clearTimeout(v2SaveTimer);
  v2SaveTimer = setTimeout(() => {
    if (!ui.draft) return;
    const { nick, realName, ...profile } = ui.draft;
    rememberName(cleanStr(nick || ui.nick, 20), cleanStr(realName ?? '', 24));
    dispatch({ type: 'setProfile', pid, profile, nick, realName });
  }, 700);
}

function draftFromPlayer(p) {
  const backup = v2ProfileBackupLoad();
  const base = {
    nick: p?.nick || backup?.nick || ui.nick || '', realName: p?.realName ?? backup?.realName ?? ui.realName ?? '',
    leaderFirst: '', leaderLast: '', leaderPatronymic: '', countryName: '', capitalName: '',
    gov: 'democracy', govCustom: sanitizeGovCustom({}, 'democracy'),
    avatar: clone(DEFAULT_AVATAR), flag: clone(DEFAULT_FLAG),
  };
  const fromBackup = backup?.profile ? clone(backup.profile) : null;
  if (p?.profile) {
    const pr = clone(p.profile);
    return { ...base, ...(fromBackup || {}), ...pr, govCustom: sanitizeGovCustom(pr.govCustom, pr.gov || 'democracy'), avatar: sanitizeAvatar(pr.avatar), flag: sanitizeFlag(pr.flag), nick: p.nick || base.nick, realName: p.realName ?? base.realName };
  }
  if (fromBackup) {
    return { ...base, ...fromBackup, govCustom: sanitizeGovCustom(fromBackup.govCustom, fromBackup.gov || 'democracy'), avatar: sanitizeAvatar(fromBackup.avatar), flag: sanitizeFlag(fromBackup.flag) };
  }
  return base;
}

async function enterFromLanding(solo) {
  const nickEl = document.getElementById('nickIn');
  const realEl = document.getElementById('realIn');
  const nick = cleanStr(nickEl?.value || ui.nick || (solo ? 'Правитель' : ''), 20);
  const real = cleanStr(realEl?.value || ui.realName, 24);
  if (!nick) { toast('Напиши свой ник — без него друзья тебя не узнают 👤'); nickEl?.focus(); return; }
  rememberName(nick, real);
  const c = await createRoom();
  if (!c) { toast('Комната не создалась. Попробуй ещё раз.'); return; }
  sessionStorage.setItem('wg_pending', JSON.stringify({ code: c, nick, realName: real }));
  location.hash = '#/room/' + c;
  if (solo) {
    await subscribeRoom(c);
    await dispatch({ type: 'join', pid, nick, realName: real });
    // Соло берёт СОХРАНЁННОГО персонажа, если он есть (раньше тут всегда был рандом — тот самый баг).
    const backup = v2ProfileBackupLoad();
    let prof;
    if (backup?.profile) {
      const bp = clone(backup.profile);
      const rngN = rngOf(Date.now(), 'solo-name');
      const part = COUNTRY_NAME_PARTS[Math.floor(rngN() * COUNTRY_NAME_PARTS.length)];
      const gov = GOV_IDS.includes(bp.gov) ? bp.gov : 'democracy';
      prof = {
        leaderFirst: cleanStr(bp.leaderFirst, 20) || nick,
        leaderLast: cleanStr(bp.leaderLast, 24),
        leaderPatronymic: cleanStr(bp.leaderPatronymic, 24),
        countryName: cleanStr(bp.countryName, 28) || (part[0] + part[1]),
        capitalName: cleanStr(bp.capitalName, 28) || 'Столица',
        gov, govCustom: sanitizeGovCustom(bp.govCustom, gov),
        avatar: sanitizeAvatar(bp.avatar), flag: sanitizeFlag(bp.flag),
      };
    } else {
      prof = randomProfile(rngOf(Date.now(), 'solo'), nick);
      prof.leaderFirst = nick;
    }
    await dispatch({ type: 'setProfile', pid, profile: prof, nick, realName: real });
    await dispatch({ type: 'start', pid });
    toast('🎲 Соло-партия с ботами началась! Выбери действия в кабинете.');
  }
}

// ---------- Редактор v2: превью сверху всегда, категории снизу ----------
function editorHtml(d) {
  const step = ui.draftStep || 1;
  const cats = {
    2: [['face', '👤 Лицо'], ['hair', '💇 Волосы'], ['body', '🧍 Тело'], ['clothes', '👕 Одежда'], ['acc', '🕶️ Аксессуары']],
    3: [['gov', '🏛️ Строй'], ['style', '✨ Стиль'], ['auto', '🤖 Автоматика']],
    4: [['shapes', '➕ Фигуры'], ['layer', '🎚️ Слой'], ['bg', '🎨 Фон и готовые']],
  };
  const defaultCat = { 2: 'face', 3: 'gov', 4: 'shapes' };
  const cat = step === 1 ? '' : (ui.edCat[step] || defaultCat[step]);
  let opts = '';
  if (step === 1) {
    opts = `
      <label class="f-label" for="f_nick">Ник в игре</label><input type="text" id="f_nick" data-draftpath="nick" value="${esc(d.nick)}" placeholder="Например, Босс">
      <label class="f-label" for="f_realName">Настоящее имя</label><input type="text" id="f_realName" data-draftpath="realName" value="${esc(d.realName)}" placeholder="Друзья узнают тебя по нему">
      <label class="f-label" for="f_leaderFirst">Имя правителя *</label><input type="text" id="f_leaderFirst" data-draftpath="leaderFirst" value="${esc(d.leaderFirst)}" placeholder="Иван">
      <label class="f-label" for="f_leaderLast">Фамилия</label><input type="text" id="f_leaderLast" data-draftpath="leaderLast" value="${esc(d.leaderLast)}" placeholder="Грозный">
      <label class="f-label" for="f_leaderPatronymic">Отчество</label><input type="text" id="f_leaderPatronymic" data-draftpath="leaderPatronymic" value="${esc(d.leaderPatronymic)}" placeholder="Иванович">
      <label class="f-label" for="f_countryName">Название страны *</label>
      <div style="display:flex;gap:8px"><input type="text" id="f_countryName" data-draftpath="countryName" value="${esc(d.countryName)}" placeholder="Пузырия"><button type="button" class="btn btn-small" data-act="gen-country">🎲 Случайно</button></div>
      <label class="f-label" for="f_capitalName">Название столицы</label>
      <div style="display:flex;gap:8px"><input type="text" id="f_capitalName" data-draftpath="capitalName" value="${esc(d.capitalName)}" placeholder="Бублинск"><button type="button" class="btn btn-small" data-act="gen-capital">🎲 Случайно</button></div>
      <p class="hint mt">✨ Всё сохраняется само, как только ты что-то меняешь.</p>`;
  } else if (step === 2) {
    const a = d.avatar;
    if (cat === 'face') {
      opts = `
        ${edSection('Пол', optChips('avatar.gender', GENDERS, a.gender))}
        ${edSection('Глаза', optChips('avatar.eyes', EYE_STYLES, a.eyes))}
        ${edSection('Цвет глаз', colorRow('avatar.eyeColor', EYE_COLORS, a.eyeColor))}
        ${edSection('Уши', optChips('avatar.ears', EAR_STYLES, a.ears))}
        ${edSection('Нос', optChips('avatar.nose', NOSE_STYLES, a.nose))}
        ${edSection('Рот', optChips('avatar.mouth', MOUTH_STYLES, a.mouth))}
        ${edSection('Растительность на лице', optChips('avatar.facialHair', FACIAL_HAIR, a.facialHair))}
        ${edSection('Особенности (можно несколько)', `<div class="swatch-row">${FEATURES.map((f) => `<button type="button" class="chip opt-btn ${a.features?.[f.id] ? 'on' : ''}" data-togglepath="avatar.features.${f.id}">${f.label}</button>`).join('')}</div>`)}`;
    } else if (cat === 'hair') {
      opts = `
        ${edSection('Причёска', optChips('avatar.hair', HAIR_STYLES, a.hair))}
        ${edSection('Цвет волос', colorRow('avatar.hairColor', HAIR_COLORS, a.hairColor))}`;
    } else if (cat === 'body') {
      opts = `
        ${edSection('Пропорции: худой ↔ толстый', `<input type="range" min="0" max="100" value="${a.body}" data-range="avatar.body" style="width:100%;height:38px"> <span class="hint" id="bodyVal">${a.body}</span>`)}
        ${edSection('Цвет кожи', colorRow('avatar.skin', SKINS, a.skin))}`;
    } else if (cat === 'clothes') {
      opts = `
        ${edSection('Верхняя одежда', optChips('avatar.top', TOP_STYLES, a.top))}
        ${edSection('Цвет верха', colorRow('avatar.topColor', TOP_COLORS, a.topColor))}
        ${edSection('Нижняя одежда', optChips('avatar.bottom', BOTTOM_STYLES, a.bottom))}
        ${edSection('Цвет низа', colorRow('avatar.bottomColor', BOTTOM_COLORS, a.bottomColor))}
        ${edSection('Головной убор', optChips('avatar.hat', HAT_STYLES, a.hat))}
        ${edSection('Цвет головного убора', colorRow('avatar.hatColor', HAT_COLORS, a.hatColor))}`;
    } else {
      opts = `
        ${edSection('Очки', optChips('avatar.glasses', GLASSES_STYLES, a.glasses))}
        ${edSection('Цвет очков', colorRow('avatar.glassesColor', GLASSES_COLORS, a.glassesColor))}
        ${edSection('Серьги', optChips('avatar.earrings', EARRING_STYLES, a.earrings))}
        ${edSection('На шее: цепочка / галстук / шарф', optChips('avatar.necklace', NECK_STYLES, a.necklace))}
        ${edSection('Цвет аксессуара на шее', colorRow('avatar.necklaceColor', NECK_COLORS, a.necklaceColor))}`;
    }
  } else if (step === 3) {
    const gc = d.govCustom || {};
    const accentLabel = { democracy: 'Цвет ленты президента', socialism: 'Цвет знамени', monarchy: 'Цвет короны', dictatorship: 'Цвет фуражки и акцентов' }[d.gov];
    if (cat === 'gov') {
      opts = `
        <div class="gov-grid">${GOV_IDS.map((g) => `<button type="button" class="gov-card ${d.gov === g ? 'on' : ''}" data-act="pick-gov" data-gov="${g}"><div style="font-size:15px;font-weight:900">${GOVS[g].icon} ${GOVS[g].label}</div><div class="hint">${esc(GOVS[g].blurb)}</div></button>`).join('')}</div>
        <p class="hint mt">✨ ${esc(GOV_CUSTOM_NOTES[d.gov] || '')}</p>`;
    } else if (cat === 'style') {
      opts = `
        <label class="f-label" for="f_title">Титул правителя</label>
        <select id="f_title" data-changepath="govCustom.title">${(GOVS[d.gov].titleOptions || []).map((t) => `<option value="${esc(t)}" ${gc.title === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>
        <label class="f-label" for="f_motto">Девиз страны (на стене кабинета)</label>
        <input type="text" id="f_motto" data-draftpath="govCustom.motto" value="${esc(gc.motto || '')}" placeholder="Например: Вперёд, к хаосу!">
        ${edSection(accentLabel || 'Акцентный цвет', colorRow(d.gov === 'monarchy' ? 'govCustom.crownColor' : 'govCustom.accentColor', [...FLAG_PALETTE, '#f6c343'], d.gov === 'monarchy' ? (gc.crownColor || '#f6c343') : (gc.accentColor || '#c0392b')))}
        ${d.gov === 'monarchy' ? `
          ${edSection('Форма короны', optChips('govCustom.crownForm', CROWN_FORMS, gc.crownForm))}
          ${edSection('Камень в короне', optChips('govCustom.gem', CROWN_GEMS.map((g) => ({ id: g.id, label: g.label })), gc.gem))}` : ''}
        ${d.gov === 'socialism' ? edSection('Монумент в кабинете', optChips('govCustom.monument', [{ id: 'statue', label: '🗽 Статуя' }, { id: 'factory', label: '🏭 Завод' }, { id: 'rocket', label: '🚀 Ракета' }, { id: 'columns', label: '🏛️ Колонны' }], gc.monument)) : ''}`;
    } else {
      opts = `
        <label class="f-label" for="f_timeout">Если ход истёк без тебя, игра:</label>
        <select id="f_timeout" data-changepath="govCustom.timeoutPolicy">${TIMEOUT_POLICIES.map((t) => `<option value="${t.id}" ${gc.timeoutPolicy === t.id ? 'selected' : ''}>${esc(t.label)}</option>`).join('')}</select>
        <label style="display:flex;gap:8px;align-items:center;margin-top:10px;font-weight:800"><input type="checkbox" data-checkpath="govCustom.allowWar" ${gc.allowWar ? 'checked' : ''} style="width:22px;height:22px"> Разрешаю автоматике начинать войны без меня (по умолчанию — нет)</label>
        <p class="hint mt">Автоматика не начнёт войну без твоего разрешения — игра никогда не ввязывается в войну от твоего имени молча.</p>`;
    }
  } else {
    const f = d.flag;
    const layers = list(f.layers);
    const li = Math.min(ui.flagLayerIdx, Math.max(0, layers.length - 1));
    const L = layers[li];
    const presetBtn = (id, label) => `<button type="button" class="chip opt-btn" data-act="flag-preset" data-preset="${id}">${label}</button>`;
    if (cat === 'shapes') {
      opts = `
        <p class="hint">👇 Нажми фигуру — она появится на флаге в центре. Дальше — во вкладке 🎚️ Слой.</p>
        <div class="flag-shape-grid">${FLAG_SHAPES.map((s) => `<button type="button" class="chip opt-btn flag-shape-btn" data-act="flag-add" data-shape="${s.id}"><span style="font-size:20px">${s.icon}</span> ${esc(s.label)}</button>`).join('')}</div>`;
    } else if (cat === 'layer') {
      opts = `
        <h3 style="margin:12px 0 2px;font-size:16px">Слои флага</h3>
        <div class="swatch-row">${layers.map((l, i) => `<button type="button" class="chip opt-btn ${i === li ? 'on' : ''}" data-act="flag-select" data-idx="${i}">${i + 1}. ${esc(FLAG_SHAPES.find((s) => s.id === l.shape)?.label || l.shape)} <span style="display:inline-block;width:12px;height:12px;border-radius:3px;background:${l.color};border:1px solid #26384a"></span></button>`).join('') || '<span class="hint">Слоёв нет — один холст. Добавь фигуру во вкладке ➕ Фигуры.</span>'}</div>
        ${L ? `
          ${edSection('Цвет выбранного слоя', colorRow('flaglayer.color', FLAG_PALETTE, L.color))}
          ${edSection('Положение и размер слоя', `
            <label class="f-label" style="margin-top:4px">↔ Горизонтально: <span id="flxVal">${L.x}</span></label><input type="range" min="-20" max="120" value="${L.x}" data-flagslider="x" style="width:100%;height:36px">
            <label class="f-label">↕ Вертикально: <span id="flyVal">${L.y}</span></label><input type="range" min="-20" max="120" value="${L.y}" data-flagslider="y" style="width:100%;height:36px">
            <label class="f-label">⤢ Размер: <span id="flsVal">${L.size}</span></label><input type="range" min="4" max="160" value="${L.size}" data-flagslider="size" style="width:100%;height:36px">
            <label class="f-label">⟳ Угол: <span id="flrVal">${L.rot}°</span></label><input type="range" min="-180" max="180" value="${L.rot}" data-flagslider="rot" style="width:100%;height:36px">`)}
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px">
            <button type="button" class="btn btn-small" data-act="flag-duplicate">⧉ Дублировать</button>
            <button type="button" class="btn btn-small" data-act="flag-up">⬆ Выше</button>
            <button type="button" class="btn btn-small" data-act="flag-down">⬇ Ниже</button>
            <button type="button" class="btn btn-red btn-small" data-act="flag-delete">🗑 Удалить слой</button>
          </div>` : ''}`;
    } else {
      opts = `
        ${edSection('Цвет холста (фона)', colorRow('flag.bg', FLAG_PALETTE, f.bg))}
        ${edSection('Готовые флаги — одним нажатием', `<div class="swatch-row">${presetBtn('h3', '↕ Триколор')}${presetBtn('v3', '↔ Триколор')}${presetBtn('cross', '✚ Крест')}${presetBtn('circle', '● Круг')}${presetBtn('nordic', 'Скандинавский крест')}${presetBtn('sunny', '☀️ Солнечный')}</div>`)}
        <p class="hint mt">Так можно собрать и настоящие флаги: например, триколор, крест или круг с полумесяцем.</p>`;
    }
  }
  const preview = step === 4
    ? `<div id="flagPreview" class="ed-stage-flag">${flagSvg(d.flag, 'flag-big')}</div>`
    : step === 3
      ? `<div id="govPreview" class="ed-stage-av">${avatarSvg(d.avatar, crownFromDraft(d))}</div>`
      : `<div id="avatarPreview" class="ed-stage-av">${avatarSvg(d.avatar, crownFromDraft(d))}</div>`;
  const nm = [d.leaderFirst, d.leaderLast, d.leaderPatronymic].filter(Boolean).join(' ');
  const stepTabs = [[1, '📝 Профиль'], [2, '🎭 Аватар'], [3, '🏛️ Строй'], [4, '🚩 Флаг']];
  return `
  <div class="editor">
    <div class="ed-top">
      <button type="button" class="ed-close" data-act="ed-close" aria-label="В лобби">✕</button>
      ${preview}
      <div class="ed-caption"><b>${esc(nm || 'Без имени')}</b> · ${esc(d.countryName || 'Без страны')} · ${esc(GOVS[d.gov]?.label || '')}</div>
    </div>
    <div class="ed-cats" data-scrollsave="ed-cats">${step === 1 ? '<span class="chip on">📝 Имя, страна и столица</span>' : (cats[step] || []).map(([id, label]) => `<button type="button" class="chip opt-btn ${cat === id ? 'on' : ''}" data-act="ed-cat" data-cat="${id}">${label}</button>`).join('')}</div>
    <div class="ed-opts" data-scrollsave="ed-opts">${opts}</div>
    <div class="ed-bottombar">
      ${stepTabs.map(([n, label]) => `<button type="button" class="ed-stepbtn ${step === n ? 'on' : ''}" data-act="ed-step" data-step="${n}">${label}</button>`).join('')}
      <button type="button" class="btn btn-green ed-savebtn" data-act="save-profile">💾 Готово</button>
    </div>
  </div>`;
}

// ---------- Лобби v2 ----------
function v2PlayerMini(p) {
  const prof = p.profile;
  const av = prof ? avatarSvg(prof.avatar, prof.gov === 'monarchy' ? crownFromDraft({ gov: prof.gov, govCustom: prof.govCustom, avatar: prof.avatar }) : null) : '<div style="font-size:40px">👤</div>';
  return `<div class="player-mini ${p.id === pid ? 'me' : ''}">
    ${av}
    <div class="pm-nick"><b>${esc(p.nick)}</b>${isHost(room, p.id) ? ' 👑' : ''}</div>
    ${prof ? `<div class="pm-sub">${esc(prof.countryName || '…')}</div><div class="pm-sub">${esc(GOVS[prof.gov]?.icon || '')} ${esc(titleOfGov(prof.gov))}</div>` : '<div class="pm-sub">собирает…</div>'}
    <div class="pm-badges"><span>${p.profileComplete ? '✅ Готов' : '✏️ Нет'}</span>${p.tutorialDone ? '<span>🎓 Урок</span>' : ''}</div>
  </div>`;
}

function renderLobby(me) {
  const host = isHost(room, pid);
  const st = settingsOf(room);
  const players = playersList(room);
  const joinUrl = `${location.origin}${location.pathname}#/room/${room.code}`;
  const suggested = suggestedCountries(room);
  if (!ui.draft && me) ui.draft = draftFromPlayer(me);
  if (me && !me.profileComplete && !ui.editorClosedOnce) ui.showEditor = true;
  const editorActive = !!ui.showEditor;
  if (editorActive && ui.draft) {
    appEl.innerHTML = editorHtml(ui.draft);
    return;
  }
  // Обучение показываем один раз при первом входе в лобби (не во время редактирования).
  let tutSeen = true;
  try { tutSeen = !!localStorage.getItem('wg_tut_seen'); } catch { /* ignore */ }
  if (!tutSeen && !ui.tutOpen) { ui.tutOpen = true; ui.tutStep = 0; }
  const allReady = players.length > 0 && players.every((p) => p.profileComplete);
  const notReady = players.filter((p) => !p.profileComplete).map((p) => p.nick);
  const hint = host
    ? (allReady ? '🎉 Все собрали правителей — можно стартовать!' : `⏳ Ждём: ${notReady.join(', ')} — пусть нажмут «Правитель»`)
    : (me?.profileComplete ? '✅ Ты готов! Ждём остальных и хоста.' : '👇 Собери правителя кнопкой «Правитель»');
  appEl.innerHTML = `
  <div class="lobby2">
    <div class="lobby-top">
      <div>
        <div class="room-code-big">🌍 ${esc(room.code)}</div>
        <div class="hint">Друзья зайдут по ссылке или коду</div>
      </div>
      <div class="lobby-qr">${qrSvg(joinUrl)}</div>
    </div>
    <div class="lobby-links">
      <button type="button" class="btn btn-small btn-gold" data-act="copy-link">🔗 Копировать ссылку</button>
      <button type="button" class="btn btn-small" data-act="go-home">🏠 Главная</button>
    </div>
    <div class="players-row">${players.map(v2PlayerMini).join('')}</div>
    ${host ? `
    <div class="card lobby-settings">
      <h3>👑 Условия игры</h3>
      <div class="settings-grid">
        <div><label class="f-label" for="setTurns">Ходов</label><select id="setTurns" data-setting="totalTurns">${CONFIG.turnsOptions.map((n) => `<option value="${n}" ${st.totalTurns === n ? 'selected' : ''}>${n} ходов</option>`).join('')}</select></div>
        <div><label class="f-label" for="setSec">Время на ход</label><select id="setSec" data-setting="turnSeconds">${CONFIG.turnSecondsOptions.map((n) => `<option value="${n}" ${st.turnSeconds === n ? 'selected' : ''}>${n === 0 ? 'Без таймера' : n + ' сек'}</option>`).join('')}</select></div>
        <div><label class="f-label" for="setCountries">Всего стран</label><select id="setCountries" data-setting="totalCountries">${CONFIG.countriesOptions.map((n) => `<option value="${n}" ${st.totalCountries === n ? 'selected' : ''}>${n} стран${n === suggested ? ' ★' : ''}</option>`).join('')}</select><div class="hint">★ — игра рекомендует (${suggested} при ${players.length} игроках). Карта случайная: размер страны не выбрать, но строй слегка влияет на место.</div></div>
      </div>
    </div>` : `<div class="card center"><h3>⏳ Ждём хоста…</h3><p class="hint">Хост выберет условия и нажмёт «Старт».</p></div>`}
    <div class="lobby-hintbar">${esc(hint)}</div>
    <div class="lobbybar">
      <button type="button" class="btn" data-act="tut-open">🎓 Урок</button>
      <button type="button" class="btn btn-blue" data-act="open-editor">✏️ Правитель</button>
      ${host ? `<button type="button" class="btn btn-green lobby-start" data-act="start-game" ${allReady ? '' : 'disabled'}>🚀 Старт</button>` : '<button type="button" class="btn" disabled>⏳ Ждём хоста</button>'}
    </div>
    ${ui.tutOpen ? tutorialHtml() : ''}
  </div>`;
}

// ---------- Обучение и подсказки (оверлеи) ----------
function tutorialHtml() {
  const steps = TUTORIAL_STEPS;
  const i = Math.min(Math.max(0, ui.tutStep || 0), steps.length - 1);
  const s = steps[i];
  return `<div class="overlay"><div class="sheet tut-sheet">
    <div class="tut-icon">${s.icon}</div>
    <h2 class="center">${esc(s.title)}</h2>
    <p class="tut-text">${esc(s.text)}</p>
    <div class="tut-dots">${steps.map((_, j) => `<span class="dot ${j === i ? 'on' : ''}"></span>`).join('')}</div>
    <div class="tut-btns">
      <button type="button" class="btn" data-act="tut-close">Пропустить</button>
      ${i > 0 ? '<button type="button" class="btn" data-act="tut-prev">← Назад</button>' : ''}
      <button type="button" class="btn btn-green" data-act="tut-next">${i === steps.length - 1 ? '🎉 Понятно!' : 'Дальше →'}</button>
    </div>
  </div></div>`;
}

function v2HelpHtml() {
  const t = HELP_TOPICS[ui.helpTopic];
  if (!t) return '';
  return `<div class="overlay"><div class="sheet center">
    <div class="tut-icon" style="font-size:52px">${t.icon}</div>
    <h2>${esc(t.title)}</h2>
    <p class="tut-text">${esc(t.text)}</p>
    <button type="button" class="btn btn-green btn-block" data-act="help-close">Понятно 👍</button>
  </div></div>`;
}

function v2CloseTutorial() {
  ui.tutOpen = false;
  ui.tutStep = 0;
  try { localStorage.setItem('wg_tut_seen', '1'); } catch { /* ignore */ }
  dispatch({ type: 'tutorialDone', pid });
}

// ---------- Игра v2: экраны + нижняя панель ----------
function v2EffectCount(c, kind) { return list(c.effects).filter((e) => e.kind === kind).length; }
function v2IncomeOf(c, polys, total) {
  const pct = ((polys?.[c.id]?.area || 0) / total) * 100;
  let inc = Math.round(pct * CONFIG.income.basePerAreaPercent * (0.75 + 0.15 * (c.res.econLv || 1)));
  inc += v2EffectCount(c, 'trade') * CONFIG.income.tradePerTurn;
  inc += v2EffectCount(c, 'sanctions') * CONFIG.income.sanctionsPerTurn;
  inc += (CONFIG.govBonus[c.gov]?.perTurn?.gold) || 0;
  return inc;
}
function v2Blockers(mine) {
  if (!mine || !mine.alive || mine.automated) return 0;
  let n = list(mine.pendingEvents).length;
  n += list(room.proposals).filter((p) => p.toCid === mine.id && p.status === 'pending').length;
  for (const we of [room.worldEvent, room.worldEvent2]) if (we && we.kind === 'vote' && we.votes?.[mine.id] === undefined) n++;
  return n;
}

function v2OfficePanel(mine, polys, total) {
  const me = myPlayer();
  let h = '';
  h += worldEventCardHtml(room.worldEvent, false);
  if (room.worldEvent2) h += worldEventCardHtml(room.worldEvent2, true);
  if (!mine) {
    return h + `<div class="card center"><h2>👀 Ты зритель</h2><p class="hint">Твоей страны пока нет, но ты можешь советовать правителям в событиях и голосовать в мировых — от твоих голосов реально зависит исход!</p></div>` + personalEventsHtml(null);
  }
  const decor = OFFICE_DECOR[mine.gov] || OFFICE_DECOR.democracy;
  const monumentIcon = { statue: '🗽', factory: '🏭', rocket: '🚀', columns: '🏛️' }[mine.govCustom?.monument] || '';
  const queued = list(room.queue).filter((q) => q.actor === mine.id);
  const pct = total ? (((polys?.[mine.id]?.area || 0) / total) * 100).toFixed(1) : '0';
  const income = v2IncomeOf(mine, polys, total);
  const apDots = Array.from({ length: CONFIG.actionPointsCap }, (_, i) => `<span class="ap2-dot ${i < (mine.ap || 0) ? 'on' : ''}"></span>`).join('');
  h += `
  <div class="office2" style="background:${decor.wall}">
    <div class="office2-top">
      <div class="office2-av">${avatarForCountry(mine)}</div>
      <div class="office2-name">
        <div class="office2-leader">${esc(mine.leaderName)}</div>
        <div>${esc(mine.countryName)} · ${esc(titleOfGov(mine.gov))}${mine.realName ? ` <span class="realname">${esc(mine.realName)}</span>` : ''}</div>
        <div class="hint">🏛️ столица ${esc(mine.capitalName || '')} · 🗺️ ${pct}% мира · ${decor.items.join(' ')} ${monumentIcon}</div>
        <div class="office2-motto">«${esc(mine.govCustom?.motto || `${mine.countryName} — вперёд!`)}»</div>
      </div>
      <div class="office2-flag">${flagSvg(mine.flag)}</div>
    </div>
  </div>
  <div class="res-row">
    <button type="button" class="res-chip" data-act="help" data-topic="gold"><span class="res-ic">💰</span><b>${mine.res.gold}</b><small>казна · +${income}/ход</small></button>
    <button type="button" class="res-chip" data-act="help" data-topic="army"><span class="res-ic">🪖</span><b>${mine.res.army}</b><small>армия</small></button>
    <button type="button" class="res-chip" data-act="help" data-topic="happy"><span class="res-ic">😊</span><b>${Math.round(mine.res.happy)}</b><small>счастье</small></button>
    <button type="button" class="res-chip" data-act="help" data-topic="influence"><span class="res-ic">⭐</span><b>${mine.res.influence}</b><small>влияние</small></button>
  </div>
  <div class="ap-row2">
    <button type="button" class="ap-chip" data-act="help" data-topic="ap">⚡ Действия: ${apDots} <b>${mine.ap || 0}</b></button>
    ${queued.length ? `<span class="queue-chips">${queued.map((q) => `<span class="queue-chip">${ACTIONS[q.action]?.icon || ''} ${esc(ACTIONS[q.action]?.short || q.action)}${q.target ? ' → ' + esc(room.countries[q.target]?.countryName || '') : ''}</span>`).join('')}</span>` : ''}
  </div>
  <div class="advisor"><div class="adv-face">🤖</div><div><b>Советник:</b> ${esc(advisorTip(mine, countriesList(room)))}</div></div>
  ${!mine.alive ? '<div class="event-banner center">💀 Ваша страна пала. Можно смотреть, советовать в событиях и болтать в чате.</div>' : ''}
  ${mine.automated && mine.alive ? '<div class="event-banner center">🤖 Страна под автоматикой: вы пропустили больше половины ходов. Смотрите и советуйте в событиях!</div>' : ''}`;
  h += personalEventsHtml(mine);
  h += proposalsHtml(mine);
  if (mine.alive && !mine.automated) {
    h += `
    <div class="office-finish-row">
      <button type="button" class="btn btn-gold" data-act="finish-planning" ${me?.donePlanning ? 'disabled' : ''}>${me?.donePlanning ? '✅ Ты всё сделал, ждём остальных' : '✅ Я всё сделал — дальше без меня'}</button>
      ${isHost(room, pid) && settingsOf(room).turnSeconds === 0 ? '<button type="button" class="btn btn-blue" data-act="host-end-planning">👑 Завершить ход для всех</button>' : ''}
    </div>
    <div class="card timeout-card">
      <h3>🤖 Если ход истёк без тебя</h3>
      <select id="timeoutSel" data-timeout="policy">${TIMEOUT_POLICIES.map((t) => `<option value="${t.id}" ${mine.timeoutPolicy === t.id ? 'selected' : ''}>${esc(t.label)}</option>`).join('')}</select>
      <label style="display:flex;gap:8px;align-items:center;margin-top:8px;font-weight:800"><input type="checkbox" data-timeout="allowWar" ${mine.allowWar ? 'checked' : ''} style="width:22px;height:22px"> Автоматике можно войны без меня</label>
    </div>`;
  }
  const lastNews = list(room.news).sort((a, b) => (b.at || 0) - (a.at || 0))[0];
  if (lastNews) h += `<button type="button" class="ticker" data-act="tab" data-tab="news">📰 ${esc(String(lastNews.text).slice(0, 100))} …</button>`;
  h += `<button type="button" class="btn btn-small ticker-exit" data-act="go-home">🚪 Выйти в меню</button>`;
  return h;
}

function v2ActionsPanel(mine) {
  if (!mine) return `<div class="card center"><h2>👀 Ты зритель</h2><p class="hint">Своих действий нет — загляни в 🏛️ Кабинет и посоветуй правителям в событиях!</p></div>`;
  if (!mine.alive) return `<div class="card center"><h2>💀 Страна пала</h2><p class="hint">Действий больше нет, но кабинет всё ещё открыт для советов зрителям.</p></div>`;
  if (mine.automated) return `<div class="card center"><h2>🤖 Автоматика играет за тебя</h2><p class="hint">Ты пропустил больше половины ходов. Следи за миром на карте 🗺️ и в новостях 📰!</p></div>`;
  const me = myPlayer();
  if (ui.pickAction) {
    const def = ACTIONS[ui.pickAction];
    const polys = computePolygons(room);
    const total = totalLandArea(room);
    const rows = countriesList(room).filter((c) => c.alive && c.id !== mine.id)
      .sort((a, b) => (polys[b.id]?.area || 0) - (polys[a.id]?.area || 0));
    return `
    <div class="targets-head">
      <button type="button" class="btn btn-small" data-act="pick-back">← Назад</button>
      <h3>${def?.icon || ''} ${esc(def?.label || '')} — на кого?</h3>
    </div>
    <div class="targets-list">
      ${rows.map((c) => {
        const pct = total ? (((polys[c.id]?.area || 0) / total) * 100).toFixed(1) : '0';
        return `<button type="button" class="target-row2" data-act="target2" data-action="${ui.pickAction}" data-target="${c.id}">
          ${flagSvg(c.flag, 'flag-small')}
          <span class="tg-main"><b>${esc(c.countryName)}</b> · ${esc(c.leaderName)}${ownerBadge(c)}</span>
          <span class="tg-sub">${pct}% мира</span>
          ${relBarHtml(mine, c.id)}
        </button>`;
      }).join('') || '<p class="hint center">Некого выбрать.</p>'}
    </div>`;
  }
  const cat = ui.actCat || 'all';
  const cats = [['all', '🌍 Все'], ...ACTION_CATEGORIES.map((c) => [c.id, `${c.icon} ${c.label}`])];
  const cards = Object.entries(ACTIONS).filter(([, a]) => cat === 'all' || a.cat === cat);
  return `
  <div class="act2-head">
    <div class="cat-chips">${cats.map(([id, label]) => `<button type="button" class="chip opt-btn ${cat === id ? 'on' : ''}" data-act="act-cat" data-cat="${id}">${esc(label)}</button>`).join('')}</div>
    <div class="hint">⚡ — крупное действие (есть ${mine.ap || 0} из ${CONFIG.actionPointsCap}) · 📨 — предложение (бесплатно, решает цель)</div>
  </div>
  <div class="act-grid2">
    ${cards.map(([id, a]) => {
      const cost = CONFIG.actionCosts[id] || 0;
      return `<button type="button" class="act-card ${a.consent ? 'consent' : ''}" data-act="pick2" data-action="${id}">
        <span class="act-ic">${a.icon}</span>
        <span class="act-lb">${esc(a.label)}</span>
        <span class="act-badges">${a.ap ? '<span class="bdg bdg-ap">⚡1</span>' : '<span class="bdg bdg-free">📨 0</span>'}${cost ? `<span class="bdg">💰${cost}</span>` : ''}</span>
        <span class="act-ds">${esc(a.desc)}</span>
      </button>`;
    }).join('')}
  </div>
  <div class="office-finish-row">
    <button type="button" class="btn btn-gold" data-act="finish-planning" ${me?.donePlanning ? 'disabled' : ''}>${me?.donePlanning ? '✅ Всё сделано, ждём остальных' : '✅ Я всё сделал — дальше без меня'}</button>
  </div>`;
}

function v2MapPanel(mine, polys, total) {
  return `<div class="map-wrap">${mapSvg(polys, total)}</div>
  <p class="hint center mt">Нажми на страну — карточка правителя и быстрые действия.</p>
  <div class="country-list">${countriesList(room).slice().sort((a, b) => ((polys[b.id]?.area || 0) - (polys[a.id]?.area || 0))).map((c) => countryCardHtml(c, polys, total, mine)).join('')}</div>`;
}

function v2ResultsHtml() {
  const me = myPlayer();
  const mine = myCountry();
  const st = settingsOf(room);
  const standings = countriesList(room).slice()
    .sort((a, b) => scoreOf(room, b).total - scoreOf(room, a).total)
    .slice(0, 5);
  const medal = ['🥇', '🥈', '🥉'];
  const canReady = me && me.countryId && room.countries[me.countryId]?.alive && !room.countries[me.countryId]?.automated;
  return `<div class="paper">
    <div class="paper-head"><span>📰 «Мировой беспредел»</span><span>Ход ${room.resolvedTurn}/${st.totalTurns}</span></div>
    <h2 class="paper-title">📜 Итоги дня ${room.resolvedTurn}</h2>
    <div class="paper-list" data-scrollsave="paper-list">${newsHtml(room.resolvedTurn)}</div>
    <div class="paper-stand">
      <div class="stand-title">🏆 Таблица лидеров</div>
      ${standings.map((c, i) => `<div class="stand-row ${mine && c.id === mine.id ? 'me' : ''}"><span>${medal[i] || `${i + 1}.`}</span>${flagSvg(c.flag, 'flag-small')}<b>${esc(c.countryName)}</b><span class="stand-score">${scoreOf(room, c).total}</span></div>`).join('')}
    </div>
    ${mine ? `<p class="center paper-res">💰 ${mine.res.gold} · ⭐ ${mine.res.influence} · 🪖 ${mine.res.army} · 😊 ${Math.round(mine.res.happy)}</p>` : ''}
    ${canReady
      ? `<button type="button" class="btn btn-green btn-xl btn-block paper-btn" data-act="ready-next" ${me.readyNext ? 'disabled' : ''}>${me.readyNext ? '✅ Готов! Ждём остальных…' : '👍 Понятно — следующий ход'}</button>`
      : '<p class="hint center paper-wait">⏳ Ждём игроков… (автопереход — через пару минут)</p>'}
    <p class="hint center paper-note">Новости не пропадут: после старта хода они лежат во вкладке 📰 Новости.</p>
    <div class="paper-timer"><span id="timerText">--:--</span><div class="timer-bar-wrap"><div class="timer-bar" id="timerBar" style="width:100%"></div></div></div>
  </div>
  ${ui.tutOpen ? tutorialHtml() : ''}`;
}

function gameHtml() {
  if (room.phase === 'results') return v2ResultsHtml();
  let tutSeen = true;
  try { tutSeen = !!localStorage.getItem('wg_tut_seen'); } catch { /* ignore */ }
  if (!tutSeen && !ui.tutOpen && room.turn === 1 && !room.resolvedTurn) { ui.tutOpen = true; ui.tutStep = 0; }
  const mine = myCountry();
  const st = settingsOf(room);
  const polys = computePolygons(room);
  const total = totalLandArea(room);
  const tabs = [['office', '🏛️', 'Кабинет'], ['actions', '⚡', 'Действия'], ['map', '🗺️', 'Мир'], ['chat', '💬', 'Чат'], ['news', '📰', 'Новости']];
  const idx = Math.max(0, tabs.findIndex((t) => t[0] === ui.tab));
  const unread = list(room.chat).filter((m) => m.at > ui.lastReadChatAt && m.fromPid !== pid).length;
  const blockers = v2Blockers(mine);
  const bbBadge = (id) => {
    if (id === 'office' && blockers) return `<span class="bb-badge">${blockers}</span>`;
    if (id === 'chat' && unread && ui.tab !== 'chat') return `<span class="bb-badge">${unread}</span>`;
    return '';
  };
  return `
  <div class="game">
    <div class="slimhud">
      <span class="sh-chip">🎲 Ход <b>${room.turn}</b>/${st.totalTurns}</span>
      <span class="sh-chip">⏱ <span id="timerText">--:--</span></span>
      <div class="timer-bar-wrap sh-bar"><div class="timer-bar" id="timerBar" style="width:100%"></div></div>
      <button type="button" class="sh-tut" data-act="tut-open" aria-label="Обучение">🎓</button>
    </div>
    <div class="trackwrap">
      <div class="track" style="transform:translateX(-${idx * 100}%)">
        <section class="panel" data-scrollsave="panel-office">${v2OfficePanel(mine, polys, total)}</section>
        <section class="panel" data-scrollsave="panel-actions">${v2ActionsPanel(mine)}</section>
        <section class="panel" data-scrollsave="panel-map">${v2MapPanel(mine, polys, total)}</section>
        <section class="panel panel-chat" data-scrollsave="panel-chat">${chatHtml(mine)}</section>
        <section class="panel" data-scrollsave="panel-news"><div class="card"><h2>📰 Новости мира</h2><div class="mt">${newsHtml(null)}</div></div></section>
      </div>
    </div>
    <nav class="bottombar">
      ${tabs.map(([id, icon, label]) => `<button type="button" class="bb-btn ${ui.tab === id ? 'on' : ''}" data-act="tab" data-tab="${id}"><span class="bb-ic">${icon}</span><span class="bb-lb">${label}</span>${bbBadge(id)}</button>`).join('')}
    </nav>
    ${ui.helpTopic ? v2HelpHtml() : ''}
    ${ui.tutOpen ? tutorialHtml() : ''}
  </div>`;
}

// ---------- Новые кнопки v2 ----------
document.addEventListener('click', async (ev) => {
  const el = ev.target.closest?.('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  if (act === 'ed-cat') {
    ui.edCat = ui.edCat || {};
    ui.edCat[ui.draftStep || 1] = el.dataset.cat;
    render();
  } else if (act === 'ed-close') {
    ui.showEditor = false;
    ui.editorClosedOnce = true;
    render();
  } else if (act === 'act-cat') {
    ui.actCat = el.dataset.cat;
    ui.pickAction = null;
    render();
  } else if (act === 'pick2') {
    const def = ACTIONS[el.dataset.action];
    if (!def) return;
    if (def.needTarget) {
      ui.pickAction = el.dataset.action;
      render();
    } else {
      await doAction(el.dataset.action, null);
      ui.tab = 'office';
      render();
    }
  } else if (act === 'pick-back') {
    ui.pickAction = null;
    render();
  } else if (act === 'target2') {
    const a = el.dataset.action;
    const t = el.dataset.target;
    ui.pickAction = null;
    await doAction(a, t);
    ui.tab = 'office';
    render();
  } else if (act === 'help') {
    ui.helpTopic = el.dataset.topic;
    render();
  } else if (act === 'help-close') {
    ui.helpTopic = null;
    render();
  } else if (act === 'tut-open') {
    ui.tutOpen = true;
    ui.tutStep = 0;
    render();
  } else if (act === 'tut-next') {
    if ((ui.tutStep || 0) >= TUTORIAL_STEPS.length - 1) v2CloseTutorial();
    else ui.tutStep = (ui.tutStep || 0) + 1;
    render();
  } else if (act === 'tut-prev') {
    ui.tutStep = Math.max(0, (ui.tutStep || 0) - 1);
    render();
  } else if (act === 'tut-close') {
    v2CloseTutorial();
    render();
  }
});

// ---------- Автозасейв черновика редактора ----------
document.addEventListener('input', (ev) => {
  if (!ui.showEditor || !ui.draft) return;
  if (ev.target.closest?.('[data-draftpath],[data-colorpath],[data-range],[data-flagslider]')) scheduleDraftSave();
});
document.addEventListener('change', (ev) => {
  if (!ui.showEditor || !ui.draft) return;
  if (ev.target.closest?.('[data-changepath],[data-checkpath]')) scheduleDraftSave();
});
document.addEventListener('click', (ev) => {
  if (!ui.showEditor || !ui.draft) return;
  if (ev.target.closest?.('[data-setpath],[data-togglepath],[data-act="flag-add"],[data-act="flag-duplicate"],[data-act="flag-delete"],[data-act="flag-up"],[data-act="flag-down"],[data-act="flag-preset"],[data-act="pick-gov"],[data-act="gen-country"],[data-act="gen-capital"]')) scheduleDraftSave();
});

// ---------- Свайп между экранами ----------
let v2Touch = null;
document.addEventListener('touchstart', (ev) => {
  v2Touch = null;
  if (ui.modal || ui.tutOpen || ui.helpTopic || ui.showEditor) return;
  if (!document.querySelector('.track')) return;
  if (ev.target.closest?.('input,textarea,select')) return;
  const t0 = ev.touches?.[0];
  if (t0) v2Touch = { x: t0.clientX, y: t0.clientY };
}, { passive: true });
document.addEventListener('touchend', (ev) => {
  if (!v2Touch) return;
  const t = ev.changedTouches?.[0];
  const start = v2Touch;
  v2Touch = null;
  if (!t || !start) return;
  const dx = t.clientX - start.x;
  const dy = t.clientY - start.y;
  if (Math.abs(dx) < 60 || Math.abs(dy) > Math.abs(dx)) return;
  const order = ['office', 'actions', 'map', 'chat', 'news'];
  const i = Math.max(0, order.indexOf(ui.tab));
  const j = dx < 0 ? Math.min(order.length - 1, i + 1) : Math.max(0, i - 1);
  if (j !== i) {
    ui.tab = order[j];
    if (ui.tab === 'chat' && room) ui.lastReadChatAt = list(room.chat).reduce((a, m) => Math.max(a, m.at || 0), 0);
    render();
  }
}, { passive: true });
