'use strict';

/* ================= ONLINE · shared missions ================= */

const ON_UNITS = { pushups: 'flexiones', situps: 'abdominales', squats: 'sentadillas', run: 'km', study: 'min', routine: 'rutinas', dungeon: 'mazmorras', side: 'secundarias', daily: 'diarias' };
const onUnit = (type, n) => (n === 1 && /as$/.test(ON_UNITS[type]) ? ON_UNITS[type].slice(0, -1) : ON_UNITS[type]);
const onAmount = (type, n) => (type === 'run' ? (n / 1000).toLocaleString('es', { maximumFractionDigits: 1 }) : onNum(n));

function viewOnlineMissions() {
  const st = onGet('missions:' + today(), () => onRpc('get_missions', { p_day: today() }));
  const of = (type) => ((st.data && st.data.missions) || []).filter((m) => m.type === type);
  const win = (title, when, body) => `<div class="win"><div class="win-title">${title}</div><p class="center muted" style="margin:-6px 0 6px;font-size:14px">${when}</p>${body}</div>`;
  if (!st.data) return `<div class="win"><div class="win-title">Misiones</div>${onState(st, () => '')}</div>`;
  const week = of('weekly')[0];
  return `${onState(st, () => '')}
    ${win('Daily', 'Hasta la medianoche', of('daily').map(onMissionRow).join(''))}
    ${win('Weekly', week ? `Hasta el ${onDate(week.ends_on)} inclusive` : '', of('weekly').map(onMissionRow).join(''))}
    ${win('Guild', st.data.in_guild ? `Hasta el ${onDate(of('guild')[0].ends_on)} inclusive` : 'Objetivos colectivos', st.data.in_guild ? of('guild').map(onGuildMission).join('') : `${of('guild').map((m) => `<div class="ai-goal"><b>${esc(m.title)}</b><div class="muted" style="font-size:14px">${esc(m.description)} +${m.reward} puntos por Hunter.</div></div>`).join('')}<button class="btn block" data-on="tab" data-arg="guilds">Buscar un Gremio</button>`)}
    <p class="muted" style="font-size:13px">Las misiones avanzan solas con lo que registrás en SOLO. El servidor aplica un tope diario por actividad y da cada recompensa una sola vez.</p>
    ${viewMissionHistory()}`;
}

const onMissionRow = (m) => `<div class="ai-goal ${m.completed ? 'done' : ''}"><div class="row"><span>${m.completed ? '✔' : '◻'} <b>${esc(m.title)}</b></span><b class="gold" style="white-space:nowrap">+${m.reward} pts</b></div>
  <div class="muted" style="font-size:14px">${esc(m.description)}</div>
  ${bar('', m.progress, m.target)}<div class="muted" style="font-size:13px;text-align:right">${onAmount(m.objective, m.progress)} / ${onAmount(m.objective, m.target)} ${onUnit(m.objective, m.target)}</div></div>`;

function onGuildMission(m) {
  const mine = (m.contributions.find((c) => c.is_me) || { amount: 0 }).amount, u = onUnit(m.objective, m.min_share);
  const state = m.rewarded ? '✔ Recompensa recibida' : m.completed ? `Completada. Aportá ${onAmount(m.objective, m.min_share)} ${u} para recibir la recompensa.`
    : m.progress >= m.target ? `Falta que participen al menos ${m.min_contributors} Hunters.` : `Aporte mínimo para la recompensa: ${onAmount(m.objective, m.min_share)} ${u}.`;
  return `${onMissionRow(m)}<div class="muted" style="font-size:13px;margin-top:4px">Tu aporte: <b>${onAmount(m.objective, mine)}</b> · ${state}</div>
    ${m.contributions.length ? `<details><summary class="muted" style="font-size:13px">${m.contributions.length} ${m.contributions.length > 1 ? 'Hunters aportaron' : 'Hunter aportó'}</summary>${m.contributions.map((c) => `<div class="row" style="font-size:14px"><span>${esc(c.display_name)}</span><b>${onAmount(m.objective, c.amount)}</b></div>`).join('')}</details>` : ''}`;
}

let onHistPage = 0;
function viewMissionHistory() {
  const open = S.folds && S.folds.onhist;
  const st = open ? onGet('history:' + onHistPage, () => onRpc('get_mission_history', { p_limit: 20, p_offset: onHistPage * 20 })) : {};
  return fold('onhist', 'Misiones en las que participaste', `<div class="win"><div class="win-title">Historial</div>${onState(st, () => (st.data.length ? st.data.map((m) => `<div class="row" style="padding:4px 0;font-size:15px"><span>${m.completed ? '✔' : '✖'} ${esc(m.title)}<br><span class="muted" style="font-size:13px">${{ daily: 'Daily', weekly: 'Weekly', guild: 'Guild' }[m.type]} · ${onDate(m.ends_on)}</span></span><b>${m.points ? `+${m.points}` : '—'}</b></div>`).join('') : onEmpty('Todavía no participaste en ninguna.')))}
    ${st.data && (onHistPage || st.data.length === 20) ? `<div class="row" style="margin-top:10px"><button class="btn small" data-on="hpage" data-arg="-1" ${onHistPage ? '' : 'disabled'}>Más nuevas</button><button class="btn small" data-on="hpage" data-arg="1" ${st.data.length === 20 ? '' : 'disabled'}>Más viejas</button></div>` : ''}</div>`);
}
