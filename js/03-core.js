'use strict';

/* ================= NOTIFICATIONS ================= */

const queue = [];
let showing = false;

function notify(title, msg, opts = {}) {
  if (pendingProto && msg) { msg += `\n💎 Protogemas +${pendingProto}`; pendingProto = 0; }
  logNotice(title, msg, opts.danger);
  queue.push({ title, msg, ...opts });
  if (!showing) nextNotice();
}

// Everything the System says is kept in S.sys (newest first), shown in the System tab.
const SYS_LOG_MAX = 150;
const plainText = (s) => String(s || '').replace(/<[^>]*(>|$)/g, '');
function logNotice(title, msg, danger) {
  S.sys = [{ at: Date.now(), title: plainText(title), msg: plainText(msg).slice(0, 600), ...(danger ? { danger: true } : {}) }, ...(S.sys || [])].slice(0, SYS_LOG_MAX);
}

function nextNotice() {
  const o = $('#overlay');
  const n = queue.shift();
  if (!n) { showing = false; o.hidden = true; o.innerHTML = ''; return; }
  showing = true;
  ding(n.danger);
  n.title = themed(n.title); n.msg = themed(n.msg);
  o.innerHTML = `<div class="win" ${n.danger ? 'style="--line:var(--red);--glow:var(--red-glow)"' : ''}>
    <div class="win-title">${n.title}</div>
    <div class="msg">${n.msg}</div>
    ${n.html || ''}
    <button class="btn block" id="ok">${n.ok || 'Aceptar'}</button></div>`;
  o.hidden = false;
  $('#ok').onclick = () => { n.onOk && n.onOk(); nextNotice(); if (!showing) writeState(); };
}

let actx;
function ding(danger) {
  if (!S.sound) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const t = actx.currentTime;
    const notes = danger ? [220, 196] : [880, 1318];
    notes.forEach((f, i) => {
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = danger ? 'sawtooth' : 'sine';
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + i * 0.09);
      g.gain.exponentialRampToValueAtTime(0.12, t + i * 0.09 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.09 + 0.5);
      o.connect(g).connect(actx.destination);
      o.start(t + i * 0.09); o.stop(t + i * 0.09 + 0.55);
    });
  } catch (e) { /* ignore */ }
}

/* ================= CORE MECHANICS ================= */

// While auto-claiming yesterday's quest after midnight, logs go to that day.
let logDay = null;
let autoClaim = false;
function dayLog(d = logDay || today()) {
  S.log = S.log || {};
  return (S.log[d] = S.log[d] || {});
}
const pushUnique = (arr, v) => { if (!arr.includes(v)) arr.push(v); return arr; };

let talentGained = false;
function gainXP(base, source) {
  let mult = 1;
  if (S.hp < maxHP() * 0.3 && hasSkill('Tenacidad')) mult += 0.5;
  // Titles whose effect is XP (capstones). The rest have unique effects (TITLE_FX).
  if (titleIs('monarch')) mult += 0.25;
  if (titleIs('body')) mult += 0.1;
  if (titleIs('legend')) mult += 0.2;
  if (source === 'study' && titleIs('thesis')) mult += 0.1;
  if (source) mult += fx('xp:' + source);
  mult += fx('xp:all');
  if (source === 'daily' && typeof canonBonus === 'function') mult += canonBonus();
  if (typeof heatMult === 'function') mult += heatMult();
  if (titleIs('eternal')) mult += 0.1;
  if (source === 'daily' && cons() >= 1) mult += 0.15;
  if (cons() >= 6) mult += 0.1;
  if (titleIs('gm')) mult += 0.1;
  if (gmOn() && ['daily', 'routine', 'dungeon'].includes(source)) mult += 0.5;
  mult += gearBonus().xp;
  if (S.event && S.event.type === 'blessing' && S.event.date === today()) mult += 0.5;
  const xp = Math.round(base * mult);
  S.xp += xp;
  dayLog().xp = (dayLog().xp || 0) + xp;
  let ups = 0;
  while (S.xp >= xpNeeded()) {
    S.xp -= xpNeeded();
    S.level++; ups++;
    S.ap += apPerLevel();
    gainProto(50);
    if (S.level % 3 === 0) talentGained = true;
  }
  if (ups) {
    S.hp = maxHP(); S.mp = maxMP(); S.fatigue = 0;
    notify('Notificación', `¡Subiste de nivel!\n\nNivel ${S.level - ups} → <b>${S.level}</b>\nPuntos de atributo +${ups * apPerLevel()}${talentGained ? `\nPuntos de talento disponibles: ${tpFree()}` : ''}\n\nHP, MP y Fatiga restaurados.`);
    talentGained = false;
    SKILLS.forEach((sk) => {
      if (!sk.job && sk.lv > S.level - ups && sk.lv <= S.level && S.equipped && S.equipped.length < maxSlots()) S.equipped.push(sk.name);
      if (!sk.job && sk.lv > S.level - ups && sk.lv <= S.level)
        notify('Notificación', `Has adquirido una nueva habilidad:\n<b>[${sk.name}]</b>\n\n${sk.desc}`);
    });
    if (S.level >= 40 && S.job === 'Ninguno' && !S.jobQuest) {
      S.jobQuest = 'offered';
      notify('Misión de Cambio de Clase', 'Has cumplido los requisitos para el cambio de clase.\n\n¿Deseas aceptar la misión de cambio de clase?\n\nObjetivo: completar el DOBLE de la misión diaria en un solo día.', { ok: 'Aceptar' });
    }
    if (S.level >= 100) unlockTitle('monarch');
  }
  return xp;
}

function gainGold(n) {
  const g = Math.round(n * (1 + gearBonus().gold));
  S.gold += g;
  return g;
}

function addItem(id, n = 1) { S.inventory[id] = (S.inventory[id] || 0) + n; }

function unlockTitle(id) {
  if (S.titles.includes(id)) return;
  S.titles.push(id);
  S.titleLog = S.titleLog || {}; S.titleLog[id] = today();
  const t = TITLES[id];
  notify('Notificación', `Has obtenido un nuevo título:\n<b>[${t.name}]</b>\n\n${t.desc}\nEfecto: ${t.bonus}`);
}

function logExercise(k, amount) {
  decayFatigue();
  const p = S.daily.progress;
  p[k] = Math.max(0, Math.round((p[k] + amount) * 10) / 10);
  dayLog().progress = { ...p };
  if (amount > 0) S.fatigue = Math.min(100, S.fatigue + (k === 'run' ? amount * 4 : amount * 0.15) * fatGainMult());

  // Beyond limits / job change: double every target
  const doubled = Object.keys(S.targets).every((x) => p[x] >= tgt(x) * 2);
  if (doubled && !S.daily.secret) {
    S.daily.secret = true;
    dayLog().secret = true;
    gainProto(20);
    for (let i = 0; i < (fxOn('secretX') ? 3 : 1); i++) hitBoss('secret');
    const xp = gainXP(150 + S.level * 5, 'daily');
    const g = gainGold(200);
    addItem('box');
    notify('Misión Secreta', `[Misión Secreta: Superar los límites]\n\nHas superado el doble de la misión diaria.\n\nRecompensa oculta:\n• XP +${xp}\n• Oro +${g}\n• Caja Aleatoria ×1`);
    unlockTitle('beyond');
    if (S.jobQuest === 'active') completeJobChange();
  }
  save(); render();
}

function claimDaily() {
  if (S.daily.claimed || !dailyComplete()) return;
  S.daily.claimed = true;
  dayLog().daily = true;
  gainProto(60);
  dayLog().daily = true;
  gmPerfectWeek();
  dayLog().claimH = new Date().getHours();
  hitBoss('daily');
  masteryEvent('daily');
  if (hasSkill('Sprint')) hitBoss('sprint');
  S.totalDaily++;
  S.streak++;
  S.bestStreak = Math.max(S.bestStreak, S.streak);
  S.history.push(S.daily.date);
  S.hp = maxHP(); S.mp = maxMP(); S.fatigue = 0;
  S.ap += 3;
  addItem('box');
  const xp = gainXP(200 + Math.min(S.streak, 30) * 5, 'daily');
  const g = gainGold(100);
  let extra = '';
  if (S.job !== 'Ninguno') {
    const sh = SHADOWS[S.shadows.length % SHADOWS.length];
    S.shadows.push(sh);
    extra = `\n\n<span class="arise">¡LEVÁNTATE!</span>\nLa sombra <b>${sh}</b> se ha unido a tu ejército.`;
  }
  extra += resonance(xp, g);
  notify('Misión Diaria', `Has completado la misión diaria\n[Preparativos para volverse poderoso].\n\nRecompensas:\n• Recuperación total\n• Puntos de atributo +3\n• Caja Aleatoria ×1\n• XP +${xp}  ·  Oro +${g}${extra}`);
  if (S.profile && S.totalDaily % 7 === 0) raiseDifficulty();
  if (!autoClaim && new Date().getHours() < 7) unlockTitle('early');
  if (S.streak >= 7) unlockTitle('iron');
  if (S.streak >= 30) unlockTitle('demon');
  save(); render();
}

function raiseDifficulty() {
  if (atCanon()) return raiseCanon();
  const before = JSON.stringify(S.targets);
  for (const k in S.targets) {
    const up = k === 'run' ? Math.round(S.targets[k] * 1.1 * 2) / 2 : Math.round((S.targets[k] * 1.1) / 5) * 5;
    S.targets[k] = Math.min(CANON[k], Math.max(S.targets[k] + (k === 'run' ? 0.5 : 5), up));
  }
  if (JSON.stringify(S.targets) !== before)
    notify('Notificación', 'Tu cuerpo se ha adaptado.\n\nLa dificultad de la misión diaria ha aumentado.\n\n' +
      Object.entries(EXERCISES).map(([k, e]) => `${e.name}: ${S.targets[k]}${e.unit}`).join('\n'));
}

function completeJobChange() {
  S.jobQuest = 'done';
  S.job = 'Nigromante';
  notify('Notificación', 'Has completado la misión de cambio de clase.\n\nClase: <b>Nigromante</b>\n\nHas adquirido la habilidad de clase\n<b>[Extracción de Sombras]</b>.\n\n<span class="arise">¡LEVÁNTATE!</span>');
}

function rollover() {
  const t = today();
  if (S.daily.date === t) return false;
  // Every target done but the reward never claimed: claim it instead of punishing.
  if (S.awakened && S.profile && !S.daily.claimed && dailyComplete()) {
    notify('Notificación', 'Completaste la misión diaria pero no reclamaste las recompensas.\n\nEl Sistema las reclamó por vos.');
    logDay = S.daily.date; autoClaim = true;
    try { claimDaily(); } finally { logDay = null; autoClaim = false; }
  }
  const missed = !S.daily.claimed;
  if (S.awakened && S.daily.date) {
    const prev = dayLog(S.daily.date);
    prev.progress = { ...S.daily.progress };
    prev.targets = Object.fromEntries(Object.keys(S.targets).map((k) => [k, tgt(k)]));
    const secs = Math.round(timerSec());
    if (secs) prev.timer = secs;
    if (missed) prev.missed = true;
  }
  if (missed && S.awakened && S.daily.date && pausedOn(S.daily.date) && !heatOn('noshield')) {
    dayLog(S.daily.date).paused = true;
    S.daily = freshDaily(t);
  } else if (missed && S.awakened && S.daily.date && !heatOn('noshield') && (consShield() || treeGuard())) {
    dayLog(S.daily.date).shielded = true;
    S.daily = freshDaily(t);
  } else if (missed && S.awakened && S.daily.date) {
    // Kept for the day, so a pause started late can give it back (see startPause).
    S.lastMiss = { on: t, day: S.daily.date, streak: S.streak, half: S.tree.halfMonth, gm: { unlocked: S.gm.unlocked, active: S.gm.active, misses: [...(S.gm.misses || [])] } };
    S.streak = halfStreak(S.streak);
    S.lastMiss.left = S.streak;
    gmMissed();
    dayLog(t).penalty = true;
    const hours = penaltyHours();
    S.penalty = { date: t, until: Date.now() + hours * 3.6e6, taskDone: false };
    const loss = Math.round(maxHP() * (titleIs('overcame') ? 0.25 : 0.5) * Math.max(0.3, 1 - fx('penaltyHP') - willGuard()) * (heatOn('doublepen') ? 1.5 : 1));
    S.lastMiss.hp = S.hp - Math.max(1, S.hp - loss);
    S.hp -= S.lastMiss.hp;
    S.daily = freshDaily(t);
    notify('ADVERTENCIA', `No has completado la misión diaria.\n\nSerás transportado a la <b>Zona de Castigo</b>.\n\n[Misión de Castigo: Sobrevivir]\nDuración: ${hours} h\nApps prohibidas: ${esc(S.block.apps || 'ninguna')}\nHP -${loss}`,
      { danger: true, ok: S.block.mode === 'none' ? 'Entendido' : 'Entrar y activar bloqueo', onOk: () => activateBlock() });
  } else {
    S.daily = freshDaily(t);
  }
  if (S.awakened) notify('Misión Diaria', 'La misión diaria [Entrenamiento de fuerza] ha llegado.' + `\n\n${TT('Mensaje del Sistema', 'Carta del Gran Maestro')}:\n<i>"${letterOfDay()}"</i>`);
  save();
  return true;
}

// WIL: each point over 10 softens the HP lost in a penalty by 1% (max 30%).
const willGuard = () => Math.min(0.3, Math.max(0, (S.stats.wil || 10) - 10) / 100);

const penaltyLeft = () => (S.penalty && S.penalty.until ? Math.max(0, (S.penalty.until - Date.now()) / 1000) : 0);

function activateBlock() {
  if (!S.penalty) return;
  if (S.block.mode === 'ios') {
    const until = new Date(S.penalty.until).toISOString();
    location.href = `shortcuts://run-shortcut?name=${encodeURIComponent(S.block.shortcut)}&input=text&text=${encodeURIComponent(until)}`;
  } else if (S.block.mode === 'android') {
    location.href = 'intent://#Intent;package=com.google.android.apps.wellbeing;end';
  }
}

function checkPenalty() {
  if (S.penalty && S.penalty.taskDone && penaltyLeft() <= 0) clearPenalty();
}

function clearPenalty() {
  S.penalty = null;
  dayLog().survived = true;
  unlockTitle('overcame');
  notify('Notificación', 'Has sobrevivido a la Zona de Castigo.\n\nRegresando al mundo original...');
  save(); render();
}

function useItem(id) {
  if (!S.inventory[id]) return;
  if (['hp', 'mp', 'fat'].includes(id) && heatOn('nopots')) return notify(heatName(), 'Regla activa: Sin pociones.');
  S.inventory[id]--;
  if (id === 'box') {
    const lucky = hasSkill('Fortuna') || fxOn('boxLuck');
    const pool = lucky
      ? ['hp', 'mp', 'fat', 'key', 'key', 'key', 'gold', 'gold', 'stone', 'stone', 'tonic']
      : ['hp', 'hp', 'mp', 'fat', 'fat', 'key', 'key', 'gold', 'gold', 'gold', 'stone', 'tonic'];
    let r = pool[Math.floor(Math.random() * pool.length)];
    if (r === 'key' && keys() >= KEY_SOFT_CAP) r = 'gold';
    if (r === 'gold') {
      const g = gainGold(100 + Math.floor(Math.random() * 400));
      notify('Caja Aleatoria', `Has obtenido:\n<span class="gold">${g} de oro</span>`);
    } else {
      addItem(r);
      notify('Caja Aleatoria', `Has obtenido:\n${itemIco(r)} <b>[${ITEMS[r].name}]</b>`);
    }
  } else if (id === 'hp') { S.hp = maxHP(); notify('Notificación', 'HP restaurado por completo.'); }
  else if (id === 'mp') { S.mp = maxMP(); notify('Notificación', 'MP restaurado por completo.'); }
  else if (id === 'fat') { S.fatigue = 0; notify('Notificación', 'Fatiga: 0'); }
  else if (id === 'stone') { S.ap += 1; notify('Notificación', 'Puntos de atributo +1'); }
  else if (id === 'capsule') { aka().capsule = true; notify('Akademiya', 'Cápsula de Conocimiento activada.\nTu próxima sesión de estudio rinde el doble.'); }
  else if (id === 'key') { addItem('key'); return goPortal(); }
  else if (id === 'tonic') { addItem('tonic'); goTo('skills|tree|'); notify(ITEMS.tonic.name, 'Elegí una habilidad desbloqueada en el árbol y usá el elixir desde su detalle.'); return; }
  save(); render();
}

// clearDungeon / dungeonStep live in 12-domains.js (domain types, retreat, endless waves).

function completeSide(q) {
  if (q.done === today()) return;
  q.done = today();
  S.sideDone = (S.sideDone || 0) + 1;
  hitBoss(hasSkill('Daga Mortal') ? 'sideDagger' : 'side', q.stat);
  masteryEvent('side', q.stat);
  dayLog().side = pushUnique(dayLog().side || [], q.name);
  const xp = gainXP(q.xp, 'side');
  notify('Misión Completada', `[${q.name}]\n\nXP +${xp}${hasSkill('Daga Mortal') ? '\n[Daga Mortal] Daño triple al jefe semanal' : ''}`);
  save(); render();
}

/* ================= v2 modifiers used above ================= */

const fatGainMult = () => Math.max(0.3, 1 - Math.min(0.7, fx('fatGain')));
const penaltyHours = () => Math.max(0.5, Math.round(S.block.hours * (1 - Math.min(0.75, fx('penaltyHours'))) * (heatOn('doublepen') ? 2 : 1) * 2) / 2);

// Voluntad Inquebrantable (title): once a month, a broken streak keeps half.
function halfStreak(streak) {
  if (fxOn('halfStreak') && streak >= 2 && S.tree.halfMonth !== today().slice(0, 7)) {
    S.tree.halfMonth = today().slice(0, 7);
    notify('Título', `<b>[${TITLES.iron.name}]</b>\n\nTu racha de ${streak} días no se pierde del todo: conservás ${Math.floor(streak / 2)}.`);
    return Math.floor(streak / 2);
  }
  return 0;
}

// Cuerpo Inmortal (VIT ultimate): one missed day per month without penalty.
function treeGuard() {
  if (typeof heatOn === 'function' && heatOn('noshield')) return false;
  const m = today().slice(0, 7);
  const a = fxOn('guard') && S.tree.guard !== m, b = fxOn('guard2') && S.tree.guard2 !== m;
  if (!a && !b) return false;
  if (a) S.tree.guard = m; else S.tree.guard2 = m;
  notify(TT('Árbol de Habilidades', 'Talentos'), `<b>[${a ? nodeName(NODE.vitU) : 'Protección de especialización'}]</b>\n\nNo completaste la misión diaria, pero tu cuerpo resistió.\nSin castigo y tu racha sigue intacta.\n\nSe recarga el mes que viene.`);
  return true;
}
