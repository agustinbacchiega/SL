'use strict';

/* ================= ONLINE · shell: mode, navigation, data on screen, events ================= */

let onlineMode = false;
let otab = 'missions'; // rankings | guilds | missions | me
let onDetail = null; // { kind: 'hunter' | 'guild', id } opened on top of a tab
let onNote = null; // { text, bad } shown once under the header
let onBusy = false;
let onBootError = null;

const ONLINE_VIEWS = { rankings: () => viewOnlineRankings(), guilds: () => viewOnlineGuilds(), missions: () => viewOnlineMissions(), me: () => viewOnlineMe() };

/* ---------- data shown on screen ---------- */

let onMem = {}; // key → { data, error, at, loading }
const ON_FRESH = 60e3;

// Returns what is known now and refreshes it in the background when it is missing or old.
function onGet(key, load) {
  const e = (onMem[key] = onMem[key] || {});
  if (e.data === undefined && !e.at && !e.error) {
    const c = onStore().cache[key];
    if (c) { e.data = c.data; e.at = c.at; }
  }
  if (!e.loading && !(e.fresh && Date.now() - e.at < ON_FRESH) && !(e.failedAt && Date.now() - e.failedAt < 15e3) && navigator.onLine) {
    e.loading = true;
    load().then((data) => {
      Object.assign(e, { data: data === undefined ? null : data, at: Date.now(), fresh: true, error: null, failedAt: null });
      // First pages stay on the device to be readable offline.
      if (/^(guild|standing|seasons|missions:.*|rank:hunters:\d+:0)$/.test(key)) onUpdate((d) => {
        const kind = key.split(':')[0];
        for (const k of Object.keys(d.cache)) if (k.split(':')[0] === kind) delete d.cache[k];
        d.cache[key] = { at: e.at, data: e.data };
      });
    }, (err) => { Object.assign(e, { error: err, failedAt: Date.now() }); if (err.code === 'session') onSyncError = 'session'; })
      .finally(() => { e.loading = false; if (onMem[key] === e) onRerender(); });
  }
  return e;
}
// Marks data as old: it stays visible until the new version arrives. Without names, all of it.
function onForget(...kinds) {
  for (const k of Object.keys(onMem)) if (!kinds.length || kinds.includes(k.split(':')[0])) { onMem[k].fresh = false; onMem[k].failedAt = null; if (onMem[k].loading) onMem[k] = { data: onMem[k].data, at: onMem[k].at }; }
}
let onRenderQueued = false;
function onRerender() {
  if (!onlineMode || onRenderQueued) return;
  onRenderQueued = true;
  setTimeout(() => { onRenderQueued = false; if (onlineMode) render(); }, 0);
}

const onEmpty = (text) => `<p class="muted center" style="margin:8px 0">${text}</p>`;
function onState(e, ok) {
  if (e.data !== undefined) {
    const old = e.error || !navigator.onLine;
    return `${old && e.at ? `<p class="muted center" style="font-size:13px;margin:0 0 8px">Datos de las ${new Date(e.at).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}</p>` : ''}${ok()}`;
  }
  if (!navigator.onLine) return onEmpty('Sin conexión. Esta parte se carga cuando vuelvas a tener Internet.');
  if (e.error) return `<p class="red center" style="margin:8px 0">${onMessage(e.error)}</p><button class="btn block small" data-on="retry">Reintentar</button>`;
  return '<p class="muted center flicker" role="status" style="margin:8px 0">Conectando con la Red…</p>';
}

const onSeg = (act, opts, sel) => `<div class="seg">${opts.map(([k, l]) => `<button data-on="${act}" data-arg="${k}" class="${sel === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
function onFlash(text, bad = false) {
  onNote = { text, bad };
  onRerender();
}

/* ---------- screens ---------- */

// SOLO | ONLINE. Shown on Status and on every ONLINE screen.
const viewModeSwitch = () => (onConfigured() ? `<div class="seg modes"><button data-on="mode" data-arg="solo" class="${onlineMode ? '' : 'on'}">Solo</button><button data-on="mode" data-arg="online" class="${onlineMode ? 'on' : ''}">Online</button></div>` : '');

function onStatusRow() {
  const [s, text, cls] = onSyncStatus();
  return `<span class="label">Red</span><span style="font-size:14px;text-align:right"><b class="${cls}">${s}</b> <span class="muted">· ${text}</span>${s === 'SYNC ERROR' ? ` <button class="btn small" data-on="${onSyncError === 'session' ? 'relogin' : 'syncnow'}">${onSyncError === 'session' ? 'Entrar' : 'Reintentar'}</button>` : ''}</span>`;
}

function viewOnline() {
  let body;
  const ready = onSignedIn() && onProfile && onLinked();
  if (!onSignedIn() || onAuth.screen === 'newpass') body = viewOnlineAuth();
  else if (onProfile === undefined) body = `<div class="win"><div class="win-title">ONLINE</div>${onState({ error: onBootError }, () => '')}</div>`;
  else if (onProfile === null) body = viewOnlineNewProfile();
  else if (!onLinked()) body = viewOnlineLinkHunter();
  else if (onDetail) body = onDetail.kind === 'hunter' ? viewHunter(onDetail.id) : viewOtherGuild(onDetail.id);
  else body = ONLINE_VIEWS[otab]();
  const note = onNote ? `<div class="win onnote ${onNote.bad ? 'bad' : ''}" role="status">${esc(onNote.text)}</div>` : '';
  return { ready, html: `${viewModeSwitch()}${ready ? `<div class="row onstatus" id="onstatus">${onStatusRow()}</div>` : ''}${note}${body}` };
}

// Called first by render(). Returns true when ONLINE draws the screen.
function onTakeover(app) {
  $('#otabs').hidden = true;
  if (!onLinkSession && (!onlineMode || !S.awakened || !S.profile || evalDraft || guide)) return false;
  $('#tabs').hidden = true;
  // Data arrives while the player types: keep what is written and where the cursor is.
  const typed = [...app.querySelectorAll('input[id], textarea[id]')].map((i) => [i.id, i.value, i.checked, i.defaultValue]);
  const act = document.activeElement && document.activeElement.id, sel = act && document.activeElement.selectionStart;
  const open = [...app.querySelectorAll('details:not([data-fold])')].map((d) => d.open);
  const shape = app.dataset.shape, v = onLinkSession ? { ready: false, html: viewOnlineLink() } : viewOnline();
  app.innerHTML = v.html;
  const now = [otab, onDetail && onDetail.id, onAuth.screen, onRank.view, onGuildTab, v.ready].join('|');
  app.dataset.shape = now;
  if (shape === now) {
    for (const [id, val, ck, def] of typed) { const i = document.getElementById(id); if (i && (val !== def || i.type === 'checkbox')) { i.value = val; i.checked = ck; } }
    const det = [...app.querySelectorAll('details:not([data-fold])')];
    if (det.length === open.length) det.forEach((d, i) => { d.open = open[i]; });
    const f = act && document.getElementById(act);
    if (f && app.contains(f)) { f.focus({ preventScroll: true }); try { f.setSelectionRange(sel, sel); } catch (e) { /* email inputs have no selection */ } }
  }
  if (onBusy) app.querySelectorAll('button[data-on], button[type=submit]').forEach((b) => { b.disabled = true; });
  $('#otabs').hidden = !v.ready;
  document.querySelectorAll('#otabs button').forEach((b) => b.classList.toggle('on', b.dataset.arg === otab));
  return true;
}

async function onOpen() {
  if (!onSignedIn()) return;
  onBootError = null;
  try { await onLoadProfile(); } catch (e) { onBootError = e; if (e.code === 'session') onSyncError = 'session'; }
  onRerender();
  onCollect(); onFlush();
}

/* ---------- actions ---------- */

const onAsk = (q) => confirm(q);
const ON_ACTIONS = {
  mode(m) { onlineMode = m === 'online'; onDetail = null; if (onlineMode) onOpen(); window.scrollTo(0, 0); },
  auth(s) { onAuth.screen = s; },
  tab(t) { otab = t; onDetail = null; window.scrollTo(0, 0); },
  back() { onDetail = null; },
  hunter(u) { onDetail = { kind: 'hunter', id: u }; window.scrollTo(0, 0); },
  guild(id) { onDetail = { kind: 'guild', id }; window.scrollTo(0, 0); },
  pick(a) { const [id, k] = a.split(':'); onPick[id] = k; },
  rankview(v) { onRank.view = v; onRank.page = 0; },
  season(s) { onRank = { view: 'hunters', season: s, page: 0 }; },
  page(n) { onRank.page = Math.max(0, onRank.page + Number(n)); window.scrollTo(0, 0); },
  gpage(n) { onSearch.page = Math.max(0, onSearch.page + Number(n)); },
  hpage(n) { onHistPage = Math.max(0, onHistPage + Number(n)); },
  guildtab(t) { onGuildTab = t; },
  retry() { onForget(); if (onProfile === undefined) onOpen(); },
  syncnow() { onRetries = 0; onFlush(); },
  linkdone() { onLinkSession = false; onlineMode = S.awakened && !!S.profile; onAuth = { screen: onAuth.screen === 'linkerror' ? 'signin' : 'landing', email: '' }; return onOpen(); },
  async relogin() { await onForgetSession(); onAuth.screen = 'signin'; },
  signout: () => onSignOut(),
  resend: () => onResend(),
  link: (m) => onLinkHunter(m),
  async showlevel() {
    const show = onProfile.solo_level == null;
    const r = await onRpc('link_hunter', { p_hunter_id: onStore().hunterId, p_summary: onSummary(), p_show_level: show });
    if (r.status === 'other_hunter') throw Object.assign(onErr('unknown'), { text: 'El historial de esta cuenta es de otro dispositivo. Cambialo desde ahí.' });
    await onLoadProfile(); onForget('hunter');
  },
  async delaccount() {
    if (!onAsk('Se borran tu perfil, tu puntaje, tus misiones y tu lugar en el Gremio. No se puede deshacer.\n\nTu progreso SOLO no se toca. ¿Eliminar la cuenta ONLINE?')) return;
    const id = onUserId();
    await onRpc('delete_account');
    onUpdate((d) => { delete d.linked[id]; d.queue = d.queue.filter((e) => e.user !== id); });
    await onForgetSession();
    onFlash('Cuenta ONLINE eliminada. Tu Hunter sigue acá, en SOLO.');
  },
  async answer(a) {
    const [id, yes] = a.split(':');
    try { await onRpc('answer_invite', { p_id: id, p_accept: yes === '1' }); } finally { onForget(); }
    onFlash(yes === '1' ? 'Aceptado.' : 'Rechazado.');
  },
  async cancel(id) { await onRpc('cancel_invite', { p_id: id }); onForget('guild', 'invites'); },
  async request(id) { await onRpc('request_membership', { p_guild: id }); onForget('guild', 'invites'); onFlash('Solicitud enviada. Decide el líder o un oficial.'); },
  async invite(u) { await onRpc('invite_hunter', { p_username: u }); onForget('guild'); onFlash(`Invitación enviada a @${u}.`); },
  async role(a) {
    const [u, r] = a.split(':');
    if (r === 'leader' && !onAsk(`¿Ceder el liderazgo a @${u}? Vas a quedar como oficial.`)) return;
    try { await onRpc('set_member_role', { p_username: u, p_role: r }); } finally { onForget('guild'); }
  },
  async kick(u) { if (!onAsk(`¿Expulsar a @${u} del Gremio?`)) return; try { await onRpc('remove_member', { p_username: u }); } finally { onForget('guild', 'rank', 'hunter'); } },
  async leave() { if (!onAsk('¿Salir del Gremio?')) return; await onRpc('leave_guild'); onDetail = null; onForget(); onFlash('Saliste del Gremio.'); },
  async delguild() { if (!onAsk('¿Disolver el Gremio para todos? No se puede deshacer.')) return; await onRpc('delete_guild'); onDetail = null; onForget(); onFlash('Gremio disuelto.'); },
};

async function onRun(fn, arg) {
  if (onBusy) return;
  onNote = null;
  let r;
  try { r = fn(arg); } catch (e) { onFlash(onMessage(e), true); }
  if (r && r.then) {
    onBusy = true; render();
    try { await r; } catch (e) { if (!e.code) console.warn(e); onNote = { text: e.text || onMessage(e), bad: true }; window.scrollTo(0, 0); }
    onBusy = false;
  }
  render();
}

document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-on]');
  if (b && !b.disabled) onRun(ON_ACTIONS[b.dataset.on], b.dataset.arg);
});
document.addEventListener('submit', (ev) => {
  const f = ev.target.closest('[data-onform]');
  if (!f) return;
  ev.preventDefault();
  if ($('#onEmail')) onAuth.email = $('#onEmail').value.trim();
  onRun(ON_FORMS[f.dataset.onform]);
});
document.addEventListener('change', (ev) => {
  if (ev.target.id === 'onSeason') { onRank.season = ev.target.value; onRank.page = 0; render(); }
});
document.addEventListener('toggle', (ev) => { if (ev.target.dataset && ev.target.dataset.fold === 'onhist' && ev.target.open && onlineMode && !onMem['history:' + onHistPage]) onRerender(); }, true);

// Called once by 10-boot.js. Without a linked account nothing is loaded or sent.
function onBoot() {
  if (!onConfigured()) return;
  onHandleLink();
  if (onLinked()) { onCollect(); setTimeout(onFlush, 1500); }
}
