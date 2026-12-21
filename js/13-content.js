'use strict';

/* ================= ASCENSION · CONTENT ================= */
// All text below is original, written for this app.

// Daily message at the top of the quests tab (Solo Leveling). Mixed tones:
// System notices, motivation, mystery, philosophy and the world of the Gates.
const SYSTEM_QUOTES = [
  '[El Sistema no premia la intensidad de un día. Premia la repetición de todos.]',
  '[Advertencia: la comodidad es el estado más peligroso de un Jugador.]',
  'El cazador más débil de la humanidad también empezó con una flexión.',
  '[Las Puertas no esperan a que estés listo. Prepararte es tu responsabilidad.]',
  'Nadie ve el entrenamiento que hacés cuando nadie mira. Por eso cuenta doble.',
  '[Has sido elegido. Lo que hagas con eso no lo decide el Sistema.]',
  'La fuerza no se encuentra en una mazmorra. Se construye antes de entrar.',
  '[Notificación: tu límite de ayer no es tu límite de hoy.]',
  'Un rango es una etiqueta. Lo que hacés todos los días es tu verdadero nivel.',
  '[El dolor de hoy es la experiencia que se acumula para mañana.]',
  'Las sombras obedecen a quien nunca deja de avanzar.',
  '[Misión oculta detectada: hacer lo que dijiste que ibas a hacer.]',
  'No hay atajos en el Sistema. Solo hay días que se suman.',
  '[El miedo es una alerta, no una orden.]',
  'Cada repetición es un mensaje a tu yo del futuro: "seguí".',
  '[Detectando potencial no utilizado...]',
  'El que se levanta después de caer ya es más fuerte que el que nunca cayó.',
  '[Un Jugador que descansa bien no está perdiendo el tiempo: está recuperando HP.]',
  'Las Puertas se abren sin aviso. Los fuertes ya estaban entrenando.',
  '[La disciplina es una habilidad pasiva. Siempre está activa.]',
  'No te compares con los cazadores de rango S. Ellos tampoco empezaron ahí.',
  '[Has recibido un nuevo día. Úsalo.]',
  'Lo difícil no es empezar. Lo difícil es el día catorce.',
  '[El Sistema registra cada acción. También las que no hacés.]',
  'El silencio antes del entrenamiento es donde se decide todo.',
  '[Recordatorio: el progreso lento sigue siendo progreso.]',
  'Un ejército empieza con una sola sombra.',
  '[La evolución requiere incomodidad.]',
  'Los monarcas no nacieron coronados. Se ganaron cada nivel.',
  '[Estado del Jugador: en construcción. Seguí construyendo.]',
  'Si hoy no tenés ganas, hacé la versión mínima. El Sistema cuenta la constancia.',
  '[Las estadísticas suben con hechos, no con intenciones.]',
  'El mundo cambió cuando aparecieron las Puertas. Vos cambiás cuando aparecés vos.',
  '[Peligro: la excusa de hoy se convierte en el hábito de mañana.]',
  'La fatiga pasa. La satisfacción de haber cumplido se queda.',
  '[Hay una recompensa que el Sistema no puede darte: el respeto propio.]',
  'Entrenar es una conversación con tu cuerpo. Hoy escuchalo, pero no lo dejes ganar.',
  '[Has subido de nivel en algo que no se ve en la ventana de estado.]',
  'El que domina su rutina domina su día.',
  '[No existe el Jugador perfecto. Existe el Jugador que vuelve.]',
  'Antes de pedir más poder, demostrá que podés sostener el que tenés.',
  '[Las Puertas Rojas no avisan. Tu preparación tampoco debería.]',
  'Cada día cumplido es una pared más en tu fortaleza.',
  '[El Arquitecto diseñó el Sistema. Tu destino lo diseñás vos.]',
  'Ser fuerte no es no tener miedo. Es entrar a la mazmorra igual.',
  '[La misión diaria no es un castigo. Es la llave de todo lo demás.]',
  'Dormir, comer bien y entrenar: la trinidad de cualquier cazador.',
  '[Has acumulado más experiencia de la que creés.]',
  'Los débiles esperan motivación. Los fuertes ya tienen un horario.',
  '[Un Jugador sin descanso es un Jugador con HP prestado.]',
  'La primera serie es para el cuerpo. La última, para la voluntad.',
  '[El Sistema no puede entrenar por vos. Solo puede mostrarte el camino.]',
  'Algunos llaman suerte a lo que en realidad fueron trescientos días de práctica.',
  '[Observación: tu yo de hace un mes estaría orgulloso.]',
  'La oscuridad no asusta a quien aprendió a moverse en ella.',
  '[Recompensa disponible para quien complete lo que empezó.]',
  'No hace falta ganar todos los días. Hace falta no rendirse ninguno.',
  '[El nivel 100 se alcanza de a un nivel por vez.]',
  'Lo que hoy pesa, mañana va a ser tu calentamiento.',
  '[Un error es información. Un patrón de errores es una misión pendiente.]',
  'Tu peor enemigo no está detrás de una Puerta: está en la voz que dice "mañana".',
  '[Hay misiones que no aparecen en ninguna ventana. Las más importantes.]',
  'El cuerpo logra lo que la mente sostiene.',
  '[La racha no es el objetivo. Es la prueba.]',
  'Un verdadero cazador estudia al enemigo. Estudiate a vos mismo.',
  '[Advertencia: estás más cerca de lo que pensás.]',
  'El poder sin control es solo ruido. Entrená también la calma.',
  '[El Sistema te eligió por lo que podés llegar a ser, no por lo que sos.]',
  'Levantate. Siempre hay una misión más.',
  '[¡Levántate!]',
];

// More letters from Varka during the expedition (Favonius theme).
const VARKA_LETTERS_EXTRA = [
  'Hoy cruzamos un río helado. Nadie quería ser el primero, así que lo fui yo. A veces liderar es solo eso.',
  'Un caballero no mide su fuerza por cuánto levanta, sino por cuántas veces vuelve a levantarlo.',
  'La expedición me enseñó que el cansancio miente: siempre dice que no podés un paso más.',
  'Mondstadt es la ciudad de la libertad. La libertad también es elegir entrenar cuando nadie te obliga.',
  'Anoche contamos historias junto al fuego. Las mejores eran de gente que no se rindió.',
  'No envidien la fuerza de otro. Pregúntenle cuántos amaneceres le costó.',
  'El viento del oeste no sopla fuerte todos los días, pero nunca deja de soplar.',
  'Si la montaña parece imposible, miren solo el próximo paso. Después el siguiente.',
  'Un escudo se forja con golpes. Un caballero, también.',
  'Hoy un explorador se torció el tobillo. Descansó, y mañana sigue. Escuchar al cuerpo es parte del oficio.',
  'Las canciones de los bardos hablan de héroes. Nunca de lo mucho que entrenaban antes.',
  'Jean me escribe que los nuevos reclutas son entusiastas. El entusiasmo dura una semana; la disciplina, una vida.',
  'Cuidar lo que comen es tan importante como cuidar su espada.',
  'Un día malo no borra un mes bueno. Sigan.',
  'En la expedición no hay espectadores. Todos cargan algo.',
  'El orgullo de un caballero no está en no caer, sino en no quedarse en el suelo.',
  'Me preguntan si extraño Mondstadt. Extraño su viento. Por eso lo llevo en cada marcha.',
  'Entrenen la paciencia: la fuerza llega tarde, pero llega para quedarse.',
  'Hoy no hubo batallas. Solo caminar, cargar y montar campamento. Así se gana una expedición.',
  'Si tienen dudas, entrenen. Si tienen certezas, entrenen igual.',
  'El frío pone a prueba la voluntad. Su rutina es su abrigo.',
  'Un buen líder no grita órdenes: da el ejemplo y espera que lo sigan.',
  'Que el viento los encuentre en movimiento.',
  'Los reclutas cuentan las repeticiones. Los veteranos cuentan los años.',
  'Descansen con la misma seriedad con la que entrenan. Lo digo en serio.',
  'Barbatos nos dio el viento. Lo que hagamos con él es cosa nuestra.',
  'No necesitan un mandoble para ser fuertes. Necesitan volver mañana.',
  'La nieve borra las huellas. La constancia las vuelve a marcar.',
  'Escribí esta carta con las manos cansadas. Así debería sentirse un buen día.',
  'Cada caballero de Favonius empezó sin saber sostener la espada. Recuérdenlo cuando duden.',
  'Hay días para avanzar y días para resistir. Los dos cuentan.',
  'Cuando la tormenta pase, sigan entrenando. Cuando no pase, también.',
  'Un caballero que se cuida es un caballero que puede proteger a otros.',
  'Hoy los lobos aullaron cerca del campamento. Nadie durmió mucho, pero todos marcharon.',
  'Si sienten que no avanzan, miren hacia atrás. Van a ver cuánto camino hicieron.',
  'El mejor momento para empezar fue ayer. El segundo mejor es esta mañana.',
  'La fuerza que se presume se pierde. La que se practica se queda.',
  'Mondstadt no necesita héroes perfectos. Necesita caballeros que aparezcan.',
  'Aprendan de sus derrotas como de un buen maestro: con respeto y sin rencor.',
  'Las estrellas del norte brillan distinto. Ustedes también lo harán, con tiempo.',
];
const GM_LETTERS_EXTRA = [
  'Bajo mi régimen no se negocia con la pereza. Se la vence temprano.',
  'Un Gran Maestro también duda. La diferencia es que entrena mientras duda.',
  'Sostener el régimen una semana es fácil. Sostenerlo cuando llueve, eso es de caballero.',
  'Si hoy te cuesta, bien. Eso significa que estás entrenando de verdad.',
  'La carga de la mochila es la misma que la de la responsabilidad. Acostumbrate a las dos.',
  'Te elegí para este régimen porque demostraste constancia. No me hagas cambiar de opinión.',
  'Las marchas largas no se ganan con velocidad, se ganan sin parar.',
  'Tu cuerpo ya sabe lo que tiene que hacer. Tu cabeza, que no lo frene.',
  'Hoy la expedición caminó doce horas. Tu entrenamiento es corto en comparación. Hacelo completo.',
  'No te pido que seas el mejor. Te pido que no faltes.',
  'Un régimen sin descanso no es disciplina, es imprudencia. Dormí.',
  'Cuando vuelva, quiero entrenar a tu lado. Prepará las piernas.',
  'Cada serie extra es un paso más cerca del norte.',
  'Los Caballeros de Favonius no se miden en días buenos, sino en semanas completas.',
];

// Weekly requests (Solo Leveling). Same structure as WEEKLY_REQUESTS:
// [who, role, quote, task, kind]. Quotes are original, written for this app.
const WEEKLY_REQUESTS_SL = [
  ['Yoo Jinho', 'Vicepresidente del Gremio Ahjin', '¡Hyung-nim! Un gran cazador también necesita amigos.', 'Visitá o llamá a alguien con quien no hablás hace tiempo.', 'social'],
  ['Sung Jinah', 'Estudiante', '¿Me mostrás algo que hayas hecho vos? Algo que no sea pelear.', 'Dedicá 30 minutos a crear algo: dibujar, cocinar una receta nueva, armar algo con tus manos.', 'creativo'],
  ['Go Gunhee', 'Presidente de la Asociación', 'Un cazador que no planifica sobrevive de casualidad.', 'Escribí un plan para la semana que viene: objetivos, horarios y comidas.', 'hábitos'],
  ['Esil Radiru', 'Noble demonio', 'Los humanos escriben para no olvidar. Qué costumbre curiosa... mostrame.', 'Escribí una página: un cuento, un poema o una carta.', 'creativo'],
  ['Kim Chul', 'Cazador de rango A', '¿Querés ser fuerte? Probá algo que no domines.', 'Probá un deporte o una actividad física que nunca hayas hecho.', 'aventura'],
  ['Baek Yoonho', 'Maestro del Gremio Tigre Blanco', 'Un cazador que solo conoce su gimnasio no conoce el mundo.', 'Pasá al menos 1 hora en la naturaleza: parque, plaza grande, montaña o playa.', 'aventura'],
  ['Choi Jong-In', 'Maestro del Gremio de Cazadores', 'La magia es conocimiento aplicado. Aprendé algo nuevo.', 'Dedicá 1 hora a aprender algo nuevo que te interese.', 'mente'],
  ['Hwang Dongsoo', 'Cazador de rango S', 'Tu peor enemigo es la distracción.', 'Pasá una noche entera sin redes sociales.', 'hábitos'],
  ['Ma Dongwook', 'Cazador de rango A', 'Todo mapa empieza caminando por donde nunca fuiste.', 'Caminá 5 km por una zona que no conozcas.', 'aventura'],
  ['Thomas Andre', 'Cazador de rango Nacional', '¡La fuerza bruta también necesita cerebro! Leé.', 'Leé 50 páginas en la semana.', 'mente'],
  ['Park Kyung-hye', 'Tu madre', 'Comé bien, por favor. Y cocinate algo que no sea instantáneo.', 'Cocinate algo saludable que nunca hayas preparado.', 'hábitos'],
  ['Woo Jinchul', 'Jefe del Equipo de Vigilancia', 'Los detalles salvan vidas. Ordená tu terreno.', 'Hacé una limpieza a fondo de un ambiente de tu casa.', 'hábitos'],
  ['Min Byung-Gu', 'Sanador de rango A', 'Ayudar a otro también fortalece al que ayuda.', 'Ayudá a alguien con algo que le cueste.', 'social'],
  ['Cha Hae-In', 'Cazadora de rango S', 'La espada se afina con disciplina, no con prisa.', 'Hacé 3 sesiones de 20 minutos de movilidad, yoga o baile.', 'cuerpo'],
  ['Yoo Myunghan', 'Presidente de Yoojin Construcción', 'Un buen constructor ordena antes de construir.', 'Ordená tu escritorio y tus archivos digitales.', 'hábitos'],
  ['Han Song-Yi', 'Cazadora novata', '¡La música me ayuda antes de cada Puerta! ¿Y a vos?', 'Escuchá un álbum completo sin hacer otra cosa, o aprendé una canción.', 'creativo'],
  ['Lim Tae-Gyu', 'Arquero de rango S', 'Desde arriba se ve todo el campo de batalla.', 'Subí a un lugar alto con buena vista: un cerro, una terraza o un mirador.', 'aventura'],
  ['Kang Hyuk', 'Médico de la Asociación', 'El azúcar y el alcohol nublan los reflejos.', 'Pasá la semana sin alcohol ni bebidas azucaradas.', 'hábitos'],
  ['Lee Joohee', 'Sanadora de rango B', 'Sanar también es dormir. Cuidá tu descanso.', 'Dormí 7 horas o más durante 5 noches esta semana.', 'hábitos'],
  ['Sung Il-Hwan', 'Cazador desaparecido', 'A veces la mejor ayuda es escuchar.', 'Tené una conversación larga y sin pantallas con alguien.', 'social'],
];

/* ---------- cosmetics (season pass) ---------- */

const COSMETICS = {
  aura_cyan: { type: 'aura', name: ['Aura Holográfica', 'Aura Anemo'] },
  aura_violet: { type: 'aura', name: ['Aura de las Sombras', 'Aura Electro'] },
  aura_crimson: { type: 'aura', name: ['Aura Carmesí', 'Aura Pyro'] },
  aura_gold: { type: 'aura', name: ['Aura del Monarca', 'Aura del Arconte'] },
  aura_ascended: { type: 'aura', name: ['Aura Ascendida', 'Aura Celestial'] },
  frame_hex: { type: 'frame', name: ['Marco Hexagonal', 'Marco de Favonius'], color: ['#3fb6ff', '#4fd1b4'] },
  frame_rune: { type: 'frame', name: ['Marco Rúnico', 'Marco de Cecilias'], color: ['#b48cff', '#e8c46a'] },
};
const cosmName = (id) => COSMETICS[id].name[S.theme === 'varka' ? 1 : 0];
function giveCosm(id) {
  if (!S.cosm.owned.includes(id)) S.cosm.owned.push(id);
  const c = COSMETICS[id];
  if (!S.cosm[c.type]) S.cosm[c.type] = id;
}
const nameClass = () => (S.cosm && S.cosm.aura ? `aura ${S.cosm.aura}` : '');

function viewCosmetics() {
  const owned = S.cosm.owned.filter((id) => COSMETICS[id]);
  if (!owned.length) return '';
  const row = (type, label) => {
    const list = owned.filter((id) => COSMETICS[id].type === type);
    if (!list.length) return '';
    return `<div class="label" style="margin-top:6px">${label}</div>${list.map((id) => `<div class="row" style="padding:3px 0">
      <span class="${type === 'aura' ? `aura ${id}` : ''}">${cosmName(id)}</span>
      <button class="btn small" data-cosm="${id}">${S.cosm[type] === id ? 'Quitar' : 'Usar'}</button></div>`).join('')}`;
  };
  return fold('cosm', `${owned.length} desbloqueado${owned.length === 1 ? '' : 's'}`, `<div class="win"><div class="win-title">Apariencia</div>
    <p class="muted" style="margin-top:0;font-size:14px">Cosméticos del pase de temporada: el aura cambia tu nombre en Estado y el marco cambia tu tarjeta.</p>
    ${row('aura', 'Aura de nombre')}${row('frame', 'Marco de tarjeta')}</div>`);
}

/* ---------- new titles & weekly snapshots ---------- */

function checkNewTitles() {
  if (!S.awakened || !S.profile) return;
  if ((S.engine.followed || 0) >= 30) unlockTitle('tactician');
  if (Object.keys(S.dom.types || {}).length >= 8) unlockTitle('keymaster');
  const v = Object.values(S.stats), lo = Math.min(...v), hi = Math.max(...v);
  if (lo >= 30 && hi <= lo * 1.25) unlockTitle('balanced');
  if (S.season && S.season.lvl >= 40) unlockTitle('seasonvet');
  if ((S.shadows || []).length >= 50) unlockTitle('shadowlord');
  if ((S.wreqDone || 0) >= 10) unlockTitle('mentor');
  if (studyH() >= 50) unlockTitle('scholar');
  if (['strU', 'vitU', 'agiU', 'intU', 'perU'].filter((x) => S.tree.nodes[x]).length >= 3) unlockTitle('architect');
  // One stats snapshot per week, so the analysis can see how attributes grow.
  const wk = weekStart();
  if (!S.statHist.length || S.statHist[S.statHist.length - 1].w !== wk) {
    S.statHist.push({ w: wk, level: S.level, stats: { ...S.stats } });
    if (S.statHist.length > 60) S.statHist.splice(0, S.statHist.length - 60);
  }
}

document.addEventListener('click', (ev) => {
  const b = ev.target.closest('button');
  if (!b) return;
  if (b.dataset.cosm) {
    const id = b.dataset.cosm, t = COSMETICS[id].type;
    S.cosm[t] = S.cosm[t] === id ? null : id;
    save(); render(); return;
  }
  if (b.dataset.commdel) return commissionDone(Number(b.dataset.commdel), true);
});
