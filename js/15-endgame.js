'use strict';

/* ================= ASCENSION · ENDGAME ================= */

/* ---------- 1. Beyond canon: harder variants once 100/100/100/10 km is reached ---------- */

// [name, reps multiplier]. Tier 0 is the plain exercise. Run keeps 10 km and changes the quality.
const CANON_VARIANTS = {
  pushups: [['Flexiones', 1], ['Flexiones con pausa de 2 s abajo', 1], ['Flexiones diamante', 0.9], ['Flexiones arqueras (alternas)', 0.75], ['Flexiones con palmada', 0.6], ['Flexiones a una mano asistidas', 0.5]],
  situps: [['Abdominales', 1], ['Abdominales con giro', 1], ['Abdominales en V', 0.9], ['Abdominales con carga (mochila)', 0.75], ['Elevaciones de piernas colgado', 0.6], ['Dragon flag negativas', 0.3]],
  squats: [['Sentadillas', 1], ['Sentadillas con pausa de 2 s', 1], ['Sentadillas con salto', 0.9], ['Sentadillas búlgaras (por pierna)', 0.6], ['Pistol asistidas (por pierna)', 0.5], ['Pistol (por pierna)', 0.4]],
  run: [['Correr', 1], ['Correr (último km a ritmo fuerte)', 1], ['Correr con 3 cambios de ritmo', 1], ['Correr con desnivel', 1], ['Fartlek: 10 × 1 min rápido', 1], ['Correr a ritmo de competencia', 1]],
};
const CANON_INJURY = { pushups: 'shoulder', situps: 'back', squats: 'knee', run: 'knee' };
const canonTier = (k) => ((S.canon && S.canon.tier) ? S.canon.tier[k] || 0 : 0);
const canonMax = (k) => { const inj = S.profile && S.profile.answers.injury === CANON_INJURY[k]; return inj ? 1 : CANON_VARIANTS[k].length - 1; };
const atCanon = () => Object.keys(CANON).every((k) => S.targets[k] >= CANON[k]);
const canonMult = (k) => CANON_VARIANTS[k][canonTier(k)][1];
const canonBonus = () => Object.keys(CANON).reduce((a, k) => a + canonTier(k), 0) * 0.03;

// Called every 7 dailies once targets reach canon: every second call, one exercise moves up a tier.
function raiseCanon() {
  S.canon = S.canon || { tier: {}, unlocked: {}, step: 0 };
  S.canon.step = (S.canon.step || 0) + 1;
  if (S.canon.step % 2) return false;
  const k = Object.keys(CANON).filter((x) => (S.canon.unlocked[x] || 0) < canonMax(x)).sort((a, b) => (S.canon.unlocked[a] || 0) - (S.canon.unlocked[b] || 0))[0];
  if (!k) return false;
  S.canon.unlocked[k] = (S.canon.unlocked[k] || 0) + 1;
  S.canon.tier[k] = S.canon.unlocked[k];
  notify('Más allá del canon', `Superaste el estándar del Sistema.\n\nAhora la dificultad sube por calidad:\n<b>${CANON_VARIANTS[k][S.canon.tier[k]][0]}</b>${canonMult(k) < 1 ? ` (${Math.round(tgt(k))} reps)` : ''}\n\nXP de la diaria +${Math.round(canonBonus() * 100)}% por las variantes.\nPodés volver a una variante anterior en Sistema → Dificultad.`);
  return true;
}

function viewCanon() {
  if (!atCanon() && !Object.keys(CANON).some((k) => canonTier(k))) return '';
  const un = (k) => (S.canon && S.canon.unlocked ? S.canon.unlocked[k] || 0 : 0);
  return `<div class="label" style="margin-top:10px">Más allá del canon · variantes</div>
    ${Object.keys(CANON).map((k) => `<div class="row" style="padding:3px 0"><span>${EXERCISES[k].name}</span>
      <select data-canon="${k}" style="width:62%">${CANON_VARIANTS[k].slice(0, un(k) + 1).map(([n], i) => `<option value="${i}" ${canonTier(k) === i ? 'selected' : ''}>${n}</option>`).join('')}</select></div>`).join('')}
    <p class="muted" style="font-size:13px;margin:4px 0 0">Cada 14 diarias se desbloquea una variante más difícil. Cada nivel de variante activo: XP de la diaria +3%.</p>`;
}

/* ---------- 2. Periodization: a monthly training focus ---------- */

const CYCLES = {
  fuerza: { name: 'Fuerza', desc: 'menos repeticiones, una serie más', sets: 1, reps: 0.85, stats: ['str'] },
  resistencia: { name: 'Resistencia', desc: 'más repeticiones y descansos más cortos', sets: 0, reps: 1.2, rest: -15, stats: ['vit'] },
  potencia: { name: 'Potencia', desc: 'movimientos explosivos y de piernas', sets: 0, reps: 1, stats: ['agi'] },
  movilidad: { name: 'Movilidad y técnica', desc: 'core, estabilidad y recuperación', sets: 0, reps: 1, stats: ['vit', 'per'] },
};
const CYCLE_ORDER = { fat: ['resistencia', 'potencia', 'fuerza', 'movilidad'], muscle: ['fuerza', 'potencia', 'fuerza', 'movilidad'], recomp: ['fuerza', 'resistencia', 'potencia', 'movilidad'], endurance: ['resistencia', 'potencia', 'resistencia', 'movilidad'], health: ['movilidad', 'resistencia', 'fuerza', 'potencia'] };
function cycleFocus() {
  if (!S.profile || S.cycleOff) return null;
  const since = new Date((S.profile.since || today()) + 'T12:00'), now = new Date();
  const m = (now.getFullYear() - since.getFullYear()) * 12 + now.getMonth() - since.getMonth();
  const list = CYCLE_ORDER[S.profile.answers.goal] || CYCLE_ORDER.health;
  return list[((m % list.length) + list.length) % list.length];
}
// Routines matching the month's focus go first in the weekly plan.
function cycleOrder(list) {
  const f = cycleFocus();
  if (!f) return list;
  const lib = ALL_ROUTINES();
  const hit = (id) => lib[id] && (CYCLES[f].stats.includes(lib[id].stat) || (f === 'resistencia' && lib[id].scale === 'run'));
  return [...list.filter(hit), ...list.filter((id) => !hit(id))];
}

/* ---------- 3. Second class change (level 70): specialization ---------- */

const SPECS = {
  monarch: { name: ['Soberano de las Sombras', 'Capitán de Caballería'], ico: '👑', desc: 'Tu ejército es tu arma: los puestos del ejército rinden ×1,5 y el jefe semanal empieza un 10% más débil.', fx: { armyX: 0.5, bossWeak: 0.1 } },
  assassin: { name: ['Asesino', 'Explorador de la Orden'], ico: '🗡️', desc: 'Velocidad y oportunidad: emergencias con 1 h más, eventos +15% y las emergencias pegan el doble al jefe.', fx: { emergencyHours: 1, eventRate: 0.15, 'boss:emergency': 1 } },
  tank: { name: ['Tanque', 'Caballero de la Catedral'], ico: '🛡️', desc: 'Resistencia pura: HP máximo +150, el entrenamiento sube un 20% menos de fatiga y los castigos quitan un 30% menos de HP.', fx: { hpMax: 150, fatGain: 0.2, penaltyHP: 0.3 } },
};
const specName = (id) => SPECS[id].name[S.theme === 'varka' ? 1 : 0];
const SPEC_TRIAL = [
  ['Flexiones (en las series que necesites)', 150, 'rep', ['shoulder'], ['Puente de glúteo', 200, 'rep']],
  ['Sentadillas', 200, 'rep', ['knee'], ['Puente de glúteo a una pierna (total)', 120, 'rep']],
  ['Correr 5 km (o 50 min de caminata rápida)', 1, 'task', ['knee'], ['Caminata rápida', 3000, 'sec']],
  ['Plancha acumulada', 300, 'sec', ['shoulder'], ['Dead bug lento (acumulado)', 300, 'sec']],
];
const specReady = () => S.level >= 70 && S.job !== 'Ninguno' && !S.spec;

function startSpecTrial(id) {
  if (!specReady() || !SPECS[id] || (S.specTrial && S.specTrial.date === today())) return;
  S.specTrial = { choice: id, date: today(), steps: adaptSteps(SPEC_TRIAL) };
  notify('Segundo Cambio de Clase', `Elegiste: <b>${specName(id)}</b>\n\nCompletá la prueba <b>hoy</b> para confirmar la especialización.`);
  save(); render();
}
function specStep(i) {
  const tr = S.specTrial;
  if (!tr || tr.date !== today() || !tr.steps[i] || tr.steps[i].done) return;
  tr.steps[i].done = true;
  if (tr.steps.every((x) => x.done)) {
    S.spec = tr.choice; S.specTrial = null;
    const xp = gainXP(800);
    notify('Segundo Cambio de Clase', `<span class="arise">${TT('¡LEVÁNTATE!', '¡POR MONDSTADT!')}</span>\n\nEspecialización: <b>${specName(S.spec)}</b>\n\n${SPECS[S.spec].desc}\n\nSe abrió su árbol propio (Estado → Árbol, pestaña ${SPECS[S.spec].ico}).\n\nXP +${xp}`);
  }
  save(); render();
}

function viewSpec() {
  if (S.spec) return '';
  if (!specReady()) return '';
  const tr = S.specTrial && S.specTrial.date === today() ? S.specTrial : null;
  return `<div class="win spec-win"><div class="win-title">Segundo Cambio de Clase</div>
    ${tr ? `<p class="center" style="margin-top:0">Prueba de <b>${specName(tr.choice)}</b> · hoy</p>
      ${tr.steps.map((s, i) => `<div class="goal ${s.done ? 'done' : ''}"><span class="name">${s.unit === 'sec' ? `${s.name}: ${fmtMin(s.v)}` : s.unit === 'task' ? s.name : `${s.v} × ${s.name}`}</span>
        ${s.done ? '<span class="check">✔</span>' : `${s.unit === 'sec' ? `<button class="btn small" data-rest="${s.v}" data-label="${esc(s.name)}">⏱</button>` : ''}<button class="btn small" data-specstep="${i}">Hecho</button>`}</div>`).join('')}
      <p class="center timer rest-view" style="min-height:1.2em"></p>`
    : `<p class="muted" style="margin-top:0;font-size:14px">Llegaste al nivel 70. Elegí una especialización: cambia cómo jugás y abre un árbol propio. Es definitiva.</p>
      ${Object.entries(SPECS).map(([id, sp]) => `<div class="item"><div class="ico">${sp.ico}</div><div class="info"><b>${specName(id)}</b><div class="desc">${sp.desc}</div></div>
        <button class="btn small" data-spec="${id}">Elegir</button></div>`).join('')}`}
  </div>`;
}

/* ---------- 4. Shadow army: named shadows with ranks and posts ---------- */

const ARMY_RANKS = [[1, 'Soldado'], [3, 'Élite'], [8, 'Caballero'], [15, 'General']];
const ARMY_RANKS_VK = ['Recluta', 'Escudero', 'Caballero', 'Capitán'];
const ARMY_POSTS = {
  vanguard: { name: ['Vanguardia', 'Vanguardia'], desc: (r) => `Daño al jefe semanal +${5 * r}%`, key: 'boss:all', per: 0.05 },
  guard: { name: ['Guardia', 'Guardia de la Muralla'], desc: (r) => `Los castigos quitan ${10 * r}% menos de HP`, key: 'penaltyHP', per: 0.1 },
  scout: { name: ['Exploración', 'Exploración'], desc: (r) => `Eventos aleatorios +${4 * r}%`, key: 'eventRate', per: 0.04 },
  quarter: { name: ['Intendencia', 'Intendencia'], desc: (r) => `Tienda ${3 * r}% más barata`, key: 'shopDisc', per: 0.03 },
};
function armyList() {
  const c = {};
  (S.shadows || []).forEach((n) => { c[n] = (c[n] || 0) + 1; });
  return Object.entries(c).map(([name, n]) => ({ name, n, rank: ARMY_RANKS.filter(([t]) => n >= t).length - 1 }));
}
const rankName = (r) => (S.theme === 'varka' ? ARMY_RANKS_VK[r] : ARMY_RANKS[r][1]);
const armyPosts = () => (S.army && S.army.posts) || {};

function armyFx(key) {
  if (S.job === 'Ninguno') return 0;
  const list = armyList(), mult = 1 + (S.spec && SPECS[S.spec].fx.armyX ? SPECS[S.spec].fx.armyX : 0);
  let v = 0;
  for (const [post, name] of Object.entries(armyPosts())) {
    const P = ARMY_POSTS[post], s = list.find((x) => x.name === name);
    if (P && s && s.rank >= 1 && P.key === key) v += P.per * s.rank * mult;
  }
  return v;
}

function assignPost(post, name) {
  S.army = S.army || { posts: {} };
  for (const p in S.army.posts) if (S.army.posts[p] === name) delete S.army.posts[p];
  if (name) S.army.posts[post] = name; else delete S.army.posts[post];
  save(); render();
}

function viewArmy() {
  if (S.job === 'Ninguno' || !(S.shadows || []).length) return '';
  const list = armyList().sort((a, b) => b.n - a.n), ok = list.filter((s) => s.rank >= 1);
  return fold('army', `${S.shadows.length} ${TT('sombras', 'caballeros')} · ${Object.keys(armyPosts()).length}/4 puestos`, `<div class="win"><div class="win-title">${TT('Ejército de Sombras', 'Caballeros Reclutados')}</div>
    <p class="muted" style="margin-top:0;font-size:14px">Cada misión diaria suma una ${TT('sombra', 'incorporación')}. Repetirse las asciende: ${ARMY_RANKS.map(([t], i) => `${rankName(i)} ${t}`).join(' · ')}. Desde ${rankName(1)} pueden ocupar un puesto.</p>
    ${list.map((s) => `<div class="row" style="padding:3px 0"><span><b>${esc(s.name)}</b> <span class="tag">${rankName(s.rank)}</span></span><span class="muted" style="font-size:13px">×${s.n}</span></div>`).join('')}
    <hr><div class="label">Puestos</div>
    ${Object.entries(ARMY_POSTS).map(([id, P]) => {
      const cur = armyPosts()[id], s = list.find((x) => x.name === cur);
      return `<div style="padding:4px 0"><div class="row"><span>${P.name[S.theme === 'varka' ? 1 : 0]}</span>
        <select data-armypost="${id}" style="width:55%"><option value="">— vacío —</option>${ok.map((x) => `<option value="${esc(x.name)}" ${cur === x.name ? 'selected' : ''}>${esc(x.name)} (${rankName(x.rank)})</option>`).join('')}</select></div>
        <div class="muted" style="font-size:13px">${s && s.rank >= 1 ? P.desc(s.rank) + (S.spec === 'monarch' ? ' · ×1,5' : '') : 'Asigná una unidad de rango ' + rankName(1) + ' o más.'}</div></div>`;
    }).join('')}
  </div>`);
}

/* ---------- 5. Raids: multi-day gates (3 keys, 4 days in a row) ---------- */

const RAID_DAYS = 4;
const RAID_PHASES = [['gate', 'Desembarco'], ['siege', 'Asedio del nido'], ['labyrinth', 'Túneles'], ['gauntlet', 'La Reina y el Rey']];
const raidName = () => TT('Incursión: Isla de las Hormigas', 'Incursión: Cumbre del Espinadragón');
const raidOn = () => S.raid && S.raid.status === 'active';
const raidDay = () => (S.raid ? dayNumber() - dayNumber(S.raid.start) : -1);
const raidBlocked = () => (S.level < 45 ? 'Nivel 45' : raidOn() ? 'Ya hay una en curso' : keys() < 3 ? 'Faltan llaves (3)' : S.penalty ? 'Castigo activo' : '');

function buildRaidPhase(i) {
  const [type] = RAID_PHASES[i], tier = Math.min(DUNGEONS.length - 1, domTier() + 1), m = DUNGEONS[tier].m * 1.15;
  const steps = type === 'gate' ? makeDungeon(tier).steps : DOMAIN_TYPES[type].build(tier, m).steps;
  return { steps: steps.map((s) => ({ ...s, done: false })), done: false };
}

function startRaid() {
  if (raidBlocked()) return;
  S.inventory.key -= 3;
  S.raid = { start: today(), status: 'active', phases: RAID_PHASES.map((_, i) => buildRaidPhase(i)) };
  notify(raidName(), `Una Puerta de rango S se abrió.\n\nSon <b>${RAID_DAYS} días seguidos</b>: cada día tiene su fase y solo se puede hacer ese día. Si faltás uno, la incursión fracasa.\n\nLlaves −3`, { danger: true });
  save(); render();
}

function raidStep(i) {
  if (!raidOn()) return;
  const d = raidDay(), ph = S.raid.phases[d];
  if (!ph || ph.done || !ph.steps[i] || ph.steps[i].done) return;
  ph.steps[i].done = true;
  if (ph.steps.every((s) => s.done)) {
    ph.done = true;
    hitBoss('dungeon', 'str');
    masteryEvent('dungeon', null, 3);
    const xp = gainXP(250, 'dungeon');
    if (d === RAID_DAYS - 1) return winRaid();
    notify(raidName(), `Fase ${d + 1} de ${RAID_DAYS} superada: <b>${RAID_PHASES[d][1]}</b>.\n\nXP +${xp}\nMañana: ${RAID_PHASES[d + 1][1]}.`);
  }
  save(); render();
}

function winRaid() {
  S.raid.status = 'won';
  S.raidWins = (S.raidWins || 0) + 1;
  const xp = gainXP(1500, 'dungeon');
  const g = gainGold(1000);
  addItem('stone', 2); addItem('tonic', 2);
  S.tree.bonus = (S.tree.bonus || 0) + 1;
  unlockTitle('raider');
  notify(raidName(), `¡Incursión superada!\n\nRecompensas:\n• XP +${xp}\n• Oro +${g}\n• 💠 Piedra Rúnica ×2\n• ⚗️ Elixir de Maestría ×2\n• ⭐ +1 punto de talento`);
  save(); render();
}

// Runs on boot and at midnight: a past phase left undone ends the raid.
function checkRaid() {
  if (!raidOn()) return;
  const d = raidDay();
  const missed = S.raid.phases.findIndex((p, i) => i < d && !p.done);
  if (missed >= 0 || d >= RAID_DAYS) {
    S.raid.status = 'failed';
    const done = S.raid.phases.filter((p) => p.done).length;
    notify(raidName(), `La incursión fracasó: la fase ${missed + 1} quedó sin hacer.\n\nFases superadas: ${done} de ${RAID_DAYS}.`, { danger: true });
    save();
  }
}

function viewRaid() {
  if (!S.raid || (S.raid.status !== 'active' && dayNumber() - dayNumber(S.raid.start) > RAID_DAYS)) return '';
  if (S.raid.status !== 'active') return `<div class="win raid-win"><div class="win-title">${raidName()}</div><p class="center" style="margin:0">${S.raid.status === 'won' ? '✔ Superada' : '✖ Fracasó'}</p></div>`;
  const d = raidDay(), ph = S.raid.phases[d];
  return `<div class="win raid-win" id="raid"><div class="win-title">${raidName()}</div>
    <div class="row" style="font-size:14px">${S.raid.phases.map((p, i) => `<span class="${p.done ? 'gold' : i === d ? '' : 'muted'}">${p.done ? '✔' : i === d ? '▶' : '◻'} Día ${i + 1}</span>`).join('')}</div>
    ${ph ? `<p class="center" style="margin:8px 0 4px"><b>Fase ${d + 1}: ${RAID_PHASES[d][1]}</b></p>
      ${ph.steps.map((s, i) => `<div class="goal ${s.done ? 'done' : ''}"><span class="name">${s.unit === 'km' ? `${s.n} km · ${s.name}` : s.unit === 'task' ? s.name : stepText(s)}</span>
        ${s.done ? '<span class="check">✔</span>' : `${s.unit === 'sec' ? `<button class="btn small" data-rest="${s.n}" data-label="${esc(s.name)}">⏱</button>` : ''}<button class="btn small" data-raidstep="${i}">Hecho</button>`}</div>`).join('')}
      ${ph.done ? '<p class="center" style="color:var(--accent)">✔ Fase de hoy superada. Volvé mañana.</p>' : '<p class="center red" style="font-size:13px;margin:4px 0 0">Vence a medianoche.</p>'}` : ''}
    <p class="center timer rest-view" style="min-height:1.2em"></p>
  </div>`;
}

/* ---------- 6. Monthly Monarch: beaten with the whole month's numbers ---------- */

const MONARCHS = ['el Monarca de las Bestias', 'la Monarca de la Escarcha', 'el Monarca de las Plagas', 'el Monarca de los Gigantes', 'el Monarca del Hierro', 'el Rey de los Dragones'];
const MONARCHS_VK = ['Durin, el Dragón del Abismo', 'el Heraldo de la Orden del Abismo', 'Rhodeia, la Oceánida', 'el Lector Supremo del Abismo', 'la Cazadora de la Tormenta', 'el Dragón de la Escarcha'];
const MONARCH_DMG = [['Misiones diarias', 100, (L) => (L.daily ? 1 : 0)], ['Rutinas', 60, (L) => (L.routines || []).length], ['Km corridos', 15, (L) => (L.progress ? +L.progress.run || 0 : 0)],
  ['Minutos de estudio', 1, (L) => L.study || 0], ['Mazmorras', 80, (L) => (L.doms ? L.doms.length : L.dungeon ? 1 : 0)], ['Entradas de diario', 10, (L, d) => (S.journal && S.journal[d] && S.journal[d].text ? 1 : 0)]];
const monarchMax = () => 2400 + 260 * (S.profile ? TRAIN_DAYS[+S.profile.answers.activity].length : 3);
const monarchName = () => { const i = +today().slice(5, 7) % 6; return S.theme === 'varka' ? MONARCHS_VK[i] : MONARCHS[i]; };
function monarchDamage() {
  const m = today().slice(0, 7), rows = MONARCH_DMG.map(([l, per]) => [l, per, 0]);
  for (const [d, L0] of Object.entries(S.log || {})) {
    if (!d.startsWith(m)) continue;
    const L = d === today() ? { ...L0, daily: L0.daily || S.daily.claimed, progress: S.daily.progress } : L0;
    MONARCH_DMG.forEach(([, , fn], i) => { rows[i][2] += fn(L, d); });
  }
  const total = Math.round(rows.reduce((a, [, per, n]) => a + per * n, 0) * (1 + fx('boss:all') + fx('monarchDmg')));
  return { rows, total };
}
function checkMonarch() {
  if (!S.awakened || !S.profile) return;
  const m = today().slice(0, 7);
  if (!S.monarch || S.monarch.month !== m) S.monarch = { month: m, defeated: false };
  if (S.monarch.defeated || monarchDamage().total < monarchMax()) return;
  S.monarch.defeated = true;
  S.monarchKills = (S.monarchKills || 0) + 1;
  addItem('stone'); addItem('tonic', 2);
  const g = gainGold(800);
  S.tree.bonus = (S.tree.bonus || 0) + 1;
  unlockTitle('kingslayer');
  notify('Monarca del Mes', `Derrotaste a <b>${monarchName()}</b> con el esfuerzo de todo el mes.\n\nRecompensas:\n• 💠 Piedra Rúnica\n• ⚗️ Elixir de Maestría ×2\n• Oro +${g}\n• ⭐ +1 punto de talento`);
}
function viewMonarch() {
  if (!S.awakened || !S.profile) return '';
  if (!(S.monarch && S.monarch.defeated) && monarchDamage().total >= monarchMax()) { checkMonarch(); writeState(); }
  const { rows, total } = monarchDamage(), max = monarchMax(), def = S.monarch && S.monarch.month === today().slice(0, 7) && S.monarch.defeated;
  const left = Math.max(0, max - total), pct = total / max;
  const phase = def ? '' : pct >= 0.66 ? 'Fase 3 · desesperado' : pct >= 0.33 ? 'Fase 2 · enfurecido' : 'Fase 1';
  const end = new Date(); end.setMonth(end.getMonth() + 1, 1); end.setHours(0, 0, 0, 0);
  return `<div class="win boss-win monarch-win" id="monarch">
    <div class="row"><span class="label">Monarca del mes</span><span class="muted" style="font-size:13px">${def ? '✔ Derrotado' : `${phase} · ${Math.ceil((end - Date.now()) / 864e5)} días`}</span></div>
    <div class="row" style="margin-top:2px"><b class="gold" style="font-size:15px">${monarchName().replace(/^./, (c) => c.toUpperCase())}</b>${def ? '' : `<span class="muted" style="font-size:13px">${left.toLocaleString('es')} / ${max.toLocaleString('es')}</span>`}</div>
    ${def ? '' : bar('hp', left, max)}
    <details><summary class="muted" style="font-size:13px">Daño del mes</summary>
      ${rows.map(([l, per, n]) => `<div class="row" style="font-size:13px"><span class="muted">${l} (${per} c/u)</span><span>${Math.round(n * 10) / 10} → ${Math.round(per * n).toLocaleString('es')}</span></div>`).join('')}
      <p class="muted" style="font-size:13px;margin:4px 0 0">Recompensa: Piedra Rúnica, 2 Elixires, oro y un punto de talento. Se reinicia cada mes.</p></details>
  </div>`;
}

/* ---------- 7. Architect's Heat: voluntary harder rules for more reward ---------- */

const HEAT_RULES = {
  targets: { name: 'Objetivos ×1,25', desc: 'La misión diaria pide un 25% más.', bonus: 0.2 },
  doublepen: { name: 'Castigo doble', desc: 'El castigo dura el doble y quita un 50% más de HP.', bonus: 0.15 },
  noshield: { name: 'Sin escudos', desc: 'Sin modo pausa ni protecciones de racha (constelación, habilidades).', bonus: 0.2 },
  haste: { name: 'Contrarreloj', desc: 'Todas las mazmorras tienen 45 min de tiempo límite.', bonus: 0.1 },
  nopots: { name: 'Sin pociones', desc: 'No se pueden usar pociones de HP, MP ni fatiga.', bonus: 0.1 },
};
const heatName = () => TT('Calor del Arquitecto', 'Juicio de los Arcontes');
const heatOn = (r) => !!(S.heat && S.heat.rules && S.heat.rules.includes(r));
const heatMult = () => (S.heat && S.heat.rules ? S.heat.rules.reduce((a, r) => a + (HEAT_RULES[r] ? HEAT_RULES[r].bonus : 0), 0) : 0);

function toggleHeat(r) {
  if (S.level < 50 || !HEAT_RULES[r]) return;
  S.heat = S.heat || { rules: [], since: {} };
  S.heat.since = S.heat.since || {};
  if (heatOn(r)) {
    // A rule can be turned off from the week after it was turned on.
    if (S.heat.since[r] === weekStart()) return notify(heatName(), 'Una regla activada esta semana se puede quitar recién el lunes.');
    S.heat.rules = S.heat.rules.filter((x) => x !== r);
  } else {
    S.heat.rules.push(r); S.heat.since[r] = weekStart();
    if (r === 'noshield' && S.pause && pausedOn(today())) endPause();
  }
  save(); render();
}

function viewHeat() {
  if (S.level < 50) return '';
  const n = (S.heat && S.heat.rules) ? S.heat.rules.length : 0;
  return fold('heat', n ? `${n} regla${n > 1 ? 's' : ''} · XP +${Math.round(heatMult() * 100)}%` : 'Desactivado', `<div class="win heat-win"><div class="win-title">${heatName()}</div>
    <p class="muted" style="margin-top:0;font-size:14px">Reglas voluntarias para quien ya domina el Sistema. Cada una suma XP y puntos de temporada. Las que activás se pueden quitar desde el lunes siguiente.</p>
    ${Object.entries(HEAT_RULES).map(([id, R]) => `<div class="item"><div class="info"><b>${R.name}</b> <span class="tag">+${Math.round(R.bonus * 100)}%</span><div class="desc">${R.desc}</div></div>
      <button class="btn small ${heatOn(id) ? 'danger' : ''}" data-heat="${id}">${heatOn(id) ? 'Activa' : 'Activar'}</button></div>`).join('')}
  </div>`);
}

/* ---------- 8. Beyond level 100: Monarch levels ---------- */

const monarchLevels = () => Math.max(0, S.level - 100);
function checkMonarchLevels() {
  const n = Math.floor(monarchLevels() / 10);
  if (n >= 1) giveCosm('aura_ascended');
  if (monarchLevels() >= 50) unlockTitle('eternal');
}

/* ---------- effects from this module, read by fx() ---------- */

function extraFx(key) {
  let v = armyFx(key);
  if (S.spec && SPECS[S.spec] && SPECS[S.spec].fx[key]) v += SPECS[S.spec].fx[key];
  return v;
}

document.addEventListener('click', (ev) => {
  const b = ev.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  if (d.spec) return startSpecTrial(d.spec);
  if (d.specstep) return specStep(Number(d.specstep));
  if (d.raidstep) return raidStep(Number(d.raidstep));
  if (d.heat) return toggleHeat(d.heat);
  if (b.id === 'raidStart') { if (confirm(`¿Empezar la incursión? Son ${RAID_DAYS} días seguidos y cuesta 3 llaves.`)) startRaid(); }
});
document.addEventListener('change', (ev) => {
  const el = ev.target;
  if (!el.dataset) return;
  if (el.dataset.canon) { S.canon.tier[el.dataset.canon] = Number(el.value); save(); render(); }
  if (el.dataset.armypost) assignPost(el.dataset.armypost, el.value);
});
