// The app in a browser against the local Supabase. Each section has its own hunters.
const { chromium, devices } = require('playwright');
const { legacySave } = require('../fixture-v1.js');
const URL_ = process.env.APP_URL;

module.exports = async function app(check, stack, only) {
  const { query, sql, mailFor, net, sleep, GATEWAY, ANON } = stack;
  const browser = await chromium.launch();
  const pages = [];
  const PASS = 'clave-segura-1';

  async function open({ raw = JSON.stringify(legacySave()), sw = 'block', ctx, url = URL_, opts = {} } = {}) {
    ctx = ctx || await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: sw, ...opts });
    await ctx.route(/fonts\.g/, (r) => r.abort());
    const p = await ctx.newPage();
    p.setDefaultTimeout(8000); pages.push(p); p.section = (new Error().stack.match(/T\.(\w+)/) || [])[1];
    p.errors = []; p.calls = [];
    p.on('pageerror', (e) => p.errors.push(e.message));
    p.on('console', (m) => { if (m.type() === 'warning' && !/AudioContext|apple-mobile|Service Worker/.test(m.text())) p.errors.push(m.text()); });
    p.on('request', (r) => { if (r.url().startsWith(GATEWAY)) p.calls.push(r.url()); });
    p.on('dialog', (d) => d.accept());
    p.okAll = async () => { while (await p.$('#ok')) await p.click('#ok'); };
    p.text = async () => (await p.textContent('#app')).replace(/\s+/g, ' ');
    p.on_ = (a, arg) => p.click(`#app [data-on="${a}"]${arg == null ? '' : `[data-arg="${arg}"]`}`);
    p.go = (t) => p.click(`#otabs [data-arg="${t}"]`);
    p.see = (re, ms = 8000) => p.waitForFunction((s) => new RegExp(s, 'i').test(document.querySelector('#app').textContent.replace(/\s+/g, ' ')), re.source, { timeout: ms }).then(() => true, () => false);
    p.submit = (form) => p.click(`[data-onform="${form}"] [type=submit]`);
    p.solo = () => p.evaluate(() => { const s = JSON.parse(localStorage.getItem('sl-system-v1')); for (const k of ['fatigue', 'fatigueAt', 'sys', 'folds', 'hp', 'mp']) delete s[k]; return s; });
    p.queue = () => p.evaluate(() => onPending().length);
    if (raw && url === URL_) {
      await p.addInitScript((s) => { if (!localStorage.getItem('sl-system-v1')) localStorage.setItem('sl-system-v1', s); }, raw);
    }
    await p.goto(url); await p.okAll();
    return p;
  }
  async function signUp(p, name) {
    await p.on_('mode', 'online'); await p.on_('auth', 'signup');
    await p.fill('#onEmail', `${name}@example.com`); await p.fill('#onPass', PASS); await p.submit('signup');
    await p.waitForSelector('#onCode');
    const mail = await mailFor(`${name}@example.com`);
    await p.fill('#onCode', mail.code); await p.submit('code');
    await p.waitForSelector('#onUser');
  }
  async function hunter(name, o) {
    const p = await open(o);
    await signUp(p, name);
    await p.fill('#onUser', name); await p.fill('#onName', name.toUpperCase()); await p.submit('profile');
    await p.on_('link', 'first'); await p.waitForSelector('#otabs:not([hidden])');
    return p;
  }
  const signIn = async (p, name, pass = PASS) => { await p.on_('mode', 'online'); await p.on_('auth', 'signin'); await p.fill('#onEmail', `${name}@example.com`); await p.fill('#onPass', pass); await p.submit('signin'); };
  const points = (name, n) => query(`select t.points('${name}', ${n})`);
  const synced = (p) => p.waitForFunction(() => onPending().length === 0 && !onFlushing && !onSaveTimer && !onSyncError, null, { timeout: 15000 }).then(() => true, () => false);
  const clean = (p, name) => check(`sin errores (${name})`, p.errors.length === 0, p.errors.join(' | '));
  // One known mission per test, so results don't depend on today's draw.
  const mission = (id, type, obj, target, reward, min = 1) => sql(`insert into private.mission_templates values ('${id}', '${type}', '${id}', 'Prueba', '${obj}', ${target}, ${reward}, ${min}, false);
    insert into public.missions (template_id, type, title, description, objective, target, reward, min_contributors, starts_on, ends_on) select '${id}', '${type}', '${id}', 'Prueba', '${obj}', ${target}, ${reward}, ${min}, current_date - 1, current_date + 1;`);

  const T = {};

  T.onboarding = async () => {
    const p = await open({ raw: null });
    check('primer inicio: pantalla de inicialización', /ASCENSION/.test(await p.text()) && /WELCOME, HUNTER/.test(await p.text()));
    await p.click('#begin'); await p.fill('#nm', 'Nuevo'); await p.click('#yes'); await p.okAll();
    await p.click('[data-ans=m]');
    for (const v of ['25', '175', '80', '75']) { await p.fill('#qnum', v); await p.click('#qnext'); }
    for (const v of ['fat', '1', '1', '1', 'none', '30', 'night']) await p.click(`[data-ans="${v}"]`);
    await p.click('#qdone'); await p.okAll(); await p.click('[data-tab=status]');
    check('empieza en SOLO sin cuenta ni una sola llamada al servidor', (await p.evaluate(() => S.awakened && !!S.profile)) && p.calls.length === 0 && !(await p.evaluate(() => !!window.supabase)), p.calls.join());
    await p.on_('mode', 'online');
    check('ONLINE se puede explorar antes de registrarse', /Rankings/.test(await p.text()) && /Guilds/.test(await p.text()) && p.calls.length === 0);
    await p.on_('auth', 'signup'); await p.fill('#onEmail', 'nuevo@example.com'); await p.fill('#onPass', 'corta');
    await p.submit('signup');
    check('contraseña corta: no se envía', p.calls.length === 0);
    await p.fill('#onPass', PASS); await p.submit('signup'); await p.waitForSelector('#onCode');
    await p.fill('#onCode', '000000'); await p.submit('code');
    check('código equivocado: lo dice', await p.see(/no es válido o ya venció/));
    const mail = await mailFor('nuevo@example.com');
    await p.on_('auth', 'signin'); await p.fill('#onPass', PASS); await p.submit('signin');
    check('sin verificar el correo no entra', await p.see(/Falta verificar tu correo/));
    // The link opens in the browser, outside the installed app
    const ctx2 = await browser.newContext({ serviceWorkers: 'block' });
    const q = await open({ ctx: ctx2, raw: null, url: mail.link });
    check('enlace del correo: verificado', await q.see(/Correo verificado/));
    check('el token no queda en la dirección', !/access_token/.test(q.url()), q.url());
    await q.on_('linkdone');
    check('en un navegador sin partida sigue el inicio normal', /WELCOME, HUNTER/.test(await q.text()));
    await ctx2.close();
    await p.submit('signin'); await p.waitForSelector('#onUser');
    check('después de verificar, entra', true);
    await p.fill('#onUser', 'no válido!'); await p.submit('profile');
    check('usuario inválido: no se envía', (await p.$('#onUser')) !== null);
    await p.fill('#onUser', 'Nuevo_1'); await p.fill('#onName', '<b>Nuevo</b>'); await p.on_('pick', 'avatar:dragon');
    check('elegir avatar no borra lo escrito', (await p.inputValue('#onUser')) === 'Nuevo_1');
    await p.submit('profile'); await p.waitForSelector('[data-on=link]');
    check('detecta el Hunter local', /Nuevo/.test(await p.text()) && /No da puntos/.test(await p.text()));
    await p.on_('link', 'first'); await p.waitForSelector('#otabs:not([hidden])');
    check('las cuatro secciones', (await p.$$eval('#otabs button', (b) => b.map((x) => x.textContent).join())) === 'Rankings,Guilds,Missions,My Profile');
    await p.go('me'); await p.see(/@nuevo_1/);
    check('el nombre no se interpreta como HTML', (await p.textContent('.item .info b')) === '<b>Nuevo</b>');
    clean(p, 'inicio'); await p.context().close();
  };

  T.config = async () => {
    const secret = `x.${Buffer.from('{"role":"service_role"}').toString('base64url')}.x`;
    for (const [what, url, key] of [['sin configurar', '', ''], ['con una service_role por error', GATEWAY, secret], ['con una clave secreta nueva por error', GATEWAY, 'sb_secret_abc']]) {
      const ctx = await browser.newContext({ serviceWorkers: 'block' });
      await ctx.route(/online-config\.js/, (r) => r.fulfill({ contentType: 'text/javascript', body: `const ONLINE_CONFIG = { url: '${url}', key: '${key}' };` }));
      const p = await open({ ctx });
      await p.evaluate(() => { logExercise('squats', 5); }); await p.waitForTimeout(2300);
      check(`${what}: ONLINE no aparece y no hay llamadas`, (await p.$('[data-on=mode]')) === null && p.calls.length === 0 && (await p.evaluate(() => S.daily.progress.squats >= 5 && !localStorage.getItem('sl-online-v1'))));
      clean(p, what); await ctx.close();
    }
    const real = require('fs').readFileSync(require('path').join(__dirname, '../../js/online/online-config.js'), 'utf8');
    const key = (real.match(/key: '([^']*)'/) || [])[1];
    const p = await open();
    check('la clave del repositorio está vacía o es pública', key === '' || (await p.evaluate((k) => onPublicKey(k), key)));
    await p.context().close();
  };

  T.migration = async () => {
    const p = await open();
    const before = await p.solo();
    await signUp(p, 'veterano');
    await p.fill('#onUser', 'veterano'); await p.submit('profile'); await p.waitForSelector('#onShow');
    await p.check('#onShow'); await p.on_('link', 'first'); await p.waitForSelector('#otabs:not([hidden])');
    const after = await p.solo();
    check('vincular no cambia ni un dato de SOLO', JSON.stringify(before) === JSON.stringify(after), Object.keys(before).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k])).join());
    const h = JSON.parse(query("select to_jsonb(h) from public.hunter_history h where user_id = t.id('veterano')"));
    check('historial declarado guardado', h.level === before.level && h.total_daily === 120 && h.best_streak === 21 && h.stats.str === before.stats.str, JSON.stringify(h));
    check('el historial no da puntos ni eventos', query("select (select count(*) from public.player_scores where user_id = t.id('veterano')) + (select count(*) from public.mission_events where user_id = t.id('veterano'))") === '0');
    check('no se sube la partida', !/Entrené|weights|journal|gold/.test(query("select string_agg(h::text, '') from public.hunter_history h")));
    await p.reload(); await p.okAll();
    check('recargar no vuelve a vincular ni a duplicar', query("select count(*) from public.hunter_history where user_id = t.id('veterano')") === '1');
    // The same account on a new device with another Hunter
    const q = await open({ raw: JSON.stringify({ ...legacySave(), level: 3, name: 'Segundo' }) });
    const qb = await q.solo();
    await signIn(q, 'veterano'); await q.waitForSelector('[data-on=link]'); await q.on_('link', 'first');
    check('otro dispositivo: avisa que la cuenta ya tiene Hunter', await q.see(/ya tiene un Hunter: nivel 32/));
    await q.on_('link', 'keep'); await q.waitForSelector('#otabs:not([hidden])');
    check('conservar: ni la cuenta ni el dispositivo pierden nada', query("select level from public.hunter_history where user_id = t.id('veterano')") === '32' && JSON.stringify(await q.solo()) === JSON.stringify(qb));
    await p.on_('mode', 'online').catch(() => {}); await p.go('me'); await p.see(/Nivel 32/);
    check('nivel SOLO público solo si se eligió', query("select solo_level from public.profiles where username = 'veterano'") === '32');
    await p.on_('showlevel'); await p.waitForFunction(() => onProfile.solo_level == null);
    check('y se puede ocultar', query("select coalesce(solo_level::text, 'oculto') from public.profiles where username = 'veterano'") === 'oculto');
    clean(p, 'migración'); clean(q, 'segundo dispositivo'); await p.context().close(); await q.context().close();
  };

  T.account = async () => {
    const p = await hunter('cuenta');
    await p.go('me'); await p.click('[data-fold=onacc] > summary'); await p.on_('signout'); await p.waitForSelector('[data-arg=signin]');
    check('cerrar sesión borra el token', await p.evaluate(() => !localStorage.getItem('sl-online-auth') && !onStore().user));
    check('y SOLO sigue', await p.evaluate(() => S.level === 32));
    await p.on_('auth', 'signin'); await p.fill('#onEmail', 'cuenta@example.com'); await p.fill('#onPass', 'incorrecta1'); await p.submit('signin');
    check('contraseña incorrecta', await p.see(/incorrectos/));
    await p.on_('auth', 'forgot'); await p.submit('forgot'); await p.waitForSelector('#onCode');
    const m = await mailFor('cuenta@example.com');
    await p.fill('#onCode', m.code); await p.submit('code'); await p.waitForSelector('[data-onform=newpass]');
    await p.fill('#onPass', 'clave-nueva-22'); await p.submit('newpass'); await p.waitForSelector('#otabs:not([hidden])');
    check('recuperar con el código dentro de la app', true);
    await p.context().close();
    const q = await open(); await signIn(q, 'cuenta'); check('la contraseña vieja ya no sirve', await q.see(/incorrectos/));
    await q.on_('auth', 'forgot'); await q.submit('forgot'); await q.waitForSelector('#onCode');
    const m2 = await mailFor('cuenta@example.com');
    const w = await open({ ctx: await browser.newContext({ serviceWorkers: 'block' }), raw: null, url: m2.link });
    await w.waitForSelector('[data-onform=newpass]'); await w.fill('#onPass', 'clave-nueva-33'); await w.submit('newpass');
    await w.waitForFunction(() => !onLinkSession); await w.context().close();
    const bad = await open({ ctx: await browser.newContext({ serviceWorkers: 'block' }), raw: null, url: m2.link });
    check('un enlace usado lo explica', await bad.see(/no es válido o ya venció/)); await bad.context().close();
    await q.on_('auth', 'signin'); await q.fill('#onPass', 'clave-nueva-33'); await q.submit('signin'); await q.waitForSelector('[data-on=link]');
    check('recuperar con el enlace en otro navegador', true);
    await q.on_('link', 'first'); await q.on_('link', 'replace'); await q.waitForSelector('#otabs:not([hidden])');
    await q.go('me'); await q.click('[data-fold=onacc] > summary'); await q.on_('delaccount'); 
    check('eliminar la cuenta', (await q.see(/Cuenta ONLINE eliminada/)) && query("select count(*) from auth.users where email = 'cuenta@example.com'") === '0');
    check('SOLO intacto después de eliminarla', await q.evaluate(() => S.level === 32 && S.totalDaily === 120));
    clean(q, 'cuenta'); await q.context().close();
  };

  T.missions = async () => {
    mission('misiontest', 'daily', 'situps', 30, 15);
    const p = await hunter('misionero');
    const cal = await p.see(/Daily.*Weekly.*Guild/);
    check('muestra diarias, semanales y de gremio', cal && (await p.$$('.ai-goal')).length >= 8, await p.text());
    await p.on_('mode', 'solo');
    check('lo hecho antes de vincular no cuenta', (await p.queue()) === 0);
    await p.click('[data-tab=quests]');
    for (let i = 0; i < 2; i++) await p.click('[data-ex=situps][data-n="10"]');
    await p.click('[data-ex=situps][data-n="-10"]').catch(() => p.click('[data-ex=situps]:first-child'));
    await p.click('[data-ex=situps][data-n="10"]');
    await p.waitForFunction(() => !onSaveTimer); check('SOLO alimenta ONLINE', await synced(p));
    const total = await p.evaluate(() => Math.floor(S.daily.progress.situps));
    check('bajar y volver a subir no suma de más', query("select sum(accepted) from public.mission_events where user_id = t.id('misionero') and event_type = 'situps'") === String(total), total);
    for (let i = 0; i < 2; i++) await p.click('[data-ex=situps][data-n="10"]');
    await p.waitForFunction(() => !onSaveTimer); await synced(p);
    check('completa y da puntos una vez', query("select points from public.score_ledger l join public.missions m on m.id = l.mission_id where user_id = t.id('misionero') and title = 'misiontest'") === '15');
    check('queda en el registro de System', await p.evaluate(() => S.sys.some((n) => /misiontest/.test(n.msg))));
    check('sin ventanas encima de SOLO', (await p.$('#ok')) === null);
    // A hostile page can't grant itself anything
    const hack = await p.evaluate(async () => {
      const c = await onClient(), id = onUserId();
      const r = await Promise.all([c.from('player_scores').update({ points: 99999 }).eq('user_id', id), c.from('player_scores').insert({ user_id: id, points: 9 }), c.from('score_ledger').insert({ user_id: id, mission_id: 1, season_id: 1, points: 99 }),
        c.from('mission_progress').update({ progress: 99 }).eq('user_id', id), c.from('guild_members').insert({ user_id: id }), c.rpc('grant_reward', { p_user: id, p_mission: 1, p_points: 99 })]);
      return r.map((x) => !!x.error);
    });
    check('escrituras directas por la API: todas rechazadas', hack.every(Boolean), hack.join());
    const anon = await Promise.all(['profiles', 'player_scores', 'mission_events'].map((t) => fetch(`${GATEWAY}/rest/v1/${t}?select=*`, { headers: { apikey: ANON } }).then((r) => r.status)));
    check('sin sesión la API no muestra nada', anon.every((s) => s === 401 || s === 403), anon.join());
    await p.click('[data-tab=status]'); await p.on_('mode', 'online'); await p.see(/misiontest/); await p.click('[data-fold=onhist] > summary');
    check('historial de misiones', await p.waitForFunction(() => /misiontest/.test(document.querySelector('[data-fold=onhist]').textContent), null, { timeout: 5000 }).then(() => true, () => false));
    clean(p, 'misiones'); await p.context().close();
  };

  T.offline = async () => {
    const p = await hunter('viajero');
    const add = async (n) => { await p.evaluate((x) => { logExercise('squats', x); }, n); await p.waitForFunction(() => !onSaveTimer); };
    const sum = () => query("select coalesce(sum(accepted), 0) from public.mission_events where user_id = t.id('viajero')");
    const state = () => p.textContent('#onstatus');
    check('CONNECTED', (await synced(p)) && /CONNECTED/.test(await state()));
    await p.context().setOffline(true); await add(20);
    check('OFFLINE con pendientes', /OFFLINE.*1 pendiente/.test(await state()), await state());
    await p.go('rankings'); check('sin conexión lo explica', await p.see(/Sin conexión|Datos de las/));
    await p.on_('mode', 'solo'); await p.click('[data-tab=quests]'); await p.click('[data-ex=pushups][data-n="10"]');
    check('SOLO funciona sin conexión', await p.evaluate(() => S.daily.progress.pushups > 0));
    await p.waitForFunction(() => !onSaveTimer);
    check('la cola está guardada en el dispositivo', (await p.evaluate(() => JSON.parse(localStorage.getItem('sl-online-v1')).queue.length)) === 2 && sum() === '0');
    await p.context().setOffline(false);
    check('al volver la conexión se envía todo', (await synced(p)) && sum() === '30', sum());
    // The server did the work but the answer got lost
    net.lose = 1000; await add(5); await p.waitForFunction(() => onSyncError === 'network', null, { timeout: 8000 });
    check('respuesta perdida: el evento sigue en la cola aunque el servidor ya lo procesó', (await p.queue()) === 1 && sum() === '35', `${await p.queue()} ${sum()}`);
    await p.click('[data-tab=status]'); await p.on_('mode', 'online');
    check('SYNC ERROR con reintento', await p.see(/SYNC ERROR.*Reintentar/), await state()); net.lose = 0;
    await p.evaluate(() => { logExercise('squats', 7); }); // new activity must not be added to an event already sent
    await p.waitForFunction(() => !onSaveTimer); await p.evaluate(() => { onRetries = 0; return onFlush(); });
    check('reenviar no duplica y lo nuevo no se pierde', (await synced(p)) && sum() === '42', sum());
    // A restored backup is not new activity
    await p.evaluate(() => { const d = JSON.parse(JSON.stringify(S)); d.daily.progress.squats += 40; S = hydrate(d); save(); onSoloRestored(); }); await p.waitForFunction(() => !onSaveTimer);
    check('restaurar una copia no suma actividad', (await synced(p)) && sum() === '42', sum());
    // Server down while online
    net.down = true; await add(3); await p.waitForFunction(() => onSyncError === 'network', null, { timeout: 8000 });
    await p.reload(); await p.okAll();
    check('servidor caído: SOLO arranca igual y la cola sobrevive', (await p.evaluate(() => S.level)) === 32 && (await p.queue()) === 1);
    net.down = false; await p.evaluate(() => { onRetries = 0; return onFlush(); });
    check('se recupera', (await synced(p)) && sum() === '45', sum());
    // Someone else signs in on the same device: the queue keeps its owner
    await p.context().setOffline(true); await add(2); await p.on_('mode', 'online'); await p.go('me'); await p.click('[data-fold=onacc] > summary'); await p.on_('signout'); await p.waitForSelector('[data-arg=signin]');
    check('cerrar sesión sin conexión conserva lo pendiente', (await p.evaluate(() => onStore().queue.length)) === 1);
    await p.context().setOffline(false);
    await p.on_('mode', 'solo'); await signUp(p, 'hermano'); await p.fill('#onUser', 'hermano'); await p.submit('profile'); await p.on_('link', 'first'); await p.waitForSelector('#otabs:not([hidden])'); await synced(p);
    check('otra cuenta en el mismo teléfono no recibe lo ajeno', query("select count(*) from public.mission_events where user_id = t.id('hermano')") === '0' && sum() === '45');
    await p.go('me'); await p.click('[data-fold=onacc] > summary').catch(() => {}); if (!(await p.isVisible('[data-on=signout]'))) await p.click('[data-fold=onacc] > summary');
    await p.on_('signout'); await p.waitForSelector('[data-arg=signin]'); await p.on_('mode', 'solo'); await signIn(p, 'viajero');
    check('al volver el dueño, se entrega', (await p.waitForFunction(() => onStore().queue.length === 0, null, { timeout: 8000 }).then(() => true, () => false)) && sum() === '47', sum());
    // Session revoked from elsewhere
    await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('sl-online-auth')); s.expires_at = 1; s.refresh_token = 'nope'; localStorage.setItem('sl-online-auth', JSON.stringify(s)); });
    await p.reload(); await p.okAll(); await p.waitForTimeout(2500);
    await p.on_('mode', 'online');
    check('sesión vencida: pide entrar otra vez y SOLO sigue', (await p.see(/Iniciar sesión|Iniciá sesión/)) && (await p.evaluate(() => S.level)) === 32, await p.text());
    clean(p, 'sincronización'); await p.context().close();
  };

  T.rankings = async () => {
    sql(`select t.hunter('top' || i), t.points('top' || i, 200000 + i) from generate_series(1, 60) i;
      insert into public.seasons (name, starts_on, ends_on) values ('Temporada 01/2020', '2020-01-01', '2020-01-31');
      insert into public.season_scores select id, t.id('top' || i), i from public.seasons, generate_series(1, 3) i where starts_on = '2020-01-01';`);
    const p = await hunter('retador'); points('retador', 200003);
    query("insert into public.season_scores select id, t.id('retador'), 2 from public.seasons where starts_on = '2020-01-01'");
    await p.go('rankings'); await p.see(/Tu posición/); await p.selectOption('#onSeason', 'global');
    check('orden calculado por el servidor', (await p.see(/TOP60|top60/)) && (await p.$eval('.onrow', (r) => r.textContent.includes('top60'))));
    check('25 por página', (await p.$$('.onrow')).length === 25);
    await p.on_('page', '1'); await p.on_('page', '1'); await p.waitForSelector('.onrow.me');
    check('última página con mi fila marcada', /Vos/.test(await p.textContent('.onrow.me')), await p.text());
    check('mi posición', await p.see(/Global#\d+ · 200.003 pts/), await p.text());
    await p.selectOption('#onSeason', { label: 'Temporada 01/2020 (cerrada)' });
    check('temporada cerrada', (await p.waitForFunction(() => document.querySelectorAll('.onrow').length === 4, null, { timeout: 5000 }).then(() => true, () => false)));
    await p.on_('rankview', 'history'); check('historial de puestos', await p.see(/Temporada 01\/2020Puesto final · 2 puntos/), await p.text());
    await p.on_('rankview', 'guilds'); check('ranking de gremios: carga o vacío', await p.see(/Nivel \d|ningún Gremio/));
    await p.on_('rankview', 'hunters'); await p.selectOption('#onSeason', 'global'); await p.click('.onrow >> nth=0');
    check('perfil público de otro Hunter, sin correo', (await p.see(/@top60.*Puntos verificados/)) && !/@example/.test(await p.text()));
    await p.on_('back');
    net.down = true; await p.evaluate(() => { onMem = {}; onUpdate((d) => { d.cache = {}; }); render(); });
    check('error con opción de reintentar', await p.see(/No hay conexión con el servidor/)); net.down = false;
    await p.click('[data-on=retry]'); check('reintentar funciona', await p.see(/top60/));
    clean(p, 'rankings'); await p.context().close();
  };

  T.guilds = async () => {
    mission('gremiotest', 'guild', 'side', 10, 100, 2);
    const [a, b, c] = await Promise.all([hunter('jefa'), hunter('novato'), hunter('tercera')]);
    await a.go('guilds'); await a.see(/Fundar un Gremio/); await a.click('[data-fold=onnewguild] > summary');
    check('fundar pide 50 puntos', /0 de 50/.test(await a.text()));
    points('jefa', 60); await a.evaluate(() => { onForget(); render(); }); await a.waitForSelector('#onGName');
    await a.fill('#onGName', 'Orden del Alba'); await a.on_('pick', 'emblem:crown'); await a.submit('newguild');
    check('fundar un Gremio', (await a.see(/Orden del Alba/)) && (await a.see(/LEADER/)));
    await b.go('guilds'); await b.on_('guildtab', 'explore'); await b.fill('#onQ', 'alba'); await b.submit('search'); await b.see(/Orden del Alba/); await b.click('.onrow');
    await b.on_('request'); check('pedir ingreso', await b.see(/Cancelar solicitud/));
    check('la ficha no muestra pendientes ajenos', !/Solicitudes/.test(await c.text()));
    await a.evaluate(() => { onForget(); render(); }); await a.see(/Solicitudes/); await a.click('[data-on=answer][data-arg$=":1"]');
    check('la líder acepta', (await a.see(/novato/)) && query("select role from public.guild_members where user_id = t.id('novato')") === 'member');
    await a.click('[data-fold=oninvite] > summary'); await a.fill('#onInv', '@Tercera'); await a.submit('invite'); await a.see(/Invitación enviada/);
    await a.fill('#onInv', 'fantasma'); await a.submit('invite'); check('invitar a quien no existe', await a.see(/No se encontró/));
    await c.go('guilds'); await c.evaluate(() => { onForget(); render(); }); await c.see(/Orden del Alba/); await c.click('[data-on=answer][data-arg$=":0"]');
    check('rechazar una invitación', await c.see(/Sin invitaciones/));
    await b.on_('back'); await b.on_('guildtab', 'mine'); await b.evaluate(() => { onForget(); render(); }); await b.see(/MEMBER/);
    check('un miembro no ve controles de líder', (await b.$$('[data-on=kick], [data-on=role], [data-fold=oninvite]')).length === 0);
    const forced = await b.evaluate(async () => { const x = await onClient(); return (await Promise.all([x.rpc('set_member_role', { p_username: 'novato', p_role: 'leader' }), x.rpc('remove_member', { p_username: 'jefa' }), x.rpc('delete_guild')])).map((r) => r.error && r.error.message).join(); });
    check('y si fuerza la llamada, el servidor la rechaza', forced === 'not_allowed,not_allowed,not_allowed', forced);
    // Collective mission
    const side = (p, n) => p.evaluate(async (k) => { dayLog().side = Array.from({ length: k }, (_, i) => 's' + i); save(); }, n);
    await side(a, 6); await a.waitForFunction(() => !onSaveTimer); await synced(a); await a.go('missions');
    check('progreso colectivo y aporte propio', (await a.see(/gremiotest.*Tu aporte: 6/)), await a.text());
    await side(b, 6); await b.waitForFunction(() => !onSaveTimer); await synced(b);
    check('el Gremio completa y cobran los dos', query("select count(*) from public.score_ledger l join public.missions m on m.id = l.mission_id where title = 'gremiotest'") === '2');
    await b.go('missions'); check('muestra la recompensa', await b.see(/Recompensa recibida/));
    await b.go('guilds'); await b.see(/Nivel/);
    await a.go('guilds'); await a.evaluate(() => { onForget(); render(); }); await a.see(/novato/);
    await a.click('.item details summary'); await a.click('[data-on=role][data-arg="novato:leader"]');
    check('ceder el liderazgo', (await a.waitForFunction(() => onMyGuild().data && onMyGuild().data.my_role === 'officer', null, { timeout: 5000 }).then(() => true, () => false)));
    await a.click('[data-fold=onguildcfg] > summary'); await a.on_('leave');
    check('salir', await a.see(/Saliste del Gremio/));
    await b.evaluate(() => { onForget(); render(); }); await b.click('[data-fold=onguildcfg] > summary').catch(() => {});
    check('el último sabe que se cierra', await b.see(/el Gremio se cierra/), await b.text());
    for (const [p, n] of [[a, 'líder'], [b, 'miembro'], [c, 'invitada']]) { clean(p, n); await p.context().close(); }
  };

  T.layout = async () => {
    const p = await hunter('pantalla');
    points('pantalla', 99999);
    sql(`insert into public.guilds (id, name, description) values ('00000000-0000-0000-0000-0000000000aa', 'WWWWWWWWWWWWWWWWWWWWWWWW', repeat('W', 200)); select t.hunter('wwwwwwwwwwwwwwwwwwww');
      update public.profiles set display_name = 'WWWWWWWWWWWWWWWWWWWWWWWW' where username = 'wwwwwwwwwwwwwwwwwwww'; select t.points('wwwwwwwwwwwwwwwwwwww', 99998);
      insert into public.guild_members (user_id, guild_id, role) values (t.id('pantalla'), '00000000-0000-0000-0000-0000000000aa', 'leader'), (t.id('wwwwwwwwwwwwwwwwwwww'), '00000000-0000-0000-0000-0000000000aa', 'officer');`);
    const bad = [];
    // The widest font a phone may fall back to, so the result doesn't depend on the machine.
    await p.addStyleTag({ content: '* { font-family: "DejaVu Sans", Verdana, sans-serif !important; }' });
    for (const w of [320, 375, 390, 430]) {
      await p.setViewportSize({ width: w, height: 780 });
      for (const t of ['rankings', 'guilds', 'missions', 'me', 'other']) {
        if (t === 'other') { await p.go('rankings'); await p.evaluate(() => { onDetail = { kind: 'hunter', id: 'wwwwwwwwwwwwwwwwwwww' }; render(); }); } else await p.go(t);
        if (t === 'rankings') await p.selectOption('#onSeason', 'global');
        await p.waitForFunction(() => !Object.values(onMem).some((e) => e.loading)); await p.waitForTimeout(60);
        const r = await p.evaluate((width) => {
          document.querySelectorAll('#app details').forEach((d) => { d.open = true; });
          const out = [...document.querySelectorAll('#app *')].filter((e) => e.getBoundingClientRect().right > width + 1).slice(0, 2).map((e) => `se sale ${e.className || e.tagName} "${e.textContent.trim().slice(0, 20)}"`);
          document.querySelectorAll('#otabs button, .seg button, #app .btn').forEach((b) => { const g = document.createRange(); g.selectNodeContents(b); if (g.getBoundingClientRect().width > b.getBoundingClientRect().width + 0.5 || (b.matches('form .btn') && g.getBoundingClientRect().height > 30)) out.push(b.textContent); });
          if (Math.abs(innerHeight - document.querySelector('#otabs').getBoundingClientRect().bottom) > 0.5) out.push('barra');
          return out;
        }, w);
        if (r.length) bad.push(`${w} ${t}: ${r}`);
      }
    }
    check('ONLINE entra en 320, 375, 390 y 430 px, con nombres largos', bad.length === 0, bad.join(' | '));
    if (process.env.SHOTS) {
      await p.setViewportSize({ width: 390, height: 844 });
      for (const t of ['rankings', 'guilds', 'missions', 'me']) { await p.go(t); await p.waitForTimeout(500); await p.screenshot({ path: `${process.env.SHOTS}/o-${t}.png`, fullPage: true }); }
      const q = await open(); await q.screenshot({ path: `${process.env.SHOTS}/o-solo.png` }); await q.on_('mode', 'online'); await q.screenshot({ path: `${process.env.SHOTS}/o-landing.png`, fullPage: true });
      await signUp(q, 'foto'); await q.fill('#onUser', 'foto'); await q.screenshot({ path: `${process.env.SHOTS}/o-profile.png`, fullPage: true }); await q.submit('profile'); await q.waitForSelector('#onShow'); await q.screenshot({ path: `${process.env.SHOTS}/o-link.png`, fullPage: true });
      const n = await open({ raw: null }); await n.waitForTimeout(2000); await n.screenshot({ path: `${process.env.SHOTS}/o-intro.png` }); await q.context().close(); await n.context().close();
    }
    clean(p, 'pantallas'); await p.context().close();
  };

  T.pwa = async () => {
    const p = await hunter('instalada', { sw: 'allow' });
    await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(500);
    await p.reload(); await p.okAll(); await p.on_('mode', 'online'); await p.go('rankings'); await p.see(/Tu posición/); await p.waitForTimeout(500);
    const cached = await p.evaluate(async () => { const out = []; for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) out.push(r.url); return out; });
    check('el service worker no guarda nada de Supabase ni tokens', !cached.some((u) => u.startsWith('http://localhost:54321') || /token|code=/.test(u)), cached.filter((u) => /54321|token/.test(u)).join());
    check('ONLINE está en la caché de la app', cached.some((u) => /online-ui\.js/.test(u)) && cached.some((u) => /vendor\/supabase\.js/.test(u)));
    await p.context().setOffline(true); await p.reload(); await p.okAll();
    check('instalada y sin conexión: SOLO arranca', await p.evaluate(() => S.level === 32 && !!document.querySelector('[data-tab=status]')));
    await p.on_('mode', 'online');
    check('y ONLINE muestra lo último conocido', (await p.see(/OFFLINE/)) && (await p.see(/Datos de las/)), await p.text());
    await p.context().close();
  };

  // Only with NO_MAIL=1: the auth server confirms accounts by itself.
  T.nomail = async () => {
    const p = await open(); const before = await p.solo();
    await p.on_('mode', 'online'); await p.on_('auth', 'signup');
    check('avisa que la contraseña no se puede recuperar', await p.see(/no se puede recuperar/));
    await p.fill('#onEmail', 'directo@example.com'); await p.fill('#onPass', PASS); await p.submit('signup');
    await p.waitForSelector('#onUser'); check('crear cuenta entra al instante, sin correo', true);
    await p.fill('#onUser', 'directo'); await p.submit('profile'); await p.on_('link', 'first'); await p.waitForSelector('#otabs:not([hidden])');
    check('y vincula el Hunter sin tocar SOLO', JSON.stringify(await p.solo()) === JSON.stringify(before));
    await p.go('me'); await p.click('[data-fold=onacc] > summary'); await p.on_('signout'); await p.waitForSelector('[data-arg=signin]');
    await p.on_('auth', 'signup'); await p.fill('#onEmail', 'directo@example.com'); await p.fill('#onPass', 'otra-clave-99'); await p.submit('signup');
    check('un correo ya usado no crea otra cuenta', await p.see(/ya tiene una cuenta/));
    await p.on_('auth', 'signin'); check('no ofrece recuperar por correo', !/Olvidé/.test(await p.text()));
    await p.fill('#onEmail', 'directo@example.com'); await p.fill('#onPass', PASS); await p.submit('signin'); await p.waitForSelector('#otabs:not([hidden])');
    check('vuelve a entrar con su contraseña', true);
    clean(p, 'sin correos'); await p.context().close();
  };

  const names = Object.keys(T).filter((k) => (process.env.NO_MAIL ? k === 'nomail' : k !== 'nomail') && (!only.length || only.includes(k)));
  // `offline` and `rankings` cut the shared server, so they run alone at the end.
  const alone = names.filter((k) => k === 'offline' || k === 'rankings'), todo = names.filter((k) => !alone.includes(k));
  const one = async (k) => { const t0 = Date.now(); try { await T[k](); } catch (e) { const seen = []; for (const p of pages) if (!p.isClosed() && p.section === k) seen.push((await p.textContent('#app').catch(() => '')).replace(/\s+/g, ' ').slice(0, 500), p.errors.join()); check(`${k} terminó`, false, e.stack.slice(0, 700) + '\n   en pantalla: ' + seen.join('\n   ')); } if (process.env.TIMES) console.log(k, Date.now() - t0); };
  await Promise.all([0, 1, 2].map(async () => { while (todo.length) await one(todo.shift()); }));
  for (const k of alone) await one(k);
  await browser.close();
};
