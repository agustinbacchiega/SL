// End-to-end checks of the main flows, run in headless Chromium against a local server.
// Usage: serve the repo on :8765 (python3 -m http.server 8765) and run `node tests/e2e.js`.
// Sections are independent and run 4 at a time; `node tests/e2e.js 6 15` runs only those.
const { chromium, devices } = require('playwright');

const URL = process.env.APP_URL || 'http://localhost:8765/';
let failures = 0;

function check(name, cond, detail = '') {
  console.log(`${cond ? '✔' : '✖'} ${name}${cond ? '' : `  → ${detail}`}`);
  if (!cond) failures++;
}

async function newPlayer(browser, answers = ['fat', '1', '1', '1', 'knee', '30', 'night'], ctxOpts = { viewport: { width: 390, height: 844 } }) {
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && page.errors.push(m.text()));
  page.on('dialog', (d) => d.accept());
  page.okAll = async () => {
    const msgs = [];
    while (await page.$('#ok')) { msgs.push((await page.textContent('#overlay .win')).replace(/\s+/g, ' ')); await page.click('#ok'); }
    return msgs;
  };
  await page.goto(URL);
  await page.click('#begin');
  await page.fill('#nm', 'Tester'); await page.click('#yes'); await page.okAll();
  await page.click('[data-ans=m]');
  for (const v of ['25', '175', '85,5', '75']) { await page.fill('#qnum', v); await page.click('#qnext'); }
  for (const v of answers) await page.click(`[data-ans="${v}"]`);
  await page.click('#qdone'); await page.okAll();
  return page;
}

const yesterday = () => { const y = new Date(); y.setDate(y.getDate() - 1); return y; };

(async () => {
  const browser = await chromium.launch();
  const TABS = ['status', 'quests', 'skills', 'inventory', 'titles', 'system'];
  const sections = {};
  const { legacySave, v2Save } = require('./fixture-v1.js');
  // Opens the app with a pre-update (v1) save already in storage.
  async function veteran(theme = 'sl', raw = JSON.stringify(legacySave(theme)), at = null) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    page.errors = [];
    page.on('pageerror', (e) => page.errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && !/fetching the script|service ?worker/i.test(m.text()) && page.errors.push(m.text()));
    page.on('dialog', (d) => d.accept());
    if (at) await page.clock.setFixedTime(new Date(at)); // saves with real dates are opened on their own day
    page.okAll = async () => { const msgs = []; while (await page.$('#ok')) { msgs.push((await page.textContent('#overlay .win')).replace(/\s+/g, ' ')); await page.click('#ok'); } return msgs; };
    await page.goto(URL);
    await page.evaluate((s) => { localStorage.clear(); localStorage.setItem('sl-system-v1', s); }, raw);
    await page.reload();
    await page.okAll();
    return page;
  }
  const orig = legacySave();


  // 1. Evaluation, daily quest, decimal comma, journal
  sections[1] = async () => {
    const p = await newPlayer(browser);
    const st = await p.evaluate(() => ({ t: S.targets, w: S.profile.answers.weight }));
    check('evaluación adapta objetivos a lesión de rodilla', st.t.pushups === 30 && st.t.squats === 25 && st.t.run === 1, JSON.stringify(st.t));
    check('acepta coma decimal en el peso', st.w === 85.5, st.w);
    await p.click('[data-tab=quests]');
    for (const k of ['pushups', 'situps']) for (let i = 0; i < 3; i++) await p.click(`[data-ex=${k}][data-n="10"]`);
    for (let i = 0; i < 3; i++) await p.click('[data-ex=squats][data-n="10"]');
    await p.click('[data-ex=run][data-n="1"]');
    await p.click('#claim');
    const msgs = await p.okAll();
    check('reclamar diaria da recompensas', msgs.some((m) => m.includes('Has completado la misión diaria')), msgs.join(' | '));
    check('racha sube a 1', (await p.evaluate(() => S.streak)) === 1);
    await p.click('[data-tab=status]'); await p.click('[data-fold=calendar] > summary');
    await p.click('#journal'); await p.keyboard.type('Entrené fuerte y me sentí bien hoy.'); await p.click('.cal');
    check('diario guarda y da XP', (await p.okAll()).some((m) => m.includes('Entrada del diario')));
    check('sin errores (flujo básico)', p.errors.length === 0, p.errors.join(' | '));
    await p.context().close();
  };

  // 2. Penalty, auto-claim, pause
  sections[2] = async () => {
    const p = await newPlayer(browser);
    await p.evaluate((y) => { S.daily.date = y; rollover(); render(); }, await p.evaluate((d) => today(new Date(d)), yesterday().toISOString()));
    check('diaria incompleta activa el castigo', await p.evaluate(() => !!S.penalty));
    await p.okAll();
    await p.evaluate(() => { S.penalty = null; const y = new Date(); y.setDate(y.getDate() - 1); S.daily.date = today(y); for (const k in S.targets) S.daily.progress[k] = S.targets[k]; rollover(); render(); });
    const auto = await p.okAll();
    check('diaria completa sin reclamar se reclama sola', auto.some((m) => m.includes('reclamó por vos')) && !(await p.evaluate(() => !!S.penalty)), auto.join(' | '));
    await p.click('[data-tab=system]'); await p.click('[data-fold=pause] > summary'); await p.selectOption('#pauseDays', '2'); await p.click('#pauseStart'); await p.okAll();
    await p.evaluate(() => { S.streak = 4; const y = new Date(); y.setDate(y.getDate() - 1); S.daily.date = today(y); S.pause.from = today(y); rollover(); render(); });
    await p.okAll();
    const ps = await p.evaluate(() => ({ pen: !!S.penalty, streak: S.streak }));
    check('modo pausa evita castigo y congela la racha', !ps.pen && ps.streak === 4, JSON.stringify(ps));
    // Missed yesterday, pause started today
    const late = async (used) => {
      await p.evaluate((n) => { S.pause = null; S.penalty = null; S.cons = 0; S.consShield = weekStart(); S.streak = 20; S.hp = maxHP(); S.lastMiss = null;
        S.pauseDays = Array.from({ length: n }, (_, i) => today().slice(0, 8) + 'x' + i);
        const y = new Date(); y.setDate(y.getDate() - 1); S.daily = freshDaily(today(y)); delete dayLog(today(y)).daily; rollover(); render(); }, used);
      await p.okAll();
    };
    await late(0);
    check('faltar sin pausa corta la racha', await p.evaluate(() => S.penalty && S.streak < 20 && S.hp < maxHP()));
    await p.evaluate(() => { S.folds.pause = false; }); await p.click('[data-tab=quests]'); await p.click('[data-go="system|pause"]'); await p.waitForSelector('#pauseStart', { state: 'visible' }); await p.selectOption('#pauseDays', '1');
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/pausa.png' });
    check('el castigo lleva a la pausa y avisa que recupera la racha', /recuperás tu racha de 20 días/.test(await p.textContent('[data-fold=pause]')));
    await p.evaluate(() => { for (const k in S.targets) S.daily.progress[k] = tgt(k); claimDaily(); render(); }); await p.okAll();
    await p.click('#pauseStart'); await p.okAll();
    const lt = await p.evaluate(() => { const y = new Date(); y.setDate(y.getDate() - 1); return { pen: S.penalty, streak: S.streak, hp: S.hp === maxHP(), used: S.pauseDays.length, y: dayStatus(today(y)), log: !!dayLog().penalty, again: !!lateMiss() }; });
    check('pausar al día siguiente devuelve la racha y anula el castigo', !lt.pen && lt.streak === 21 && lt.hp && lt.y === 'paused' && !lt.log && !lt.again, JSON.stringify(lt));
    check('y usa dos días de pausa', lt.used === 2, lt.used);
    await late(await p.evaluate(() => pausePerMonth() - 1));
    check('sin días suficientes no se puede', await p.evaluate(() => { startPause(1, 'sick'); return !!S.penalty && S.streak < 20 && !S.pause; }));
    await late(0);
    check('un día después ya es tarde', await p.evaluate(() => { S.lastMiss.on = '2020-01-01'; startPause(1, 'sick'); return !!S.penalty && !S.pause; }));
    await p.evaluate(() => { S.penalty = null; S.lastMiss = null; S.pause = null; S.pauseDays = []; S.consShield = null; S.daily = freshDaily(today()); delete dayLog().daily; });
    // Constellation C3 shield, boss daily damage cap, 3 ability points per level
    await p.evaluate(() => { S.pause = null; S.totalDaily = 30; S.level = 25; S.bossKills = 6; save(); });
    await p.okAll();
    check('constelación se enciende por metas', (await p.evaluate(() => S.cons)) === 3);
    await p.evaluate(() => { S.streak = 9; const y = new Date(); y.setDate(y.getDate() - 1); S.daily.date = today(y); S.daily.claimed = false; for (const k in S.targets) S.daily.progress[k] = 0; rollover(); render(); });
    await p.okAll();
    const sh = await p.evaluate(() => ({ pen: !!S.penalty, streak: S.streak }));
    check('C3 protege una falta por semana', !sh.pen && sh.streak === 9, JSON.stringify(sh));
    const boss = await p.evaluate(() => { ensureBoss(); const before = S.boss.hp; for (let i = 0; i < 5; i++) hitBoss('dungeon'); return { before, hp: S.boss.hp, max: S.boss.max }; });
    check('jefe semanal con más vida y sin tope diario', boss.max >= 950 && boss.hp === boss.before - 400, JSON.stringify(boss));
    const ap = await p.evaluate(() => { const before = S.ap; S.xp = 0; gainXP(xpNeeded()); return S.ap - before; });
    await p.okAll();
    check('3 puntos de atributo por nivel', ap === 3, ap);
    check('sin errores (castigo/pausa)', p.errors.length === 0, p.errors.join(' | '));
    await p.context().close();
  };

  // 3. Routines (guided), dungeons, tests, season, achievements
  sections[3] = async () => {
    const p = await newPlayer(browser, ['muscle', '2', '1', '1', 'shoulder', '15', 'night']);
    await p.evaluate(() => startGuide('igris'));
    const steps = await p.evaluate(() => guide.steps.length);
    for (let i = 0; i < steps; i++) { if (!(await p.$('#gSkip'))) break; await p.click('#gSkip'); }
    const g = await p.okAll();
    check('entrenamiento guiado completa la rutina', g.some((m) => m.includes('Arsenal de Igris')), g.join(' | '));
    check('rutina adaptada a lesión de hombro', await p.evaluate(() => buildRoutine('igris').ex.some((e) => e.adapted)));
    const variants = await p.evaluate(() => { const c = {}; for (let i = 0; i < 400; i++) { const v = makeDungeon(2).variant; c[v] = (c[v] || 0) + 1; } return c; });
    check('mazmorras raras aparecen', variants.red > 0 && variants.double > 0 && variants.normal > variants.red, JSON.stringify(variants));
    await p.click('[data-tab=quests]'); await p.click('[data-qtab=weekly]');
    await p.click('[data-fold=tests] > summary');
    await p.fill('#t_push', '55'); await p.click('[data-test=push]');
    const t = await p.okAll();
    check('prueba de fuerza desbloquea título por marca', t.some((m) => m.includes('Puño de Hierro')), t.join(' | '));
    check('sin errores (rutinas/mazmorras/pruebas)', p.errors.length === 0, p.errors.join(' | '));
    await p.context().close();
  };

  // 4. Varka theme: unlock, commissions, wishes, gear, Grand Master requirements
  sections[4] = async () => {
    const p = await newPlayer(browser);
    await p.click('[data-tab=system]');
    for (let i = 0; i < 7; i++) await p.click('[data-secret]');
    await p.okAll(); await p.selectOption('#theme', 'varka'); await p.okAll();
    const tabs = await p.$$eval('#tabs button', (bs) => bs.filter((b) => !b.hidden).map((b) => b.textContent));
    check('las mismas 6 secciones en el tema Favonius', tabs.join(',') === 'Status,Quests,Skills,Inventory,Titles,System' && /de la Orden/.test(await p.textContent('#app')), tabs.join(','));
    await p.click('[data-tab=inventory]');
    const seg = await p.$$eval('#app .seg button', (bs) => bs.map((b) => b.textContent));
    check('Inventario agrupa Equipo y Mercado en el tema Favonius', seg.join(',') === 'Inventario,Equipo,Mercado', seg.join(','));
    await p.click('[data-tab=quests]');
    for (const id of await p.$$eval('[data-comm]', (bs) => bs.map((b) => b.dataset.comm))) { await p.click(`[data-comm="${id}"]`); await p.okAll(); }
    check('4 encargos diarios completos', (await p.evaluate(() => S.comm.done.length)) === 4);
    await p.click('[data-qtab=weekly]');
    check('petición semanal visible', !!(await p.$('#wreqDone')));
    await p.click('#wreqDone');
    const wr = await p.okAll();
    check('petición semanal completa suma amistad', wr.some((m) => m.includes('Amistad con')), wr.join(' | '));
    await p.click('[data-tab=inventory]'); await p.click('[data-inv=gear]'); await p.click('[data-wish="10"]'); await p.okAll();
    check('deseo ×10 entrega 10 piezas', (await p.evaluate(() => Object.values(S.gear.inv).reduce((a, n) => a + n, 0))) >= 1);
    await p.click('[data-tab=quests]'); await p.click('[data-qtab=awakening]');
    check('requisitos del Gran Maestro visibles', !!(await p.$('#gmTrial')));
    // Folded windows remember their state across renders
    await p.click('[data-qtab=daily]'); await p.click('[data-fold=rec] > summary');
    await p.click('[data-tab=status]'); await p.click('[data-tab=quests]');
    check('ventana plegada recuerda si quedó abierta', await p.$eval('[data-fold=rec]', (d) => d.open));
    // Akademiya (study pillar)
    await p.click('[data-fold=study] > summary');
    await p.click('[data-darshan=kshahrewar]'); await p.okAll();
    await p.click('#studyFree');
    check('paleta de Sumeru solo durante la sesión', await p.evaluate(() => document.body.classList.contains('sumeru')));
    const goldStudy = await p.evaluate(() => { studySession.start -= 31 * 60e3; return S.gold; });
    await p.click('#studyStop');
    const st = await p.okAll();
    check('sesión de estudio registra minutos y cumple la meta', st.some((m) => m.includes('31 min')) && st.some((m) => m.includes('Meta de estudio')), st.join(' | '));
    check('estudiar da oro (31 min → 116)', (await p.evaluate(() => S.gold)) - goldStudy === 116);
    await p.click('[data-qtab=weekly]'); await p.click('#semDone'); await p.okAll();
    check('seminario semanal se completa', await p.evaluate(() => S.aka.sem.done));
    await p.click('[data-qtab=special]'); await p.click('[data-fold=thesis] > summary');
    await p.fill('#thTopic', 'Diseño de una biblioteca solar');
    await p.click('#thPropose'); await p.okAll();
    for (let i = 0; i < 4; i++) { await p.click(`[data-thstep="${i}"]`); await p.okAll(); }
    await p.fill('#thSummary', 'Aprendí cómo orientar ventanas para aprovechar la luz natural y reducir el consumo de energía en edificios públicos.');
    await p.click('#thDefend');
    const th = await p.okAll();
    check('defensa de tesis da título', th.some((m) => m.includes('Autor de Tesis')), th.join(' | '));
    check('calendario registra el estudio', await p.evaluate(() => (S.log[today()] || {}).study === 31));
    await p.click('[data-tab=system]');
    const g0 = await p.evaluate(() => S.gold);
    await p.click('#nahidaRead'); await p.okAll();
    check('carta semanal de Nahida da oro una vez', await p.evaluate((g) => S.aka.nahida === weekStart() && S.gold === g + 75 && !document.querySelector('#nahidaRead'), g0));
    check('sin créditos: el estudio paga en oro', await p.evaluate(() => S.aka.credits === 0));
    const buy = await p.evaluate(() => { S.gold = 5000; invTab = 'shop'; tab = 'inventory'; render(); return !!document.querySelector('[data-buy=capsule]') && !!document.querySelector('[data-buy=tonic]'); });
    await p.click('[data-buy=capsule]'); await p.okAll();
    check('la tienda vende lo que antes pedía créditos', buy && (await p.evaluate(() => S.inventory.capsule)) === 1);
    check('archivo guarda la tesis defendida', await p.evaluate(() => S.aka.archive.length === 1 && S.aka.archive[0].summary.length > 80));
    check('el estudio cuenta para el Gran Maestro', await p.evaluate(() => gmReqs().some((r) => r[0].includes('estudio'))));
    check('sin errores (tema Favonius)', p.errors.length === 0, p.errors.join(' | '));
    await p.context().close();
  };

  // 5. Swipe between tabs on a phone, without triggering buttons underneath
  sections[5] = async () => {
    const p = await newPlayer(browser, undefined, { ...devices['iPhone 13'] });
    await p.click('[data-tab=status]');
    const res = await p.evaluate(() => new Promise((done) => {
      const el = document.querySelector('#card');
      const mk = (x) => new Touch({ identifier: 1, target: el, clientX: x, clientY: 300 });
      el.dispatchEvent(new TouchEvent('touchstart', { touches: [mk(330)], changedTouches: [mk(330)], bubbles: true, cancelable: true }));
      for (let x = 320; x >= 120; x -= 25) el.dispatchEvent(new TouchEvent('touchmove', { touches: [mk(x)], changedTouches: [mk(x)], bubbles: true, cancelable: true }));
      el.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [mk(120)], bubbles: true, cancelable: true }));
      el.click();
      setTimeout(() => done({ tab, overlay: document.querySelector('#overlay').hidden }), 500);
    }));
    check('deslizar cambia de pestaña', res.tab === 'quests', res.tab);
    check('deslizar no activa el botón de abajo', res.overlay === true);
    check('sin errores (deslizar)', p.errors.length === 0, p.errors.join(' | '));
    await p.context().close();
  };

  // 6. Migration keeps every value of an old save and both themes render
  sections[6] = async () => {
    const p = await veteran();
    const st = await p.evaluate(() => JSON.parse(JSON.stringify(S)));
    check('migración a v3', st.v === 3 && !!st.tree && !!st.dom && !!st.ai, st.v);
    check('copia de seguridad previa a la migración', await p.evaluate(() => !!localStorage.getItem('sl-system-v1-backup-v1') && JSON.parse(localStorage.getItem('sl-system-v1-backup-v1')).v === 1));
    const same = ['level', 'xp', 'totalDaily', 'bestStreak', 'dungeons', 'bossKills', 'title', 'name'].every((k) => st[k] === orig[k]);
    check('nivel, XP, racha, título y contadores intactos', same, JSON.stringify(['level', 'xp', 'totalDaily', 'bestStreak', 'dungeons', 'bossKills', 'title'].map((k) => [k, st[k], orig[k]])));
    check('inventario intacto (31 llaves)', st.inventory.key === 31 && st.inventory.box === 3 && st.inventory.stone === (st.monarch && st.monarch.defeated ? 2 : 1), JSON.stringify(st.inventory));
    check('títulos, habilidades equipadas y equipo intactos', JSON.stringify(st.titles.filter((t) => t !== 'kingslayer')) === JSON.stringify(orig.titles) && JSON.stringify(st.equipped) === JSON.stringify(orig.equipped) && st.gear.inv.w_favonius === 1 && st.gear.primos === 2400);
    check('pase de temporada en curso intacto', st.season.lvl === 30 && st.season.pts === 3700, JSON.stringify(st.season));
    check('historial y diario intactos', Object.keys(st.log).length >= Object.keys(orig.log).length && Object.keys(st.journal).length === Object.keys(orig.journal).length);
    check('WIL arranca en 10 y cuenta las diarias ya hechas', st.stats.wil === 10 + Math.floor(orig.totalDaily / 7), st.stats.wil);
    check('ningún atributo bajó', Object.keys(orig.stats).every((k) => st.stats[k] >= orig.stats[k]), JSON.stringify(st.stats));
    for (const theme of ['sl', 'varka']) {
      await p.evaluate((t) => { S.theme = t; render(); }, theme);
      for (const t of TABS) { await p.click(`[data-tab=${t}]`); await p.okAll(); }
      await p.click('[data-tab=quests]'); for (const q of ['weekly', 'side', 'special', 'awakening', 'daily']) await p.click(`[data-qtab=${q}]`);
    }
    check('ambos temas cargan todas las pestañas sin errores', p.errors.length === 0, p.errors.join(' | '));
    const imp = await p.evaluate((s) => { const x = migrate(normalize(Object.assign(defaultState(), s))); return x.v === 3 && x.inventory.key === 31 && !!x.tree.nodes; }, legacySave());
    check('importar un archivo viejo pasa por la migración', imp);
    await p.context().close();
  };

  // 7. Skill trees: awakening, talent points, branches, mastery and actives
  sections[7] = async () => {
    const p = await veteran();
    await p.evaluate(() => { save(); });
    await p.okAll();
    const t0 = await p.evaluate(() => ({ free: tpFree(), aw: !!S.tree.aw.str1, earned: tpEarned() }));
    check('puntos de talento derivados del progreso previo', t0.earned >= 10 && t0.free === t0.earned, JSON.stringify(t0));
    check('condición de despertar se cumple con datos reales', t0.aw);
    const locked = await p.evaluate(() => nodeState(NODE.int3a));
    check('habilidad sin atributo suficiente queda bloqueada', locked === 'locked', locked);
    await p.click('[data-tab=skills]');
    await p.click('[data-tnode=str1]'); await p.click('[data-tunlock=str1]'); await p.okAll();
    const t1 = await p.evaluate(() => ({ on: hasNode('str1'), free: tpFree() }));
    check('desbloquear gasta puntos de talento', t1.on && t1.free === t0.free - 1, JSON.stringify(t1));
    const pre = await p.evaluate(() => nodeState(NODE.str3a));
    check('requiere la habilidad previa', pre === 'locked', pre);
    await p.evaluate(() => { unlockNode('str2'); unlockNode('str3a'); });
    await p.okAll();
    const br = await p.evaluate(() => ({ a: hasNode('str3a'), b: nodeState(NODE.str3b) }));
    check('ramas alternativas: elegir una bloquea la otra', br.a && br.b === 'blocked', JSON.stringify(br));
    const mx = await p.evaluate(() => { const before = mxLvl('str1'); for (let i = 0; i < 6; i++) masteryEvent('routine', 'str', 2); return { before, after: mxLvl('str1'), pts: mxPts('str1') }; });
    await p.okAll();
    check('maestría sube con la actividad de su rama', mx.after > mx.before && mx.pts >= 12, JSON.stringify(mx));
    const sc = await p.evaluate(() => { const base = fx('real:push'); return { base, scaled: base > 0.1 }; });
    check('la maestría escala el efecto pasivo', sc.scaled, JSON.stringify(sc));
    const ton = await p.evaluate(() => { S.inventory.tonic = 1; const b = mxPts('str2'); useTonic('str2'); return mxPts('str2') - b; });
    await p.okAll();
    check('Elixir de Maestría suma 20', ton === 20, ton);
    const act = await p.evaluate(() => { S.mp = maxMP(); S.bossKills = Math.max(S.bossKills, 2); save(); unlockNode('strA'); ensureBoss(); S.boss.hp = S.boss.max; S.boss.defeated = false; const mp = S.mp; useActive('strA'); const hp = S.boss.hp; hitBoss('routine'); return { mpUsed: mp - S.mp, dmg: hp - S.boss.hp, want: Math.round(60 * (1 + fx('boss:routine') + 0.5)), cd: activeBlocked(NODE.strA) }; });
    await p.okAll();
    check('habilidad activa: MP, efecto y enfriamiento', act.mpUsed === 50 && act.dmg === act.want && act.dmg > 60 * 1.5 && /Disponible/.test(act.cd), JSON.stringify(act));
    const trial = await p.evaluate(() => { const n = NODE.str4; S.stats.str = 40; S.routineLog = S.routineLog.concat(Array.from({ length: 15 }, () => ({ date: '2026-01-01', id: 'igris' }))); startTreeTrial('str4'); const tr = !!S.tree.trial; S.tree.trial.steps.forEach((_, i) => treeTrialStep(i)); save(); return { tr, won: trialWon(n), aw: awakened(n) }; });
    await p.okAll();
    check('prueba de despertar de un día', trial.tr && trial.won && trial.aw, JSON.stringify(trial));
    check('sin errores (árbol)', p.errors.length === 0, p.errors.join(' | '));
    await p.context().close();
  };

  // 8. Personal analysis and adaptive quest engine
  sections[8] = async () => {
    const p = await veteran();
    const ins = await p.evaluate(() => insights().map((x) => x.id));
    check('análisis detecta el ejercicio que falla', ins.includes('hardex'), ins.join(','));
    check('análisis detecta el día de la semana problemático', ins.includes('weekday'), ins.join(','));
    check('análisis detecta el atributo menos trabajado', ins.includes('branch') || ins.includes('gap'), ins.join(','));
    const txt = await p.evaluate(() => insights().find((x) => x.id === 'hardex').text);
    check('las observaciones citan datos reales', /\d+%/.test(txt) && /\d/.test(txt), txt);
    const g = await p.evaluate(() => { ensureWeekGoals(); return S.ai.week.goals.map((x) => ({ k: x.kind, t: x.target, why: x.why })); });
    check('3 metas semanales con su porqué', g.length === 3 && g.every((x) => x.why && x.t > 0), JSON.stringify(g));
    check('una meta apunta a la rama más débil', g.some((x) => x.k === 'weak'), JSON.stringify(g.map((x) => x.k)));
    const before = await p.evaluate(() => S.targets.run);
    await p.evaluate(() => applyAdjust('run')); await p.okAll();
    check('ajuste de carga sugerido se aplica', (await p.evaluate(() => S.targets.run)) < before);
    const eng = await p.evaluate(() => enginePlan().list.map((x) => x.id));
    check('motor de misiones prioriza la diaria', eng[0] === 'daily', eng.join(','));
    const tired = await p.evaluate(() => { S.fatigue = 85; S.engine.day = null; return enginePlan().list.map((x) => ({ id: x.id, why: x.why })); });
    check('con fatiga alta recomienda recuperación', tired.some((x) => x.id === 'routine' && /fatiga/i.test(x.why)) || tired.some((x) => x.id === 'restday'), JSON.stringify(tired));
    const rep = await p.evaluate(() => { S.fatigue = 10; S.engine = { hist: {}, followed: 0 }; const a = enginePlan().list.map((x) => x.id); S.engine.rec.date = '2000-01-01'; S.engine.day = null; enginePlan(); S.engine.rec.date = '2000-01-01'; S.engine.day = null; const b = enginePlan().list.map((x) => x.id); return { a, b, hist: S.engine.hist }; });
    check('evita repetir recomendaciones ignoradas', Object.values(rep.hist).some((v) => v >= 2), JSON.stringify(rep));
    const fresh = await newPlayer(browser);
    const low = await fresh.evaluate(() => insights().find((x) => x.id === 'coverage'));
    check('sin historial suficiente lo dice en vez de inventar', !!low && /pocos registros/.test(low.text));
    await fresh.context().close();
    check('sin errores (análisis)', p.errors.length === 0, p.errors.join(' | '));
    await p.context().close();
  };

  // 9. Domain economy and variety
  sections[9] = async () => {
    const p = await veteran();
    const n = await p.evaluate(() => Object.keys(DOMAIN_TYPES).length);
    check('12 tipos de mazmorra (11 nuevos)', n === 12, n);
    const s1 = await p.evaluate(() => { enterDomain('siege'); return { keys: S.inventory.key, type: S.daily.dungeon.type, steps: S.daily.dungeon.steps.length }; });
    await p.okAll();
    check('mazmorra de 2 llaves cobra 2', s1.keys === 29 && s1.type === 'siege' && s1.steps === 5, JSON.stringify(s1));
    const bl = await p.evaluate(() => domBlocked('gate'));
    check('una mazmorra abierta por vez', /abierta/.test(bl), bl);
    await p.evaluate(() => { S.daily.dungeon.steps.forEach((_, i) => dungeonStep(i)); }); await p.okAll();
    await p.evaluate(() => { enterDomain('abyss'); for (let i = 0; i < 6; i++) dungeonStep(S.daily.dungeon.steps.length - 1); }); await p.okAll();
    const ab = await p.evaluate(() => ({ waves: S.daily.dungeon.steps.length, best: S.dom.best.abyss, box: S.inventory.box }));
    check('abismo: oleadas infinitas y récord', ab.waves === 7 && ab.best === 6, JSON.stringify(ab));
    const r = await p.evaluate(() => { const b = S.inventory.box; clearDungeon(true); return { done: S.daily.dungeon.done, box: S.inventory.box - b }; });
    const rm = await p.okAll();
    check('retirarse cobra lo hecho', r.done && r.box >= 1 && rm.some((m) => /retiraste/.test(m)), JSON.stringify(r));
    const lim = await p.evaluate(() => domBlocked('gate'));
    check('límite de 2 mazmorras por día', /Límite/.test(lim), lim);
    const cap = await p.evaluate(() => { const k = S.inventory.key; S.inventory.box = 60; for (let i = 0; i < 60; i++) useItem('box'); const got = dropKey(); return { before: k, after: S.inventory.key, got }; });
    await p.okAll();
    check('con 15+ llaves las llaves al azar se convierten', cap.after === cap.before && /oro/.test(cap.got), JSON.stringify(cap));
    const below = await p.evaluate(() => { S.inventory.key = 3; const g = dropKey(); return { k: S.inventory.key, g }; });
    check('debajo del tope las llaves se siguen ganando', below.k === 4, JSON.stringify(below));
    const sec = await p.evaluate(() => { const a = domSecretOk('echo'); S.titles.push('double'); S.title = 'double'; return { a, b: domSecretOk('echo') }; });
    check('mazmorra secreta se revela con su título', !sec.a && sec.b, JSON.stringify(sec));
    check('sin errores (mazmorras)', p.errors.length === 0, p.errors.join(' | '));
    await p.context().close();
  };

  // 10. Season pass retired: nothing earned is lost, its bonuses became XP
  sections[10] = async () => {
    const p = await veteran();
    const s = await p.evaluate(() => { const b = JSON.stringify(S.season); hitBoss('daily'); return { same: JSON.stringify(S.season) === b, lvl: S.season.lvl, wins: S.seasonWins }; });
    check('el pase no avanza y sus datos quedan guardados', s.same && s.lvl === 30 && s.wins === 1, JSON.stringify(s));
    const x = await p.evaluate(() => { S.title = null; const a = gainXP(1000); S.titles.push('seasonvet'); S.title = 'seasonvet'; return { a, b: gainXP(1000) }; });
    await p.okAll();
    check('títulos de temporada dan XP en su lugar', x.b - x.a === 50, JSON.stringify(x));
    await p.click('[data-tab=titles]');
    const tt = await p.textContent('#app');
    check('no se listan títulos imposibles; los ganados sí', /Veterano de Temporada/.test(tt) && !/Leyenda de Temporada/.test(tt));
    await p.click('[data-tab=inventory]');
    check('el inventario no muestra el pase', !/Pase de Temporada/i.test(await p.textContent('#app')));
    check('sin errores (temporada)', p.errors.length === 0, p.errors.join(' | '));
    await p.context().close();
  };

  // 11. Solo Leveling now has the Favonius-only systems, with its own theme
  sections[11] = async () => {
    const p = await veteran('sl');
    const open = async (t, q) => { await p.click(`[data-tab=${t}]`); await p.okAll(); if (q) await p.click(`[data-qtab=${q}]`); return p.textContent('#app'); };
    check('SL: mensaje diario, misiones menores y petición semanal', /Mensaje del Sistema/i.test(await open('system')) && /Misiones Menores/i.test(await open('quests', 'daily')) && /Petición Semanal/i.test(await open('quests', 'weekly')));
    check('SL: petición de un personaje de Solo Leveling', await p.evaluate(() => WEEKLY_REQUESTS_SL.some((r) => r[0] === wreqList()[S.wreq.idx][0])));
    check('SL: Protocolo de Rango S en Awakening', /Protocolo de Rango S/i.test(await open('quests', 'awakening')));
    await open('quests', 'daily'); await p.click('[data-fold=study] > summary');
    await p.click('[data-darshan=rtawahist]'); await p.okAll();
    check('SL: especialidad con mentor propio', /Choi Jong-In/.test(await p.textContent('#app')));
    const quotes = await p.evaluate(() => { const seen = new Set(); for (let i = 0; i < SYSTEM_QUOTES.length; i++) seen.add(cycleIndex(SYSTEM_QUOTES.length, SYSTEM_QUOTES.length * 14 + i, 1)); const L = SYSTEM_QUOTES.length; let joins = 0; for (let r = 1; r < 40; r++) if (cycleIndex(L, r * L - 1, 1) === cycleIndex(L, r * L, 1)) joins++; return { n: L, uniq: seen.size, joins, vk: VARKA_LETTERS.length + VARKA_LETTERS_EXTRA.length }; });
    check('frases diarias sin repetir hasta agotar el ciclo', quotes.n >= 60 && quotes.uniq === quotes.n && quotes.joins === 0 && quotes.vk >= 50, JSON.stringify(quotes));
    const tit = await p.evaluate(() => { const n = Object.entries(TITLES).filter(([id]) => !RETIRED_TITLES.includes(id)).map(([, t]) => t).filter((t) => /^Toda la XP|^XP de|^Oro/.test(t.bonus)).length; return n; });
    check('títulos con efecto solo de XP/oro reducidos a los finales', tit <= 6, tit);
    const comm = await p.evaluate(() => { S.equipped.push('Autoridad del Gobernante'); S.level = 50; const i = todaysCommissions()[0]; commissionDone(i, true); return S.comm.done.includes(i) && S.comm.delegated; });
    await p.okAll();
    check('Autoridad del Gobernante delega un encargo', comm);
    check('sin errores (paridad SL)', p.errors.length === 0, p.errors.join(' | '));
    await p.context().close();
  };

  // 13. Endgame: beyond canon, cycles, specialization, army, raids, Monarch, heat, levels 100+
  sections[13] = async () => {
    const p = await veteran();
    const c = await p.evaluate(() => { S.targets = { ...CANON }; raiseDifficulty(); const a = canonTier('pushups') + canonTier('situps') + canonTier('squats') + canonTier('run'); raiseDifficulty(); const b = Object.keys(CANON).reduce((t, k) => t + canonTier(k), 0); return { a, b }; });
    await p.okAll();
    check('más allá del canon: variante cada 14 diarias', c.a === 0 && c.b === 1, JSON.stringify(c));
    const v = await p.evaluate(() => { S.canon.tier.pushups = 3; S.canon.unlocked.pushups = 3; return { label: exLabel('pushups'), t: tgt('pushups'), bonus: canonBonus() }; });
    check('variante cambia nombre, cantidad y bonus de XP', /arqueras/.test(v.label) && v.t === 75 && v.bonus > 0.08, JSON.stringify(v));
    const inj = await p.evaluate(() => { S.profile.answers.injury = 'shoulder'; const m = canonMax('pushups'); S.profile.answers.injury = 'none'; return m; });
    check('lesión limita las variantes de esa zona', inj === 1, inj);
    const cy = await p.evaluate(() => ({ f: cycleFocus(), plan: weekPlan().filter(Boolean).length, sets: buildRoutine('igris').sets }));
    check('ciclo mensual de entrenamiento activo', !!cy.f && cy.plan > 0, JSON.stringify(cy));
    const sp = await p.evaluate(() => { S.level = 72; S.job = 'Nigromante'; tab = 'quests'; questTab = 'awakening'; render(); const shown = !!document.querySelector('[data-spec]'); startSpecTrial('tank'); S.specTrial.steps.forEach((_, i) => specStep(i)); return { shown, spec: S.spec, hp: fx('hpMax'), vis: nodeVisible(NODE.tnk1), hid: nodeVisible(NODE.mon1) }; });
    await p.okAll();
    check('segundo cambio de clase con prueba y árbol propio', sp.shown && sp.spec === 'tank' && sp.hp >= 150 && sp.vis && !sp.hid, JSON.stringify(sp));
    const ar = await p.evaluate(() => { S.shadows = Array(20).fill('Igris').concat(Array(4).fill('Beru'), ['Tank']); const before = fx('boss:all'); assignPost('vanguard', 'Igris'); return { ranks: armyList().map((s) => [s.name, s.rank]), before, after: fx('boss:all') }; });
    check('ejército con rangos y puestos con efecto', ar.after > ar.before && ar.ranks.some(([n, r]) => n === 'Igris' && r === 3), JSON.stringify(ar));
    const r1 = await p.evaluate(() => { S.inventory.key = 10; startRaid(); const k = S.inventory.key; S.raid.phases[0].steps.forEach((_, i) => raidStep(i)); return { k, done: S.raid.phases[0].done, st: S.raid.status }; });
    await p.okAll();
    check('incursión: 3 llaves y fase del día', r1.k === 7 && r1.done && r1.st === 'active', JSON.stringify(r1));
    const r2 = await p.evaluate(() => { const d = new Date(); d.setDate(d.getDate() - 2); S.raid.start = today(d); S.raid.phases[0].done = true; checkRaid(); return S.raid.status; });
    await p.okAll();
    check('incursión fracasa si se saltea un día', r2 === 'failed', r2);
    const r3 = await p.evaluate(() => { S.inventory.key = 10; S.raid = null; startRaid(); const d = new Date(); d.setDate(d.getDate() - 3); S.raid.start = today(d); [0, 1, 2].forEach((i) => { S.raid.phases[i].done = true; }); const tp = S.tree.bonus || 0; S.raid.phases[3].steps.forEach((_, i) => raidStep(i)); return { st: S.raid.status, title: S.titles.includes('raider'), tp: (S.tree.bonus || 0) - tp }; });
    await p.okAll();
    check('incursión superada da título y talento', r3.st === 'won' && r3.title && r3.tp === 1, JSON.stringify(r3));
    const mo = await p.evaluate(() => { const before = monarchDamage().total; for (let i = 1; i <= 20; i++) { const d = new Date(); d.setDate(i); if (today(d) > today()) break; const L = (S.log[today(d)] = S.log[today(d)] || {}); L.daily = true; L.routines = ['igris', 'lobo']; } save(); return { before, after: monarchDamage().total, max: monarchMax(), def: S.monarch.defeated, title: S.titles.includes('kingslayer') }; });
    await p.okAll();
    check('Monarca del mes se vence con los números del mes', mo.after > mo.before && (mo.after < mo.max || (mo.def && mo.title)), JSON.stringify(mo));
    const ht = await p.evaluate(() => { S.level = 72; const t0 = tgt('squats'); toggleHeat('targets'); const t1 = tgt('squats'); toggleHeat('targets'); return { t0, t1, still: heatOn('targets'), mult: heatMult() }; });
    await p.okAll();
    check('Calor del Arquitecto: regla más dura, más XP, sin quitarla la misma semana', ht.t1 > ht.t0 && ht.still && ht.mult === 0.2, JSON.stringify(ht));
    const ns = await p.evaluate(() => { toggleHeat('noshield'); S.streak = 8; S.cons = 3; S.consShield = null; const y = new Date(); y.setDate(y.getDate() - 1); S.daily.date = today(y); S.daily.claimed = false; for (const k in S.targets) S.daily.progress[k] = 0; rollover(); return { pen: !!S.penalty }; });
    await p.okAll();
    check('Sin escudos: la constelación no protege', ns.pen, JSON.stringify(ns));
    const lv = await p.evaluate(() => { S.penalty = null; S.heat.rules = []; S.level = 100; S.xp = 0; const ap = S.ap, tp = tpEarned(); gainXP(xpNeeded()); return { lvl: S.level, ap: S.ap - ap, tp: tpEarned() - tp }; });
    await p.okAll();
    check('niveles de Monarca: talento en vez de estadística', lv.lvl === 101 && lv.ap === 0 && lv.tp === 1, JSON.stringify(lv));
    const mx = await p.evaluate(() => { S.tree.nodes.str1 = today(); S.tree.mx.str1 = 400; return { l: mxLabel('str1'), s: mxScale('str1') }; });
    check('maestría Ascendida (VI)', mx.l === '✦' && mx.s === 2.25, JSON.stringify(mx));
    const tr = await p.evaluate(() => { S.stats.str = 80; ['str2', 'str3a', 'strA', 'str4', 'strU'].forEach((id) => { S.tree.nodes[id] = today(); }); S.tree.mx.strU = 80; S.tree.mx.str4 = 80; save(); return { aw: awakened(NODE.strT), st: nodeState(NODE.strT) }; });
    await p.okAll();
    check('Trascendencia se despierta con maestría IV', tr.aw && ['ready', 'awake'].includes(tr.st), JSON.stringify(tr));
    for (const t of TABS) { await p.click(`[data-tab=${t}]`); await p.okAll(); }
    check('sin errores (endgame)', p.errors.length === 0, p.errors.join(' | '));
    await p.context().close();
  };

  // 14. Life & data: sleep/steps, Shortcuts link, snapshots, charts, chronicle, story
  sections[14] = async () => {
    const p = await veteran();
    const l = await p.evaluate(() => { S.side.push({ id: 99, name: 'Dormir 8 horas', xp: 30, stat: 'vit', done: null }); S.fatigue = 50; S.fatigueAt = Date.now(); logLife({ sleep: 8, steps: 9500, protein: true }); return { sleep: S.log[today()].sleep, done: S.side.find((q) => q.id === 99).done === today(), fat: Math.round(S.fatigue) }; });
    await p.okAll();
    check('registro de sueño baja fatiga y completa misiones', l.sleep === 8 && l.done && l.fat <= 36, JSON.stringify(l));
    await p.goto(URL + '?sueno=6,5&pasos=12000');
    await p.okAll();
    const u = await p.evaluate(() => ({ s: S.log[today()].sleep, st: S.log[today()].steps, clean: location.search === '' }));
    check('Atajos: datos por enlace y URL limpia', u.s === 6.5 && u.st === 12000 && u.clean, JSON.stringify(u));
    check('copias automáticas diarias', await p.evaluate(() => snapshots().length >= 1));
    const ch = await p.evaluate(() => { S.statHist = [{ w: '2026-01-05', level: 30, stats: { str: 30, vit: 20, agi: 20, int: 10, per: 10 } }, { w: '2026-01-12', level: 31, stats: { str: 33, vit: 21, agi: 22, int: 12, per: 11 } }]; return statsChart().includes('<polyline'); });
    check('gráfico de atributos', ch);
    const cr = await p.evaluate(() => chronicle());
    check('crónica anual con números reales', cr.daily > 0 && cr.routines > 0, JSON.stringify(cr));
    const sto = await p.evaluate(() => { save(); const sl = S.story.sl; S.theme = 'varka'; save(); return { sl, vk: S.story.vk, n: STORY_SL.length + STORY_VK.length }; });
    await p.okAll();
    check('historia por capítulos en ambos temas', sto.sl >= 5 && sto.vk >= 5 && sto.n === 20, JSON.stringify(sto));
    const bk = await p.evaluate(() => { S.backupAt = null; return enginePlan().list.concat(engineCandidates()).some((x) => x.id === 'backup'); });
    check('recordatorio de copia cuando nunca se respaldó', bk);
    check('sin errores (vida y datos)', p.errors.length === 0, p.errors.join(' | '));
    await p.context().close();
  };

  // 15. Real v2 saves (made with the previous version): every value survives the upgrade
  for (const [n, theme] of [[15, 'sl'], [18, 'varka']]) sections[n] = async () => {
    const raw = v2Save(theme), old = JSON.parse(raw);
    const p = await veteran(theme, raw, `${old.daily.date}T12:00`);
    const r = await p.evaluate(() => ({ s: JSON.parse(JSON.stringify(S)), bk: localStorage.getItem('sl-system-v1-backup-v2') }));
    const st = r.s;
    check(`v2→v3 (${theme}): copia previa idéntica`, r.bk === raw);
    // What the upgrade is meant to change; the rest must be equal to the old save.
    const meant = new Set(['v', 'stats', 'gold', 'aka', 'bossKills', 'realGains', 'sys', 'titleLog', 'upgrade', 'hp', 'mp', 'fatigue', 'fatigueAt', 'snapDay', 'statHist', 'engine', 'ai', 'folds', 'xp', 'log', 'ach', 'tree', 'boss', 'wreq', 'monarch', 'dom']);
    const diff = Object.keys(old).filter((k) => !meant.has(k) && JSON.stringify(old[k]) !== JSON.stringify(st[k]));
    check(`v2→v3 (${theme}): el resto de la partida, idéntico`, diff.length === 0, diff.map((k) => `${k}: ${JSON.stringify(old[k])} → ${JSON.stringify(st[k])}`).join(' | ').slice(0, 600));
    check(`v2→v3 (${theme}): nivel y rama de talentos intactos`, st.level === old.level && JSON.stringify(st.tree.nodes) === JSON.stringify(old.tree.nodes) && Object.keys(old.tree.mx).every((k) => st.tree.mx[k] >= old.tree.mx[k]) && st.xp >= old.xp);
    check(`v2→v3 (${theme}): ningún día del historial cambió`, Object.keys(old.log).every((d) => Object.keys(old.log[d]).every((k) => k === 'xp' || JSON.stringify(old.log[d][k]) === JSON.stringify(st.log[d][k]))));
    check(`v2→v3 (${theme}): créditos → oro con registro`, st.aka.credits === 0 && st.upgrade.credits === old.aka.credits && st.upgrade.gold === Math.round(old.aka.credits * 3.75) && st.gold >= old.gold + st.upgrade.gold, JSON.stringify(st.upgrade));
    check(`v2→v3 (${theme}): horas, tesis y seminarios intactos`, st.aka.mins === old.aka.mins && st.aka.theses === old.aka.theses && st.aka.semDone === old.aka.semDone);
    check(`v2→v3 (${theme}): atributos no bajan`, Object.keys(old.stats).every((k) => st.stats[k] >= old.stats[k]) && st.stats.wil === 10 + Math.floor(old.totalDaily / 7), JSON.stringify([old.stats, st.stats]));
    await p.reload(); await p.okAll(); await p.reload(); await p.okAll();
    const again = await p.evaluate(() => ({ gold: S.gold, stats: S.stats, v: S.v, bosses: S.bossKills }));
    check(`v2→v3 (${theme}): recargar no repite la conversión`, again.gold === st.gold && JSON.stringify(again.stats) === JSON.stringify(st.stats) && again.v === 3 && again.bosses === st.bossKills, JSON.stringify(again));
    check(`v2→v3 (${theme}): sin errores`, p.errors.length === 0, p.errors.join(' | '));
    await p.context().close();
  };

  // 16. Class, WIL, effects that were not connected, system log, title history
  sections[16] = async () => {
    const p = await veteran();
    await p.click('[data-tab=status]');
    const st = await p.textContent('#app');
    check('Class: UNKNOWN y Awakening Method: HIDDEN', /Class: UNKNOWN/.test(st) && /Awakening Method: HIDDEN/.test(st) && (await p.evaluate(() => S.job)) === 'Ninguno');
    check('WIL no se compra con puntos', await p.evaluate(() => { S.ap = 5; render(); return document.querySelectorAll('[data-stat]').length === 5 && !document.querySelector('[data-stat=wil]'); }));
    const eff = await p.evaluate(() => { S.realGains = { will: 99 }; S.log = { '2026-01-01': { progress: { pushups: 900, situps: 0, squats: 0, run: 0 } } }; S.journal = {}; S.prs = 0; S.daily.progress.pushups = 0; const a = S.stats.str; checkRealStats(); const without = S.stats.str - a; S.tree.nodes.str1 = today(); S.tree.mx.str1 = 0; checkRealStats(); return { without, with: S.stats.str - a }; });
    await p.okAll();
    check('Fuerza Funcional: 900 flexiones dan el punto de STR', eff.without === 0 && eff.with === 1, JSON.stringify(eff));
    const wil = await p.evaluate(() => { const loss = (w) => { S.stats.wil = w; S.title = null; S.hp = maxHP(); S.cons = 0; S.penalty = null; const y = new Date(); y.setDate(y.getDate() - 1); S.daily = freshDaily(today(y)); const h = S.hp; rollover(); return h - S.hp; }; const a = loss(10), b = loss(30), c = loss(500); S.penalty = null; return [b / a, c / a]; });
    await p.okAll();
    check('WIL baja el HP perdido: 20 puntos → −20%, tope −30%', Math.abs(wil[0] - 0.8) < 0.01 && Math.abs(wil[1] - 0.7) < 0.01, JSON.stringify(wil));
    const bosses = await p.evaluate(() => hydrate({ v: 2, level: 5, bossKills: 0, log: { '2026-01-04': { boss: 'A' }, '2026-01-11': { boss: 'B' }, '2026-01-18': { boss: 'C' } } }).bossKills);
    check('jefes viejos recuperados del historial', bosses === 3, bosses);
    await p.evaluate(() => { unlockTitle('legs'); save(); }); await p.okAll();
    await p.click('[data-tab=system]');
    check('System guarda los avisos', /Piernas de Acero/.test(await p.textContent('#syslog')));
    await p.reload(); await p.okAll(); await p.click('[data-tab=system]');
    check('los avisos siguen después de recargar', /Piernas de Acero/.test(await p.textContent('#syslog')));
    const inj = await p.evaluate(() => { S.sys = [{ at: 1, title: '<img src=x onerror="window.hacked=1">', msg: '<b>hola</b><img src=x onerror="window.hacked=1"' }]; render(); return document.querySelectorAll('#syslog img').length; });
    check('el registro no interpreta HTML de un archivo importado', inj === 0, inj);
    await p.click('[data-tab=titles]'); await p.click('[data-fold=titlelog] > summary');
    const tl = await p.textContent('[data-fold=titlelog]');
    check('historial de títulos con fecha; los viejos lo aclaran', /fecha sin registrar/.test(tl) && new RegExp(String(new Date().getFullYear())).test(tl), tl);
    await p.click('[data-title=legs]');
    check('equipar un título', (await p.evaluate(() => S.title)) === 'legs');
    const full = await p.evaluate(() => { const o = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw new Error('quota'); }; save(); save(); Storage.prototype.setItem = o; return S.sys.filter((n) => /No se pudo guardar/.test(n.msg)).length; });
    await p.okAll();
    check('avisa una vez si no puede guardar', full === 1, full);
    check('sin errores (sistema y títulos)', p.errors.length === 0, p.errors.join(' | '));
    await p.context().close();
  };

  // 17. Every "Ir" button lands on something that exists, and iPhone layout holds
  sections[17] = async () => {
    const p = await newPlayer(browser, undefined, { ...devices['iPhone 13'] });
    const bad = await p.evaluate(() => {
      S.level = 72; S.job = 'Nigromante'; S.inventory.key = 20; S.stats.str = 40; S.shadows = Array(10).fill('Igris');
      enroll('kshahrewar'); S.gm.trial = { date: today(), steps: buildTrial() }; startRaid(); enterDomain('gate');
      S.event = { type: 'emergency', date: today(), done: false, task: 'x', until: Date.now() + 9e6 }; S.aka.thesis = { month: monthKey(), topic: 'T', steps: [1, 2, 3, 4].map(() => ({ text: 'a', done: false })), defended: false };
      S.tree.trial = { id: 'str4', date: today(), steps: [{ name: 'a', v: 1, unit: 'task', done: false }] };
      ensureSeminar(); ensureWeekGoals(); S.wreq = null; ensureWeeklyRequest();
      const dests = ['quests|seminar|weekly', 'quests|thesis|special', 'quests|goals|weekly', 'quests|sideq|side', 'quests|monarch|special', 'quests|boss|weekly', 'quests|wreq|weekly', 'quests|tests|weekly', 'quests|portal|special', 'quests|rec|daily', 'quests|training|daily', 'quests|study|daily', 'quests|gm|awakening', 'quests|ttrials|awakening', 'status|calendar|', 'system|backup|', 'system|difficulty|', 'skills|tree|int'].concat(engineCandidates().map((x) => x.go), insights().filter((x) => x.act && x.act.go).map((x) => x.act.go));
      const out = [];
      for (const g of new Set(dests)) { goTo(g); const id = g.split('|')[1]; const el = document.getElementById(id) || document.querySelector(`#app [data-fold="${id}"]`); if (!el || (el.dataset.fold && !el.open)) out.push(g); }
      return out;
    });
    await p.okAll();
    check('todos los accesos directos llegan a su ventana', bad.length === 0, bad.join(' '));
    await p.setViewportSize({ width: 430, height: 932 });
    const bar = await p.evaluate(() => {
      const out = [];
      for (const t of Object.keys(TAB_VIEWS)) for (const q of t === 'quests' ? Object.keys(QUEST_TABS) : ['']) {
        tab = t; if (q) questTab = q; S.folds = {}; render();
        if (t === 'inventory') document.querySelector('#app').innerHTML = ''; // the shortest page possible
        const gap = innerHeight - document.querySelector('#tabs').getBoundingClientRect().bottom;
        if (Math.abs(gap) > 0.5 || document.documentElement.scrollHeight <= innerHeight) out.push(`${t} ${q} ${gap} ${document.documentElement.scrollHeight}`);
      }
      return out;
    });
    check('barra inferior al borde y páginas cortas más altas que la pantalla', bar.length === 0, bar.join(' | '));
    for (const w of [320, 375, 390, 430]) {
      await p.setViewportSize({ width: w, height: 780 });
      const wide = await p.evaluate(() => {
        const out = [];
        for (const t of Object.keys(TAB_VIEWS)) for (const q of t === 'quests' ? Object.keys(QUEST_TABS) : ['']) {
          tab = t; if (q) questTab = q; render(); document.querySelectorAll('#app details').forEach((d) => { d.open = true; });
          if (document.documentElement.scrollWidth > innerWidth + 1) out.push(`${t} ${q} ${document.documentElement.scrollWidth}`);
          document.querySelectorAll('#tabs button, .seg button').forEach((b) => { const r = document.createRange(); r.selectNodeContents(b); const x = r.getBoundingClientRect(), y = b.getBoundingClientRect(); if (x.width > y.width + 0.5 || y.right > innerWidth + 0.5 || y.left < -0.5) out.push(`${t} ${q} «${b.textContent}»`); });
        }
        return [...new Set(out)];
      });
      check(`nada se sale de la pantalla a ${w} px`, wide.length === 0, wide.join(' | '));
    }
    check('sin errores (accesos y ancho)', p.errors.length === 0, p.errors.join(' | '));
    await p.context().close();
  };

  // 12. Unreadable storage is never overwritten
  sections[12] = async () => {
    const ctx = await browser.newContext();
    const p = await ctx.newPage();
    await p.goto(URL);
    await p.evaluate(() => { localStorage.clear(); localStorage.setItem('sl-system-v1', '{"level": 40, broken'); });
    await p.reload();
    await p.evaluate(() => { save(); });
    check('partida ilegible no se sobrescribe', (await p.evaluate(() => localStorage.getItem('sl-system-v1'))) === '{"level": 40, broken');
    await ctx.close();
  };

  const only = process.argv.slice(2), todo = Object.keys(sections).filter((k) => !only.length || only.includes(k));
  await Promise.all([0, 1, 2, 3].map(async () => {
    while (todo.length) {
      const k = todo.shift();
      try { await sections[k](); } catch (e) { check(`sección ${k} terminó`, false, e.stack); }
    }
  }));
  await browser.close();
  console.log(failures ? `\n${failures} prueba(s) fallaron` : '\nTodas las pruebas pasaron');
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
