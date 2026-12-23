'use strict';

/* ================= ONLINE · hunter profile and link with the local Hunter ================= */

const ON_ICONS = { wolf: '🐺', blade: '🗡️', shield: '🛡️', flame: '🔥', frost: '❄️', bolt: '⚡', moon: '🌙', eagle: '🦅', dragon: '🐉', crown: '👑', bow: '🏹', eye: '👁️' };
const onIco = (k) => `<div class="ico">${ON_ICONS[k] || '◇'}</div>`;
const onNum = (n) => Number(n || 0).toLocaleString('es');
const onDate = (d) => new Date(d.length === 10 ? d + 'T12:00' : d).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' });

let onProfile; // undefined: not loaded · null: the account has none yet
let onPick = {}; // icon chosen in each open form

async function onLoadProfile() {
  const id = onUserId();
  const cached = onStore().cache.profile;
  if (onProfile === undefined && cached) onProfile = cached.data;
  if (!navigator.onLine) { if (onProfile === undefined) throw onErr('network'); return; }
  const c = await onClient();
  const { data: s, error: se } = await c.auth.getSession();
  if (!s.session) throw se ? onFail(se) : onErr('session');
  const { data, error, status } = await c.from('profiles').select('username,display_name,avatar,bio,solo_level,created_at').eq('user_id', id).maybeSingle();
  if (error) throw onFail(error, status);
  onProfile = data;
  onUpdate((d) => { if (data) d.cache.profile = { at: Date.now(), data }; else delete d.cache.profile; });
  if (data && onLinked()) onRefreshHistory().catch(() => {});
}

const onIconPicker = (id, sel) => {
  onPick[id] = onPick[id] || sel;
  return `<div class="onpick" data-pick="${id}">${Object.entries(ON_ICONS).map(([k, v]) => `<button type="button" data-on="pick" data-arg="${id}:${k}" aria-label="${k}" class="${onPick[id] === k ? 'on' : ''}">${v}</button>`).join('')}</div>`;
};

function onProfileForm(p) {
  const suggest = S.name.normalize('NFD').replace(/[^\w]/g, '').toLowerCase().slice(0, 20);
  return `<label class="onfield">Usuario (único)<input id="onUser" value="${esc(p ? p.username : suggest.length >= 3 ? suggest : '')}" maxlength="20" pattern="[A-Za-z0-9_]{3,20}" autocapitalize="off" autocomplete="off" required></label>
    <label class="onfield">Nombre visible<input id="onName" value="${esc(p ? p.display_name : S.name.slice(0, 24))}" maxlength="24" autocomplete="off" required></label>
    <div class="onfield">Avatar${onIconPicker('avatar', p ? p.avatar : 'wolf')}</div>
    <label class="onfield">Biografía (opcional)<textarea id="onBio" rows="2" maxlength="160">${esc(p ? p.bio : '')}</textarea></label>`;
}
const viewOnlineNewProfile = () => onAuthForm('profile', 'Perfil de Hunter', `<p class="muted" style="margin-top:0;font-size:14px">Esto es lo que van a ver los demás. Tu correo y tu actividad son privados.</p>${onProfileForm(null)}`, 'Registrar Hunter', '<button class="btn block small" type="button" data-on="signout">Cerrar sesión</button>');

ON_FORMS.profile = async () => {
  await onRpc('save_profile', { p_username: $('#onUser').value, p_display_name: $('#onName').value, p_avatar: onPick.avatar || 'wolf', p_bio: $('#onBio').value });
  const isNew = !onProfile;
  onPick = {};
  await onLoadProfile();
  onForget();
  if (!isNew) onFlash('Perfil actualizado.');
};

/* ---------- link with the local Hunter ---------- */

const onSummary = () => ({ level: S.level, total_daily: S.totalDaily || 0, best_streak: S.bestStreak || 0, stats: S.stats });
let onOther = null; // the account already has another Hunter: { level, total_daily, imported_at }

function viewOnlineLinkHunter() {
  if (onOther) {
    return `<div class="win"><div class="win-title">Hunter vinculado</div>
      <p style="margin-top:0">Esta cuenta ya tiene un Hunter: nivel <b>${onOther.level}</b>, ${onNum(onOther.total_daily)} misiones diarias, vinculado el ${onDate(onOther.imported_at)}.</p>
      <p>En este dispositivo tenés a <b>${esc(S.name)}</b>, nivel <b>${S.level}</b>.</p>
      <p class="muted" style="font-size:14px">Elijas lo que elijas, la partida de este dispositivo no cambia y tu puntaje ONLINE se conserva.</p>
      <button class="btn block" data-on="link" data-arg="replace">Usar el historial de este dispositivo</button>
      <button class="btn block" data-on="link" data-arg="keep">Conservar el historial de la cuenta</button></div>`;
  }
  return `<div class="win"><div class="win-title">Hunter detectado</div>
    <div class="item"><div class="big-level" style="font-size:40px">${S.level}</div><div class="info"><b>${esc(S.name)}</b><div class="desc">Rango ${rank()} · ${onNum(S.totalDaily)} misiones diarias · mejor racha ${onNum(S.bestStreak)}</div></div></div>
    <p style="font-size:15px">Este es el Hunter que vas a vincular a <b>@${esc(onProfile.username)}</b>. Tu partida queda como está, en este dispositivo.</p>
    <div class="grid2" style="font-size:14px"><div><b>Tu historial SOLO</b><div class="muted">Se guarda como declarado por vos: nivel, atributos, diarias y racha. No da puntos.</div></div>
      <div><b>Tu puntaje ONLINE</b><div class="muted">Empieza en 0 para todos y lo calcula el servidor desde ahora.</div></div></div>
    <label class="row" style="margin-top:12px;font-size:15px"><span>Mostrar mi nivel SOLO en el perfil público</span><input id="onShow" type="checkbox" style="width:22px;height:22px"></label>
    <button class="btn block" data-on="link" data-arg="first">Vincular Hunter</button></div>`;
}

async function onLinkHunter(mode) {
  const show = onOther ? onOther.show : !!($('#onShow') && $('#onShow').checked);
  let hunter = onStore().hunterId;
  if (!hunter) { hunter = crypto.randomUUID(); onUpdate((d) => { d.hunterId = hunter; }); }
  if (mode !== 'keep') {
    const r = await onRpc('link_hunter', { p_hunter_id: hunter, p_summary: onSummary(), p_show_level: show, p_replace: mode === 'replace' });
    if (r.status === 'other_hunter') { onOther = { ...r, show }; return; }
  }
  onOther = null;
  onSetMarks();
  onUpdate((d) => { d.linked[d.user] = true; d.sentLevel = S.level; });
  otab = 'missions';
  onFlash('Hunter vinculado. Desde ahora, lo que hagas en SOLO suma en ONLINE.');
  await onLoadProfile();
}

// Keeps the declared history up to date. If the account follows another device's Hunter the
// server leaves everything as it is.
async function onRefreshHistory(force) {
  const d = onStore();
  if (!force && d.sentLevel === S.level) return;
  await onRpc('link_hunter', { p_hunter_id: d.hunterId, p_summary: onSummary(), p_show_level: onProfile.solo_level != null });
  onUpdate((x) => { x.sentLevel = S.level; });
}

/* ---------- my profile ---------- */

function viewOnlineMe() {
  const p = onProfile, email = (() => { try { return JSON.parse(localStorage.getItem(ON_AUTH_KEY)).user.email; } catch (e) { return ''; } })();
  const st = onGet('standing', () => onRpc('get_my_standing'));
  const s = st.data;
  return `<div class="win"><div class="win-title">Hunter</div>
      <div class="item">${onIco(p.avatar)}<div class="info"><b>${esc(p.display_name)}</b><div class="desc">@${esc(p.username)}</div></div>${s ? `<b class="rank-badge onrank">${s.rank}</b>` : ''}</div>
      ${p.bio ? `<p style="font-size:15px">${esc(p.bio)}</p>` : ''}
      ${onState(st, () => `<div class="row"><span class="label">Puntos verificados</span><b class="gold">${onNum(s.points)}</b></div>
        <div class="row"><span class="label">Puesto global</span><b>${s.pos ? '#' + onNum(s.pos) : '—'}</b></div>
        ${onNextRank(s.points)}`)}
      <hr><div class="row"><span class="label">Historial SOLO (declarado)</span><b>Nivel ${S.level}</b></div>
      <div class="row" style="margin-top:6px"><span style="font-size:14px" class="muted">Visible en tu perfil público</span><button class="btn small" data-on="showlevel">${p.solo_level != null ? 'Sí' : 'No'}</button></div></div>
    ${fold('onedit', 'Usuario, nombre, avatar y biografía', `<div class="win"><div class="win-title">Editar perfil</div><form data-onform="profile">${onProfileForm(p)}<button class="btn block" type="submit">Guardar</button></form></div>`)}
    ${fold('onacc', 'Correo, cerrar sesión, eliminar', `<div class="win"><div class="win-title">Cuenta</div>
      <div class="row"><span class="label">Correo (privado)</span><span style="overflow-wrap:anywhere;text-align:right;font-size:14px">${esc(email)}</span></div>
      <p class="muted" style="font-size:14px">Sin conexión, SOLO sigue igual y lo que hagas queda en cola. Lo que se envíe después de 3 días ya no cuenta para las misiones.</p>
      <button class="btn block" data-on="signout">Cerrar sesión</button>
      <button class="btn block danger" data-on="delaccount">Eliminar cuenta ONLINE</button></div>`)}`;
}

const ON_RANKS = [[300, 'D'], [1000, 'C'], [3000, 'B'], [8000, 'A'], [20000, 'S'], [50000, 'Nivel Nacional']];
function onNextRank(pts) {
  const n = ON_RANKS.find(([v]) => pts < v);
  return n ? `${bar('', pts, n[0])}<div class="muted" style="font-size:13px;text-align:right">Rango ${n[1]} a los ${onNum(n[0])} puntos</div>` : '';
}

function viewHunter(username) {
  const st = onGet('hunter:' + username, () => onRpc('get_hunter', { p_username: username }));
  return `<button class="btn small" data-on="back" style="margin-bottom:12px">← Volver</button>
    <div class="win"><div class="win-title">Hunter</div>${onState(st, () => {
    const h = st.data;
    if (!h) return onEmpty('Ese Hunter ya no existe.');
    const g = onGuildRole();
    return `<div class="item">${onIco(h.avatar)}<div class="info"><b>${esc(h.display_name)}</b><div class="desc">@${esc(h.username)} · desde ${onDate(h.since)}</div></div><b class="rank-badge onrank">${h.rank}</b></div>
      ${h.bio ? `<p style="font-size:15px">${esc(h.bio)}</p>` : ''}
      <div class="row"><span class="label">Puntos verificados</span><b class="gold">${onNum(h.points)}</b></div>
      <div class="row"><span class="label">Gremio</span>${h.guild ? `<button class="btn small" data-on="guild" data-arg="${h.guild.id}">${ON_ICONS[h.guild.emblem]} ${esc(h.guild.name)}</button>` : '<span class="muted">Sin Gremio</span>'}</div>
      ${h.solo_level ? `<div class="row"><span class="label">Nivel SOLO (declarado)</span><b>${h.solo_level}</b></div>` : ''}
      ${!h.is_me && !h.guild && (g === 'leader' || g === 'officer') ? `<button class="btn block" data-on="invite" data-arg="${esc(h.username)}">Invitar a mi Gremio</button>` : ''}`;
  })}</div>`;
}
