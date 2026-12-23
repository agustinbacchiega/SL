'use strict';

/* ================= ONLINE · account ================= */

let onAuth = { screen: 'landing', email: '' }; // landing | signup | signin | forgot | code | newpass
let onLinkSession = false; // arrived from an email link: shown before anything else

const onHasMail = () => ONLINE_CONFIG.mail !== false;
const onRedirect = () => location.origin + location.pathname;

function onAuthForm(id, title, fields, submit, foot = '') {
  return `<form class="win" data-onform="${id}"><div class="win-title">${title}</div>${fields}
    <button class="btn block" type="submit">${submit}</button>${foot}</form>`;
}
const onEmailField = () => `<label class="onfield">Correo<input id="onEmail" type="email" autocomplete="email" autocapitalize="off" required value="${esc(onAuth.email)}"></label>`;
const onPassField = (label, ac) => `<label class="onfield">${label}<input id="onPass" type="password" autocomplete="${ac}" minlength="8" required></label>`;
const onGo = (screen, label) => `<button class="btn block small" type="button" data-on="auth" data-arg="${screen}">${label}</button>`;

function viewOnlineAuth() {
  const s = onAuth.screen;
  if (s === 'signup') return onAuthForm('signup', 'Crear cuenta', onEmailField() + onPassField('Contraseña (mínimo 8 caracteres)', 'new-password'), 'Crear cuenta',
    `<p class="muted" style="font-size:13px">Tu correo es privado: ningún otro Hunter lo ve.</p>${onHasMail() ? '' : '<p class="gold" style="font-size:14px">Guardá bien tu contraseña: por ahora no se puede recuperar.</p>'}${onGo('signin', 'Ya tengo cuenta')}`);
  if (s === 'signin') return onAuthForm('signin', 'Iniciar sesión', onEmailField() + onPassField('Contraseña', 'current-password'), 'Entrar', (onHasMail() ? onGo('forgot', 'Olvidé mi contraseña') : '') + onGo('signup', 'Crear cuenta'));
  if (s === 'forgot') return onAuthForm('forgot', 'Recuperar acceso', onEmailField(), 'Enviar correo', onGo('signin', 'Volver'));
  if (s === 'code') {
    const rec = onAuth.purpose === 'recovery';
    return onAuthForm('code', 'Revisá tu correo', `<p style="margin-top:0">${rec ? 'Si ese correo tiene una cuenta, le enviamos instrucciones' : 'Enviamos un mensaje'} a <b>${esc(onAuth.email)}</b>.</p>
      <p class="muted" style="font-size:14px">Tocá el enlace del mensaje${rec ? ' para elegir otra contraseña' : ' y después volvé acá para iniciar sesión'}. Si el mensaje trae un código, podés escribirlo acá.</p>
      <label class="onfield">Código<input id="onCode" inputmode="numeric" autocomplete="one-time-code" maxlength="8" required></label>`, 'Confirmar código',
    `${rec ? '' : '<button class="btn block small" type="button" data-on="resend">Enviar de nuevo</button>'}${onGo('signin', 'Ir a iniciar sesión')}`);
  }
  if (s === 'newpass') return onAuthForm('newpass', 'Contraseña nueva', onPassField('Contraseña nueva (mínimo 8 caracteres)', 'new-password'), 'Guardar');
  return `<div class="win"><div class="win-title">Red de Hunters</div>
    <p class="msg center" style="margin-top:0">El Sistema detectó a otros como vos.</p>
    <p style="font-size:15px">ONLINE suma una capa compartida a tu progreso. Tu entrenamiento sigue siendo el mismo: lo que hacés en SOLO también cuenta acá.</p>
    ${[['🏆', 'Rankings', 'Tu puesto entre todos los Hunters, por temporada y en total.'], ['🛡️', 'Guilds', 'Fundá un Gremio o sumate a uno de hasta 30 Hunters.'], ['⚔️', 'Missions', 'Misiones diarias y semanales, y objetivos que solo un Gremio puede cumplir.']]
    .map(([i, t, d]) => `<div class="item"><div class="ico">${i}</div><div class="info"><b>${t}</b><div class="desc">${d}</div></div></div>`).join('')}
    <p class="muted" style="font-size:14px">Tu progreso SOLO no cambia y sigue en este dispositivo, con o sin cuenta.</p>
    <button class="btn block" data-on="auth" data-arg="signup">Crear cuenta</button>
    <button class="btn block" data-on="auth" data-arg="signin">Iniciar sesión</button></div>`;
}

const ON_FORMS = {
  async signup() {
    const c = await onClient();
    const { data, error } = await c.auth.signUp({ email: onAuth.email, password: $('#onPass').value, options: { emailRedirectTo: onRedirect() } });
    if (error) throw onFail(error, error.status);
    if (data.session) return onEntered(data.session);
    onAuth = { screen: 'code', purpose: 'signup', email: onAuth.email };
  },
  async signin() {
    const c = await onClient();
    const { data, error } = await c.auth.signInWithPassword({ email: onAuth.email, password: $('#onPass').value });
    if (error) throw onFail(error, error.status);
    return onEntered(data.session);
  },
  async forgot() {
    const c = await onClient();
    const { error } = await c.auth.resetPasswordForEmail(onAuth.email, { redirectTo: onRedirect() });
    if (error) throw onFail(error, error.status);
    onAuth = { screen: 'code', purpose: 'recovery', email: onAuth.email };
  },
  async code() {
    const c = await onClient(), type = onAuth.purpose;
    const { data, error } = await c.auth.verifyOtp({ email: onAuth.email, token: $('#onCode').value.trim(), type });
    if (error) throw onFail(error, error.status);
    if (type === 'recovery') { onAuth.screen = 'newpass'; return; }
    return onEntered(data.session);
  },
  async newpass() {
    const c = await onClient();
    const { error } = await c.auth.updateUser({ password: $('#onPass').value });
    if (error) throw onFail(error, error.status);
    const { data } = await c.auth.getSession();
    if (onLinkSession) { onLinkSession = false; onlineMode = S.awakened && !!S.profile; }
    onFlash('Contraseña actualizada. Si usás la app instalada, iniciá sesión ahí con la nueva.');
    return onEntered(data.session);
  },
};

async function onResend() {
  const c = await onClient();
  const { error } = await c.auth.resend({ type: 'signup', email: onAuth.email, options: { emailRedirectTo: onRedirect() } });
  if (error) throw onFail(error, error.status);
  onFlash('Correo enviado.');
}

// A session exists: remember whose it is and load their profile.
async function onEntered(session) {
  onUpdate((d) => { if (d.user !== session.user.id) d.cache = {}; d.user = session.user.id; });
  onAuth = { screen: 'landing', email: '' };
  onMem = {}; onSyncError = null;
  await onLoadProfile();
  onCollect(); onFlush();
}

async function onSignOut() {
  const n = onPending().length;
  if (n) await Promise.race([onFlush(), new Promise((r) => setTimeout(r, 4000))]);
  const left = onPending().length;
  if (!confirm(left ? `Quedan ${left} registros sin sincronizar. Se envían cuando vuelvas a iniciar sesión con esta cuenta en este dispositivo. ¿Cerrar sesión?` : '¿Cerrar sesión? Tu progreso SOLO no cambia.')) return;
  await onForgetSession();
}
// Works offline too: whatever the server answers, this device forgets the session.
async function onForgetSession() {
  try { const c = await onClient(); await c.auth.signOut({ scope: 'local' }); } catch (e) { /* offline */ }
  try { localStorage.removeItem(ON_AUTH_KEY); } catch (e) { /* ignore */ }
  onUpdate((d) => { d.user = null; d.cache = {}; });
  onProfile = undefined; onOther = null; onDetail = null; onPick = {}; onMem = {}; onSyncError = null; onAuth = { screen: 'landing', email: '' }; otab = 'missions';
}

// Email links come back as #access_token=…&type=recovery, or #error_code=….
async function onHandleLink() {
  const h = new URLSearchParams(location.hash.slice(1));
  if (!onConfigured() || !(h.get('access_token') || h.get('error_code'))) return;
  history.replaceState(null, '', location.pathname); // tokens don't stay in the address or the history
  onLinkSession = true;
  onAuth = { screen: 'wait', email: '' };
  render();
  try {
    if (h.get('error_code')) throw onErr(h.get('error_code'));
    const c = await onClient();
    const { data, error } = await c.auth.setSession({ access_token: h.get('access_token'), refresh_token: h.get('refresh_token') });
    if (error) throw onFail(error, error.status);
    if (h.get('type') === 'recovery') onAuth.screen = 'newpass';
    else { onAuth.screen = 'verified'; onUpdate((d) => { if (d.user !== data.session.user.id) d.cache = {}; d.user = data.session.user.id; }); }
  } catch (e) { onAuth = { screen: 'linkerror', email: '', error: onMessage(e) }; }
  render();
}

function viewOnlineLink() {
  const s = onAuth.screen;
  if (s === 'newpass') return viewOnlineAuth();
  const text = s === 'verified' ? 'Correo verificado.<br><br>Si usás ASCENSION instalada, volvé a la app e iniciá sesión ahí.' : s === 'linkerror' ? esc(onAuth.error) : 'Verificando…';
  return `<div class="win"><div class="win-title">ONLINE</div><p class="msg center">${text}</p>${s === 'wait' ? '' : '<button class="btn block" data-on="linkdone">Seguir acá</button>'}</div>`;
}
