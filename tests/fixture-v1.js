// Builds a save in the pre-ASCENSION (v1) format: what a long-time player has in
// localStorage before this update. Used by the e2e tests to check the migration.
// eslint-disable-next-line no-unused-vars
function legacySave(theme = 'sl') {
  const z = (n) => String(n).padStart(2, '0');
  const day = (back) => { const d = new Date(); d.setDate(d.getDate() - back); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; };
  const log = {}, history = [], routineLog = [], journal = {};
  for (let i = 42; i >= 1; i--) {
    const d = day(i), L = (log[d] = {});
    const dow = new Date(d + 'T12:00').getDay();
    if (dow === 0 && i % 3) { L.missed = true; L.progress = { pushups: 40, situps: 50, squats: 45, run: 0.5 }; L.targets = { pushups: 50, situps: 50, squats: 50, run: 4 }; continue; }
    L.daily = true; history.push(d);
    L.progress = { pushups: 50, situps: 50, squats: 50, run: 4 };
    L.xp = 300;
    if (i % 2) { L.routines = ['igris']; routineLog.push({ date: d, id: 'igris' }); }
    if (i % 5 === 0) { L.dungeon = 'Lycan'; }
    if (i % 3 === 0) journal[d] = { text: 'Entrené y me sentí bien, mañana más.', mood: 3, xp: true };
    L.timer = 3000;
  }
  return {
    v: 1, awakened: true, name: 'Veterano', level: 32, xp: 120, ap: 4,
    stats: { str: 38, vit: 26, agi: 22, int: 14, per: 13 },
    hp: 500, mp: 120, fatigue: 20, fatigueAt: Date.now(), gold: 5400,
    job: 'Ninguno', jobQuest: null, title: 'wolf', titles: ['wolf', 'iron', 'overcame', 'fist'], shadows: [],
    inventory: { box: 3, key: 31, hp: 2, stone: 1 },
    targets: { pushups: 50, situps: 50, squats: 50, run: 4 },
    penaltyTask: '100 burpees',
    block: { hours: 4, apps: 'Instagram', mode: 'none', shortcut: 'SL Castigo' },
    daily: { date: day(0), progress: { pushups: 10, situps: 0, squats: 0, run: 0 }, claimed: false, dungeon: null, timer: { acc: 0, start: null } },
    penalty: null, stealthUsed: null,
    streak: 6, bestStreak: 21, totalDaily: 120, dungeons: 14,
    side: [{ id: 1, name: 'Leer 20 páginas', xp: 30, stat: 'int', done: null }, { id: 2, name: 'Tomar 2L de agua', xp: 20, stat: 'vit', done: null }],
    sound: false, history, profile: { since: day(60), answers: { sex: 'm', age: 25, height: 175, weight: 80, goalWeight: 75, goal: 'muscle', activity: '2', pushups: '2', run: '1', injury: 'none', time: '45', when: 'night' }, plan: { kcal: 2600, protein: 144, water: 2.8 }, reminderHour: 21, start: 80 },
    weights: [{ date: day(60), kg: 80 }], routineLog, log, theme, themeUnlocked: true,
    equipped: ['Tenacidad', 'Sprint', 'Ojo del Mercader', 'Sed de Sangre'], event: null, eventDay: day(0), tests: { push: [{ date: day(20), v: 42 }] }, prs: 3, emergencies: 4, sideDone: 30,
    ach: { daily: 4, streak: 2, routines: 2, dungeons: 2, level: 1 }, journal,
    gear: { primos: 2400, pity5: 10, pity4: 3, inv: { w_favonius: 1 }, eq: { weapon: 'w_favonius' } },
    pause: null, pauseDays: [], comm: null, season: { id: day(0).slice(0, 7), pts: 3700, lvl: 30 }, seasonWins: 1, wreq: null, wreqDone: 2, friends: {}, cons: 2, bossKills: 7, consShield: null,
    gm: { unlocked: false, active: false, trial: null, lastFail: null, misses: [], perfect: null },
    realGains: { push: 6 }, boss: null,
  };
}
// Saves written by the last v2 release, stored as they were (theme 'sl' or 'varka').
const v2Save = (theme) => require('fs').readFileSync(`${__dirname}/save-v2-${theme}.json`, 'utf8');
if (typeof module !== 'undefined') module.exports = { legacySave, v2Save };
