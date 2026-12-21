'use strict';

/* ================= ASCENSION · SKILL TREES ================= */

// One tree per attribute. Nodes unlock with:
//   1. attribute level   2. previous nodes   3. an Awakening Condition (real
//   progress and, for higher tiers, a one-day trial)   4. talent points.
// Unlocked nodes gain Mastery (1–5) by doing the activities they belong to;
// mastery scales passive effects up to ×2.
// `real: true` = a capability you actually train. `real: false` = lore only,
// a fictional power that exists inside the game and nowhere else.

// Totals already tracked elsewhere, used by awakening conditions.
const tStat = (k) => (k === 'spec' ? S.level : S.stats[k] || 0);
const routinesOf = (stat) => S.routineLog.filter((r) => { const R = ALL_ROUTINES()[r.id]; return R && R.stat === stat; }).length;
const restRoutines = () => S.routineLog.filter((r) => isRestRoutine(r.id)).length;
const journalCount = () => Object.values(S.journal || {}).filter((j) => j.text).length;
const moodCount = () => Object.values(S.journal || {}).filter((j) => j.mood != null).length;
const testBest = (id) => { const l = S.tests[id] || []; if (!l.length) return null; return TESTS[id].lower ? Math.min(...l.map((x) => x.v)) : Math.max(...l.map((x) => x.v)); };
const testCount = () => Object.values(S.tests || {}).reduce((a, l) => a + l.length, 0);
const studyH = () => (S.aka ? S.aka.mins / 60 : 0);

// [name, amount, unit, injuries to avoid, substitute [name, amount, unit]]
const TREE_TRIALS = {
  str4: ['Prueba de Acero', [
    ['Flexiones (en las series que necesites)', 100, 'rep', ['shoulder'], ['Puente de glúteo', 150, 'rep']],
    ['Sentadillas', 150, 'rep', ['knee'], ['Puente de glúteo a una pierna (total)', 80, 'rep']],
    ['Plancha acumulada', 180, 'sec', ['shoulder'], ['Dead bug lento (acumulado)', 240, 'sec']]]],
  vit4: ['Prueba de Vitalidad', [
    ['Cardio continuo a ritmo cómodo', 2700, 'sec', ['knee'], ['Caminata rápida continua', 2700, 'sec']],
    ['Plancha acumulada', 300, 'sec', ['shoulder'], ['Dead bug lento (acumulado)', 300, 'sec']],
    ['Rutina de recuperación completa', 1, 'task', [], null]]],
  agi4: ['Prueba del Viento', [
    ['Correr 5 km sin parar (o 45 min de caminata rápida)', 1, 'task', ['knee'], ['Caminata rápida', 2700, 'sec']],
    ['Sprints de 20 s (10 en total)', 200, 'sec', ['knee'], ['Pasos laterales rápidos', 200, 'sec']],
    ['Skipping alto', 180, 'sec', ['knee'], ['Marcha alta en el lugar', 180, 'sec']]]],
  int4: ['Prueba del Archivo', [
    ['Estudiar 90 minutos hoy (podés partirlo)', 5400, 'sec', [], null],
    ['Escribir en el diario un resumen de lo aprendido (200+ caracteres)', 1, 'task', [], null],
    ['Explicarle lo que aprendiste a otra persona', 1, 'task', [], null]]],
  per4: ['Prueba del Vigía', [
    ['Pasar el día sin redes sociales', 1, 'task', [], null],
    ['Caminar 20 min y anotar 10 detalles del entorno', 1200, 'sec', [], null],
    ['Equilibrio a una pierna (60 s por lado)', 120, 'sec', ['knee'], ['Equilibrio sentado sobre una pelota o almohadón', 120, 'sec']]]],
};

// slot: t1, t2, a, b (exclusive branch), act, t4, u — positions in the map.
const TREE = [
  // ---------- STR ----------
  { id: 'str1', stat: 'str', slot: 't1', kind: 'passive', real: true, cost: 1, req: 12, name: ['Fuerza Funcional', 'Brazo de Caballero'],
    desc: 'Tu cuerpo aprovecha mejor el volumen: la STR real sube con un 10% menos de flexiones y sentadillas.',
    fx: { 'real:push': 0.1, 'real:squat': 0.1 }, mx: ['daily', 'routine:str'],
    aw: () => [['Flexiones acumuladas', totals().pushups, 500]] },
  { id: 'str2', stat: 'str', slot: 't2', kind: 'passive', real: true, cost: 2, req: 18, pre: ['str1'], name: ['Agarre de Hierro', 'Empuñadura del Mandoble'],
    desc: 'Las rutinas hacen +25% de daño al jefe semanal.',
    fx: { 'boss:routine': 0.25 }, mx: ['routine:str', 'test:str'],
    aw: () => [['Rutinas de STR completadas', routinesOf('str'), 5]] },
  { id: 'str3a', stat: 'str', slot: 'a', kind: 'passive', real: true, cost: 2, req: 25, pre: ['str2'], excl: 'str3', name: ['Potencia Explosiva', 'Golpe de Tormenta'],
    desc: 'Rama de potencia. Las pruebas de fuerza hacen +50% de daño al jefe y dan +25% de XP.',
    fx: { 'boss:test': 0.5, 'xp:test': 0.25 }, mx: ['test:str', 'routine:str'],
    aw: () => [['Récord de flexiones seguidas', testBest('push') || 0, 25]] },
  { id: 'str3b', stat: 'str', slot: 'b', kind: 'passive', real: true, cost: 2, req: 25, pre: ['str2'], excl: 'str3', name: ['Resistencia Muscular', 'Aguante del Escudero'],
    desc: 'Rama de resistencia. El entrenamiento sube un 20% menos de fatiga.',
    fx: { fatGain: 0.2 }, mx: ['daily', 'routine:str'],
    aw: () => [['Sentadillas acumuladas', totals().squats, 3000]] },
  { id: 'strA', stat: 'str', slot: 'act', kind: 'active', real: false, cost: 2, req: 22, pre: ['str2'], name: ['Embestida', 'Carga de la Orden'],
    desc: 'Activa · 50 MP · cada 7 días. Durante el resto del día, todo tu daño al jefe semanal sube un 50%.',
    mp: 50, cdDays: 7, mx: ['active'], act: 'rage',
    aw: () => [['Jefes semanales derrotados', S.bossKills || 0, 2]] },
  { id: 'str4', stat: 'str', slot: 't4', kind: 'passive', real: true, cost: 2, req: 35, preAny: ['str3a', 'str3b'], name: ['Cuerpo de Acero', 'Armadura Viviente'],
    desc: 'HP máximo +50 y la misión diaria hace +20% de daño al jefe.',
    fx: { hpMax: 50, 'boss:daily': 0.2 }, mx: ['daily', 'routine:str', 'test:str'], trial: 'str4',
    aw: () => [['Rutinas de STR completadas', routinesOf('str'), 15]] },
  { id: 'strU', stat: 'str', slot: 'u', kind: 'ultimate', real: false, cost: 4, req: 50, pre: ['str4', 'strA'], name: ['Monarca de la Destrucción', 'Juicio del Gran Maestro'],
    desc: 'Definitiva · 100 MP · cada 14 días. Golpea al jefe semanal con 300 de daño y activa Embestida por el resto del día.',
    mp: 100, cdDays: 14, mx: ['active', 'boss'], act: 'ruin',
    aw: () => [['Flexiones acumuladas', totals().pushups, 5000], ['Récord de flexiones seguidas', testBest('push') || 0, 40]] },

  // ---------- VIT ----------
  { id: 'vit1', stat: 'vit', slot: 't1', kind: 'passive', real: true, cost: 1, req: 12, name: ['Capacidad de Recuperación', 'Descanso del Viñedo'],
    desc: 'La fatiga baja un 15% más rápido.',
    fx: { fatDecay: 0.15 }, mx: ['recovery', 'daily'],
    aw: () => [['Rutinas de recuperación', restRoutines(), 3]] },
  { id: 'vit2', stat: 'vit', slot: 't2', kind: 'passive', real: true, cost: 2, req: 18, pre: ['vit1'], name: ['Corazón Resistente', 'Corazón de Mondstadt'],
    desc: 'HP máximo +40 y los castigos te quitan un 20% menos de HP.',
    fx: { hpMax: 40, penaltyHP: 0.2 }, mx: ['daily', 'routine:vit'],
    aw: () => [['Mejor racha', S.bestStreak, 7]] },
  { id: 'vit3a', stat: 'vit', slot: 'a', kind: 'passive', real: true, cost: 2, req: 25, pre: ['vit2'], excl: 'vit3', name: ['Sueño Profundo', 'Canción de Cuna de Barbara'],
    desc: 'Rama de recuperación. Las rutinas de recuperación bajan un 50% más de fatiga y la fatiga baja un 10% más rápido.',
    fx: { restRoutine: 0.5, fatDecay: 0.1 }, mx: ['recovery'],
    aw: () => [['Rutinas de recuperación', restRoutines(), 10]] },
  { id: 'vit3b', stat: 'vit', slot: 'b', kind: 'passive', real: true, cost: 2, req: 25, pre: ['vit2'], excl: 'vit3', name: ['Constancia de Hierro', 'Guardia Perpetua'],
    desc: 'Rama de constancia. La misión diaria da +20% de puntos de temporada y +20% de daño al jefe.',
    fx: { 'season:daily': 0.2, 'boss:daily': 0.2 }, mx: ['daily'],
    aw: () => [['Misiones diarias completadas', S.totalDaily, 50]] },
  { id: 'vitA', stat: 'vit', slot: 'act', kind: 'active', real: true, cost: 2, req: 22, pre: ['vit2'], name: ['Segundo Aire', 'Bendición de la Catedral'],
    desc: 'Activa · 30 MP · cada 3 días. Recuperás el 50% del HP y bajás 40 de fatiga en el momento.',
    mp: 30, cdDays: 3, mx: ['active', 'recovery'], act: 'second',
    aw: () => [['Abdominales acumulados', totals().situps, 1000]] },
  { id: 'vit4', stat: 'vit', slot: 't4', kind: 'passive', real: true, cost: 2, req: 35, preAny: ['vit3a', 'vit3b'], name: ['Metabolismo Despertado', 'Fuego del Hogar'],
    desc: 'HP máximo +60 y +1 día de pausa por mes.',
    fx: { hpMax: 60, pauseDays: 1 }, mx: ['daily', 'recovery', 'routine:vit'], trial: 'vit4',
    aw: () => [['Misiones diarias completadas', S.totalDaily, 80]] },
  { id: 'vitU', stat: 'vit', slot: 'u', kind: 'ultimate', real: false, cost: 4, req: 50, pre: ['vit4', 'vitA'], name: ['Cuerpo Inmortal', 'Voto del Viento Eterno'],
    desc: 'Definitiva pasiva. Una vez por mes, si no completás la diaria, no hay castigo y la racha no se rompe (se suma a otras protecciones).',
    fx: { guard: 1 }, mx: ['daily', 'recovery'],
    aw: () => [['Mejor racha', S.bestStreak, 60], ['Rutinas de recuperación', restRoutines(), 20]] },

  // ---------- AGI ----------
  { id: 'agi1', stat: 'agi', slot: 't1', kind: 'passive', real: true, cost: 1, req: 12, name: ['Zancada Eficiente', 'Paso del Explorador'],
    desc: 'La AGI real sube con un 10% menos de kilómetros.',
    fx: { 'real:km': 0.1 }, mx: ['daily', 'routine:agi'],
    aw: () => [['Km corridos', totals().run, 25]] },
  { id: 'agi2', stat: 'agi', slot: 't2', kind: 'passive', real: true, cost: 2, req: 18, pre: ['agi1'], name: ['Reflejos', 'Reflejos del Planeador'],
    desc: 'Las misiones de emergencia duran 30 min más y dan +25% de XP.',
    fx: { emergencyHours: 0.5, 'xp:emergency': 0.25 }, mx: ['routine:agi', 'emergency'],
    aw: () => [['Rutinas de AGI completadas', routinesOf('agi'), 5]] },
  { id: 'agi3a', stat: 'agi', slot: 'a', kind: 'passive', real: true, cost: 2, req: 25, pre: ['agi2'], excl: 'agi3', name: ['Velocista', 'Ráfaga de Amber'],
    desc: 'Rama de velocidad. Las mazmorras hacen +30% de daño al jefe y dan +30% de puntos de temporada.',
    fx: { 'boss:dungeon': 0.3, 'season:dungeon': 0.3 }, mx: ['dungeon', 'test:agi'],
    aw: () => [['1 km en menos de 6:00', testBest('run') != null && testBest('run') <= 360 ? 1 : 0, 1]] },
  { id: 'agi3b', stat: 'agi', slot: 'b', kind: 'passive', real: true, cost: 2, req: 25, pre: ['agi2'], excl: 'agi3', name: ['Fondista', 'Aliento del Peregrino'],
    desc: 'Rama de resistencia. La AGI real sube con un 15% menos de kilómetros y el entrenamiento sube un 10% menos de fatiga.',
    fx: { 'real:km': 0.15, fatGain: 0.1 }, mx: ['daily', 'routine:agi'],
    aw: () => [['Km corridos', totals().run, 100]] },
  { id: 'agiA', stat: 'agi', slot: 'act', kind: 'active', real: false, cost: 2, req: 22, pre: ['agi2'], name: ['Paso Fantasma', 'Corriente Ascendente'],
    desc: 'Activa · 40 MP · cada 2 días. Rehace la mazmorra abierta (mismas reglas, ejercicios nuevos) o la misión de emergencia del día, sin gastar llave.',
    mp: 40, cdDays: 2, mx: ['active', 'dungeon'], act: 'phase',
    aw: () => [['Km corridos', totals().run, 50]] },
  { id: 'agi4', stat: 'agi', slot: 't4', kind: 'passive', real: true, cost: 2, req: 35, preAny: ['agi3a', 'agi3b'], name: ['Cazador Incansable', 'Explorador Incansable'],
    desc: 'Podés despejar una mazmorra más por día.',
    fx: { domainClears: 1 }, mx: ['dungeon', 'routine:agi'], trial: 'agi4',
    aw: () => [['Rutinas de AGI completadas', routinesOf('agi'), 15]] },
  { id: 'agiU', stat: 'agi', slot: 'u', kind: 'ultimate', real: false, cost: 4, req: 50, pre: ['agi4', 'agiA'], name: ['Soberano de la Velocidad', 'Señor de los Vendavales'],
    desc: 'Definitiva pasiva. Las mazmorras de 2 o más llaves cuestan 1 menos y podés elegir la condición especial al entrar.',
    fx: { keyCost: 1, domainPick: 1 }, mx: ['dungeon'],
    aw: () => [['Km corridos', totals().run, 250], ['1 km en menos de 5:30', testBest('run') != null && testBest('run') <= 330 ? 1 : 0, 1]] },

  // ---------- INT ----------
  { id: 'int1', stat: 'int', slot: 't1', kind: 'passive', real: true, cost: 1, req: 12, name: ['Hábito de Estudio', 'Pluma de la Biblioteca'],
    desc: 'El estudio da +15% de XP y +10% de créditos.',
    fx: { 'xp:study': 0.15, credits: 0.1 }, mx: ['study', 'journal'],
    aw: () => [['Horas de estudio o entradas de diario ÷ 2', Math.max(studyH(), journalCount() / 2), 5]] },
  { id: 'int2', stat: 'int', slot: 't2', kind: 'passive', real: true, cost: 2, req: 18, pre: ['int1'], name: ['Memoria de Trabajo', 'Archivo de la Memoria'],
    desc: 'La INT real sube con un 20% menos de entradas de diario y un 10% menos de horas de estudio.',
    fx: { 'real:journal': 0.2, 'real:study': 0.1 }, mx: ['journal', 'study'],
    aw: () => [['Entradas de diario', journalCount(), 20]] },
  { id: 'int3a', stat: 'int', slot: 'a', kind: 'passive', real: true, cost: 2, req: 25, pre: ['int2'], excl: 'int3', name: ['Pensamiento Estratégico', 'Estrategia de Jean'],
    desc: 'Rama de planificación. El motor de misiones muestra 1 recomendación más y el Análisis muestra 2 observaciones más.',
    fx: { engineSlots: 1, aiDepth: 2 }, mx: ['study', 'goal'],
    aw: () => [['Metas semanales cumplidas', S.ai.done || 0, 2]] },
  { id: 'int3b', stat: 'int', slot: 'b', kind: 'passive', real: true, cost: 2, req: 25, pre: ['int2'], excl: 'int3', name: ['Pensamiento Crítico', 'Método del Alquimista'],
    desc: 'Rama académica. El estudio da +25% de créditos y +15% de XP.',
    fx: { credits: 0.25, 'xp:study': 0.15 }, mx: ['study'],
    aw: () => [['Seminarios completados', S.aka ? S.aka.semDone || 0 : 0, 3]] },
  { id: 'intA', stat: 'int', slot: 'act', kind: 'active', real: true, cost: 2, req: 22, pre: ['int2'], name: ['Replanificar', 'Consejo de la Orden'],
    desc: 'Activa · 20 MP · cada 3 días. Cambia los encargos de hoy que te falten por otros y, si no lo hiciste, también el seminario de la semana.',
    mp: 20, cdDays: 3, mx: ['active', 'study'], act: 'replan',
    aw: () => [['Horas de estudio o entradas de diario ÷ 2', Math.max(studyH(), journalCount() / 2), 10]] },
  { id: 'int4', stat: 'int', slot: 't4', kind: 'passive', real: true, cost: 2, req: 35, preAny: ['int3a', 'int3b'], name: ['Aprendizaje Acelerado', 'Sabiduría de Sumeru'],
    desc: 'Todas tus habilidades ganan maestría un 25% más rápido.',
    fx: { 'mastery:all': 0.25 }, mx: ['study', 'journal', 'goal'], trial: 'int4',
    aw: () => [['Horas de estudio o entradas de diario ÷ 2', Math.max(studyH(), journalCount() / 2), 25]] },
  { id: 'intU', stat: 'int', slot: 'u', kind: 'ultimate', real: false, cost: 4, req: 50, pre: ['int4', 'intA'], name: ['Mente del Arquitecto', 'Eco de Irminsul'],
    desc: 'Definitiva pasiva. Las metas semanales del Análisis dan el doble y completar las 3 en una semana da +1 punto de talento.',
    fx: { goalsX2: 1 }, mx: ['goal'],
    aw: () => [['Horas de estudio o entradas de diario', Math.max(studyH(), journalCount()), 100], ['Metas semanales cumplidas', S.ai.done || 0, 10]] },

  // ---------- PER ----------
  { id: 'per1', stat: 'per', slot: 't1', kind: 'passive', real: true, cost: 1, req: 12, name: ['Atención Plena', 'Oído del Bardo'],
    desc: 'Los eventos aleatorios aparecen un 5% más seguido.',
    fx: { eventRate: 0.05 }, mx: ['journal', 'emergency'],
    aw: () => [['Días con ánimo registrado', moodCount(), 5]] },
  { id: 'per2', stat: 'per', slot: 't2', kind: 'passive', real: true, cost: 2, req: 18, pre: ['per1'], name: ['Ojo Analítico', 'Ojo de Halcón'],
    desc: 'La PER real sube con un 20% menos de récords personales.',
    fx: { 'real:pr': 0.2 }, mx: ['test:per', 'test:str', 'test:agi'],
    aw: () => [['Pruebas de fuerza registradas', testCount(), 5]] },
  { id: 'per3a', stat: 'per', slot: 'a', kind: 'passive', real: false, cost: 2, req: 25, pre: ['per2'], excl: 'per3', name: ['Lectura del Terreno', 'Lectura del Viento'],
    desc: 'Rama de exploración. Antes de entrar a una mazmorra ves su condición especial y podés cambiarla una vez.',
    fx: { domainPeek: 1 }, mx: ['dungeon', 'emergency'],
    aw: () => [['Emergencias superadas', S.emergencies || 0, 5]] },
  { id: 'per3b', stat: 'per', slot: 'b', kind: 'passive', real: true, cost: 2, req: 25, pre: ['per2'], excl: 'per3', name: ['Instinto Comercial', 'Regateo de Liyue'],
    desc: 'Rama del comercio. La tienda es un 10% más barata y las cajas dan mejores objetos.',
    fx: { shopDisc: 0.1, boxLuck: 1 }, mx: ['test:per', 'emergency'],
    aw: () => [['Reevaluaciones de rango', S.reeval ? 1 : 0, 1]] },
  { id: 'perA', stat: 'per', slot: 'act', kind: 'active', real: false, cost: 2, req: 22, pre: ['per2'], name: ['Sentido del Cazador', 'Ojo de Anemo'],
    desc: 'Activa · 60 MP · cada 7 días. Si hoy no hubo evento aleatorio, fuerza uno.',
    mp: 60, cdDays: 7, mx: ['active', 'emergency'], act: 'sense',
    aw: () => [['Emergencias superadas', S.emergencies || 0, 3]] },
  { id: 'per4', stat: 'per', slot: 't4', kind: 'passive', real: true, cost: 2, req: 35, preAny: ['per3a', 'per3b'], name: ['Percepción Total', 'Vista desde la Catedral'],
    desc: 'Eventos +10% más seguidos, emergencias con 30 min más y el Análisis muestra 1 observación más.',
    fx: { eventRate: 0.1, emergencyHours: 0.5, aiDepth: 1 }, mx: ['journal', 'emergency', 'test:per'], trial: 'per4',
    aw: () => [['Récords personales', S.prs || 0, 8]] },
  { id: 'perU', stat: 'per', slot: 'u', kind: 'ultimate', real: false, cost: 4, req: 50, pre: ['per4', 'perA'], name: ['Ojos del Monarca', 'Visión de Barbatos'],
    desc: 'Definitiva pasiva. Revela y habilita las mazmorras secretas, ves los requisitos de los títulos secretos y los eventos aparecen un 15% más seguido.',
    fx: { secretDomains: 1, revealTitles: 1, eventRate: 0.15 }, mx: ['dungeon', 'emergency'],
    aw: () => [['Récords personales', S.prs || 0, 15], ['Rango B o más en una reevaluación', S.reeval && S.reeval.grade >= 3 ? 1 : 0, 1]] },

  // ---------- Synergies (secret until both attributes reach the mark) ----------
  { id: 'syn_iron', syn: ['str', 'vit'], synReq: 30, kind: 'passive', real: true, cost: 3, name: ['Disciplina de Hierro', 'Disciplina de la Orden'],
    desc: 'Sinergia STR + VIT. El entrenamiento sube un 30% menos de fatiga y el ejercicio de castigo puede reemplazarse por una rutina completa del día.',
    fx: { fatGain: 0.3, penaltyRoutine: 1 }, mx: ['daily', 'routine:str', 'routine:vit'],
    aw: () => [['Mejor racha', S.bestStreak, 14]] },
  { id: 'syn_hunter', syn: ['agi', 'per'], synReq: 30, kind: 'passive', real: false, cost: 3, name: ['Instinto Predador', 'Instinto de Wolvendom'],
    desc: 'Sinergia AGI + PER. Las emergencias duran 1 h más y los eventos aparecen un 10% más seguido.',
    fx: { emergencyHours: 1, eventRate: 0.1 }, mx: ['emergency', 'dungeon'],
    aw: () => [['Emergencias superadas', S.emergencies || 0, 8]] },
  { id: 'syn_sage', syn: ['int', 'per'], synReq: 30, kind: 'passive', real: true, cost: 3, name: ['Lectura de Patrones', 'Lectura de las Estrellas'],
    desc: 'Sinergia INT + PER. El motor de misiones muestra 1 recomendación más y el Análisis compara tu ánimo con tu rendimiento.',
    fx: { engineSlots: 1, aiDepth: 1, aiMood: 1 }, mx: ['journal', 'goal'],
    aw: () => [['Días con ánimo registrado', moodCount(), 20]] },
  { id: 'syn_body', syn: ['str', 'int'], synReq: 30, kind: 'passive', real: true, cost: 3, name: ['Mente y Cuerpo', 'Equilibrio de Teyvat'],
    desc: 'Sinergia STR + INT. El estudio hace +50% de daño al jefe y las rutinas también suman maestría a las habilidades de INT.',
    fx: { 'boss:study': 0.5, crossMastery: 1 }, mx: ['study', 'routine:str'],
    aw: () => [['Rutinas completadas', S.routineLog.length, 30], ['Horas de estudio', studyH(), 10]] },
  { id: 'syn_monarch', syn: ['str', 'vit', 'agi', 'int', 'per'], synReq: 40, secret: true, kind: 'ultimate', real: false, cost: 4, name: ['Voluntad del Monarca', 'Voluntad del Arconte'],
    desc: 'Sinergia total. +1 ranura de habilidad equipable y +10% de puntos de temporada en todo.',
    fx: { slots: 1, 'season:all': 0.1 }, mx: ['daily', 'boss'],
    aw: () => [['Ramas con su definitiva desbloqueada', ['strU', 'vitU', 'agiU', 'intU', 'perU'].filter((x) => S.tree.nodes[x]).length, 2]] },
];
// Tier 5 · Transcendence: attribute 75, the branch ultimate and mastery IV in it and in tier 4.
const transAw = (u, t4) => () => [[`Maestría de la definitiva`, mxLvl(u), 4], [`Maestría del nivel 4`, mxLvl(t4), 4]];
TREE.push(
  { id: 'strT', stat: 'str', slot: 't5', kind: 'ultimate', real: true, cost: 5, req: 75, pre: ['strU'], name: ['Fuerza Absoluta', 'Fuerza del Lobo del Norte'],
    desc: 'Trascendencia. Todo tu daño al jefe semanal y al Monarca del mes +20%, y la STR real sube con un 10% menos de volumen.', fx: { 'boss:all': 0.2, 'real:push': 0.1, 'real:squat': 0.1 }, mx: ['daily', 'routine:str', 'boss'], aw: transAw('strU', 'str4') },
  { id: 'vitT', stat: 'vit', slot: 't5', kind: 'ultimate', real: true, cost: 5, req: 75, pre: ['vitU'], name: ['Regeneración Eterna', 'Aliento de Barbatos'],
    desc: 'Trascendencia. HP máximo +200, la fatiga baja un 30% más rápido y +2 días de pausa por mes.', fx: { hpMax: 200, fatDecay: 0.3, pauseDays: 2 }, mx: ['recovery', 'daily'], aw: transAw('vitU', 'vit4') },
  { id: 'agiT', stat: 'agi', slot: 't5', kind: 'ultimate', real: true, cost: 5, req: 75, pre: ['agiU'], name: ['Velocidad del Monarca', 'Vendaval Eterno'],
    desc: 'Trascendencia. Una mazmorra más por día y las emergencias duran 1 h más.', fx: { domainClears: 1, emergencyHours: 1 }, mx: ['dungeon', 'emergency'], aw: transAw('agiU', 'agi4') },
  { id: 'intT', stat: 'int', slot: 't5', kind: 'ultimate', real: true, cost: 5, req: 75, pre: ['intU'], name: ['Omnisciencia', 'Sabiduría de Irminsul'],
    desc: 'Trascendencia. +1 recomendación, +2 observaciones del Análisis y toda la maestría un 25% más rápida.', fx: { engineSlots: 1, aiDepth: 2, 'mastery:all': 0.25 }, mx: ['study', 'goal', 'journal'], aw: transAw('intU', 'int4') },
  { id: 'perT', stat: 'per', slot: 't5', kind: 'ultimate', real: true, cost: 5, req: 75, pre: ['perU'], name: ['Visión Absoluta', 'Ojo de los Siete'],
    desc: 'Trascendencia. Eventos +15%, tienda 10% más barata y mejores cajas.', fx: { eventRate: 0.15, shopDisc: 0.1, boxLuck: 1 }, mx: ['emergency', 'test:per', 'dungeon'], aw: transAw('perU', 'per4') },
  // Specialization trees (second class change, level 70). `req` is the player level.
  { id: 'mon1', stat: 'spec', spec: 'monarch', slot: 't1', kind: 'passive', real: false, cost: 2, req: 70, name: ['Dominio del Ejército', 'Mando de la Orden'],
    desc: 'Los puestos del ejército rinden un 50% más (se suma a la especialización).', fx: { armyX: 0.5 }, mx: ['daily', 'boss'], aw: () => [['Unidades en puestos', Object.keys(armyPosts()).length, 2]] },
  { id: 'mon2', stat: 'spec', spec: 'monarch', slot: 't2', kind: 'passive', real: false, cost: 3, req: 75, pre: ['mon1'], name: ['Legión Eterna', 'Legión de Favonius'],
    desc: 'El jefe semanal empieza otro 10% más débil.', fx: { bossWeak: 0.1 }, mx: ['boss'], aw: () => [['Unidades de rango General', armyList().filter((s) => s.rank >= 3).length, 1]] },
  { id: 'mon3', stat: 'spec', spec: 'monarch', slot: 'act', kind: 'active', real: false, cost: 3, req: 80, pre: ['mon2'], name: ['¡Levántate!', '¡Por Mondstadt!'],
    desc: 'Activa · 60 MP · cada 3 días. Tu ejército completa un paso de la mazmorra o incursión abierta.', mp: 60, cdDays: 3, act: 'arise', mx: ['active', 'dungeon'], aw: () => [['Mazmorras despejadas', S.dungeons, 40]] },
  { id: 'mon4', stat: 'spec', spec: 'monarch', slot: 'u', kind: 'ultimate', real: false, cost: 5, req: 90, pre: ['mon3'], name: ['Monarca Absoluto', 'Gran Maestro Absoluto'],
    desc: 'Una segunda protección de racha por mes y todo tu daño a jefes +15%.', fx: { guard2: 1, 'boss:all': 0.15 }, mx: ['boss', 'daily'], aw: () => [['Monarcas del mes derrotados', S.monarchKills || 0, 2]] },
  { id: 'asn1', stat: 'spec', spec: 'assassin', slot: 't1', kind: 'passive', real: true, cost: 2, req: 70, name: ['Pasos Silenciosos', 'Paso del Explorador Veloz'],
    desc: 'Emergencias con 1 h más y +25% de XP en ellas.', fx: { emergencyHours: 1, 'xp:emergency': 0.25 }, mx: ['emergency'], aw: () => [['Emergencias superadas', S.emergencies || 0, 15]] },
  { id: 'asn2', stat: 'spec', spec: 'assassin', slot: 't2', kind: 'passive', real: true, cost: 3, req: 75, pre: ['asn1'], name: ['Golpe Crítico', 'Flecha Certera'],
    desc: 'Las mazmorras hacen +30% de daño al jefe y los eventos aparecen un 10% más.', fx: { 'boss:dungeon': 0.3, eventRate: 0.1 }, mx: ['dungeon', 'emergency'], aw: () => [['Mazmorras despejadas', S.dungeons, 40]] },
  { id: 'asn3', stat: 'spec', spec: 'assassin', slot: 'act', kind: 'active', real: false, cost: 3, req: 80, pre: ['asn2'], name: ['Asesinato', 'Disparo del Halcón'],
    desc: 'Activa · 50 MP · cada 4 días. Si hoy superaste una emergencia o una mazmorra, el jefe semanal recibe 250 de daño.', mp: 50, cdDays: 4, act: 'assassinate', mx: ['active', 'emergency'], aw: () => [['Récords personales', S.prs || 0, 12]] },
  { id: 'asn4', stat: 'spec', spec: 'assassin', slot: 'u', kind: 'ultimate', real: false, cost: 5, req: 90, pre: ['asn3'], name: ['Sombra Fugaz', 'Viento sin Forma'],
    desc: 'Una mazmorra más por día, cuestan 1 llave menos (las de 2+) y elegís su condición especial.', fx: { domainClears: 1, keyCost: 1, domainPick: 1 }, mx: ['dungeon'], aw: () => [['Tipos de mazmorra despejados', Object.keys(S.dom.types || {}).length, 10]] },
  { id: 'tnk1', stat: 'spec', spec: 'tank', slot: 't1', kind: 'passive', real: true, cost: 2, req: 70, name: ['Piel de Hierro', 'Armadura de la Catedral'],
    desc: 'HP máximo +100.', fx: { hpMax: 100 }, mx: ['daily', 'routine:vit'], aw: () => [['Récord de plancha (s)', testBest('plank') || 0, 120]] },
  { id: 'tnk2', stat: 'spec', spec: 'tank', slot: 't2', kind: 'passive', real: true, cost: 3, req: 75, pre: ['tnk1'], name: ['Inquebrantable', 'Muralla Viviente'],
    desc: 'Los castigos duran un 25% menos y quitan un 30% menos de HP.', fx: { penaltyHours: 0.25, penaltyHP: 0.3 }, mx: ['daily', 'recovery'], aw: () => [['Mejor racha', S.bestStreak, 90]] },
  { id: 'tnk3', stat: 'spec', spec: 'tank', slot: 'act', kind: 'active', real: true, cost: 3, req: 80, pre: ['tnk2'], name: ['Provocación', 'Juramento del Escudo'],
    desc: 'Activa · 40 MP · cada 4 días. HP completo y la fatiga baja a la mitad.', mp: 40, cdDays: 4, act: 'taunt', mx: ['active', 'recovery'], aw: () => [['Rutinas de recuperación', restRoutines(), 30]] },
  { id: 'tnk4', stat: 'spec', spec: 'tank', slot: 'u', kind: 'ultimate', real: false, cost: 5, req: 90, pre: ['tnk3'], name: ['Bastión', 'Bastión de Mondstadt'],
    desc: 'El entrenamiento sube un 30% menos de fatiga, la recuperación rinde un 50% más y una segunda protección de racha por mes.', fx: { fatGain: 0.3, restRoutine: 0.5, guard2: 1 }, mx: ['recovery', 'daily'], aw: () => [['Misiones diarias completadas', S.totalDaily, 400]] },
);
const NODE = Object.fromEntries(TREE.map((n) => [n.id, n]));
const TREE_POS = { t1: [50, 6], t2: [50, 21], a: [17, 37], act: [50, 37], b: [83, 37], t4: [50, 53], u: [50, 69], t5: [50, 86] };
const MASTERY_STEPS = [0, 12, 35, 80, 160, 400]; // level VI = Ascended
const MX_LABEL = ['I', 'II', 'III', 'IV', 'V', '✦'];
const mxLabel = (id) => MX_LABEL[mxLvl(id) - 1];
const MX_MAX = 6;

const nodeName = (n) => n.name[S.theme === 'varka' ? 1 : 0];
const hasNode = (id) => !!(S.tree && S.tree.nodes[id]);
const mxPts = (id) => (S.tree.mx[id] || 0);
const mxLvl = (id) => MASTERY_STEPS.filter((t) => mxPts(id) >= t).length;
const mxScale = (id) => 1 + 0.25 * (mxLvl(id) - 1);

/* ---------- effects ---------- */

// Unique title effects (ids unchanged; effects reworked in v2).
const TITLE_FX = {
  wolf: { dungeonBox: 1 },
  early: { emergencyHours: 1 },
  iron: { halfStreak: 1 },
  demon: { penaltyHours: 0.5 },
  beyond: { secretX: 2 },
  red: { forceRed: 1 },
  double: { secret_echo: 1 },
  conqueror: { keyCost: 1 },
  disciplined: { 'mastery:routine': 1 },
  responder: { emergencyWeight: 1 },
  fist: { 'mastery:str': 0.5 },
  legs: { 'mastery:agi': 0.5 },
  wall: { 'mastery:vit': 0.5 },
  engine: { 'boss:test': 1 },
  wind: { secret_storm: 1 },
  srank: { eliteQuest: 1 },
  season: { pauseDays: 2 },
  tactician: { engineSlots: 1 },
  keymaster: { domainClears: 1 },
  balanced: { 'mastery:all': 0.5 },
  seasonvet: { 'season:all': 0.1 },
  seasonlegend: { 'season:all': 0.15, eliteQuest: 1 },
  shadowlord: { bossShadow: 1 },
  mentor: { wreqRerolls: 1 },
  scholar: { 'mastery:int': 0.5, credits: 0.2 },
  raider: { monarchDmg: 0.1 },
  kingslayer: { monarchDmg: 0.2 },
};

// Sum of an effect from unlocked passive nodes (scaled by mastery) and the equipped title.
function fx(key) {
  let v = 0;
  if (S.tree) for (const id in S.tree.nodes) { const n = NODE[id]; if (n && n.fx && n.fx[key]) v += n.fx[key] * (typeof n.fx[key] === 'number' && n.fx[key] < 1 ? mxScale(id) : 1); }
  const t = S.title && TITLE_FX[S.title];
  if (t && t[key]) v += t[key];
  if (typeof extraFx === 'function') v += extraFx(key);
  return v;
}
// Flag-like effects (no scaling): true when any source grants it.
const fxOn = (key) => fx(key) > 0;

/* ---------- talent points ---------- */

const achTiers = () => Object.values(S.ach || {}).reduce((a, n) => a + n, 0);
// Derived from permanent progress, so older saves get their points at once and
// nothing can be counted twice.
const tpEarned = () => Math.floor(Math.min(S.level, 100) / 3) + Math.max(0, S.level - 100) + Math.floor(achTiers() / 3) + cons() + Math.floor((S.bossKills || 0) / 3) + (S.tree.bonus || 0);
const tpSpent = () => Object.keys(S.tree.nodes).reduce((a, id) => a + (NODE[id] ? NODE[id].cost : 0), 0);
const tpFree = () => Math.max(0, tpEarned() - tpSpent());

/* ---------- unlocking ---------- */

function nodeVisible(n) {
  if (n.spec) return S.spec === n.spec;
  if (!n.syn) return true;
  return n.syn.every((k) => tStat(k) >= n.synReq) || hasNode(n.id);
}
function preOk(n) {
  if (n.pre && !n.pre.every(hasNode)) return false;
  if (n.preAny && !n.preAny.some(hasNode)) return false;
  return true;
}
const exclTaken = (n) => n.excl && TREE.some((x) => x.excl === n.excl && x.id !== n.id && hasNode(x.id));
const statOk = (n) => (n.syn ? n.syn.every((k) => tStat(k) >= n.synReq) : n.spec ? S.spec === n.spec && S.level >= n.req : tStat(n.stat) >= n.req);
const awParts = (n) => { try { return n.aw(); } catch (e) { return [['—', 0, 1]]; } };
const countersOk = (n) => awParts(n).every(([, have, need]) => have >= need);
const trialWon = (n) => !n.trial || !!S.tree.aw[n.id + ':trial'];
const awakened = (n) => !!S.tree.aw[n.id];

function nodeState(n) {
  if (hasNode(n.id)) return 'on';
  if (exclTaken(n)) return 'blocked';
  if (!preOk(n) || !statOk(n)) return 'locked';
  if (!awakened(n)) return 'awaken';
  return tpFree() >= n.cost ? 'ready' : 'awake';
}

function unlockNode(id) {
  const n = NODE[id];
  if (!n || nodeState(n) !== 'ready') return;
  S.tree.nodes[id] = today();
  S.tree.mx[id] = S.tree.mx[id] || 0;
  notify(TT('Árbol de Habilidades', 'Talentos'), `${n.kind === 'ultimate' ? '✦ HABILIDAD DEFINITIVA ✦\n\n' : ''}Has desbloqueado:\n<b>[${nodeName(n)}]</b>\n\n${n.desc}`);
  if (n.fx && n.fx.slots) ensureEquipped();
  if (n.fx && n.fx.hpMax) S.hp = Math.min(maxHP(), S.hp + n.fx.hpMax);
  save(); render();
}

// Runs on every save: marks awakenings and announces them in one notice.
function checkTree() {
  if (!S.awakened || !S.profile || !S.tree) return;
  const fresh = [];
  for (const n of TREE) {
    if (awakened(n) || hasNode(n.id) || !nodeVisible(n) || exclTaken(n)) continue;
    if (countersOk(n) && trialWon(n)) { S.tree.aw[n.id] = today(); if (preOk(n) && statOk(n)) fresh.push(nodeName(n)); }
  }
  if (fresh.length) notify(TT('Árbol de Habilidades', 'Talentos'), `Condición de despertar cumplida:\n<b>${fresh.slice(0, 6).map((x) => `[${x}]`).join('\n')}</b>${fresh.length > 6 ? `\n…y ${fresh.length - 6} más` : ''}\n\nDesbloqueala en el árbol (Estado) con puntos de talento.`);
  checkTreeTrial();
}

/* ---------- mastery ---------- */

// kind: 'daily', 'routine', 'dungeon', 'test', 'study', 'journal', 'side', 'emergency',
// 'recovery', 'boss', 'goal', 'active'; stat narrows it (e.g. routine:str).
function masteryEvent(kind, stat, amount = 1, only) {
  if (!S.tree) return;
  const keys = [kind, stat ? `${kind}:${stat}` : null].filter(Boolean);
  const cross = fxOn('crossMastery') && kind === 'routine';
  for (const id in S.tree.nodes) {
    const n = NODE[id];
    if (!n || (only && only !== id)) continue;
    const hit = n.mx.some((m) => keys.includes(m)) || (cross && n.stat === 'int');
    if (!hit) continue;
    const ns = n.stat || (n.syn ? n.syn[0] : null);
    const mult = 1 + fx('mastery:all') + fx(`mastery:${kind}`) + (ns ? fx(`mastery:${ns}`) : 0);
    addMastery(id, amount * mult);
  }
}
function addMastery(id, pts) {
  const before = mxLvl(id);
  S.tree.mx[id] = Math.round((mxPts(id) + pts) * 10) / 10;
  const after = mxLvl(id);
  if (after > before) notify('Maestría', `<b>[${nodeName(NODE[id])}]</b>\n\nMaestría ${MX_LABEL[before - 1]} → <b>${MX_LABEL[after - 1]}</b>${after === 6 ? ' (Ascendida)' : ''}${NODE[id].kind === 'passive' ? `\nEfecto ×${mxScale(id).toFixed(2).replace('.', ',')}` : ''}`);
}

function useTonic(id) {
  if (!S.inventory.tonic || !hasNode(id) || mxLvl(id) >= MX_MAX) return;
  S.inventory.tonic--;
  addMastery(id, 20);
  notify(ITEMS.tonic.name, `<b>[${nodeName(NODE[id])}]</b>\n\nMaestría +20`);
  save(); render();
}

/* ---------- actives ---------- */

const cdLeft = (id) => Math.max(0, (S.tree.cd[id] || 0) - Date.now());
const rageOn = () => !!(S.tree && S.tree.buff && S.tree.buff.rage === today());
const actMP = (n) => (fxOn('architectMP') || S.title === 'architect' ? Math.ceil(n.mp / 2) : n.mp);
const routinesTodayCount = () => (LGtoday().routines || []).length;
const LGtoday = () => (S.log || {})[today()] || {};

function activeBlocked(n) {
  if (!hasNode(n.id)) return 'Bloqueada';
  if (cdLeft(n.id)) return `Disponible en ${Math.ceil(cdLeft(n.id) / 3.6e6)} h`;
  if (S.mp < actMP(n)) return `Faltan ${actMP(n) - S.mp} MP`;
  if (n.act === 'phase' && !(S.daily.dungeon && !S.daily.dungeon.done) && !(S.event && S.event.type === 'emergency' && !S.event.done && S.event.date === today())) return 'No hay mazmorra ni emergencia abierta';
  if (n.act === 'sense' && S.event && S.event.date === today()) return 'Hoy ya hubo un evento';
  if (n.act === 'replan' && !(S.awakened && S.profile)) return 'No disponible';
  if ((n.act === 'rage' || n.act === 'ruin' || n.act === 'assassinate') && S.boss && S.boss.defeated) return 'El jefe de esta semana ya cayó';
  if (n.act === 'arise' && !(openDomain() || (raidOn() && S.raid.phases[raidDay()] && !S.raid.phases[raidDay()].done))) return 'No hay mazmorra ni incursión abierta';
  if (n.act === 'assassinate' && !((S.event && S.event.type === 'emergency' && S.event.done && S.event.date === today()) || ((S.log || {})[today()] || {}).dungeon)) return 'Hoy no superaste emergencia ni mazmorra';
  return '';
}

function useActive(id) {
  const n = NODE[id];
  if (!n || activeBlocked(n)) return;
  const cost = actMP(n);
  S.mp -= cost;
  S.tree.cd[id] = Date.now() + n.cdDays * 864e5;
  let msg = '';
  if (n.act === 'rage') { S.tree.buff.rage = today(); msg = 'Todo tu daño al jefe semanal sube un 50% hasta medianoche.'; }
  else if (n.act === 'ruin') { S.tree.buff.rage = today(); hitBoss('ultimate'); msg = 'El jefe semanal recibió 300 de daño.\nEmbestida activa hasta medianoche.'; }
  else if (n.act === 'second') { decayFatigue(); S.hp = Math.min(maxHP(), S.hp + Math.round(maxHP() * 0.5)); S.fatigue = Math.max(0, S.fatigue - 40); msg = 'HP +50% · Fatiga −40'; masteryEvent('recovery', 'vit'); }
  else if (n.act === 'phase') { msg = rerollOpenChallenge(); }
  else if (n.act === 'sense') { S.eventDay = null; rollEvent(true); msg = 'Tu percepción revela algo cerca…'; }
  else if (n.act === 'replan') { msg = replanDay(); }
  else if (n.act === 'assassinate') { hitBoss('assassinate'); msg = 'El jefe semanal recibió 250 de daño.'; }
  else if (n.act === 'taunt') { decayFatigue(); S.hp = maxHP(); S.fatigue = Math.round(S.fatigue / 2); msg = 'HP completo · fatiga a la mitad'; }
  else if (n.act === 'arise') {
    const d = openDomain();
    if (d) { const i = d.steps.findIndex((s) => !s.done); msg = `Tu ejército despejó: ${d.steps[i].name}`; dungeonStep(i); }
    else { const ph = S.raid.phases[raidDay()], i = ph.steps.findIndex((s) => !s.done); msg = `Tu ejército despejó: ${ph.steps[i].name}`; raidStep(i); }
  }
  addMastery(id, 3);
  notify(`[${nodeName(n)}]`, `${msg}\n\nMP −${cost}`);
  save(); render();
}

function rerollOpenChallenge() {
  const d = S.daily.dungeon;
  if (d && !d.done) { S.daily.dungeon = rebuildDomain(d); return 'La mazmorra cambió de forma: nuevos ejercicios, mismas reglas.'; }
  const ev = S.event;
  if (ev && ev.type === 'emergency' && !ev.done) { ev.task = emergencyTask(); return `Nueva misión de emergencia:\n<b>${ev.task}</b>`; }
  return '';
}

function replanDay() {
  if (!S.comm || S.comm.date !== today()) S.comm = { date: today(), done: [], bonus: false };
  S.comm.shift = (S.comm.shift || 0) + 1;
  let msg = 'Los encargos pendientes de hoy cambiaron.';
  const a = S.aka;
  if (a && a.sem && !a.sem.done && a.darshan) { a.sem = null; ensureSeminar(); msg += '\nEl seminario de la semana también.'; }
  return msg;
}

/* ---------- awakening trials ---------- */

function adaptSteps(list) {
  const a = S.profile ? S.profile.answers : {}, fac = [0.5, 0.7, 0.85, 1][+a.pushups || 0];
  return list.map(([name, amt, unit, avoid, sub]) => {
    const [n, v, u] = avoid.includes(a.injury) && sub ? sub : [name, amt, unit];
    const val = u === 'task' ? 1 : u === 'sec' ? (/Estudiar|Cardio|Caminata|Caminar|Correr/.test(n) ? v : Math.round((v * fac) / 15) * 15) : Math.round((v * fac) / 5) * 5;
    return { name: n, v: val, unit: u, done: false };
  });
}

function startTreeTrial(id) {
  const n = NODE[id];
  if (!n || !n.trial || S.tree.trial || trialWon(n) || !countersOk(n) || !preOk(n) || !statOk(n)) return;
  const fail = S.tree.trialFail[id];
  if (fail && Date.now() - new Date(fail + 'T12:00') < 2 * 864e5) return;
  const [title, steps] = TREE_TRIALS[n.trial];
  S.tree.trial = { id, date: today(), steps: adaptSteps(steps) };
  notify(title, `Condición de despertar de <b>[${nodeName(n)}]</b>.\n\nCompletá todo <b>hoy</b>; podés hacerlo en partes.`);
  save(); render();
}

function treeTrialStep(i) {
  const tr = S.tree.trial;
  if (!tr || !tr.steps[i] || tr.steps[i].done) return;
  tr.steps[i].done = true;
  if (tr.steps.every((x) => x.done)) {
    const n = NODE[tr.id];
    S.tree.aw[tr.id + ':trial'] = today();
    S.tree.trial = null;
    const xp = gainXP(250);
    hitBoss('secret');
    notify(TREE_TRIALS[n.trial][0], `Prueba superada.\n\n<b>[${nodeName(n)}]</b> está lista para despertar.\n\nXP +${xp}`);
  }
  save(); render();
}

function checkTreeTrial() {
  const tr = S.tree.trial;
  if (!tr || tr.date === today()) return;
  S.tree.trialFail[tr.id] = tr.date;
  S.tree.trial = null;
  notify(TREE_TRIALS[NODE[tr.id].trial][0], 'No completaste la prueba a tiempo.\n\nPodés reintentarla en 2 días.', { danger: true });
}

/* ---------- view ---------- */

let treeStat = 'str';
let treeSel = null;

const STATE_LABEL = { on: 'Desbloqueada', ready: 'Lista para desbloquear', awake: 'Despertada · faltan puntos', awaken: 'Falta la condición de despertar', locked: 'Bloqueada', blocked: 'Rama alternativa elegida' };
const KIND_LABEL = { passive: 'Pasiva', active: 'Activa', ultimate: 'Definitiva' };

function treeNodeBtn(n) {
  const st = nodeState(n), [x, y] = TREE_POS[n.slot];
  const glyph = n.kind === 'ultimate' ? '✦' : n.kind === 'active' ? '⚡' : n.real ? '◆' : '✧';
  return `<button class="tnode st-${st} k-${n.kind} ${treeSel === n.id ? 'sel' : ''}" data-tnode="${n.id}" style="left:${x}%;top:${y}%" aria-label="${esc(nodeName(n))}">
    <span class="tglyph">${glyph}</span>${hasNode(n.id) ? `<small class="tmx">${mxLabel(n.id)}</small>` : ''}</button>
    <span class="tlabel st-${st}" style="left:${x}%;top:${y}%">${esc(nodeName(n))}</span>`;
}

function treeMap(stat) {
  const nodes = TREE.filter((n) => n.stat === stat && (!n.spec || n.spec === S.spec));
  const by = Object.fromEntries(nodes.map((n) => [n.slot, n]));
  const edges = [['t1', 't2'], ['t2', 'a'], ['t2', 'b'], ['t2', 'act'], ['a', 't4'], ['b', 't4'], ['t4', 'u'], ['act', 'u'], ['u', 't5']].filter(([p, c]) => by[p] && by[c]);
  const lines = edges.map(([p, c]) => {
    const [x1, y1] = TREE_POS[p], [x2, y2] = TREE_POS[c];
    const on = hasNode(by[p].id) && hasNode(by[c].id);
    const dead = exclTaken(by[p]) || exclTaken(by[c]);
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${on ? 'on' : ''} ${dead ? 'dead' : ''}"/>`;
  }).join('');
  return `<div class="tree-map ${stat === 'spec' ? 'spec' : ''}"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${lines}</svg>${nodes.map(treeNodeBtn).join('')}</div>`;
}

function treeSynList() {
  return `<div class="tree-syn">${TREE.filter((n) => n.syn).map((n) => {
    const vis = nodeVisible(n), st = vis ? nodeState(n) : 'locked';
    return `<button class="item tsyn st-${st} ${treeSel === n.id ? 'sel' : ''}" data-tnode="${vis ? n.id : ''}" ${vis ? '' : 'disabled'}><div class="info">
      <b>${vis ? esc(nodeName(n)) : '???'}</b>${vis ? `<span class="tag">${STATE_LABEL[st]}</span>` : ''}
      <div class="desc">${vis ? n.syn.map((k) => STATS[k][1]).join(' + ') : n.secret ? 'Sinergia secreta.' : `Se revela con ${n.syn.map((k) => STATS[k][1]).join(' y ')} en ${n.synReq}.`}</div></div></button>`;
  }).join('')}</div>`;
}

function treeDetail(id) {
  const n = NODE[id];
  if (!n) return '<p class="muted center" style="font-size:14px">Tocá una habilidad para ver sus requisitos.</p>';
  const st = nodeState(n);
  const reqs = [];
  if (n.syn) reqs.push([`${n.syn.map((k) => STATS[k][1]).join(' + ')} en ${n.synReq}`, statOk(n)]);
  else reqs.push([`${STATS[n.stat][1]} ${tStat(n.stat)} / ${n.req}`, statOk(n)]);
  if (n.pre) reqs.push([`Requiere ${n.pre.map((p) => nodeName(NODE[p])).join(' y ')}`, n.pre.every(hasNode)]);
  if (n.preAny) reqs.push([`Requiere ${n.preAny.map((p) => nodeName(NODE[p])).join(' o ')}`, n.preAny.some(hasNode)]);
  if (n.excl) reqs.push(['Rama alternativa: elegir esta bloquea la otra', !exclTaken(n)]);
  const parts = awParts(n);
  const tr = S.tree.trial && S.tree.trial.id === id ? S.tree.trial : null;
  const fail = S.tree.trialFail[id], cool = fail && Date.now() - new Date(fail + 'T12:00') < 2 * 864e5;
  const act = n.kind === 'active' || n.act;
  const blocked = act ? activeBlocked(n) : '';
  return `<div class="tdetail st-${st}">
    <div class="row"><b style="font-size:19px">${esc(nodeName(n))}</b><span><span class="tag">${KIND_LABEL[n.kind]}</span></span></div>
    <div style="margin:4px 0"><span class="tnature ${n.real ? 'real' : 'super'}">${n.real ? '◆ Capacidad real · se entrena' : '✧ Sobrenatural · solo existe en el juego'}</span></div>
    <p style="margin:6px 0;font-size:15px">${n.desc}</p>
    ${n.kind === 'passive' && n.fx && Object.values(n.fx).some((v) => v < 1) ? '<p class="muted" style="font-size:13px;margin:0 0 6px">La maestría aumenta el efecto hasta ×2 (nivel V).</p>' : ''}
    <div class="label">Requisitos</div>
    ${reqs.map(([t, ok]) => `<div style="font-size:14px">${ok ? '✔' : '◻'} ${t}</div>`).join('')}
    <div class="label" style="margin-top:6px">Condición de despertar</div>
    ${parts.map(([l, have, need]) => `<div class="row" style="font-size:14px"><span>${have >= need ? '✔' : '◻'} ${l}</span><b>${Math.min(Math.round(have * 10) / 10, need).toLocaleString('es')} / ${need.toLocaleString('es')}</b></div>${have >= need ? '' : bar('', have, need)}`).join('')}
    ${n.trial ? `<div style="font-size:14px">${trialWon(n) ? '✔' : '◻'} ${TREE_TRIALS[n.trial][0]} (desafío de un día)</div>` : ''}
    ${tr ? `<div class="ttrial">${tr.steps.map((s, i) => `<div class="goal ${s.done ? 'done' : ''}"><span class="name">${s.unit === 'sec' ? `${s.name}: ${fmtMin(s.v)}` : s.unit === 'task' ? s.name : `${s.v} × ${s.name}`}</span>
        ${s.done ? '<span class="check">✔</span>' : `${s.unit === 'sec' ? `<button class="btn small" data-rest="${s.v}" data-label="${esc(s.name)}">⏱</button>` : ''}<button class="btn small" data-ttstep="${i}">Hecho</button>`}</div>`).join('')}
        <p class="center timer rest-view" style="min-height:1.2em"></p></div>` : ''}
    ${!tr && n.trial && !trialWon(n) && countersOk(n) && preOk(n) && statOk(n) && !hasNode(id)
      ? `<button class="btn block" data-ttrial="${id}" ${cool || S.tree.trial ? 'disabled' : ''}>${cool ? 'Podés reintentar en unos días' : S.tree.trial ? 'Ya tenés otra prueba en curso' : `Aceptar: ${TREE_TRIALS[n.trial][0]}`}</button>` : ''}
    ${hasNode(id) ? `<div class="label" style="margin-top:8px">Maestría ${mxLabel(id)}${mxLvl(id) === 5 ? ' · siguiente: Ascendida (efecto ×2,25)' : ''}${mxLvl(id) < MX_MAX ? ` · ${Math.floor(mxPts(id))} / ${MASTERY_STEPS[mxLvl(id)]}` : ' · Ascendida'}</div>
        ${mxLvl(id) < MX_MAX ? bar('', mxPts(id) - MASTERY_STEPS[mxLvl(id) - 1], MASTERY_STEPS[mxLvl(id)] - MASTERY_STEPS[mxLvl(id) - 1]) : ''}
        ${S.inventory.tonic && mxLvl(id) < MX_MAX ? `<button class="btn block small" data-ttonic="${id}">⚗️ Usar Elixir de Maestría (+20) · tenés ${S.inventory.tonic}</button>` : ''}
        ${act ? `<button class="btn block" data-tact="${id}" ${blocked ? 'disabled' : ''}>${blocked || `Activar (${actMP(n)} MP)`}</button>` : ''}`
      : `<button class="btn block" data-tunlock="${id}" ${st === 'ready' ? '' : 'disabled'}>${st === 'ready' ? `Desbloquear · ${n.cost} punto${n.cost > 1 ? 's' : ''} de talento` : st === 'awake' ? `Faltan puntos: cuesta ${n.cost}` : STATE_LABEL[st]}</button>`}
  </div>`;
}

function viewTree() {
  const unlocked = Object.keys(S.tree.nodes).length;
  const tabs = [...Object.keys(STATS), ...(S.spec ? ['spec'] : []), 'syn'];
  if (treeStat === 'spec' && !S.spec) treeStat = 'str';
  const sel = treeSel && NODE[treeSel] && (treeStat === 'syn' ? NODE[treeSel].syn : NODE[treeSel].stat === treeStat) ? treeSel : null;
  const actives = TREE.filter((n) => hasNode(n.id) && (n.kind === 'active' || n.act));
  return fold('tree', `${unlocked} desbloqueadas · ${tpFree()} punto${tpFree() === 1 ? '' : 's'} libre${tpFree() === 1 ? '' : 's'}`, `<div class="win tree-win"><div class="win-title">${TT('Árbol de Habilidades', 'Talentos')}</div>
    <div class="row" style="font-size:14px"><span class="muted">Puntos de talento</span><b class="gold">${tpFree()} <span class="muted" style="font-weight:400">de ${tpEarned()}</span></b></div>
    <details><summary class="muted" style="font-size:13px">¿Cómo se consiguen?</summary><p style="font-size:13px;margin:4px 0">1 cada 3 niveles · 1 cada 3 niveles de logros · 1 por estrella de la constelación · 1 cada 3 jefes semanales · hitos del pase de temporada y metas semanales con ${nodeName(NODE.intU)}.<br>No alcanzan para todo: elegí ramas. Cada habilidad también pide atributo y una condición de despertar.</p></details>
    <div class="seg tseg">${tabs.map((k) => `<button data-tstat="${k}" class="${treeStat === k ? 'on' : ''}">${k === 'syn' ? '✧' : k === 'spec' ? SPECS[S.spec].ico : STATS[k][1]}</button>`).join('')}</div>
    ${treeStat === 'syn' ? treeSynList() : treeMap(treeStat)}
    ${treeDetail(sel)}
    ${actives.length ? `<hr><div class="label">Activas listas</div>${actives.map((n) => `<div class="row" style="padding:3px 0"><span>${esc(nodeName(n))}</span><button class="btn small" data-tact="${n.id}" ${activeBlocked(n) ? 'disabled' : ''}>${activeBlocked(n) || `${actMP(n)} MP`}</button></div>`).join('')}` : ''}
  </div>`);
}

document.addEventListener('click', (ev) => {
  const b = ev.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  if (d.tstat) { treeStat = d.tstat; treeSel = null; render(); return; }
  if (d.tnode) { treeSel = treeSel === d.tnode ? null : d.tnode; render(); return; }
  if (d.tunlock) return unlockNode(d.tunlock);
  if (d.tact) return useActive(d.tact);
  if (d.ttrial) return startTreeTrial(d.ttrial);
  if (d.ttstep) return treeTrialStep(Number(d.ttstep));
  if (d.ttonic) return useTonic(d.ttonic);
});
