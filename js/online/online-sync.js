'use strict';

/* ================= ONLINE · synchronisation ================= */

// SOLO doesn't know ONLINE exists. After each save this file compares the day's log with what
// was already reported (marks) and queues the difference. The queue lives in storage; an event
// leaves it only when the server has answered for that event. Repeating a delivery is safe:
// every event has its own key.

const onDayTotals = (day) => {
  const L = (S.log || {})[day] || {}, p = (S.daily.date === day ? S.daily.progress : L.progress) || {};
  return { pushups: p.pushups, situps: p.situps, squats: p.squats, run: (p.run || 0) * 1000, study: L.study,
    routine: (L.routines || []).length, dungeon: (L.doms || []).length, side: (L.side || []).length, daily: L.daily ? 1 : 0 };
};
const onRecentDays = () => { const y = new Date(); y.setDate(y.getDate() - 1); return [today(y), today()]; };
const onLinked = (d = onStore()) => !!(d.user && d.linked[d.user]);

// Everything done until now belongs to SOLO's history: only what comes after linking counts.
function onSetMarks() {
  onUpdate((d) => { for (const day of onRecentDays()) onMark(d, day, () => {}); });
}
// Raises the day's marks to the current totals, reporting each increase.
function onMark(d, day, onMore) {
  const m = (d.marks[day] = d.marks[day] || {}), totals = onDayTotals(day);
  for (const k in totals) {
    const v = Math.floor(totals[k] || 0);
    if (v > (m[k] || 0)) { onMore(k, v - (m[k] || 0)); m[k] = v; } // lowering a counter and raising it again adds nothing
  }
}

function onCollect() {
  if (!onConfigured() || !onLinked()) return;
  const days = onRecentDays();
  onUpdate((d) => {
    for (const day of days) onMark(d, day, (type, amount) => {
      const same = d.queue.find((e) => e.user === d.user && e.day === day && e.type === type && !e.tried);
      if (same) same.amount += amount;
      else d.queue.push({ key: crypto.randomUUID(), user: d.user, type, amount, day, at: Date.now() });
    });
    for (const day of Object.keys(d.marks)) if (day < days[0]) delete d.marks[day];
  });
}

const onPending = () => { const d = onStore(); return d.queue.filter((e) => e.user === d.user); };

let onSyncError = null; // last failure, cleared by a successful delivery
let onFlushing = null;
let onRetryTimer = null, onRetries = 0;

function onFlush() {
  if (!onFlushing) onFlushing = onFlushAll().finally(() => { onFlushing = null; onStatusChanged(); });
  return onFlushing;
}

async function onFlushAll() {
  clearTimeout(onRetryTimer);
  if (!onSignedIn() || !onLinked() || !navigator.onLine) return;
  try {
    for (;;) {
      const batch = onPending().slice(0, 50);
      if (!batch.length) break;
      onStatusChanged();
      const keys = new Set(batch.map((e) => e.key));
      // From now on these can't grow: the server may have received them.
      onUpdate((d) => { d.queue.forEach((e) => { if (keys.has(e.key)) e.tried = true; }); });
      const r = await onRpc('submit_events', { p_events: batch.map(({ key, type, amount, day }) => ({ key, type, amount, day })) });
      const answered = new Set(r.results.map((x) => x.key));
      onUpdate((d) => { d.queue = d.queue.filter((e) => !answered.has(e.key)); });
      if (!batch.some((e) => answered.has(e.key))) throw onErr('unknown');
      onAfterDelivery(r);
    }
    onSyncError = null; onRetries = 0;
  } catch (e) {
    onSyncError = e.code || 'unknown';
    const wait = [5, 15, 60, 300][Math.min(onRetries++, 3)];
    if (onSyncError !== 'session') onRetryTimer = setTimeout(onFlush, wait * 1000);
  }
}

function onAfterDelivery(r) {
  for (const c of r.completed) {
    const msg = `[${c.title}]\n\nPuntos verificados +${c.points}`;
    logNotice('Misión ONLINE completada', msg); // System log: no window on top of what the player is doing
    onFlash(`Misión completada: ${c.title} · +${c.points} puntos`);
  }
  if (r.completed.length) writeState();
  const lost = r.results.filter((x) => x.status === 'rejected' && x.reason !== 'daily_limit').length;
  if (lost) onFlash(`${lost === 1 ? 'Un registro no contó' : `${lost} registros no contaron`} para ONLINE: pasaron más de 3 días o son anteriores a tu cuenta.`, true);
  if (r.results.some((x) => x.status === 'applied')) onForget('missions', 'history', 'standing', 'rank', 'guild');
}

function onSyncStatus() {
  const n = onPending().length;
  if (!navigator.onLine) return ['OFFLINE', n ? `${n} pendiente${n > 1 ? 's' : ''}` : 'SOLO sigue funcionando', 'muted'];
  if (onSyncError) return ['SYNC ERROR', onSyncError === 'session' ? 'Iniciá sesión de nuevo' : 'Se reintenta solo', 'red'];
  if (n) return ['SYNC PENDING', `${n} pendiente${n > 1 ? 's' : ''}`, 'gold'];
  return ['CONNECTED', 'Todo sincronizado', 'on-ok'];
}
function onStatusChanged() {
  const el = document.getElementById('onstatus');
  if (el) el.innerHTML = onStatusRow();
}

// Called by save(). Waits a moment so a burst of taps becomes one event.
let onSaveTimer = null;
function onSoloSaved() {
  if (!onConfigured() || onSaveTimer) return;
  onSaveTimer = setTimeout(() => { onSaveTimer = null; if (!onLinked()) return; onCollect(); onFlush(); }, 2000);
}

// A restored copy is not new activity.
function onSoloRestored() { if (onConfigured() && onLinked()) onSetMarks(); }

window.addEventListener('online', () => { onRetries = 0; onSyncError = null; onStatusChanged(); onFlush(); if (onlineMode) render(); });
window.addEventListener('offline', () => { onStatusChanged(); });
document.addEventListener('visibilitychange', () => { if (!onLinked() || !onConfigured()) return; onCollect(); if (!document.hidden) onFlush(); });
