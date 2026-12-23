'use strict';

/* ================= STATE ================= */

const today = (d = new Date()) => {
  const z = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
};

const STATE_VERSION = 3;

const freshDaily = (date) => ({ date, progress: { pushups: 0, situps: 0, squats: 0, run: 0 }, claimed: false, dungeon: null, timer: { acc: 0, start: null } });

function defaultState() {
  return {
    v: STATE_VERSION, awakened: false, name: '', level: 1, xp: 0, ap: 0,
    stats: { str: 10, vit: 10, agi: 10, int: 10, per: 10, wil: 10 },
    hp: 100, mp: 10, fatigue: 0, fatigueAt: Date.now(), gold: 0,
    job: 'Ninguno', jobQuest: null, title: null, titles: [], shadows: [],
    inventory: { box: 1 },
    targets: { pushups: 100, situps: 100, squats: 100, run: 10 },
    penaltyTask: '100 burpees',
    block: { hours: 4, apps: 'Instagram, TikTok, YouTube', mode: 'none', shortcut: 'SL Castigo' },
    daily: freshDaily(today()),
    penalty: null, stealthUsed: null,
    streak: 0, bestStreak: 0, totalDaily: 0, dungeons: 0,
    side: [
      { id: 1, name: 'Leer 20 páginas', xp: 30, stat: 'int', done: null },
      { id: 2, name: 'Tomar 2L de agua', xp: 20, stat: 'vit', done: null },
    ],
    sound: true, history: [],
    profile: null, weights: [], routineLog: [], log: null,
    theme: 'sl', themeUnlocked: false,
    equipped: null, event: null, eventDay: null, tests: {}, prs: 0, emergencies: 0, sideDone: 0, ach: {},
    journal: {},
    gear: { primos: 1600, pity5: 0, pity4: 0, inv: {}, eq: {} },
    pause: null, pauseDays: [], comm: null, season: null, seasonWins: 0, wreq: null, wreqDone: 0, friends: {}, cons: 0, bossKills: 0, consShield: null,
    gm: { unlocked: false, active: false, trial: null, lastFail: null, misses: [], perfect: null },
    // ASCENSION update (state v2). All additive: older saves get these defaults.
    tree: { nodes: {}, aw: {}, mx: {}, cd: {}, bonus: 0, trial: null, trialFail: {}, buff: {}, guard: null },
    dom: { clears: {}, best: {}, types: {}, today: null },
    ai: { week: null, seen: {}, done: 0, lastKinds: [] },
    engine: { hist: {}, followed: 0 },
    cosm: { owned: [], aura: null, frame: null },
    canon: { tier: {}, unlocked: {}, step: 0 }, army: { posts: {} }, heat: { rules: [], since: {} }, spec: null, raid: null, monarch: null, story: {},
    statHist: [],
    // v3: system log, date each title was obtained, and what the last upgrade converted.
    sys: [], titleLog: {}, upgrade: null,
  };
}

// Fills in everything newer versions expect without touching existing values.
// Used for saves loaded from storage and for imported files.
function normalize(st) {
  const D = defaultState();
  st.daily = st.daily || freshDaily(today());
  st.stats = Object.assign(D.stats, st.stats);
  if (!Array.isArray(st.sys)) st.sys = [];
  st.titleLog = st.titleLog || {};
  st.daily.timer = st.daily.timer || { acc: 0, start: null };
  st.daily.progress = Object.assign({ pushups: 0, situps: 0, squats: 0, run: 0 }, st.daily.progress);
  st.block = Object.assign(D.block, st.block);
  st.tests = st.tests || {};
  st.journal = st.journal || {};
  st.gear = Object.assign(D.gear, st.gear);
  st.gm = Object.assign(D.gm, st.gm);
  for (const k of ['tree', 'dom', 'ai', 'engine', 'cosm', 'canon', 'army', 'heat']) st[k] = Object.assign(D[k], st[k]);
  st.canon.tier = st.canon.tier || {}; st.canon.unlocked = st.canon.unlocked || {};
  st.army.posts = st.army.posts || {}; st.heat.rules = st.heat.rules || []; st.heat.since = st.heat.since || {};
  for (const k of ['nodes', 'aw', 'mx', 'cd', 'trialFail', 'buff']) st.tree[k] = st.tree[k] || {};
  for (const k of ['clears', 'best', 'types']) st.dom[k] = st.dom[k] || {};
  st.ai.seen = st.ai.seen || {};
  st.engine.hist = st.engine.hist || {};
  st.cosm.owned = st.cosm.owned || [];
  st.statHist = Array.isArray(st.statHist) ? st.statHist : [];
  if (!Array.isArray(st.titles)) st.titles = [];
  if (!st.inventory || typeof st.inventory !== 'object') st.inventory = {};
  return st;
}

// Gold paid for what used to be one study credit (stone 1500/400, capsule 300/80).
const CREDIT_GOLD = 3.75;

// Version upgrades. Each step only adds data; nothing the player earned is removed.
function migrate(st) {
  const from = st.v || 1;
  if (from < 2) {
    // v2: skill trees, domains, analysis, cosmetics. Talent points are derived from
    // progress already earned (level, achievements, bosses), so nothing to convert.
    st.migratedAt = st.migratedAt || today();
  }
  if (from < 3) {
    // v3: study credits become gold at the rate both shops shared; the balance is
    // recorded so the exchange can be checked. The season pass data stays as it was.
    const a = st.aka, had = a ? a.credits || 0 : 0, gold = Math.round(had * CREDIT_GOLD);
    if (a) {
      st.gold = (st.gold || 0) + gold;
      a.credits = 0;
      if (a.month) a.month.earned = Math.round((a.month.earned || 0) * CREDIT_GOLD);
    }
    // Weekly bosses beaten before kills were counted: every one is in the log.
    const kills = st.bossKills || 0;
    st.bossKills = Math.max(kills, Object.values(st.log || {}).filter((L) => L && L.boss).length);
    st.upgrade = { date: today(), from, credits: had, gold, bosses: st.bossKills - kills, seen: !st.awakened };
  }
  st.v = Math.max(from, STATE_VERSION);
  return st;
}

// Any stored or imported save goes through here. Saves without a version are v1.
function hydrate(data) {
  const st = Object.assign(defaultState(), data);
  st.v = data.v || 1;
  return migrate(normalize(st));
}

// Set when stored data exists but could not be read: saving is blocked so the
// original bytes are never overwritten by a blank player.
let loadFailed = false;
let backupMissing = false; // the copy before an upgrade could not be stored
let saveFailed = false; // told once per session that the device is out of space
let S = load();
let tab = 'status';
let calMonth = null; // first day of the month shown in the calendar
let calSel = null; // selected YYYY-MM-DD
let evalDraft = null; // { step, answers } while the evaluation is open
let rest = null; // { end } rest countdown

function load() {
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch (e) { /* storage unavailable */ }
  if (!raw) return defaultState();
  let parsed;
  try { parsed = JSON.parse(raw); } catch (e) {
    loadFailed = true;
    try { localStorage.setItem(`${KEY}-unreadable-${Date.now()}`, raw); } catch (e2) { /* ignore */ }
    return defaultState();
  }
  // One-time copy of the save as it was before this update, kept in storage.
  try {
    const bk = `${KEY}-backup-v${parsed.v || 1}`;
    if ((parsed.v || 1) < STATE_VERSION) {
      if (!localStorage.getItem(bk)) localStorage.setItem(bk, raw);
      backupMissing = !localStorage.getItem(bk);
    }
  } catch (e) { backupMissing = true; /* quota: the player is told to save a copy */ }
  const st = Object.assign(defaultState(), parsed);
  st.v = parsed.v || 1;
  try { normalize(st); } catch (e) { /* keep what we have */ }
  try {
      if (!st.log) {
        // Build the calendar from what older versions already stored.
        st.log = {};
        const L = (d) => (st.log[d] = st.log[d] || {});
        (st.history || []).forEach((d) => { L(d).daily = true; });
        (st.routineLog || []).forEach((r) => { (L(r.date).routines = L(r.date).routines || []).push(r.id); });
        (st.weights || []).forEach((w) => { L(w.date).weight = w.kg; });
      }
  } catch (e) { /* ignore */ }
  try { migrate(st); } catch (e) { /* an upgrade step failed: keep the data as loaded */ }
  return st;
}

// Tells the player, once, what the last upgrade changed in their save.
function announceUpgrade() {
  const u = S.upgrade;
  if (!u || u.seen || !S.awakened) return;
  u.seen = true;
  notify('Notificación', `[ASCENSION 2.0]\n\nEl Sistema se reorganizó en seis secciones. Tu progreso está intacto.\n\n• Nuevo atributo: <b>WIL</b>. Sube 1 cada 7 misiones diarias.${u.credits ? `\n• Créditos de estudio: ${u.credits.toLocaleString('es')} → <b>${u.gold.toLocaleString('es')} de oro</b>` : ''}${u.bosses ? `\n• Jefes semanales recuperados del historial: ${u.bosses}` : ''}\n• El Pase de Temporada terminó. Conservás todo lo que ganaste.${backupMissing ? '\n\n<b>No hubo espacio para la copia automática de tu partida anterior.</b> Guardá una en System → Copia de Seguridad.' : ''}`);
  save();
}

// Each check runs on its own: a bug in one system never stops the save itself.
const SAVE_CHECKS = () => [checkRealStats, checkAchievements, gmReadyNotice, checkConstellation,
  typeof checkTree === 'function' ? checkTree : null, typeof checkNewTitles === 'function' ? checkNewTitles : null,
  typeof checkGoals === 'function' ? checkGoals : null, typeof checkMonarch === 'function' ? checkMonarch : null,
  typeof checkMonarchLevels === 'function' ? checkMonarchLevels : null, typeof checkStory === 'function' ? checkStory : null];
function save() {
  for (const fn of SAVE_CHECKS()) { if (fn) try { fn(); } catch (e) { console.warn(e); } }
  writeState();
  try { onSoloSaved(); } catch (e) { /* ONLINE never interrupts a save */ }
}
function writeState() {
  if (loadFailed) return;
  try { localStorage.setItem(KEY, JSON.stringify(S)); saveFailed = false; } catch (e) {
    if (saveFailed) return;
    saveFailed = true;
    notify('ADVERTENCIA', 'No se pudo guardar tu progreso: el almacenamiento del dispositivo está lleno o bloqueado.\n\nGuardá una copia ahora en System → Copia de Seguridad y liberá espacio.', { danger: true });
  }
}

/* ================= DERIVED ================= */

const maxHP = () => 100 + (S.level - 1) * 20 + (S.stats.vit - 10) * 10 + (S.tree ? fx('hpMax') : 0);
const maxMP = () => 10 + (S.level - 1) * 5 + (S.stats.int - 10) * 10;
// Tuned so level 100 takes roughly 1–1.5 years of steady daily play.
const xpNeeded = (lv = S.level) => Math.round(60 + 15 * lv + 0.25 * lv * lv);
const RANKS_VARKA = ['Recluta', 'Escudero', 'Caballero', 'Caballero de Élite', 'Capitán', 'Gran Maestro Adjunto', 'Gran Maestro'];
const rank = () => {
  const i = RANKS.filter(([lv]) => S.level >= lv).length - 1;
  return S.theme === 'varka' ? RANKS_VARKA[i] : RANKS[i][1];
};
const EX_VARKA = { pushups: 'Flexiones de caballero', situps: 'Abdominales de escudero', squats: 'Sentadillas del mandoble', run: 'Marcha de expedición' };
const exLabel = (k) => (typeof canonTier === 'function' && canonTier(k) ? CANON_VARIANTS[k][canonTier(k)][0] : S.theme === 'varka' ? EX_VARKA[k] : EXERCISES[k].name);

// Letters "sent" by Varka from the expedition (original flavor text).
const VARKA_LETTERS = [
  'Caballeros: la expedición sigue avanzando hacia el norte. Si nosotros caminamos con nieve hasta las rodillas, ustedes pueden completar su entrenamiento de hoy.',
  'Un caballero no entrena para lucirse en un desfile. Entrena para que, el día que lo necesiten, su cuerpo no le falle.',
  'Hoy cargamos las provisiones montaña arriba. Al final, los más fuertes no eran los más grandes: eran los que no se detuvieron.',
  'Jean me escribe que Mondstadt está en buenas manos. Asegúrense de que también lo esté su propio cuerpo.',
  'La disciplina es un viento constante: no derriba nada en un día, pero con los años mueve montañas.',
  'Si fallan un día, no se castiguen dos. Levántense, coman bien y vuelvan al patio de entrenamiento.',
  'Mis piernas recuerdan cada marcha de esta expedición. Las suyas recordarán cada sentadilla.',
  'Descansar no es rendirse. Hasta el lobo del norte duerme antes de la cacería.',
  'Un mandoble pesado se vuelve ligero en las manos de quien lo levanta cada día.',
  'Cuando vuelva a Mondstadt, quiero ver caballeros más fuertes que cuando me fui. Ese es mi único pedido.',
  'El frío de estas tierras enseña algo simple: el que deja de moverse, pierde.',
  'Hoy un recluta me preguntó cuál es el secreto de la fuerza. Le respondí: repetirlo mañana.',
];
// Daily quote for the top of the quests tab. Walks a shuffled cycle so no quote
// repeats until the whole pool has been shown.
const dayNumber = (d = today()) => Math.round(new Date(d + 'T12:00') / 864e5);
function cycleIndex(len, n, salt) {
  const round = Math.floor(n / len), pos = n % len;
  const order = Array.from({ length: len }, (_, i) => i);
  let h = (round * 2654435761 + salt) >>> 0;
  for (let i = len - 1; i > 0; i--) { h = (h * 1103515245 + 12345) >>> 0; const j = h % (i + 1); [order[i], order[j]] = [order[j], order[i]]; }
  // Never show the same quote two days in a row across the end of a cycle.
  if (round > 0 && len > 1 && (pos === 0 || pos === 1)) {
    const prev = cycleIndex(len, round * len - 1, salt);
    if (order[0] === prev) [order[0], order[1]] = [order[1], order[0]];
  }
  return order[pos];
}
const letterOfDay = () => {
  const list = S.theme !== 'varka' ? SYSTEM_QUOTES : gmOn() ? GM_LETTERS.concat(GM_LETTERS_EXTRA) : VARKA_LETTERS.concat(VARKA_LETTERS_EXTRA);
  return list[cycleIndex(list.length, dayNumber(), S.theme === 'varka' ? (gmOn() ? 7 : 3) : 1)];
};
// Until the class is revealed the System only shows that it doesn't know it.
const jobName = () => (S.job === 'Ninguno' ? 'UNKNOWN' : S.job);
const skillUnlocked = (s) => (s.job ? S.job !== 'Ninguno' : S.level >= s.lv);
const maxSlots = () => 3 + (S.level >= 25 ? 1 : 0) + (S.job !== 'Ninguno' ? 1 : 0) + ((S.cons || 0) >= 2 ? 1 : 0) + (S.tree && fxOn('slots') ? 1 : 0);
const hasSkill = (name) => SKILLS.some((s) => s.name === name && skillUnlocked(s) && (s.job || (S.equipped || []).includes(name)));
function ensureEquipped() {
  if (!Array.isArray(S.equipped)) S.equipped = SKILLS.filter((s) => !s.job && skillUnlocked(s)).slice(0, maxSlots()).map((s) => s.name);
}
const titleIs = (id) => S.title === id;

function decayFatigue() {
  const hours = (Date.now() - S.fatigueAt) / 3.6e6;
  S.fatigue = Math.max(0, S.fatigue - hours * (hasSkill('Regeneración') ? 16 : 8) * (1 + gearBonus().fat + fx('fatDecay')));
  S.fatigueAt = Date.now();
}

function dailyComplete(d = S.daily) {
  return Object.keys(S.targets).every((k) => d.progress[k] >= tgt(k));
}
