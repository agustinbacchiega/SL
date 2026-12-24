'use strict';

/* ================= ASCENSION · PERSONAL ANALYSIS + ADAPTIVE QUEST ENGINE ================= */
// Everything here runs on the device, from the player's own records. No external API.
// Rule: every statement quotes real numbers; when there isn't enough data, it says so.

const LG = (d) => (S.log || {})[d] || {};
const daysBack = (n, from = new Date()) => { const out = []; for (let i = 0; i < n; i++) { const d = new Date(from); d.setDate(d.getDate() - i); out.push(today(d)); } return out; };
const pastDays = (n) => daysBack(n + 1).slice(1); // excludes today (still in progress)
const hasActivity = (L) => !!(L.daily || L.routines || L.side || L.study || L.dungeon || L.missed || L.penalty || L.comm || L.tests);
const loggedDays = (n) => pastDays(n).filter((d) => hasActivity(LG(d))).length;
const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
const DAY_NAMES = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const DAY_PLURAL = ['domingos', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados'];
const nf = (v) => String(v).replace('.', ',');
const sideStat = (name) => { const q = S.side.find((x) => x.name === name); return q ? q.stat : null; };

// Records per attribute in the last `n` days.
function activityByStat(n = 28) {
  const c = { str: 0, vit: 0, agi: 0, int: 0, per: 0 };
  for (const d of pastDays(n)) {
    const L = LG(d);
    if (L.daily) { c.str++; c.vit++; c.agi++; }
    (L.routines || []).forEach((id) => { const R = ALL_ROUTINES()[id]; if (R) c[R.stat]++; });
    (L.side || []).forEach((nm) => { const k = sideStat(nm); if (k) c[k]++; });
    if (L.study) c.int += Math.max(1, Math.round(L.study / 30));
    if (S.journal && S.journal[d] && S.journal[d].text) c.int++;
    if (L.emergency) c.agi++;
  }
  for (const [id, list] of Object.entries(S.tests || {})) for (const r of list) if (pastDays(n).includes(r.date)) c[TESTS[id].stat || 'per']++;
  return c;
}
function weakStat() {
  const c = activityByStat(28), total = Object.values(c).reduce((a, v) => a + v, 0);
  if (total < 10) {
    const k = [...CORE_STATS].sort((a, b) => S.stats[a] - S.stats[b])[0];
    return { k, by: 'stats' };
  }
  const k = Object.keys(c).sort((a, b) => c[a] - c[b] || S.stats[a] - S.stats[b])[0];
  return { k, by: 'activity', c, total };
}

/* ---------- insights ---------- */

function insights() {
  const out = [];
  const logged = loggedDays(28);
  const add = (id, pri, text, why, act) => out.push({ id, pri, text, why, act });

  if (logged < 7) add('coverage', 95, `Todavía hay pocos registros: ${plural(logged, 'día', 'días')} con actividad en las últimas 4 semanas.`, 'Con al menos 7 días el análisis puede detectar patrones. Mientras tanto, solo uso tus atributos y lo que ya registraste.');

  // Attribute balance (current values: always available).
  const st = CORE_STATS.map((k) => [k, S.stats[k]]).sort((a, b) => b[1] - a[1]);
  const [hiK, hiV] = st[0], [loK, loV] = st[st.length - 1];
  const nodesBy = (k) => TREE.filter((n) => n.stat === k && hasNode(n.id)).length;
  if (hiV - loV >= 8) add('gap', 70, `${STATS[hiK][1]} (${hiV}) es tu atributo más alto y ${STATS[loK][1]} (${loV}) el más bajo.`, `Diferencia de ${hiV - loV} puntos. En el árbol tenés ${nodesBy(hiK)} habilidades de ${STATS[hiK][1]} y ${nodesBy(loK)} de ${STATS[loK][1]}. Las ramas altas de ${STATS[loK][1]} piden ${STATS[loK][1]} 25–50.`, { label: 'Ver árbol', go: `skills|tree|${loK}` });

  // Where activity goes.
  const c = activityByStat(28), total = Object.values(c).reduce((a, v) => a + v, 0);
  if (total >= 10) {
    const ord = Object.keys(c).sort((a, b) => c[b] - c[a]);
    const top = ord[0], low = ord[ord.length - 1];
    add('branch', 65, `La rama que más progresa es ${STATS[top][1]}: ${Math.round((c[top] / total) * 100)}% de tu actividad. ${STATS[low][1]} recibe ${Math.round((c[low] / total) * 100)}%.`, `${total} registros en 28 días (diarias, rutinas, misiones secundarias, estudio, diario y pruebas). ${STATS[low][1]}: ${plural(c[low], 'registro', 'registros')}.`);
  }

  // Stat growth from weekly snapshots.
  const h = S.statHist;
  if (h.length >= 3) {
    const a = h[Math.max(0, h.length - 5)], b = h[h.length - 1];
    const gains = CORE_STATS.map((k) => [k, b.stats[k] - a.stats[k]]).sort((x, y) => y[1] - x[1]);
    add('growth', 55, `Desde la semana del ${shortDate(a.w)}: ${gains.map(([k, g]) => `${STATS[k][1]} ${g >= 0 ? '+' : ''}${g}`).join(' · ')}.`, `Comparación de ${plural(h.length >= 5 ? 4 : h.length - 1, 'semana', 'semanas')} de instantáneas de tus atributos.`);
  }

  // Weekday pattern in missed days.
  const missedDays = pastDays(56).filter((d) => !LG(d).paused && (LG(d).missed || (LG(d).penalty && !LG(d).daily)));
  if (missedDays.length >= 3) {
    const byDow = {};
    missedDays.forEach((d) => { const w = new Date(d + 'T12:00').getDay(); byDow[w] = (byDow[w] || 0) + 1; });
    const [w, n] = Object.entries(byDow).sort((a, b) => b[1] - a[1])[0];
    if (n >= 2 && n / missedDays.length >= 0.4) add('weekday', 75, `${n} de tus últimas ${missedDays.length} faltas fueron un ${DAY_NAMES[w]}.`, `Patrón en las últimas 8 semanas. Una opción: los ${DAY_PLURAL[w]}, hacer la misión temprano o planificar una pausa si es un día fijo complicado.`);
  }

  // Which exercise fails on incomplete days.
  const inc = pastDays(28).map(LG).filter((L) => !L.daily && !L.paused && L.progress && L.targets && (L.missed || L.penalty));
  if (inc.length >= 2) {
    const ratio = {};
    for (const k of Object.keys(EXERCISES)) ratio[k] = inc.reduce((a, L) => a + Math.min(1, (L.progress[k] || 0) / (L.targets[k] || 1)), 0) / inc.length;
    const ord = Object.keys(ratio).sort((a, b) => ratio[a] - ratio[b]);
    const worst = ord[0], rest = ord.slice(1).reduce((a, k) => a + ratio[k], 0) / 3;
    if (ratio[worst] < 0.6 && rest >= 0.7) add('hardex', 85, `En tus ${inc.length} días incompletos, ${exLabel(worst).toLowerCase()} llegó al ${Math.round(ratio[worst] * 100)}% del objetivo; el resto, al ${Math.round(rest * 100)}%.`, `Ese ejercicio parece demasiado exigente para tu momento actual. Bajarlo un 10% (de ${nf(S.targets[worst])} a ${nf(lowered(worst))}${EXERCISES[worst].unit ? ' ' + EXERCISES[worst].unit : ''}) mantiene la misión pero la vuelve sostenible.`, { label: `Bajar ${exLabel(worst).toLowerCase()} 10%`, adjust: worst });
  }

  // Too easy: repeated secret quest.
  const secrets = pastDays(14).filter((d) => LG(d).secret).length;
  if (secrets >= 3) add('easy', 70, `Superaste el doble de la misión diaria ${secrets} veces en 2 semanas.`, 'La misión diaria quedó corta para tu nivel. El Sistema la sube sola cada 7 diarias, pero podés adelantarlo ahora (+10%).', { label: 'Subir la misión 10%', adjust: 'all' });

  // Abandoned side quests.
  const sideNames = new Set(pastDays(21).flatMap((d) => LG(d).side || []));
  const ageOk = (q) => q.id < 1e6 || Date.now() - q.id > 21 * 864e5;
  const stale = S.side.filter((q) => ageOk(q) && !sideNames.has(q.name) && q.done !== today());
  if (stale.length && logged >= 7) add('stale', 60, `${stale.length === 1 ? `«${stale[0].name}» no se completó` : `${stale.length} misiones secundarias no se completaron`} en 21 días.`, `${stale.length > 1 ? `Por ejemplo: ${stale.slice(0, 2).map((q) => `«${q.name}»`).join(', ')}. ` : ''}Una misión que nunca se hace solo ocupa lugar: hacela más chica o cambiala por otra en Sistema.`, { label: 'Revisar misiones', go: 'system|difficulty|' });

  // Repetitive routines.
  const rl = pastDays(28).flatMap((d) => LG(d).routines || []);
  if (rl.length >= 6) {
    const cnt = {}; rl.forEach((id) => { cnt[id] = (cnt[id] || 0) + 1; });
    const [rid, rn] = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0];
    if (rn / rl.length >= 0.6 && ALL_ROUTINES()[rid]) add('repeat', 55, `${rn} de tus ${rl.length} rutinas del mes fueron «${ALL_ROUTINES()[rid].name}».`, `Repetir ayuda a dominar, pero ${STATS[ALL_ROUTINES()[rid].stat][1]} se lleva casi todo el estímulo. Alterná con otra de tu plan semanal.`);
  }

  // Recovery.
  let run = 0;
  for (const d of daysBack(30)) { const L = d === today() ? { ...LG(d), daily: S.daily.claimed } : LG(d); if (L.daily || L.routines) run++; else break; }
  const rested = pastDays(10).some((d) => (LG(d).routines || []).some(isRestRoutine)) || (LG(today()).routines || []).some(isRestRoutine);
  if (run >= 10 && !rested) add('rest', 80, `Llevás ${run} días seguidos entrenando sin una rutina de recuperación.`, `Tu fatiga actual es ${Math.round(S.fatigue)}. Una sesión de movilidad (${ALL_ROUTINES()[RSET().rest].name}) mantiene la racha y baja la fatiga.`, { label: 'Ver rutina', go: 'quests|rec|daily' });
  else if (S.fatigue >= 70) add('fatigue', 78, `Tu fatiga está en ${Math.round(S.fatigue)}.`, 'El motor de misiones va a priorizar actividades livianas hoy. Una rutina de recuperación o el Santuario bajan la fatiga.');

  // Declared time vs measured time.
  const timed = pastDays(28).map(LG).filter((L) => L.timer >= 300);
  if (timed.length >= 5 && S.profile) {
    const avg = Math.round(timed.reduce((a, L) => a + L.timer, 0) / timed.length / 60), decl = +S.profile.answers.time;
    if (avg > decl * 1.5 || avg < decl * 0.5) add('time', 60, `Declaraste ${decl} min por día, pero tu promedio cronometrado es ${avg} min (${timed.length} sesiones).`, `Repetir la evaluación ajusta la cantidad de ejercicios de las rutinas a tu tiempo real.`, { label: 'Repetir evaluación', go: 'system|difficulty|' });
  }

  // Mood vs performance (deeper with INT/PER skills).
  const moodDays = pastDays(42).filter((d) => S.journal && S.journal[d] && S.journal[d].mood != null);
  if (moodDays.length >= 8 && (fxOn('aiMood') || moodDays.length >= 14)) {
    const avg = (arr) => (arr.length ? arr.reduce((a, d) => a + S.journal[d].mood, 0) / arr.length : null);
    const on = avg(moodDays.filter((d) => LG(d).daily)), off = avg(moodDays.filter((d) => !LG(d).daily));
    if (on != null && off != null && Math.abs(on - off) >= 0.5) add('mood', 58, `Los días que completás la diaria tu ánimo promedio es ${MOODS[Math.round(on)]} (${on.toFixed(1).replace('.', ',')}); los que no, ${MOODS[Math.round(off)]} (${off.toFixed(1).replace('.', ',')}).`, `${moodDays.length} días con ánimo registrado en 6 semanas.`);
  }

  // Keys sitting unused.
  if (keys() >= 8) {
    const cleared = pastDays(28).filter((d) => LG(d).dungeon).length;
    add('keys', 50, `Tenés ${keys()} llaves y despejaste mazmorras ${plural(cleared, 'día', 'días')} en las últimas 4 semanas.`, `Las de 2–3 llaves (Asedio, Laberinto, Abismo) usan más llaves y dan más recompensa. Son opcionales.`, { label: 'Abrir el portal', go: 'quests|portal|special' });
  }

  // Unspent talent points.
  if (tpFree() >= 2) {
    const ready = TREE.filter((n) => nodeVisible(n) && nodeState(n) === 'ready');
    add('talent', 52, `Tenés ${tpFree()} puntos de talento sin usar.`, ready.length ? `${plural(ready.length, 'habilidad está lista', 'habilidades están listas')} para desbloquear, por ejemplo [${nodeName(ready[0])}].` : 'Ninguna habilidad cumple todavía su condición de despertar: mirá los requisitos en el árbol.', { label: 'Ver árbol', go: `skills|tree|${ready[0] ? ready[0].stat || 'syn' : ''}` });
  }

  // Sleep vs performance.
  const sl = pastDays(42).filter((d) => LG(d).sleep != null);
  if (sl.length >= 7) {
    const avgS = (arr) => (arr.length ? arr.reduce((a, d) => a + LG(d).sleep, 0) / arr.length : null);
    const on = avgS(sl.filter((d) => LG(d).daily)), off = avgS(sl.filter((d) => !LG(d).daily)), all = avgS(sl);
    if (on != null && off != null && on - off >= 0.5) add('sleep', 72, `Los días que cumplís la diaria dormiste en promedio ${nf(Math.round(on * 10) / 10)} h; los que no, ${nf(Math.round(off * 10) / 10)} h.`, `${sl.length} noches registradas en 6 semanas. Dormir más parece ayudarte más que cualquier poción.`);
    else if (all < 6.5) add('sleep', 68, `Dormiste en promedio ${nf(Math.round(all * 10) / 10)} h en ${sl.length} noches registradas.`, 'Por debajo de 7 h la recuperación baja. El motor de misiones va a ser más cuidadoso con la carga cuando duermas poco.');
  }
  // Commissions done less than half.
  const commDays = pastDays(14).map(LG).filter((L) => L.comm != null);
  if (commDays.length >= 5) {
    const avg = commDays.reduce((a, L) => a + L.comm, 0) / commDays.length;
    if (avg < 2) add('comm', 45, `Completás en promedio ${avg.toFixed(1).replace('.', ',')} de 4 ${TT('misiones menores', 'encargos')} por día.`, 'Son opcionales. Si te sobran, el motor de misiones solo te va a recomendar los que entren en tu tiempo.');
  }
  return out;
}

const lowered = (k) => (k === 'run' ? Math.max(0.5, Math.round(S.targets[k] * 0.9 * 2) / 2) : Math.max(5, Math.round((S.targets[k] * 0.9) / 5) * 5));

function applyAdjust(k) {
  if (k === 'all') {
    for (const x in S.targets) S.targets[x] = Math.min(CANON[x], x === 'run' ? Math.round(S.targets[x] * 1.1 * 2) / 2 : Math.round((S.targets[x] * 1.1) / 5) * 5);
    notify(TT('Análisis del Sistema', 'Informe de la Orden'), 'Misión diaria +10%.\n\n' + Object.entries(EXERCISES).map(([x, e]) => `${exLabel(x)}: ${S.targets[x]}${e.unit}`).join('\n'));
  } else if (S.targets[k] != null) {
    const before = S.targets[k];
    S.targets[k] = lowered(k);
    notify(TT('Análisis del Sistema', 'Informe de la Orden'), `${exLabel(k)}: ${before} → <b>${S.targets[k]}${EXERCISES[k].unit}</b>\n\nEl Sistema la seguirá subiendo cada 7 diarias completadas.`);
  }
  S.ai.adjusted = today();
  save(); render();
}

// Up to 4 (+skills) observations; recently seen ones step aside for others.
function shownInsights() {
  const all = insights();
  const max = 4 + Math.min(3, fx('aiDepth'));
  // seen[id] = { first, last }: an observation shown 3+ days in a row steps back
  // (unless it is urgent) so others get their turn; after a day off it can return.
  const dn = dayNumber();
  const streak = (id) => { const s = S.ai.seen[id]; return s && typeof s === 'object' && dn - dayNumber(s.last) <= 1 ? dn - dayNumber(s.first) : 0; };
  const score = (x) => x.pri - (x.pri < 80 && streak(x.id) >= 3 ? 45 : 0);
  const pickd = all.sort((a, b) => score(b) - score(a)).slice(0, max);
  pickd.forEach((x) => {
    const s = S.ai.seen[x.id];
    S.ai.seen[x.id] = s && typeof s === 'object' && dn - dayNumber(s.last) <= 1 ? { first: s.first, last: today() } : { first: today(), last: today() };
  });
  return pickd;
}

/* ---------- weekly goals ---------- */

const weekDays = () => { const s = new Date(weekStart() + 'T12:00'), out = []; for (let i = 0; i < 7; i++) { const d = new Date(s); d.setDate(d.getDate() + i); out.push(today(d)); } return out; };
// Average per week over the 4 weeks before this one.
function weeklyAvg(fn) {
  const s = new Date(weekStart() + 'T12:00'); let tot = 0;
  for (let i = 1; i <= 28; i++) { const d = new Date(s); d.setDate(d.getDate() - i); tot += fn(today(d), LG(today(d))) || 0; }
  return tot / 4;
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const GOAL_KINDS = {
  daily: { label: (t) => `Completar ${t} misiones diarias`, stat: 'vit', count: (d, L) => (L.daily || (d === today() && S.daily.claimed) ? 1 : 0) },
  routine: { label: (t) => `Completar ${t} rutinas`, stat: 'str', count: (d, L) => (L.routines || []).length },
  weak: { label: (t, g) => `${t} actividades de ${STATS[g.stat][1]} (rutinas o misiones secundarias)`, count: (d, L, g) => (L.routines || []).filter((id) => ALL_ROUTINES()[id] && ALL_ROUTINES()[id].stat === g.stat).length + (L.side || []).filter((n) => sideStat(n) === g.stat).length },
  study: { label: (t) => `Estudiar ${t} minutos`, stat: 'int', count: (d, L) => L.study || 0 },
  journal: { label: (t) => `Escribir ${t} entradas en el diario`, stat: 'int', count: (d) => (S.journal && S.journal[d] && S.journal[d].text ? 1 : 0) },
  test: { label: () => 'Registrar 1 prueba de fuerza', stat: 'per', count: (d) => Object.values(S.tests || {}).reduce((a, l) => a + l.filter((r) => r.date === d).length, 0) },
  recovery: { label: () => 'Hacer 1 rutina de recuperación', stat: 'vit', count: (d, L) => (L.routines || []).filter(isRestRoutine).length },
  domain: { label: (t) => `Despejar ${t} mazmorras`, stat: 'agi', count: (d, L) => (L.doms ? L.doms.length : L.dungeon ? 1 : 0) },
};

function buildWeekGoals() {
  const logged = loggedDays(28), plan = S.profile ? TRAIN_DAYS[+S.profile.answers.activity].length : 3;
  const c = [];
  const avgDaily = weeklyAvg((d, L) => (L.daily ? 1 : 0));
  const avgRout = weeklyAvg((d, L) => (L.routines || []).length);
  const avgStudy = weeklyAvg((d, L) => L.study || 0);
  const avgJour = weeklyAvg((d) => (S.journal && S.journal[d] && S.journal[d].text ? 1 : 0));
  const noData = logged < 7;
  const why = (txt) => (noData ? `Basado en tu evaluación: todavía no hay historial suficiente (${plural(logged, 'día', 'días')}). ${txt}` : txt);
  const t1 = noData ? 5 : clamp(Math.round(avgDaily) + 1, 3, 7);
  c.push({ kind: 'daily', target: t1, score: 7 - avgDaily, why: why(noData ? 'Una meta alcanzable para empezar.' : `Promedio de las últimas 4 semanas: ${avgDaily.toFixed(1).replace('.', ',')} por semana. Meta: uno más.`) });
  const t2 = noData ? plan : clamp(Math.round(avgRout) + 1, 2, plan + 1);
  c.push({ kind: 'routine', target: t2, score: plan - avgRout, why: why(noData ? `Tu plan tiene ${plan} días de entrenamiento.` : `Promedio: ${avgRout.toFixed(1).replace('.', ',')} rutinas por semana; tu plan tiene ${plan} días.`) });
  const w = weakStat();
  if (w.by === 'activity' || CORE_STATS.map((k) => S.stats[k]).some((v) => v - S.stats[w.k] >= 8)) c.push({ kind: 'weak', stat: w.k, target: 2, score: 6, why: w.by === 'activity' ? `${STATS[w.k][1]} recibió ${plural(w.c[w.k], 'registro', 'registros')} de ${w.total} en 4 semanas: es tu rama menos trabajada.` : `${STATS[w.k][1]} (${S.stats[w.k]}) es tu atributo más bajo.` });
  if (S.aka && S.aka.darshan) { const t = clamp(Math.round((avgStudy * 1.15) / 10) * 10, 60, 600); c.push({ kind: 'study', target: t, score: avgStudy ? 3 : 5, why: avgStudy ? `Promedio: ${Math.round(avgStudy)} min por semana. Meta: +15%.` : 'No registraste estudio en las últimas 4 semanas.' }); }
  c.push({ kind: 'journal', target: clamp(Math.round(avgJour) + 1, 2, 7), score: 4 - avgJour, why: `Promedio: ${avgJour.toFixed(1).replace('.', ',')} entradas por semana.` });
  if (!Object.values(S.tests || {}).some((l) => l.some((r) => pastDays(14).includes(r.date)))) c.push({ kind: 'test', target: 1, score: 3, why: 'No registraste pruebas de fuerza en 2 semanas: medir tu progreso real alimenta el rango por evaluación.' });
  if (!pastDays(14).some((d) => (LG(d).routines || []).some(isRestRoutine))) c.push({ kind: 'recovery', target: 1, score: avgRout >= 3 ? 5 : 2, why: `Ninguna rutina de recuperación en 2 semanas${avgRout >= 3 ? ` con ${avgRout.toFixed(1).replace('.', ',')} rutinas por semana` : ''}.` });
  if (keys() >= 5) c.push({ kind: 'domain', target: 2, score: 2.5, why: `Tenés ${keys()} llaves guardadas.` });
  const last = S.ai.lastKinds || [];
  c.sort((a, b) => (b.score - (last.includes(b.kind) ? 2 : 0)) - (a.score - (last.includes(a.kind) ? 2 : 0)));
  const picked = [];
  const weak = c.find((g) => g.kind === 'weak');
  if (weak) picked.push(weak);
  for (const g of c) { if (picked.length >= 3) break; if (!picked.includes(g)) picked.push(g); }
  return picked.map((g) => ({ ...g, done: false }));
}

function ensureWeekGoals() {
  if (!S.awakened || !S.profile) return;
  const wk = weekStart();
  if (S.ai.week && S.ai.week.w === wk) return;
  if (S.ai.week) S.ai.lastKinds = S.ai.week.goals.map((g) => g.kind);
  S.ai.week = { w: wk, goals: buildWeekGoals(), all: false };
}
const goalProgress = (g) => weekDays().reduce((a, d) => a + (GOAL_KINDS[g.kind].count(d, d === today() ? { ...LG(d) } : LG(d), g) || 0), 0);

function checkGoals() {
  if (!S.awakened || !S.profile) return;
  ensureWeekGoals();
  const wk = S.ai.week;
  if (!wk) return;
  const k = fxOn('goalsX2') ? 2 : 1;
  for (const g of wk.goals) {
    if (g.done || goalProgress(g) < g.target) continue;
    g.done = true;
    S.ai.done = (S.ai.done || 0) + 1;
    const xp = gainXP(100 * k, 'goal');
    hitBoss('goal', g.stat || GOAL_KINDS[g.kind].stat);
    masteryEvent('goal', g.stat || GOAL_KINDS[g.kind].stat, 3 * k);
    notify('Meta Semanal', `[${GOAL_KINDS[g.kind].label(g.target, g)}]\n\nMeta cumplida.\n\nXP +${xp}`);
  }
  if (!wk.all && wk.goals.every((g) => g.done)) {
    wk.all = true;
    addItem('box', k);
    let extra = '';
    if (fxOn('goalsX2')) { S.tree.bonus = (S.tree.bonus || 0) + 1; extra = '\n⭐ +1 punto de talento'; }
    notify('Metas Semanales', `Las 3 metas de la semana, cumplidas.\n\nCaja Aleatoria ×${k}${extra}`);
  }
}

// Quests → Weekly
function viewGoals() {
  if (!S.awakened || !S.profile) return '';
  ensureWeekGoals();
  const wk = S.ai.week;
  return `<div class="win" id="goals"><div class="win-title">Metas de la Semana</div>
    ${wk.goals.map((g) => {
    const p = Math.min(goalProgress(g), g.target);
    return `<div class="ai-goal ${g.done ? 'done' : ''}"><div class="row"><span>${g.done ? '✔' : '◻'} ${GOAL_KINDS[g.kind].label(g.target, g)}</span><b>${p} / ${g.target}</b></div>
      ${g.done ? '' : bar('', p, g.target)}<div class="muted" style="font-size:13px">Por qué: ${g.why}</div></div>`;
  }).join('')}
    <p class="muted" style="font-size:12px;margin:4px 0 0">Cada meta: ${100 * (fxOn('goalsX2') ? 2 : 1)} XP, daño al jefe y maestría. Las 3: Caja Aleatoria. Se calculan el lunes con tus últimas 4 semanas.</p>
  </div>`;
}

// System: what the records say.
function viewAnalysis() {
  if (!S.awakened || !S.profile) return '';
  const list = shownInsights();
  return fold('ai', plural(list.length, 'observación', 'observaciones'), `<div class="win ai-win" id="ai"><div class="win-title">Análisis del Sistema</div>
    ${list.map((x) => `<div class="ai-note"><div>${x.text}</div><div class="muted" style="font-size:13px">${x.why}</div>
      ${x.act ? `<button class="btn small" ${x.act.adjust ? `data-aiadj="${x.act.adjust}"` : `data-go="${x.act.go}"`} ${x.act.adjust && S.ai.adjusted === today() ? 'disabled' : ''}>${x.act.label}</button>` : ''}</div>`).join('') || '<p class="muted">Sin observaciones por ahora.</p>'}
  </div>`);
}

/* ---------- adaptive quest engine ---------- */
// A layer over every quest source: it does not create quests, it ranks the ones
// that exist and fits them into the time the player has.

function engineCandidates() {
  const c = [];
  const add = (o) => c.push(Object.assign({ mins: 5, prio: 20, stat: null, heavy: false, recovery: false }, o));
  const fat = S.fatigue;
  const ti = (new Date().getDay() + 6) % 7;
  if (S.penalty && !S.penalty.taskDone) add({ id: 'penalty', src: 'Castigo', title: esc(S.penaltyTask), mins: 15, prio: 120, must: true, go: 'quests|dailyq|daily', why: 'Sin el ejercicio de castigo no salís de la Zona de Castigo.' });
  if (!S.daily.claimed && !pausedOn(today())) {
    const p = S.daily.progress;
    const reps = ['pushups', 'situps', 'squats'].reduce((a, k) => a + Math.max(0, tgt(k) - p[k]), 0), km = Math.max(0, tgt('run') - p.run);
    const left = Math.round(reps * 3 / 60 + km * 6);
    add({ id: 'daily', src: TT('Misión diaria', 'Entrenamiento'), title: dailyComplete() ? 'Reclamar la recompensa de la diaria' : `Misión diaria: faltan ${reps} repeticiones${km ? ` y ${km} km` : ''}`, mins: dailyComplete() ? 1 : Math.max(5, left), prio: 100, must: true, heavy: true, go: 'quests|dailyq|daily', why: `Si no la completás antes de medianoche hay castigo y se corta tu racha de ${S.streak}.` });
  }
  if (S.gm.trial && S.gm.trial.date === today()) add({ id: 'gmtrial', src: TT('Protocolo S', 'Gran Maestro'), title: 'Terminar la prueba de hoy', mins: 40, prio: 95, must: true, heavy: true, go: 'quests|gm|awakening', why: 'Vence a medianoche.' });
  if (S.tree.trial && S.tree.trial.date === today()) add({ id: 'ttrial', src: 'Árbol', title: `Terminar ${TREE_TRIALS[NODE[S.tree.trial.id].trial][0]}`, mins: 40, prio: 94, must: true, go: 'quests|ttrials|awakening', why: `Despierta [${nodeName(NODE[S.tree.trial.id])}]. Vence a medianoche.` });
  const ev = S.event;
  if (ev && ev.type === 'emergency' && ev.date === today() && !ev.done && ev.until > Date.now()) add({ id: 'emergency', src: 'Emergencia', title: ev.task, mins: 8, prio: 90, stat: 'agi', heavy: true, go: 'quests|emergency|special', why: `Vence en ${Math.ceil((ev.until - Date.now()) / 6e4)} min.` });
  const od = openDomain();
  if (od) add({ id: 'domain', src: 'Mazmorra', title: `Terminar ${od.name}`, mins: 20, prio: 62, stat: DOMAIN_TYPES[od.type || 'gate'].stat, heavy: !DOMAIN_TYPES[od.type || 'gate'].recovery, recovery: !!DOMAIN_TYPES[od.type || 'gate'].recovery, go: 'quests|domain|special', why: od.deadline ? 'Tiene tiempo límite.' : 'Ya gastaste las llaves: queda abierta hasta que la termines.' });
  const b = S.boss;
  if (b && !b.defeated) {
    const end = new Date(b.week + 'T00:00'); end.setDate(end.getDate() + 7);
    const days = Math.ceil((end - Date.now()) / 864e5);
    if (days <= 3) add({ id: 'boss', src: 'Jefe semanal', title: `Al jefe le quedan ${b.hp} HP`, mins: 0, prio: 40 + (3 - days) * 10, info: true, go: 'quests|boss|weekly', why: `Quedan ${plural(days, 'día', 'días')}. Diaria ${BOSS_DMG.daily}, rutina ${BOSS_DMG.routine}, mazmorra ${BOSS_DMG.dungeon} de daño.` });
  }
  const plan = S.profile ? weekPlan() : [];
  const rid = plan[ti];
  if (rid && !routineDone(rid)) {
    const swap = fat >= 70 && !isRestRoutine(rid);
    const id = swap ? RSET().rest : rid, R = buildRoutine(id);
    add({ id: 'routine', src: 'Rutina', title: `${R.name} (~${R.mins} min)`, mins: R.mins, prio: swap ? 70 : 65, stat: R.stat, heavy: !isRestRoutine(id), recovery: isRestRoutine(id), go: 'quests|training|daily', why: swap ? `Tu fatiga está en ${Math.round(fat)}: cambié «${ALL_ROUTINES()[rid].name}» por recuperación.` : `Es la de hoy en tu plan semanal (${GOALS[S.profile.answers.goal]}).` });
  } else if (!rid && fat >= 60) add({ id: 'restday', src: 'Rutina', title: ALL_ROUTINES()[RSET().rest].name, mins: 10, prio: 45, recovery: true, stat: 'per', go: 'quests|training|daily', why: `Día libre y fatiga en ${Math.round(fat)}.` });
  const cdone = S.comm && S.comm.date === today() ? S.comm.done.length : 0;
  if (cdone < 4) add({ id: 'comm', src: TT('Misiones menores', 'Encargos'), title: `${4 - cdone} ${TT('misiones menores', 'encargos')} pendientes`, mins: (4 - cdone) * 4, prio: 28, stat: 'vit', go: 'quests|comms|daily', why: 'Hábitos cortos: 15 XP cada uno y oro al completar los 4.' });
  const w = S.wreq;
  if (w && !w.done && wreqList()[w.idx]) {
    const end = new Date(w.week + 'T00:00'); end.setDate(end.getDate() + 7);
    const days = Math.ceil((end - Date.now()) / 864e5);
    add({ id: 'wreq', src: 'Petición', title: wreqList()[w.idx][3], mins: 30, prio: days <= 2 ? 58 : 22, stat: 'per', go: 'quests|wreq|weekly', why: `De ${wreqList()[w.idx][0]}. Quedan ${plural(days, 'día', 'días')}.` });
  }
  const a = S.aka;
  if (a && a.darshan) {
    if (a.goal && studiedToday() < a.goal) add({ id: 'study', src: 'Estudio', title: `Estudiar ${a.goal - studiedToday()} min más`, mins: a.goal - studiedToday(), prio: 42, stat: 'int', go: 'quests|study|daily', why: `Tu meta diaria es ${a.goal} min.` });
    const dow = new Date().getDay();
    if (a.sem && !a.sem.done && (dow === 0 || dow >= 5)) add({ id: 'seminar', src: 'Seminario', title: a.sem.task, mins: 40, prio: 50, stat: 'int', go: 'quests|seminar|weekly', why: 'El seminario semanal vence el domingo.' });
    const t = a.thesis;
    const daysToEnd = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate() - new Date().getDate();
    if (t && !t.defended && t.month === monthKey() && daysToEnd <= 10) add({ id: 'thesis', src: TT('Informe', 'Tesis'), title: `${t.steps.filter((x) => !x.done).length} avances pendientes de «${esc(t.topic)}»`, mins: 30, prio: 55, stat: 'int', go: 'quests|thesis|special', why: `Quedan ${plural(daysToEnd, 'día', 'días')} para fin de mes.` });
  }
  const ws = weakStat().k;
  S.side.filter((q) => q.done !== today()).forEach((q) => add({ id: 'side' + q.id, src: 'Secundaria', title: esc(q.name), mins: 15, prio: 18 + (q.stat === ws ? 14 : 0), stat: q.stat, go: 'quests|sideq|side', why: q.stat === ws ? `${STATS[q.stat][1]} es tu rama menos trabajada.` : `+${q.xp} XP.` }));
  if (S.ai.week) S.ai.week.goals.filter((g) => !g.done).forEach((g) => {
    const p = goalProgress(g), dleft = 7 - ((new Date().getDay() + 6) % 7);
    if ((g.target - p) / dleft >= 0.7) add({ id: 'goal' + g.kind, src: 'Meta semanal', title: `${GOAL_KINDS[g.kind].label(g.target, g)} (${p}/${g.target})`, mins: 0, prio: 35, info: true, stat: g.stat || GOAL_KINDS[g.kind].stat, go: 'quests|goals|weekly', why: `Vas atrasado: faltan ${g.target - p} en ${plural(dleft, 'día', 'días')}.` });
  });
  const near = TREE.filter((n) => !hasNode(n.id) && nodeVisible(n) && statOk(n) && preOk(n) && !exclTaken(n) && !awakened(n))
    .map((n) => { const ps = awParts(n); return [n, ps.reduce((m, [, h, nd]) => Math.min(m, h / nd), 1)]; })
    .filter(([, r]) => r >= 0.75 && r < 1).sort((x, y) => y[1] - x[1])[0];
  if (near) add({ id: 'awaken', src: 'Árbol', title: `Despertar [${nodeName(near[0])}]: ${Math.round(near[1] * 100)}%`, mins: 0, prio: 30, info: true, stat: near[0].stat, go: `skills|tree|${near[0].stat || 'syn'}`, why: awParts(near[0]).filter(([, h, nd]) => h < nd).map(([l, h, nd]) => `${l}: ${Math.floor(h)}/${nd}`).join(' · ') });
  if (!od && keys() >= 3 && clearsToday() < clearLimit() && !S.penalty) {
    const type = fat >= 60 ? 'sanctum' : ws === 'int' && !domBlocked('archive') ? 'archive' : ws === 'per' && !domBlocked('watch') ? 'watch' : ws === 'agi' && !domBlocked('hunt') ? 'hunt' : 'gate';
    if (!domBlocked(type)) add({ id: 'portal', src: 'Mazmorra', title: `${domName(type)} (${domCost(type)} llave${domCost(type) > 1 ? 's' : ''})`, mins: type === 'archive' ? 50 : 20, prio: 24, stat: DOMAIN_TYPES[type].stat, heavy: !DOMAIN_TYPES[type].recovery && !DOMAIN_TYPES[type].mental, recovery: !!DOMAIN_TYPES[type].recovery, go: 'quests|portal|special', why: `Tenés ${keys()} llaves.${fat >= 60 ? ' Elegí una de recuperación por tu fatiga.' : ` Elegida por ${STATS[DOMAIN_TYPES[type].stat][1]}.`}` });
  }
  if (raidOn() && S.raid.phases[raidDay()] && !S.raid.phases[raidDay()].done) add({ id: 'raid', src: 'Incursión', title: `Fase ${raidDay() + 1}: ${RAID_PHASES[raidDay()][1]}`, mins: 35, prio: 92, must: true, heavy: true, go: 'quests|raid|special', why: 'Si hoy no la completás, la incursión fracasa.' });
  const bd = backupDays();
  if (bd == null ? loggedDays(28) >= 14 : bd > 14) add({ id: 'backup', src: 'Datos', title: 'Guardar una copia de la partida', mins: 1, prio: 26, go: 'system|backup|', why: bd == null ? 'Nunca guardaste una copia fuera del teléfono.' : `La última copia externa es de hace ${bd} días.` });
  const mdt = monarchDamage(), mleft = monarchMax() - mdt.total, mdays = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate() - new Date().getDate();
  if (mleft > 0 && mdays <= 5 && !(S.monarch && S.monarch.defeated)) add({ id: 'monarch', src: 'Monarca', title: `Al Monarca del mes le quedan ${mleft.toLocaleString('es')} HP`, mins: 0, prio: 38, info: true, go: 'quests|monarch|special', why: `Quedan ${plural(mdays + 1, 'día', 'días')} del mes. Diaria 100, rutina 60, km 15.` });
  if (!(S.journal && S.journal[today()] && S.journal[today()].text)) add({ id: 'journal', src: 'Diario', title: 'Escribir la entrada de hoy', mins: 5, prio: 16 + (ws === 'int' ? 12 : 0), stat: 'int', go: 'status|calendar|', why: '+15 XP; cada 10 entradas suben INT.' });
  if (fxOn('eliteQuest') && !S.daily.secret) add({ id: 'elite', src: 'Élite', title: 'Superar los límites: el doble de la misión diaria', mins: 45, prio: 34, heavy: true, stat: 'str', go: 'quests|dailyq|daily', why: 'Misión de élite habilitada por tu título.' });
  return c;
}

const engineDoneId = (id) => {
  if (id === 'daily') return S.daily.claimed;
  if (id === 'routine') return (weekPlan()[(new Date().getDay() + 6) % 7] && routineDone(weekPlan()[(new Date().getDay() + 6) % 7])) || routineDone(RSET().rest);
  if (id === 'comm') return S.comm && S.comm.date === today() && S.comm.done.length >= 4;
  if (id === 'study') return S.aka && S.aka.goal && studiedToday() >= S.aka.goal;
  if (id === 'journal') return !!(S.journal && S.journal[today()] && S.journal[today()].text);
  if (id === 'emergency') return S.event && S.event.done;
  if (id === 'domain') return !openDomain();
  if (id === 'wreq') return S.wreq && S.wreq.done;
  if (id === 'seminar') return S.aka && S.aka.sem && S.aka.sem.done;
  if (id === 'elite') return !!S.daily.secret;
  if (id === 'raid') return !raidOn() || (S.raid.phases[raidDay()] && S.raid.phases[raidDay()].done);
  if (id === 'backup') return S.backupAt === today();
  if (id.startsWith('side')) { const q = S.side.find((x) => 'side' + x.id === id); return q && q.done === today(); }
  return false;
};

// Rolls the day: unanswered recommendations count against repeating them.
function engineDay() {
  const e = S.engine;
  if (e.day === today()) return;
  if (e.rec && e.rec.date !== today()) for (const id of e.rec.ids) e.hist[id] = (e.rec.credited || []).includes(id) ? 0 : Math.min(5, (e.hist[id] || 0) + 1);
  e.day = today();
  e.rec = { date: today(), ids: [], credited: [] };
}

function enginePlan() {
  engineDay();
  const slept = LG(today()).sleep;
  const fat = S.fatigue + (slept != null && slept < 6 ? 20 : 0), ws = weakStat().k;
  const budget = S.profile ? +S.profile.answers.time + 15 : 45;
  const all = engineCandidates().map((x) => {
    let s = x.prio;
    if (x.stat && x.stat === ws && !x.must) s += 15;
    if (!x.must) s -= 8 * Math.min(3, S.engine.hist[x.id] || 0);
    if (x.heavy && !x.must && fat >= 70) s -= 30;
    if (x.recovery && fat >= 60) s += 25;
    return { ...x, score: s };
  }).sort((a, b) => b.score - a.score);
  const slots = 4 + Math.min(2, fx('engineSlots'));
  const out = [];
  let used = 0;
  for (const x of all) {
    if (out.length >= slots) break;
    if (x.must || x.info) { out.push(x); used += x.mins; continue; }
    if (used + x.mins <= budget || !out.some((o) => !o.must && !o.info)) { out.push(x); used += x.mins; }
  }
  // Credit followed recommendations (one per item per day).
  const rec = S.engine.rec;
  for (const x of out) if (!x.info && !rec.ids.includes(x.id)) rec.ids.push(x.id);
  for (const id of rec.ids) if (!rec.credited.includes(id) && engineDoneId(id)) { rec.credited.push(id); S.engine.followed = (S.engine.followed || 0) + 1; }
  return { list: out, used, budget };
}

function viewEngine() {
  if (!S.awakened || !S.profile) return '';
  const { list, used, budget } = enginePlan();
  const doneToday = S.engine.rec.credited.length;
  return `<div class="win engine-win" id="engine"><div class="win-title">Prioridades del Sistema</div>
    <p class="muted center" style="margin:0 0 6px;font-size:13px">Tiempo disponible ~${budget} min · plan ${used} min · fatiga ${Math.round(S.fatigue)}${doneToday ? ` · ${doneToday} cumplida${doneToday === 1 ? '' : 's'} hoy` : ''}</p>
    ${list.length ? list.map((x, i) => `<div class="eng-item ${x.must ? 'must' : ''}">
      <span class="eng-n">${i + 1}</span>
      <span class="eng-body"><span class="tag" style="margin-left:0">${x.src}</span> ${x.title}<br><small class="muted">${x.why}${x.mins ? ` · ~${x.mins} min` : ''}</small></span>
      ${x.go ? `<button class="btn small" data-go="${x.go}">Ir</button>` : ''}</div>`).join('')
      : '<p class="center" style="color:var(--accent);margin:4px 0">✔ Nada urgente. Todo lo importante de hoy está hecho.</p>'}
  </div>`;
}

// data-go="tab|elementId|quest group or tree branch". Opens the folded window it points to.
function goTo(spec) {
  const [t, id, extra] = spec.split('|');
  if (t) tab = t;
  if (t === 'quests') questTab = QUEST_TABS[extra] ? extra : 'daily';
  if (t === 'skills' && id === 'tree' && extra) { treeStat = extra; treeSel = null; }
  render();
  const find = () => (id ? document.getElementById(id) || document.querySelector(`#app [data-fold="${id}"]`) : null);
  const el = find();
  if (el && el.dataset.fold && !el.open) { S.folds = S.folds || {}; S.folds[el.dataset.fold] = true; el.open = true; }
  setTimeout(() => { const e = find(); if (e) e.scrollIntoView({ block: 'start' }); else window.scrollTo(0, 0); }, 30);
}

document.addEventListener('click', (ev) => {
  const b = ev.target.closest('button');
  if (!b) return;
  if (b.dataset.go != null && b.dataset.go !== '') return goTo(b.dataset.go);
  if (b.dataset.aiadj) return applyAdjust(b.dataset.aiadj);
});
