'use strict';

/* ================= ONLINE · client, local store, errors ================= */

// ONLINE keeps its own storage. The SOLO save (sl-system-v1) is only ever read.
const ON_KEY = 'sl-online-v1';
const ON_AUTH_KEY = 'sl-online-auth';

// A secret key pasted by mistake is refused: with it, ONLINE stays off.
function onPublicKey(key) {
  if (/^sb_publishable_/.test(key)) return true;
  try { return JSON.parse(atob(key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role === 'anon'; } catch (e) { return false; }
}
const onConfigured = () => /^https?:\/\/\S+$/.test(ONLINE_CONFIG.url) && onPublicKey(ONLINE_CONFIG.key);

function onStore() {
  let d = null;
  try { d = JSON.parse(localStorage.getItem(ON_KEY)); } catch (e) { /* unreadable: start again, nothing here is SOLO progress */ }
  return Object.assign({ hunterId: null, user: null, linked: {}, sentLevel: null, marks: {}, queue: [], cache: {} }, d);
}
// Always read, change and write in one step, so two open tabs don't undo each other.
function onUpdate(fn) {
  const d = onStore();
  fn(d);
  try { localStorage.setItem(ON_KEY, JSON.stringify(d)); return true; } catch (e) { return false; }
}
const onUserId = () => onStore().user;
const onHasSession = () => { try { return !!localStorage.getItem(ON_AUTH_KEY); } catch (e) { return false; } };
const onSignedIn = () => onConfigured() && !!onUserId() && onHasSession();

let onClientReady = null;
// The library is loaded the first time ONLINE is used; SOLO never waits for it.
function onClient() {
  if (!onClientReady) {
    onClientReady = new Promise((ok, fail) => {
      if (window.supabase) return ok();
      const s = document.createElement('script');
      s.src = 'js/vendor/supabase.js';
      s.onload = () => ok(); s.onerror = () => { s.remove(); fail(onErr('network')); };
      document.head.appendChild(s);
    }).then(() => window.supabase.createClient(ONLINE_CONFIG.url, ONLINE_CONFIG.key, {
      // Links in emails open in the browser, not in the installed app, so they carry the
      // session themselves (implicit) instead of needing data stored in the other one.
      auth: { storageKey: ON_AUTH_KEY, flowType: 'implicit', detectSessionInUrl: false },
      global: { fetch: (u, o = {}) => fetch(u, { ...o, cache: 'no-store', signal: o.signal || (AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined) }) },
    }));
    onClientReady.catch(() => { onClientReady = null; });
  }
  return onClientReady;
}

const onErr = (code) => Object.assign(new Error(code), { code });

const ON_ERRORS = {
  network: 'No hay conexión con el servidor. Probá de nuevo en un momento.',
  session: 'Tu sesión venció. Iniciá sesión de nuevo.',
  unknown: 'Algo salió mal. Probá de nuevo.',
  bad_username: 'El usuario lleva de 3 a 20 letras minúsculas, números o guion bajo.',
  username_taken: 'Ese usuario ya está en uso.',
  bad_display_name: 'El nombre visible lleva de 1 a 24 caracteres.',
  bad_bio: 'La biografía admite hasta 160 caracteres.',
  bad_profile: 'Revisá los datos del perfil.',
  bad_history: 'No se pudo leer el historial de tu Hunter.',
  no_profile: 'Primero creá tu perfil de Hunter.',
  not_signed_in: 'Iniciá sesión de nuevo.',
  already_in_guild: 'Ya hay un Gremio de por medio: un Hunter pertenece a uno solo.',
  not_enough_points: 'Para fundar un Gremio necesitás 50 puntos verificados. Se consiguen con misiones ONLINE.',
  bad_guild_name: 'El nombre lleva de 3 a 24 caracteres.',
  bad_guild: 'Revisá los datos del Gremio.',
  guild_name_taken: 'Ya existe un Gremio con ese nombre.',
  guild_not_found: 'Ese Gremio ya no existe.',
  guild_full: 'El Gremio está completo.',
  not_in_guild: 'Ya no pertenecés a ese Gremio.',
  not_allowed: 'Tu rol no permite hacer eso.',
  hunter_not_found: 'No se encontró a ese Hunter.',
  hunter_in_guild: 'Ese Hunter ya tiene Gremio.',
  already_invited: 'Ese Hunter ya tiene una invitación pendiente.',
  already_requested: 'Ya enviaste una solicitud a ese Gremio.',
  too_many_invites: 'El Gremio tiene demasiadas invitaciones pendientes.',
  too_many_requests: 'Tenés demasiadas solicitudes pendientes (máximo 5).',
  invite_not_found: 'Esa invitación ya no existe.',
  invite_closed: 'Esa invitación ya fue respondida.',
  invite_expired: 'La invitación venció.',
  invalid_credentials: 'Correo o contraseña incorrectos.',
  email_not_confirmed: 'Falta verificar tu correo. Revisá tu bandeja de entrada.',
  weak_password: 'La contraseña es muy débil. Usá al menos 8 caracteres.',
  same_password: 'La contraseña nueva tiene que ser distinta de la anterior.',
  email_address_invalid: 'Ese correo no es válido.',
  validation_failed: 'Revisá los datos ingresados.',
  user_already_exists: 'Ese correo ya tiene una cuenta. Iniciá sesión.',
  otp_expired: 'El código o el enlace no es válido o ya venció. Pedí uno nuevo.',
  over_email_send_rate_limit: 'Se enviaron demasiados correos. Esperá un rato antes de pedir otro.',
  over_request_rate_limit: 'Demasiados intentos. Esperá unos minutos.',
  email_address_not_authorized: 'El servidor todavía no puede enviar correos a esa dirección.',
  signup_disabled: 'El registro está cerrado por ahora.',
};
const onMessage = (e) => ON_ERRORS[e && e.code] || ON_ERRORS.unknown;

// Turns any failure of the library into an Error with one of the codes above.
function onFail(error, status) {
  if (error.name === 'AuthRetryableFetchError' || status === 0 || status >= 502 || /fetch|network|abort|timed? ?out/i.test(error.message || '')) return onErr('network');
  if (ON_ERRORS[error.message]) return onErr(error.message);
  if (ON_ERRORS[error.code]) return onErr(error.code);
  if (status === 401 || status === 403 || error.name === 'AuthSessionMissingError' || error.code === '42501') return onErr('session');
  console.warn('ONLINE', status, error.code || error.name, error.message);
  return onErr('unknown');
}

async function onRpc(name, args) {
  if (!navigator.onLine) throw onErr('network');
  const c = await onClient();
  const { data: s, error: se } = await c.auth.getSession();
  if (!s.session) throw se ? onFail(se) : onErr('session');
  if (s.session.user.id !== onUserId()) throw onErr('session');
  const { data, error, status } = await c.rpc(name, args);
  if (error) throw onFail(error, status);
  return data;
}
