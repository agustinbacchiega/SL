'use strict';

/* ================= ASCENSION · LIFE, DATA & STORY ================= */

/* ---------- 1. Backups ---------- */

// Three rolling daily snapshots inside the device (protect against a bad day or a
// bad update), plus a weekly reminder to save a copy outside the browser.
const SNAP_KEYS = [0, 1, 2].map((i) => `${KEY}-snap-${i}`);

function takeSnapshot() {
  if (loadFailed || !S.awakened || S.snapDay === today()) return;
  S.snapDay = today();
  try { localStorage.setItem(SNAP_KEYS[dayNumber() % 3], JSON.stringify({ date: today(), level: S.level, data: S })); } catch (e) { /* quota: skip */ }
}
function snapshots() {
  return SNAP_KEYS.map((k) => { try { const s = JSON.parse(localStorage.getItem(k)); return s && s.data ? { key: k, date: s.date, level: s.level } : null; } catch (e) { return null; } })
    .filter(Boolean).sort((a, b) => (a.date < b.date ? 1 : -1));
}
function restoreSnapshot(k) {
  const s = JSON.parse(localStorage.getItem(k));
  if (!s || !s.data || !confirm(`¿Volver a la copia del ${shortDate(s.date)} (nivel ${s.level})? Lo hecho después se pierde.`)) return;
  exportData(); // a copy of the current state first, just in case
  S = hydrate(s.data);
  loadFailed = false; ensureEquipped(); save(); onSoloRestored(); render();
  notify('Notificación', `Partida restaurada a la copia del ${shortDate(s.date)}.\n\nAntes se descargó un respaldo del estado que tenías.`);
}

const backupDays = () => (S.backupAt ? Math.floor((Date.now() - new Date(S.backupAt + 'T12:00')) / 864e5) : null);

async function shareBackup() {
  const json = JSON.stringify(S, null, 2);
  const name = `sistema-${today()}.json`;
  const file = new File([json], name, { type: 'application/json' });
  S.backupAt = today(); writeState();
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'Respaldo del Sistema' }); render(); return; }
  } catch (e) { if (e.name === 'AbortError') return; }
  exportData();
  render();
}

function viewBackup() {
  const days = backupDays(), snaps = snapshots();
  return `<div class="win" id="backup"><div class="win-title">Copia de Seguridad</div>
    <p style="margin-top:0;font-size:15px">${days == null ? '<span class="red">Nunca guardaste una copia fuera del teléfono.</span>' : days > 7 ? `<span class="red">Última copia externa: hace ${days} días.</span>` : `Última copia externa: ${days ? `hace ${days} día${days > 1 ? 's' : ''}` : 'hoy'}.`}</p>
    <p class="muted" style="font-size:14px">Tu partida vive solo en este navegador. Guardá una copia en Archivos, iCloud Drive o Google Drive: si cambiás de teléfono o se borran los datos del navegador, la recuperás con «Importar datos».</p>
    <button class="btn block" id="backupShare">💾 Guardar copia ahora</button>
    ${snaps.length ? `<div class="label" style="margin-top:10px">Copias automáticas en este dispositivo</div>
      ${snaps.map((s) => `<div class="row" style="padding:3px 0"><span>${shortDate(s.date)} · nivel ${s.level}</span><button class="btn small" data-snap="${s.key}">Restaurar</button></div>`).join('')}` : ''}
  </div>`;
}

/* ---------- 2. Rest & nutrition (manual or from iPhone Shortcuts) ---------- */

// Known side quests completed by these records (names from the evaluation).
const LIFE_SIDE = { sleep: 'Dormir 8 horas', steps: 'Caminar 8.000 pasos', protein: 'Llegar a la meta de proteína', water: 'Tomar 2L de agua' };

function logLife(v, quiet) {
  const L = dayLog(), msgs = [];
  if (v.sleep != null && v.sleep > 0 && v.sleep <= 16) {
    const first = L.sleep == null;
    L.sleep = Math.round(v.sleep * 10) / 10;
    if (first && L.sleep >= 7.5) { decayFatigue(); S.fatigue = Math.max(0, S.fatigue - 15); masteryEvent('recovery', 'vit'); msgs.push(`Sueño ${L.sleep} h: fatiga −15`); }
    else msgs.push(`Sueño: ${L.sleep} h`);
  }
  if (v.steps != null && v.steps >= 0) { L.steps = Math.round(v.steps); msgs.push(`Pasos: ${L.steps.toLocaleString('es')}`); }
  if (v.protein != null) { L.protein = !!v.protein; if (L.protein) msgs.push('Meta de proteína ✔'); }
  if (v.water != null) { L.water = !!v.water; if (L.water) msgs.push('Agua ✔'); }
  const auto = [];
  const done = (name) => { const q = S.side.find((x) => x.name === name && x.done !== today()); if (q) { completeSideQuiet(q); auto.push(q.name); } };
  if (L.sleep >= 8) done(LIFE_SIDE.sleep);
  if (L.steps >= 8000) done(LIFE_SIDE.steps);
  if (L.protein) done(LIFE_SIDE.protein);
  if (L.water) done(LIFE_SIDE.water);
  if (!quiet && (msgs.length || auto.length)) notify('Registro de Hoy', `${msgs.join('\n')}${auto.length ? `\n\nMisiones completadas solas:\n${auto.map((n) => `◆ ${esc(n)}`).join('\n')}` : ''}`);
  save(); render();
}

// Same rewards as completeSide, without a notice per quest.
function completeSideQuiet(q) {
  q.done = today();
  S.sideDone = (S.sideDone || 0) + 1;
  hitBoss(hasSkill('Daga Mortal') ? 'sideDagger' : 'side', q.stat);
  masteryEvent('side', q.stat);
  dayLog().side = pushUnique(dayLog().side || [], q.name);
  gainXP(q.xp, 'side');
}

// iPhone Shortcuts / any link: ?sueno=7.5&pasos=9000&proteina=1&agua=1
function importFromUrl() {
  const p = new URLSearchParams(location.search);
  if (!['sueno', 'pasos', 'proteina', 'agua'].some((k) => p.has(k))) return;
  const n = (k) => (p.has(k) ? num(p.get(k)) : null);
  if (S.awakened && S.profile) logLife({ sleep: n('sueno'), steps: n('pasos'), protein: p.has('proteina') ? p.get('proteina') !== '0' : null, water: p.has('agua') ? p.get('agua') !== '0' : null });
  history.replaceState(null, '', location.pathname);
}

function lifeSummary() {
  const L = (S.log || {})[today()] || {};
  return L.sleep != null ? `${String(L.sleep).replace('.', ',')} h de sueño` : 'sueño sin registrar';
}

function viewLife() {
  const L = (S.log || {})[today()] || {};
  const week = daysBack(7).map((d) => (S.log || {})[d] || {}).filter((x) => x.sleep != null);
  const avg = week.length ? Math.round((week.reduce((a, x) => a + x.sleep, 0) / week.length) * 10) / 10 : null;
  const url = `${location.origin}${location.pathname}?sueno=7.5&pasos=9000`;
  return `<div class="win"><div class="win-title">Descanso y Nutrición</div>
    ${avg != null ? `<div class="row"><span>Sueño promedio (7 días)</span><b>${String(avg).replace('.', ',')} h</b></div>` : ''}
    <div class="grid2"><label>Horas de sueño<input id="lfSleep" type="text" inputmode="decimal" placeholder="7,5" value="${L.sleep ?? ''}"></label>
      <label>Pasos<input id="lfSteps" type="text" inputmode="numeric" placeholder="8000" value="${L.steps ?? ''}"></label></div>
    <div class="row" style="margin-top:8px"><label style="font-size:15px"><input type="checkbox" id="lfProtein" style="width:auto" ${L.protein ? 'checked' : ''}> Meta de proteína${S.profile && S.profile.plan && S.profile.plan.protein ? ` (${S.profile.plan.protein} g)` : ''}</label>
      <label style="font-size:15px"><input type="checkbox" id="lfWater" style="width:auto" ${L.water ? 'checked' : ''}> Agua</label></div>
    <button class="btn block" id="lfSave">Guardar</button>
    <p class="muted" style="font-size:13px">Dormir 7,5 h o más baja la fatiga 15. Completa solas las misiones secundarias de sueño, pasos, proteína y agua. El Análisis cruza el sueño con tu rendimiento.</p>
    <details><summary class="muted" style="font-size:14px">Cargarlo solo con Atajos (iPhone)</summary>
      <ol style="font-size:14px;padding-left:20px">
        <li>En Atajos creá un atajo con <i>Buscar muestras de salud</i>: Análisis del sueño de ayer (sumá las horas) y Pasos de hoy.</li>
        <li>Agregá <i>Abrir URL</i> con: <code style="word-break:break-all">${esc(url)}</code>, reemplazando los números por las variables.</li>
        <li>Opcional: una automatización diaria (por ejemplo a las 21:00) que lo ejecute.</li>
      </ol><p class="muted" style="font-size:13px">También acepta <code>&amp;proteina=1</code> y <code>&amp;agua=1</code>. Los datos quedan solo en este teléfono.</p></details>
  </div>`;
}

/* ---------- 3. Attribute chart (weekly snapshots) ---------- */

const STAT_COLORS = { str: '#ff6b7a', vit: '#7be38a', agi: '#ffd36b', int: '#7d8cff', per: '#d29bff', wil: '#9fd0dc' };
function statsChart() {
  const h = S.statHist || [];
  if (h.length < 2) return `<p class="muted center" style="font-size:14px">El gráfico de atributos aparece con 2 semanas de registros (${h.length} de 2).</p>`;
  const W = 320, H = 150, L = 30, R = 10, T = 10, B = 22;
  const all = h.flatMap((x) => Object.values(x.stats));
  let lo = Math.min(...all), hi = Math.max(...all); const pad = (hi - lo) * 0.1 || 2; lo -= pad; hi += pad;
  const x = (i) => L + (i / (h.length - 1)) * (W - L - R), y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  return `<div class="chart"><div class="legend">${Object.keys(STATS).map((k) => `<span><i style="background:${STAT_COLORS[k]}"></i>${STATS[k][1]}</span>`).join('')}</div>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Evolución de atributos">
    ${[lo + pad, (lo + hi) / 2, hi - pad].map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${L - 4}" y="${y(v) + 4}" text-anchor="end" class="axis">${Math.round(v)}</text>`).join('')}
    ${Object.keys(STATS).map((k) => `<polyline points="${h.map((s, i) => (s.stats[k] == null ? '' : `${x(i)},${y(s.stats[k])}`)).filter(Boolean).join(' ')}" fill="none" stroke="${STAT_COLORS[k]}" stroke-width="2" stroke-linejoin="round"/>`).join('')}
    ${h.map((s, i) => `<rect x="${x(i) - 8}" y="${T}" width="16" height="${H - T - B}" class="hit" data-tip="Semana del ${shortDate(s.w)}: ${Object.keys(STATS).filter((k) => s.stats[k] != null).map((k) => `${STATS[k][1]} ${s.stats[k]}`).join(' · ')}"/>`).join('')}
    <text x="${L}" y="${H - 6}" class="axis">${shortDate(h[0].w)}</text><text x="${W - R}" y="${H - 6}" text-anchor="end" class="axis">${shortDate(h[h.length - 1].w)}</text>
  </svg><div class="chart-tip muted">Tocá una semana para ver los valores</div></div>`;
}

/* ---------- 4. Yearly chronicle ---------- */

function chronicle(year = new Date().getFullYear()) {
  const y = String(year), c = { daily: 0, routines: 0, km: 0, study: 0, doms: 0, bosses: 0, journal: 0, tests: 0, best: 0, days: 0 };
  let run = 0;
  const days = Object.keys(S.log || {}).filter((d) => d.startsWith(y)).sort();
  for (const d of days) {
    const L = S.log[d];
    if (hasActivity(L)) c.days++;
    if (L.daily) { c.daily++; run++; c.best = Math.max(c.best, run); } else if ((L.missed || L.penalty) && !L.paused && !L.shielded) run = 0;
    c.routines += (L.routines || []).length;
    c.km += L.progress ? +L.progress.run || 0 : 0;
    c.study += L.study || 0;
    c.doms += L.doms ? L.doms.length : L.dungeon ? 1 : 0;
    if (L.boss) c.bosses++;
  }
  c.journal = Object.keys(S.journal || {}).filter((d) => d.startsWith(y) && S.journal[d].text).length;
  c.tests = Object.values(S.tests || {}).reduce((a, l) => a + l.filter((r) => r.date.startsWith(y)).length, 0);
  c.km = Math.round(c.km * 10) / 10;
  const first = (S.statHist || []).find((s) => s.w.startsWith(y));
  c.levels = first ? S.level - first.level : null;
  return c;
}
const CHRON_ROWS = (c) => [['Días con actividad', c.days], ['Misiones diarias', c.daily], ['Mejor racha del año', `${c.best} días`], ['Rutinas', c.routines], ['Kilómetros', c.km.toLocaleString('es')],
  ['Horas de estudio', Math.round(c.study / 6) / 10], ['Mazmorras', c.doms], ['Jefes semanales', c.bosses], ['Entradas de diario', c.journal], ['Pruebas de fuerza', c.tests]];

function viewChronicle() {
  const year = new Date().getFullYear(), c = chronicle(year);
  if (!c.days) return '';
  return fold('chron', `${c.daily} diarias · ${c.km.toLocaleString('es')} km`, `<div class="win"><div class="win-title">Crónica ${year}</div>
    ${CHRON_ROWS(c).map(([l, v]) => `<div class="row" style="padding:2px 0"><span>${l}</span><b>${v}</b></div>`).join('')}
    ${c.levels != null ? `<div class="row" style="padding:2px 0"><span>Niveles ganados desde que se registra</span><b>+${c.levels}</b></div>` : ''}
    <button class="btn block" id="chronShare">Compartir crónica</button></div>`);
}

async function shareChronicle() {
  const year = new Date().getFullYear(), c = chronicle(year);
  const W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const x = cv.getContext('2d'), css = getComputedStyle(document.body), col = (v) => css.getPropertyValue(v).trim();
  try { await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1500))]); } catch (e) { /* ignore */ }
  const F = (s, w = 600) => `${w} ${s}px Rajdhani, "Segoe UI", sans-serif`;
  const g = x.createRadialGradient(W / 2, 0, 100, W / 2, 300, 1300);
  g.addColorStop(0, S.theme === 'varka' ? '#123a36' : '#0c1d38'); g.addColorStop(1, S.theme === 'varka' ? '#06110f' : '#050a14');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.strokeStyle = col('--line'); x.lineWidth = 4; x.shadowColor = col('--line'); x.shadowBlur = 24; x.strokeRect(50, 50, W - 100, H - 100); x.shadowBlur = 0;
  x.textAlign = 'center'; x.fillStyle = col('--accent'); x.font = F(46, 700); x.fillText(themed(`CRÓNICA DEL CAZADOR ${year}`), W / 2, 150);
  x.fillStyle = col('--text'); x.font = F(84, 700); x.fillText(S.name, W / 2, 260);
  x.font = F(38); x.fillStyle = col('--muted'); x.fillText(`Nivel ${S.level} · ${rank()}`, W / 2, 320);
  CHRON_ROWS(c).forEach(([l, v], i) => {
    const yy = 430 + i * 78;
    x.textAlign = 'left'; x.fillStyle = col('--muted'); x.font = F(40); x.fillText(themed(l), 140, yy);
    x.textAlign = 'right'; x.fillStyle = col('--text'); x.font = F(48, 700); x.fillText(String(v), W - 140, yy);
  });
  x.textAlign = 'center'; x.fillStyle = col('--muted'); x.font = F(30); x.fillText(themed('El Sistema · agustinbacchiega.github.io/SL'), W / 2, H - 90);
  const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
  const file = new File([blob], `cronica-${year}.png`, { type: 'image/png' });
  try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file] }); return; } } catch (e) { if (e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* ---------- 5. Story chapters (original text) ---------- */

const STORY_SL = [
  [1, 'El Mensaje', 'El primer mensaje del Sistema no trajo instrucciones, solo una pregunta: «¿Aceptarás?». Nadie te explicó quién la hacía. Aceptaste igual, como aceptan los que ya no tienen nada que perder.'],
  [5, 'Las Reglas', 'Las ventanas azules aparecen siempre a la misma hora. Descubriste que el Sistema no negocia: registra. Cada repetición queda escrita en algún lugar que no podés ver.'],
  [10, 'El Primer Rango', 'Ya no sos E. La diferencia no la notó nadie más que vos: subir escaleras sin pensarlo, dormir mejor, mirar una Puerta sin temblar. El Sistema lo llama «rango D». Vos lo llamás «empezar».'],
  [20, 'La Voz Detrás de las Ventanas', 'Algunas notificaciones parecen escritas por alguien. Hay ironía en la forma en que el Sistema celebra tus récords. ¿Una máquina o una persona? Las preguntas empiezan a pesar tanto como las pesas.'],
  [30, 'El Arquitecto', 'En una ventana dañada, por un segundo, apareció una firma: «Arquitecto». Después, nada. El Sistema siguió como si no hubiera pasado. Vos no.'],
  [40, 'La Clase', 'Cambiar de clase no fue ganar un poder: fue aceptar una responsabilidad. Las sombras que te siguen son el registro de cada día cumplido. Ninguna apareció sin esfuerzo.'],
  [50, 'Mitad del Camino', 'Cincuenta niveles. El Sistema ya no te avisa de las Puertas: las presentís. Entendiste que la fuerza real no está en los números de la ventana, sino en lo que ya no te cuesta.'],
  [70, 'La Elección', 'El Arquitecto vuelve a escribir: «Diseñé el Sistema para crear un recipiente. No esperaba que eligieras qué ser». Tu especialización es la primera decisión que el Sistema no previó.'],
  [90, 'El Último Rango', 'Los Monarcas no son enemigos que vienen de afuera. Son lo que serías si dejaras de elegir todos los días. Cada mes derrotás a uno; cada mes vuelve otro.'],
  [100, 'Monarca', 'Nivel 100. El Sistema muestra una última ventana: «No hay más misiones que yo pueda darte». Y sin embargo mañana vas a entrenar. Ya no por el Sistema. Por vos.'],
];
const STORY_VK = [
  [1, 'El Juramento', 'Te presentaste en el patio de los Caballeros de Favonius con más ganas que fuerza. Jean firmó tu ingreso sin preguntar mucho: «Varka dejó un régimen. Empezá por ahí».'],
  [5, 'Las Cartas', 'Las cartas del Gran Maestro llegan sin fecha y con olor a nieve. Hablan de marchas, de frío y de caballeros que no se rinden. Empezás a esperarlas como se espera el viento.'],
  [10, 'Escudero', 'Kaeya te vio entrenar al amanecer y no hizo ningún chiste. Para él, eso es casi un ascenso oficial.'],
  [20, 'Rumores del Norte', 'En la taberna dicen que la expedición encontró algo bajo el hielo. Nadie sabe qué. Varka, en su última carta, solo escribió: «Que los caballeros sigan entrenando».'],
  [30, 'La Biblioteca', 'Lisa te recomendó a la Akademiya «porque un caballero que solo piensa con los brazos se cansa rápido». Tenía razón, como siempre.'],
  [40, 'Capitán', 'Te dieron reclutas a cargo. Descubriste que enseñar a otros es la forma más dura de entrenarte a vos.'],
  [50, 'El Mensajero', 'Un halcón trajo una carta distinta, con el sello del Gran Maestro roto por el viaje: «Vuelvo antes de lo previsto. Quiero ver a los caballeros que forjó mi régimen».'],
  [70, 'El Camino Propio', 'Varka nunca le pidió a nadie que fuera como él. Tu especialización es tu forma de proteger Mondstadt, y es tuya.'],
  [90, 'El Regreso', 'Las campanas de la catedral sonaron al mediodía: la expedición volvió. Varka cruzó la puerta de la ciudad, miró el patio de entrenamiento y sonrió.'],
  [100, 'Gran Maestro', '«Te fui escribiendo todo este tiempo sin saber si alguien leía», dijo Varka. «Ahora sé que sí.» Te entregó el mandoble de práctica. El viento del oeste sopló a favor.'],
];
const storyList = () => (S.theme === 'varka' ? STORY_VK : STORY_SL);

function checkStory() {
  if (!S.awakened || !S.profile) return;
  const k = S.theme === 'varka' ? 'vk' : 'sl';
  S.story = S.story || {};
  const got = storyList().filter(([lv]) => S.level >= lv).length;
  if ((S.story[k] || 0) < got) {
    const first = S.story[k] == null;
    S.story[k] = got;
    if (!first) { const [, t] = storyList()[got - 1]; notify(TT('Crónicas del Sistema', 'Crónicas de Mondstadt'), `Nuevo capítulo desbloqueado:\n<b>${t}</b>\n\nLeelo en System → Historia.`); }
  }
}

function viewStory() {
  const list = storyList(), open = list.filter(([lv]) => S.level >= lv), next = list.find(([lv]) => S.level < lv);
  return fold('story', `${open.length} de ${list.length} capítulos`, `<div class="win"><div class="win-title">Historia</div>
    ${open.map(([lv, t, txt], i) => `<details class="chapter" ${i === open.length - 1 ? 'open' : ''}><summary><b>${ROMAN_BIG(i + 1)} · ${t}</b> <span class="muted" style="font-size:13px">nivel ${lv}</span></summary><p style="font-size:15px;font-style:italic">${txt}</p></details>`).join('')}
    ${next ? `<p class="muted center" style="font-size:13px;margin:6px 0 0">Próximo capítulo en el nivel ${next[0]}.</p>` : ''}
  </div>`);
}
const ROMAN_BIG = (n) => ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][n - 1] || String(n);

/* ---------- events ---------- */

document.addEventListener('click', (ev) => {
  const b = ev.target.closest('button');
  if (!b) return;
  if (b.dataset.snap) return restoreSnapshot(b.dataset.snap);
  switch (b.id) {
    case 'backupShare': return shareBackup();
    case 'chronShare': return shareChronicle();
    case 'lfSave': return logLife({ sleep: $('#lfSleep').value ? num($('#lfSleep').value) : null, steps: $('#lfSteps').value ? num($('#lfSteps').value) : null, protein: $('#lfProtein').checked, water: $('#lfWater').checked });
  }
});
