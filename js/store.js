// STORE — комнаты: Firebase Realtime Database (игра с телефонов)
// или локальный демо-режим (?local=1 или Firebase недоступен: localStorage + BroadcastChannel).
// Интерфейс как в проекте novogonya-igra:
//   store.kind, store.now(), store.subscribe(code, cb), store.transact(code, fn)

export function getFirebaseConfig() {
  try {
    const saved = localStorage.getItem('wg_fb_config');
    if (saved) { const cfg = JSON.parse(saved); if (cfg && cfg.databaseURL && cfg.apiKey) return cfg; }
  } catch { /* ignore */ }
  const cfg = window.FIREBASE_CONFIG;
  if (cfg && cfg.databaseURL && cfg.apiKey) return cfg;
  return null;
}

export async function createStore() {
  const forceLocal = /[?&]local=1\b/.test(location.search);
  if (forceLocal) return createLocalStore();
  const cfg = getFirebaseConfig();
  if (!cfg) return createLocalStore();
  try {
    return await createFirebaseStore(cfg);
  } catch (err) {
    console.error('Firebase не запустился, переключаюсь в локальный режим:', err);
    const local = createLocalStore();
    local.error = err;
    return local;
  }
}

function createLocalStore() {
  const prefix = 'wgroom_';
  const subs = new Map();
  let bc = null;
  try { bc = new BroadcastChannel('wg_game'); } catch { /* ignore */ }
  const notify = (code) => {
    const set = subs.get(code);
    if (!set) return;
    let state = null;
    try { state = JSON.parse(localStorage.getItem(prefix + code)); } catch { /* ignore */ }
    for (const cb of [...set]) cb(state);
  };
  if (bc) bc.onmessage = (ev) => { if (ev.data && ev.data.code) notify(ev.data.code); };
  window.addEventListener('storage', (ev) => {
    if (ev.key && ev.key.startsWith(prefix)) notify(ev.key.slice(prefix.length));
  });
  return {
    kind: 'local',
    now: () => Date.now(),
    async subscribe(code, cb) {
      if (!subs.has(code)) subs.set(code, new Set());
      subs.get(code).add(cb);
      notify(code);
      return () => { const s = subs.get(code); if (s) s.delete(cb); };
    },
    async transact(code, fn) {
      const key = prefix + code;
      let cur = null;
      try { cur = JSON.parse(localStorage.getItem(key)); } catch { /* ignore */ }
      const next = fn(cur ? JSON.parse(JSON.stringify(cur)) : null);
      if (next === undefined) return { committed: false };
      localStorage.setItem(key, JSON.stringify(next));
      if (bc) bc.postMessage({ code });
      notify(code);
      return { committed: true, snapshot: next };
    },
  };
}

async function createFirebaseStore(cfg) {
  const { initializeApp } = await import('./vendor/firebase/firebase-app.js');
  const { getDatabase, ref, onValue, runTransaction } = await import('./vendor/firebase/firebase-database.js');
  const app = initializeApp(cfg);
  const db = getDatabase(app);
  let offset = 0;
  try {
    onValue(ref(db, '.info/serverTimeOffset'), (snap) => {
      const v = Number(snap.val());
      if (Number.isFinite(v)) offset = v;
    });
  } catch { /* ignore */ }
  return {
    kind: 'firebase',
    now: () => Date.now() + offset,
    async subscribe(code, cb) {
      const r = ref(db, `rooms/${code}`);
      return onValue(r, (snap) => cb(snap.val() || null),
        (err) => { console.error('Ошибка чтения комнаты:', err); cb(null); });
    },
    async transact(code, fn) {
      const r = ref(db, `rooms/${code}`);
      const res = await runTransaction(r, (cur) => {
        const next = fn(cur || null);
        // Firebase не принимает undefined/NaN в объектах — JSON-проход их убирает
        return next === undefined ? undefined : JSON.parse(JSON.stringify(next));
      }, { applyLocally: true });
      return { committed: res.committed, snapshot: res.snapshot ? res.snapshot.val() : null };
    },
  };
}
