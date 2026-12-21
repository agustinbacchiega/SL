'use strict';

/* ================= ASCENSION · DOMAINS (dungeons) ================= */

// Economy (v2): keys used to have one sink (one dungeon per day) and many sources
// (boxes, events, boss loot, weekly boss, season, Dori). Now:
//  · 12 domain types with different costs (1–3 keys) and mechanics;
//  · up to 2 clears per day (more with skills), one open at a time;
//  · with KEY_SOFT_CAP or more keys stored, random drops (boxes, gate events,
//    boss loot) give something else instead of another key. Fixed rewards
//    (weekly boss, season pass, purchases) still give keys. Nothing stored is removed.
const KEY_SOFT_CAP = 15;
const keys = () => S.inventory.key || 0;

// Random key drop: becomes gold when the player already has plenty.
function dropKey() {
  if (keys() >= KEY_SOFT_CAP) { const g = gainGold(250); return `${g} de oro (tenés ${keys()} llaves: el excedente se convierte)`; }
  addItem('key');
  return 'Llave de Mazmorra Instantánea';
}

const DOMAIN_MODS = {
  gravity: { name: 'Gravedad aumentada', desc: 'Cantidades +20% · recompensa +30%', amt: 1.2, rew: 1.3, phys: true },
  haste: { name: 'Contrarreloj', desc: 'Despejala en 45 min desde que entrás: XP +50%', rew: 1, phys: true },
  fog: { name: 'Niebla', desc: 'Las oleadas se revelan de a una · recompensa +15%', rew: 1.15 },
  blessed: { name: 'Bendición', desc: 'La última oleada es opcional', rew: 1 },
  greed: { name: 'Codicia', desc: '+1 Caja Aleatoria, pero sin oro', rew: 1 },
};

const exPool = () => { const inj = S.profile ? S.profile.answers.injury : 'none'; return EX_POOL.filter((e) => !e[4].includes(inj)); };
const injured = (part) => S.profile && S.profile.answers.injury === part;
function scaled(e, m) {
  const n = e[2] === 'sec' ? Math.max(15, Math.round((e[1] * m) / 15) * 15) : Math.max(4, Math.round(e[1] * m));
  return { name: e[0], n, unit: e[2], done: false };
}
function pickDistinct(list, k) {
  const out = [], pool = [...list];
  while (out.length < k && pool.length) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  return out;
}

// [id] → definition. `build(tier, m)` returns { steps, boss?, flags }.
const DOMAIN_TYPES = {
  gate: { ico: '🌀', name: ['Puerta Instantánea', 'Dominio de Mondstadt'], stat: 'str', cost: 1, xpMul: 1,
    mech: '2 oleadas y un jefe. Puede ser una Puerta Roja o una Mazmorra Doble.', reward: 'XP según rango, oro y botín del jefe.' },
  tower: { ico: '🗼', name: ['Torre de Prueba', 'Torre del Viento'], stat: 'str', cost: 1, req: { level: 5 }, xpMul: 1, retreat: true,
    mech: '6 pisos del mismo ejercicio; cada piso pide más. Podés retirarte y cobrar lo que subiste.', reward: 'XP por piso; los 6 pisos dan Elixir de Maestría.',
    build: (tier, m) => {
      const e = pick(exPool().filter((x) => x[2] === 'rep'));
      return { boss: null, steps: [0.4, 0.6, 0.8, 1, 1.2, 1.45].map((f, i) => ({ ...scaled(e, m * f), floor: i + 1 })) };
    } },
  hunt: { ico: '🏹', name: ['Cacería Exterior', 'Patrulla del Bosque Susurrante'], stat: 'agi', cost: 1, req: { stat: ['agi', 15] }, xpMul: 1, outdoor: true,
    mech: 'Al aire libre: un recorrido real a pie y una tarea de rastreo. No se puede hacer en casa.', reward: 'XP, oro y maestría de AGI.',
    build: () => {
      const run = S.profile ? +S.profile.answers.run : 0, walk = injured('knee') || run === 0;
      return { boss: null, steps: [
        { name: walk ? 'Caminata rápida al aire libre' : 'Trote al aire libre', n: walk ? 4 : [2, 3, 4, 6][run], unit: 'km', done: false },
        { name: 'Rastreo: anotá 5 cosas del camino que nunca habías notado', n: 1, unit: 'task', done: false },
        { name: walk ? 'Tramo final a paso muy rápido' : 'Sprint final', n: 120, unit: 'sec', done: false }] };
    } },
  siege: { ico: '🏰', name: ['Asedio de la Colmena', 'Asedio del Campamento Hilichurl'], stat: 'str', cost: 2, req: { stat: ['str', 20] }, xpMul: 1.6,
    mech: '5 oleadas cronometradas de trabajo continuo, una detrás de otra.', reward: 'XP alta, oro y 20% de Elixir de Maestría.',
    build: (tier, m) => ({ boss: null, steps: pickDistinct(exPool(), 5).map((e, i) => ({ name: `Oleada ${i + 1}: ${e[0]} sin parar`, n: Math.round((40 + tier * 5) * Math.min(m, 1.5) / 5) * 5, unit: 'sec', done: false })) }) },
  sanctum: { ico: '🕊️', name: ['Santuario de Recuperación', 'Santuario de los Vientos'], stat: 'vit', cost: 1, xpMul: 0.4, recovery: true,
    mech: 'Movilidad y respiración guiadas. Se puede hacer con mucha fatiga.', reward: 'Fatiga −40, HP completo y maestría de recuperación.',
    build: () => ({ boss: null, steps: pickDistinct(ROUTINES.monarca.ex, 4).map(([n, v]) => ({ name: n, n: v, unit: 'sec', done: false })) }) },
  archive: { ico: '📚', name: ['Archivo Prohibido', 'Biblioteca Prohibida de Lisa'], stat: 'int', cost: 1, req: { stat: ['int', 15] }, xpMul: 0.9, mental: true,
    mech: 'Un bloque de estudio de 40 min, un resumen en el diario y una autoevaluación.', reward: 'XP, 40 créditos y los minutos cuentan como estudio.',
    build: () => ({ boss: null, steps: [
      { name: 'Bloque de estudio sin distracciones', n: 2400, unit: 'sec', done: false, study: 40 },
      { name: 'Escribí en el diario un resumen de lo que estudiaste', n: 1, unit: 'task', done: false },
      { name: 'Autoevaluación: explicá en voz alta 3 ideas sin mirar', n: 1, unit: 'task', done: false }] }) },
  watch: { ico: '👁️', name: ['Torre del Vigía', 'Mirador de Favonius'], stat: 'per', cost: 1, req: { stat: ['per', 15] }, xpMul: 0.8, mental: true,
    mech: 'Desconexión, equilibrio y observación del entorno.', reward: 'XP, oro y maestría de PER.',
    build: () => ({ boss: null, steps: [
      { name: 'Desconexión total: sin pantallas', n: 1800, unit: 'sec', done: false },
      { name: injured('knee') ? 'Equilibrio sentado sobre un almohadón' : 'Equilibrio a una pierna (60 s por lado)', n: 120, unit: 'sec', done: false },
      { name: 'Anotá 10 detalles de tu entorno que nunca habías notado', n: 1, unit: 'task', done: false }] }) },
  gauntlet: { ico: '⚔️', name: ['Guarida de los Gemelos de Hielo', 'Guarida de los Lectores del Abismo'], stat: 'vit', cost: 2, req: { level: 20 }, xpMul: 1.8, reveal: true,
    mech: 'Dos jefes seguidos, sin oleadas. Cada fase se revela al vencer la anterior.', reward: 'XP alta, Caja Aleatoria garantizada.',
    build: (tier, m) => {
      const [a, b, c, d] = pickDistinct(exPool(), 4);
      return { boss: TT('Los Gemelos de Hielo', 'Los Lectores del Abismo'), steps: [
        { ...scaled(a, m * 1.3), name: `Jefe I · fase 1: ${a[0]}` }, { ...scaled(b, m * 1.3), name: `Jefe I · fase 2: ${b[0]}` },
        { ...scaled(c, m * 1.5), name: `Jefe II · fase 1: ${c[0]}` }, { ...scaled(d, m * 1.5), name: `Jefe II · fase 2: ${d[0]}` }] };
    } },
  labyrinth: { ico: '🧭', name: ['Laberinto Cambiante', 'Ruinas Cambiantes'], stat: 'agi', cost: 2, req: { stat: ['agi', 25] }, xpMul: 1.7, reveal: true,
    mech: '5 salas ocultas: cada una se revela al despejar la anterior. Las condiciones especiales son el doble de probables.', reward: 'XP alta y 30% de Elixir de Maestría.',
    build: (tier, m) => ({ boss: null, steps: pickDistinct(exPool(), 5).map((e, i) => ({ ...scaled(e, m * (0.9 + i * 0.1)), name: `Sala ${i + 1}: ${e[0]}` })) }) },
  abyss: { ico: '🕳️', name: ['Abismo sin Fondo', 'Abismo de Espiral'], stat: 'vit', cost: 3, req: { level: 30 }, xpMul: 0.35, endless: true, retreat: true,
    mech: 'Oleadas sin fin, cada una un 15% más dura. Cobrás por cada oleada: retirate cuando quieras.', reward: 'XP por oleada; récord de profundidad; cada 5 oleadas, una Caja.',
    build: (tier, m) => ({ boss: null, steps: [abyssWave(1, m)] }) },
  echo: { ico: '🗿', name: ['Ecos de Cartenon', 'Ecos del Templo Olvidado'], stat: 'per', cost: 2, secret: 'secret_echo', xpMul: 2.5, strict: 25,
    mech: 'Los mandamientos: 3 pruebas en orden estricto en menos de 25 min. Si te pasás, la recompensa baja a la mitad.', reward: 'XP muy alta y Piedra Rúnica.',
    build: (tier, m) => ({ boss: TT('La Estatua de Dios', 'El Guardián Olvidado'), steps: [
      { name: injured('shoulder') ? 'Inclínate: puente de glúteo' : 'Inclínate: flexiones', n: Math.round(20 * m), unit: 'rep', done: false },
      { name: injured('shoulder') ? 'Alaba: dead bug lento' : 'Alaba: plancha', n: Math.round((60 * m) / 15) * 15, unit: 'sec', done: false },
      { name: injured('knee') ? 'Ofrece: puente de glúteo a una pierna' : 'Ofrece: sentadillas', n: Math.round(40 * m), unit: 'rep', done: false }] }) },
  storm: { ico: '⚡', name: ['Ruta del Relámpago', 'Ruta de la Tormenta'], stat: 'agi', cost: 2, secret: 'secret_storm', xpMul: 1.8,
    mech: '8 sprints cronometrados y un kilómetro final a ritmo fuerte.', reward: 'XP alta y maestría de AGI doble.',
    build: () => ({ boss: null, steps: [
      { name: injured('knee') ? 'Pasos laterales rápidos (8 × 20 s)' : 'Sprints de 20 s (8 en total)', n: 160, unit: 'sec', done: false },
      { name: injured('knee') ? 'Caminata muy rápida' : 'Kilómetro a ritmo fuerte', n: 1, unit: 'km', done: false }] }) },
};

function abyssWave(i, m) {
  const e = pick(exPool());
  return { ...scaled(e, m * 0.8 * Math.pow(1.15, i - 1)), name: `Oleada ${i}: ${e[0]}`, wave: i };
}

const domName = (t) => DOMAIN_TYPES[t].name[S.theme === 'varka' ? 1 : 0];
const domTier = () => Math.min(DUNGEONS.length - 1, Math.floor(S.dungeons / 3));
const domCost = (t) => { const c = DOMAIN_TYPES[t].cost; return c >= 2 ? Math.max(1, c - Math.min(1, fx('keyCost'))) : c; };
const clearsToday = () => (S.dom.today && S.dom.today.date === today() ? S.dom.today.n : 0);
const clearLimit = () => 2 + Math.min(2, fx('domainClears'));
const domSecretOk = (t) => !DOMAIN_TYPES[t].secret || fxOn(DOMAIN_TYPES[t].secret) || fxOn('secretDomains');
const openDomain = () => (S.daily.dungeon && !S.daily.dungeon.done ? S.daily.dungeon : null);

function domBlocked(t) {
  const T = DOMAIN_TYPES[t], r = T.req || {};
  if (!domSecretOk(t)) return 'Secreta';
  if (r.level && S.level < r.level) return `Nivel ${r.level}`;
  if (r.stat && S.stats[r.stat[0]] < r.stat[1]) return `${STATS[r.stat[0]][1]} ${r.stat[1]}`;
  if (openDomain()) return 'Ya hay una abierta';
  if (clearsToday() >= clearLimit()) return `Límite de hoy (${clearLimit()})`;
  if (keys() < domCost(t)) return `Faltan llaves (${domCost(t)})`;
  if (S.penalty) return 'Castigo activo';
  return '';
}

// Today's special condition per type (stable within the day; peek/pick skills see it first).
function domMod(t) {
  const T = DOMAIN_TYPES[t];
  if (!S.dom.mods || S.dom.mods.date !== today()) S.dom.mods = { date: today(), map: {}, rerolled: {} };
  if (!(t in S.dom.mods.map)) {
    const chance = T.recovery ? 0 : t === 'labyrinth' ? 0.7 : 0.35;
    const opts = Object.keys(DOMAIN_MODS).filter((k) => !(DOMAIN_MODS[k].phys && (T.mental || T.recovery)) && !(k === 'blessed' && T.endless));
    S.dom.mods.map[t] = Math.random() < chance ? pick(opts) : null;
  }
  return S.dom.mods.map[t];
}

function rerollMod(t) {
  if (!fxOn('domainPeek') || S.dom.mods.rerolled[t]) return;
  const cur = domMod(t);
  const opts = Object.keys(DOMAIN_MODS).filter((k) => k !== cur && !(DOMAIN_MODS[k].phys && (DOMAIN_TYPES[t].mental || DOMAIN_TYPES[t].recovery)));
  S.dom.mods.map[t] = Math.random() < 0.3 ? null : pick(opts);
  S.dom.mods.rerolled[t] = true;
  save(); render();
}

function buildDomain(t, mod) {
  const tier = domTier(), D = DUNGEONS[tier], T = DOMAIN_TYPES[t];
  const M = mod ? DOMAIN_MODS[mod] : null;
  const m = D.m * (M && M.amt ? M.amt : 1);
  let d;
  if (t === 'gate') {
    d = makeDungeon(tier);
    if (M && M.amt) d.steps.forEach((s) => { s.n = s.unit === 'sec' ? Math.round((s.n * M.amt) / 15) * 15 : Math.round(s.n * M.amt); });
    // Superviviente de la Puerta Roja: once a week the gate can be forced red (3 waves, ×1.6 XP).
    if (fxOn('forceRed') && S.dom.forceRed !== weekStart() && d.variant === 'normal' && S.dom.wantRed) {
      const w = d.steps[0];
      d.steps.splice(d.steps.length - 1, 0, { ...w, n: w.unit === 'sec' ? Math.round((w.n * 1.3) / 15) * 15 : Math.round(w.n * 1.3), done: false });
      d.variant = 'red'; d.name = 'Puerta Roja · ' + D.name; d.xp = Math.round(D.xp * 1.6);
      S.dom.forceRed = weekStart(); S.dom.wantRed = false;
    }
  } else {
    const b = T.build(tier, m);
    d = { name: domName(t), variant: 'normal', boss: b.boss, xp: Math.round(D.xp * T.xpMul), steps: b.steps, run: null, done: false };
  }
  d.type = t; d.tier = tier; d.mod = mod || null; d.start = Date.now(); d.cost = domCost(t);
  if (mod === 'haste' || heatOn('haste')) d.deadline = Date.now() + 45 * 60e3;
  if (T.strict) d.deadline = Date.now() + T.strict * 60e3;
  if (T.reveal || mod === 'fog') d.reveal = true;
  return d;
}

function rebuildDomain(d) {
  const nd = buildDomain(d.type || 'gate', d.mod);
  nd.start = d.start; nd.deadline = d.deadline; nd.cost = d.cost;
  if (d.type === 'gate') { nd.variant = d.variant; nd.name = d.name; nd.xp = d.xp; }
  return nd;
}

function enterDomain(t) {
  if (!DOMAIN_TYPES[t] || domBlocked(t)) return;
  const mod = fxOn('domainPick') && S.dom.pick && S.dom.pick.t === t ? S.dom.pick.mod || null : domMod(t);
  const cost = domCost(t);
  S.inventory.key -= cost;
  const d = buildDomain(t, mod);
  S.daily.dungeon = d;
  S.dom.pick = null;
  const intro = d.type === 'gate' ? { normal: '', red: '⚠ ¡Es una <b>Puerta Roja</b>! No hay salida hasta derrotar al jefe.\n\n', double: '⚠⚠ Algo no está bien... Esta es una <b>Mazmorra Doble</b>.\n\n' }[d.variant] : '';
  notify('Mazmorra Instantánea', `${intro}Has entrado a: <b>${d.name}</b>${d.mod ? `\n\nCondición especial: <b>${DOMAIN_MODS[d.mod].name}</b>\n${DOMAIN_MODS[d.mod].desc}` : ''}\n\n${DOMAIN_TYPES[t].mech}\n\nLlaves −${cost} · Está en la pestaña Misiones.`, { danger: d.variant !== 'normal' });
  save(); render();
}

// Wave/step done. Endless domains add the next wave; the rest clear when every step is done.
function dungeonStep(i) {
  const d = S.daily.dungeon;
  if (!d || d.done || !d.steps || !d.steps[i] || d.steps[i].done) return;
  d.steps[i].done = true;
  d.run = null;
  const st = d.steps[i];
  if (st.study) logDomainStudy(st.study);
  if (DOMAIN_TYPES[d.type || 'gate'] && DOMAIN_TYPES[d.type || 'gate'].endless) {
    d.steps.push(abyssWave(d.steps.length + 1, DUNGEONS[d.tier || 0].m));
    if (d.steps.length - 1 > (S.dom.best.abyss || 0)) S.dom.best.abyss = d.steps.length - 1;
    save(); render(); return;
  }
  if (d.steps.every((s) => s.done)) return clearDungeon();
  if ((!d.type || d.type === 'gate') && i === d.steps.length - 2) notify('Notificación', `Oleadas despejadas.\n\nEl jefe <b>${d.boss}</b> ha aparecido.`, { danger: true });
  save(); render();
}

function skipBlessed() {
  const d = S.daily.dungeon;
  if (!d || d.mod !== 'blessed' || d.done) return;
  const last = d.steps[d.steps.length - 1];
  if (!d.steps.slice(0, -1).every((s) => s.done)) return;
  last.done = true; last.skipped = true;
  clearDungeon();
}

function logDomainStudy(min) {
  const a = aka(), L = dayLog();
  L.study = (L.study || 0) + min;
  a.mins += min;
  a.lastStudy = today();
}

function clearDungeon(retreat = false) {
  const d = S.daily.dungeon;
  if (!d || d.done) return;
  const t = d.type || 'gate', T = DOMAIN_TYPES[t];
  const doneSteps = d.steps ? d.steps.filter((s) => s.done && !s.skipped).length : 1;
  if (retreat && doneSteps < 1) return;
  d.done = true;
  S.dungeons++;
  S.dom.types[t] = (S.dom.types[t] || 0) + 1;
  if (!S.dom.today || S.dom.today.date !== today()) S.dom.today = { date: today(), n: 0 };
  S.dom.today.n++;
  const L = dayLog();
  L.dungeon = d.boss || d.name;
  L.doms = [...(L.doms || []), d.name];
  gainProto(Math.round(40 * Math.max(1, d.cost || 1) * (T.recovery ? 0.5 : 1)));
  hitBoss('dungeon', T.stat);
  masteryEvent('dungeon', T.stat, (d.cost || 1) * (t === 'storm' ? 2 : 1));
  if (T.recovery) masteryEvent('recovery', 'vit', 2);
  if (T.mental && T.stat === 'int') masteryEvent('study', 'int', 2);

  // Reward: share of steps for retreats, waves for endless.
  let frac = 1;
  if (T.endless) frac = doneSteps;
  else if (retreat && d.steps) frac = doneSteps / d.steps.length;
  let mult = frac * (d.mod ? DOMAIN_MODS[d.mod].rew : 1);
  const late = d.deadline && Date.now() > d.deadline;
  if (d.mod === 'haste' && !late) mult *= 1.5;
  if (T.strict && late) mult *= 0.5;
  const xp = gainXP(Math.max(10, Math.round(d.xp * mult)), 'dungeon');
  const g = d.mod === 'greed' ? 0 : gainGold(Math.round(150 * Math.max(0.3, Math.min(frac, 3)) * (T.recovery ? 0.4 : 1)));
  const loot = [];
  if (d.mod === 'greed') { addItem('box'); loot.push('Caja Aleatoria ×1 (Codicia)'); }
  if (hasSkill('Sed de Sangre')) { addItem('box'); loot.push('Caja Aleatoria ×1'); }
  if (fxOn('dungeonBox') && (d.boss || t === 'gauntlet')) { addItem('box'); loot.push('Caja Aleatoria ×1 (botín garantizado)'); }
  if (t === 'gauntlet') { addItem('box'); loot.push('Caja Aleatoria ×1'); }
  if (d.boss && t === 'gate' && Math.random() < 0.25) loot.push('🗝️ Botín del jefe: ' + dropKey());
  if (T.recovery) { decayFatigue(); S.fatigue = Math.max(0, S.fatigue - 40); S.hp = maxHP(); loot.push('Fatiga −40 · HP restaurado'); }
  if (t === 'archive') { addCredits(40); loot.push('Créditos +40 · 40 min de estudio registrados'); }
  if (t === 'tower' && !retreat) { addItem('tonic'); loot.push('⚗️ Elixir de Maestría'); }
  if ((t === 'siege' && Math.random() < 0.2) || (t === 'labyrinth' && Math.random() < 0.3)) { addItem('tonic'); loot.push('⚗️ Elixir de Maestría'); }
  if (T.endless && doneSteps >= 5) { const n = Math.floor(doneSteps / 5); addItem('box', n); loot.push(`Caja Aleatoria ×${n}`); }
  if (t === 'echo') { addItem('stone'); loot.push('💠 Piedra Rúnica'); }
  const head = T.endless ? `Te retiraste en la oleada ${doneSteps + 1}.\nRécord: ${S.dom.best.abyss || doneSteps}\n` : retreat ? `Te retiraste con ${doneSteps} de ${d.steps.length}.\n` : `${d.boss ? `Has derrotado a <b>${d.boss}</b>.\n` : ''}Has despejado la mazmorra.\n`;
  notify('Mazmorra Despejada', `${head}${late && (d.mod === 'haste' || T.strict) ? '\n⌛ Fuera de tiempo.' : d.mod === 'haste' ? '\n⌛ ¡A tiempo! XP +50%' : ''}\nXP +${xp}${g ? `  ·  Oro +${g}` : ''}${loot.length ? '\n' + loot.join('\n') : ''}`);
  if (d.variant === 'red') unlockTitle('red');
  if (d.variant === 'double') { addItem('stone'); notify('Notificación', 'Has sobrevivido a la Mazmorra Doble.\n\nRecompensa especial: 💠 Piedra Rúnica'); unlockTitle('double'); }
  if (S.dungeons >= 3) unlockTitle('wolf');
  save(); render();
}

/* ---------- views ---------- */

function domStepRow(d, st, i) {
  const t = d.type || 'gate';
  const isBoss = t === 'gate' && d.steps.length > 1 && i === d.steps.length - 1;
  const prevDone = d.steps.slice(0, i).every((s) => s.done);
  const locked = (isBoss && !prevDone) || (d.reveal && !prevDone);
  const running = d.run && d.run.i === i;
  const label = isBoss ? `<b class="red">JEFE: ${d.boss}</b><br>` : t === 'gate' ? `<span class="label">Oleada ${i + 1}</span><br>` : st.floor ? `<span class="label">Piso ${st.floor}</span><br>` : '';
  const text = st.unit === 'km' ? `${st.n} km · ${st.name}` : st.unit === 'task' ? st.name : stepText(st);
  return `<div class="goal ${st.done ? 'done' : ''}" style="${locked ? 'opacity:.35' : ''}">
    <span class="name">${label}${locked ? '???' : text}${st.skipped ? ' <span class="tag">omitida</span>' : ''}</span>
    ${st.done ? '<span class="check">✔</span>' : locked ? '' : running
      ? `<span class="timer" id="drun">${fmtMin(Math.ceil((d.run.end - Date.now()) / 1000))}</span>`
      : st.unit === 'sec' ? `<button class="btn small" data-dstart="${i}">⏱ Iniciar</button><button class="btn small" data-dstep="${i}">Hecho</button>` : `<button class="btn small" data-dstep="${i}">Hecho</button>`}
  </div>`;
}

function viewDomainActive() {
  const d = S.daily.dungeon;
  if (!d) return '';
  if (!d.steps) {
    return `<div class="win" id="domain"><div class="win-title">Mazmorra Instantánea</div>
      <p class="center"><b>${d.name}</b><br>${d.task}<br><span class="muted">Recompensa: ${d.xp} XP</span></p>
      ${d.done ? '<p class="center" style="color:var(--accent)">✔ Despejada</p>' : '<button class="btn block" id="dungeon">Mazmorra despejada</button>'}</div>`;
  }
  const T = DOMAIN_TYPES[d.type || 'gate'];
  const done = d.steps.filter((s) => s.done).length;
  const left = d.deadline ? Math.max(0, (d.deadline - Date.now()) / 1000) : 0;
  return `<div class="win" id="domain"><div class="win-title">Mazmorra Instantánea</div>
    <p class="center" style="margin-top:0">${T.ico} <b>${d.name}</b><br><span class="muted">${T.endless ? `Oleadas superadas: ${done} · récord ${S.dom.best.abyss || 0}` : `Recompensa: ${d.xp} XP`}</span></p>
    ${d.mod ? `<p class="center" style="margin:0 0 6px;font-size:14px"><span class="tag">${DOMAIN_MODS[d.mod].name}</span> <span class="muted">${DOMAIN_MODS[d.mod].desc}</span></p>` : ''}
    ${d.deadline && !d.done ? `<p class="center timer ${left <= 0 ? 'red' : ''}" style="margin:0 0 6px">${left > 0 ? `⌛ ${fmtMin(Math.ceil(left))}` : '⌛ Fuera de tiempo'}</p>` : ''}
    ${T.outdoor && !d.done ? '<p class="center muted" style="font-size:13px;margin:0 0 6px">Condición: al aire libre.</p>' : ''}
    ${d.steps.map((st, i) => domStepRow(d, st, i)).join('')}
    ${!d.done && d.mod === 'blessed' && d.steps.slice(0, -1).every((s) => s.done) ? '<button class="btn block small" id="domBless">Omitir la última (Bendición) y cobrar</button>' : ''}
    ${!d.done && T.retreat && done > 0 ? `<button class="btn block small" id="domRetreat">Retirarse y cobrar${T.endless ? '' : ` (${done}/${d.steps.length})`}</button>` : ''}
    ${d.done ? '<p class="center" style="color:var(--accent)">✔ Mazmorra despejada</p>' : ''}
    <p class="center timer rest-view" style="min-height:1.2em"></p></div>`;
}

let domSel = null;

function viewPortal() {
  if (!S.awakened || !S.profile) return '';
  const list = Object.keys(DOMAIN_TYPES).filter(domSecretOk);
  const hidden = Object.keys(DOMAIN_TYPES).length - list.length;
  const summary = `${keys()} llave${keys() === 1 ? '' : 's'} · ${clearsToday()}/${clearLimit()} hoy`;
  const peek = fxOn('domainPeek') || fxOn('domainPick');
  return fold('portal', summary, `<div class="win" id="portal"><div class="win-title">Portal de Mazmorras</div>
    <p class="muted" style="margin-top:0;font-size:14px">Opcional: las mazmorras dan botín extra, pero nada de tu progreso depende de ellas. Una abierta por vez, hasta ${clearLimit()} por día.${keys() >= KEY_SOFT_CAP ? `<br>Tenés ${keys()} llaves: mientras sean ${KEY_SOFT_CAP} o más, las llaves al azar se convierten en oro.` : ''}</p>
    ${list.map((t) => {
      const T = DOMAIN_TYPES[t], bl = domBlocked(t), mod = peek ? domMod(t) : null, open = domSel === t;
      return `<div class="dom-row ${bl ? 'blocked' : ''}">
        <button class="dom-head" data-domsel="${t}"><span class="dom-ico">${T.ico}</span><span class="info"><b>${domName(t)}</b>${T.secret ? ' <span class="tag">secreta</span>' : ''}
          <div class="desc">${'🗝️'.repeat(domCost(t))} · ${STATS[T.stat][1]}${bl ? ` · <span class="red">${bl}</span>` : ''}</div></span><span class="muted">${open ? '▾' : '▸'}</span></button>
        ${open ? `<div class="dom-body"><p style="margin:4px 0;font-size:14px">${T.mech}</p>
          <p class="muted" style="margin:0 0 6px;font-size:13px">Recompensa: ${T.reward}</p>
          ${peek ? `<p style="font-size:13px;margin:0 0 6px">Condición de hoy: <b>${mod ? DOMAIN_MODS[mod].name : 'ninguna'}</b>${mod ? ` · ${DOMAIN_MODS[mod].desc}` : ''}
            ${fxOn('domainPeek') && !S.dom.mods.rerolled[t] ? ` <button class="btn small" data-domreroll="${t}">Cambiar</button>` : ''}</p>` : ''}
          ${fxOn('domainPick') && !DOMAIN_TYPES[t].recovery ? `<select data-dompick="${t}" style="margin-bottom:6px"><option value="">Elegir condición: la de hoy</option>${Object.entries(DOMAIN_MODS).map(([k, M]) => `<option value="${k}" ${S.dom.pick && S.dom.pick.t === t && S.dom.pick.mod === k ? 'selected' : ''}>${M.name}</option>`).join('')}</select>` : ''}
          ${t === 'gate' && fxOn('forceRed') && S.dom.forceRed !== weekStart() ? `<label style="font-size:14px"><input type="checkbox" id="wantRed" ${S.dom.wantRed ? 'checked' : ''} style="width:auto"> Forzar Puerta Roja (1 por semana)</label>` : ''}
          <button class="btn block small" data-domenter="${t}" ${bl ? 'disabled' : ''}>${bl || `Entrar · ${domCost(t)} llave${domCost(t) > 1 ? 's' : ''}`}</button></div>` : ''}
      </div>`;
    }).join('')}
    <div class="dom-row raid-row"><div class="dom-head" style="cursor:default"><span class="dom-ico">${TT('🐜', '🏔️')}</span><span class="info"><b>${raidName()}</b> <span class="tag">4 días</span>
      <div class="desc">🗝️🗝️🗝️ · Nivel 45 · una fase por día, 4 días seguidos. Recompensa: 1.500 XP, 2 Piedras, 2 Elixires y un punto de talento.</div></span></div>
      <div class="dom-body"><button class="btn block small" id="raidStart" ${raidBlocked() ? 'disabled' : ''}>${raidBlocked() || 'Empezar incursión · 3 llaves'}</button></div></div>
    ${hidden ? `<p class="muted center" style="font-size:13px;margin:8px 0 0">${hidden} mazmorra${hidden > 1 ? 's' : ''} secreta${hidden > 1 ? 's' : ''} sin descubrir.</p>` : ''}
    ${S.dom.best.abyss ? `<p class="muted center" style="font-size:13px;margin:4px 0 0">Récord en ${domName('abyss')}: oleada ${S.dom.best.abyss}</p>` : ''}
  </div>`);
}

function goPortal() {
  tab = 'quests';
  S.folds = S.folds || {}; S.folds.portal = true;
  render();
  setTimeout(() => { const el = document.getElementById('portal'); if (el) el.scrollIntoView({ block: 'start' }); }, 30);
}

document.addEventListener('click', (ev) => {
  const b = ev.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  if (d.domsel) { domSel = domSel === d.domsel ? null : d.domsel; render(); return; }
  if (d.domenter) return enterDomain(d.domenter);
  if (d.domreroll) return rerollMod(d.domreroll);
  if (b.id === 'domRetreat') return clearDungeon(true);
  if (b.id === 'domBless') return skipBlessed();
});
document.addEventListener('change', (ev) => {
  const el = ev.target;
  if (el.dataset && el.dataset.dompick) { S.dom.pick = { t: el.dataset.dompick, mod: el.value }; save(); return; }
  if (el.id === 'wantRed') { S.dom.wantRed = el.checked; save(); }
});
