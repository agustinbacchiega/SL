# El Sistema — Solo Leveling

App web instalable (PWA) que convierte tu entrenamiento diario en el Sistema de *Solo Leveling*. Funciona offline y guarda todo en el dispositivo.

## Las seis secciones

| Sección | Qué tiene |
|---|---|
| **Status** | Ficha, XP, rango, atributos y lo próximo por hacer. Plegados: calendario y diario, progreso y récords, cuerpo y descanso, evaluación, crónica |
| **Quests** | *Daily* (prioridades, misión diaria, misiones menores, entrenamiento y estudio), *Weekly* (metas, jefe, petición, seminario, pruebas de fuerza), *Side*, *Special* (incursión, mazmorras, emergencia, Monarca, informe) y *Awakening* (cambios de clase, pruebas de habilidad, Protocolo de Rango S) |
| **Skills** | Árboles, habilidades equipables, constelación y ejército |
| **Inventory** | Objetos, equipo, apariencia y tienda |
| **Titles** | Título activo, obtenidos, requisitos, logros e historial |
| **System** | Mensaje del día, evento, registro de avisos, análisis, historia y ajustes |

## ONLINE (opcional)

Capa compartida sobre la partida SOLO: rankings, Gremios, misiones y perfil público, con cuenta de Supabase. Sin configurar no aparece, y SOLO funciona igual sin cuenta ni Internet. Arquitectura, seguridad y puesta en marcha: [docs/ONLINE.md](docs/ONLINE.md).

## Fiel al canon

- **Despertar**: "Has adquirido las cualificaciones para ser un Jugador. ¿Aceptarás?" (si rechazás, tu corazón se detiene en 0.02 s).
- **Misión Diaria — Preparativos para volverse poderoso**: 100 flexiones, 100 abdominales, 100 sentadillas y 10 km de carrera, con cuenta regresiva hasta medianoche y la advertencia de castigo.
- **Recompensas**: recuperación total, +3 puntos de atributo, Caja Aleatoria, XP y oro.
- **Zona de Castigo**: si no completás la diaria perdés HP, se corta la racha y el Sistema se pone en rojo. Para sobrevivir tenés que pasar X horas (4 h canon) sin usar las apps prohibidas y hacer el ejercicio de castigo.
- **Ventana de Estado**: nivel, clase, título, rango (E → D → C → B → A → S → Nivel Nacional), HP, MP, fatiga y STR / VIT / AGI / INT / PER / WIL. Cada nivel da +3 puntos para repartir. WIL no se compra: sube 1 cada 7 misiones diarias y cada punto sobre 10 baja 1% el HP perdido en castigos (máximo 30%).
- **Habilidades**: Tenacidad, Sprint, Sed de Sangre, Sigilo, Daga Mortal y, tras el cambio de clase, Extracción de Sombras ("¡Levántate!").
- **Cambio de Clase** en nivel 40 → Nigromante. Al nivel 100 → título *Monarca de las Sombras*.
- **Títulos**, que se consiguen con misiones secretas y dan bonus, **Tienda**, **Inventario**, **Mazmorras Instantáneas** (llaves) y **Misiones Secundarias** personalizadas.

## Evaluación del Jugador

Al despertar, el Sistema hace una evaluación: sexo, edad, altura, peso actual y objetivo, meta (perder grasa, ganar músculo, recomposición, resistencia o salud), nivel de actividad, flexiones, carrera, lesiones, tiempo disponible y horario preferido. Con eso:

- asigna la **misión diaria** a tu nivel (con menos carga en la zona lesionada) y la sube un 10% cada 7 misiones completadas, hasta llegar al estándar canon de 100 / 100 / 100 / 10 km;
- define tus **estadísticas iniciales**;
- estima IMC, calorías, proteína y agua, y agrega misiones secundarias acordes a tu objetivo;
- ajusta la hora del recordatorio.

En *Status → Cuerpo y Descanso* podés registrar tu peso y ver el progreso hacia la meta, en *Status → Evaluación* repetir la evaluación, y en *System → Dificultad* editarla a mano.

La misión diaria trae además un **cronómetro de entrenamiento** y temporizadores de descanso (30, 60 y 90 s).

## Rutinas

*Quests → Daily* muestra el entrenamiento de hoy, y *Plan y Biblioteca* arma un **plan semanal** según tu evaluación: objetivo, días que entrenás, nivel, lesiones y tiempo disponible. Hay 8 rutinas con nombres del anime y ejercicios reales sin equipo:

| Rutina | Enfoque |
|---|---|
| Despertar | Cuerpo completo, principiante |
| Arsenal de Igris | Fuerza, tren superior |
| Pasos del Lobo | Fuerza, piernas y glúteos |
| Núcleo de Sombra | Core y estabilidad |
| Persecución de Kasaka | HIIT, quema de grasa |
| Marcha de la Legión | Resistencia, cardio |
| Fortaleza de Tank | Hipertrofia, volumen |
| Respiración del Monarca | Movilidad y recuperación |

Las repeticiones y series se ajustan a tu nivel, la cantidad de ejercicios a tu tiempo, y si tenés una lesión se reemplazan los ejercicios de riesgo (marcados como *adaptado*). Los ejercicios por tiempo tienen cuenta regresiva. Completar una rutina da XP.

## Progresión extra

- **Curva de niveles**: pensada para llegar al nivel 100 en alrededor de un año a un año y medio de constancia.
- **Habilidades equipables**: 3 ranuras, 4 desde el nivel 25 y 5 tras el cambio de clase. Hay 12 habilidades que se desbloquean por nivel, más la de clase.
- **Mazmorras raras**: Puertas Rojas (3 oleadas, más XP) y la Mazmorra Doble (muy rara), con jefes variados por rango.
- **Eventos aleatorios**: misiones de emergencia con tiempo límite, comerciante con descuentos, puertas con llaves gratis, bendiciones de XP y cofres.
- **Pruebas de fuerza**: flexiones máximas, sentadillas en 1 minuto, plancha, burpees en 3 minutos y 1 km. Registran récords y desbloquean títulos.
- **Entrenamiento guiado**: cada rutina se puede hacer paso a paso, con series, temporizador automático para ejercicios por tiempo y descansos que avanzan solos.
- **Jefe semanal**: cada semana aparece un jefe con HP que baja con todo lo que hacés (diaria, rutinas, mazmorras, pruebas, diario…). Si lo vencés antes del domingo hay recompensa grande.
- **Tarjeta de cazador**: genera una imagen con tu nivel, rango, estadísticas y récords para compartir.
- **Progreso**: gráficos de constancia semanal, peso y récords de las pruebas.
- **Estadísticas reales**: los seis atributos suben solos con el entrenamiento acumulado (cada 1.000 flexiones, 25 km, etc.).
- **Reevaluación de rango** mensual según las pruebas de fuerza, independiente del nivel.
- **Semana de descarga** automática cada 6 semanas: objetivos y rutinas −30% (se puede desactivar).
- **Régimen del Gran Maestro** (tema Favonius): tras 2 semanas de constancia y superar una prueba de un día, la diaria pasa a ×1,5 y las rutinas suman una serie, a cambio de +50% de XP, protogemas ×2, semana perfecta con premio y un mandoble exclusivo. Dos ausencias en una semana lo quitan.
- **Modo pausa**: hasta 7 días por mes sin castigos y con la racha congelada (enfermedad, lesión o viaje). Si faltaste y la activás recién al día siguiente, también cubre esa falta: anula el castigo y devuelve la racha, a cambio de un día más.
- **Petición semanal** (tema Favonius): cada semana un personaje de Mondstadt pide algo distinto (social, creativo, hábitos, aventura), con amistad por personaje.
- **Encargos diarios** (tema Favonius): 4 tareas chicas por día del Gremio de Aventureros.
- **Constelación** C1–C6: estrellas propias que se encienden con metas (diarias, nivel, jefes, racha, rutinas) y dan efectos; la C6 activa la Resonancia Estelar.
- **Akademiya de Sumeru** (tema Favonius): el estudio, con Darshan y mentor (Alhaitham, Kaveh, Tighnari, Layla, Lisa, Wanderer), sesiones 25/5 o libres, meta diaria, seminario semanal, tesis mensual defendida ante Nahida, rangos académicos y los Matra de Cyno.
- **Diario**: en el Calendario, cada día tiene una entrada de texto y un estado de ánimo. La de hoy da +15 XP y los días con entrada se marcan con ✎.
- **Logros** con 4 o 5 niveles cada uno y recompensas, y **títulos con requisitos visibles** (salvo los secretos).

## ASCENSION (actualización v2)

Todo lo nuevo funciona en los dos temas, con su propia estética, y se guarda en la misma partida.

- **Árboles de habilidades** (*Skills*): uno por atributo (STR, VIT, AGI, INT, PER) con 7 habilidades cada uno, más 5 sinergias secretas entre atributos. Cada habilidad pide nivel del atributo, habilidades previas, una **condición de despertar** con datos reales (y, en el nivel 4, una prueba de un día) y **puntos de talento**. Hay ramas alternativas: elegir una bloquea la otra. Las habilidades desbloqueadas ganan **maestría** (I–V) al hacer las actividades de su rama, y la maestría aumenta el efecto hasta ×2. Cada habilidad indica si es una **capacidad real** (se entrena) o **sobrenatural** (solo existe en el juego). Las activas usan MP y tienen enfriamiento.
- **Puntos de talento**: salen del progreso ya hecho (1 cada 3 niveles, 1 cada 3 niveles de logros, 1 por estrella de la constelación, 1 cada 3 jefes semanales) y de hitos (Monarcas, incursiones, metas semanales). No alcanzan para todo.
- **Análisis del Sistema** (*System*): observaciones con tus números reales (qué rama progresa más, cuál se descuida, qué ejercicio falla en los días incompletos, en qué día de la semana faltás, si repetís siempre la misma rutina, si necesitás recuperación, tiempo declarado vs. medido, ánimo vs. rendimiento). Con menos de 7 días de registros lo dice en vez de inventar. Propone **3 metas semanales** (*Quests → Weekly*) explicando por qué, y puede ajustar la carga con un botón.
- **Prioridades del Sistema** (*Quests → Daily*): motor que ordena las misiones de todas las fuentes (diaria, castigo, emergencias, mazmorras, jefe, rutina del plan, encargos, petición, estudio, secundarias, metas, despertares) según urgencia, rama más débil, fatiga y tu tiempo disponible, sin repetir lo que venís ignorando.
- **Portal de Mazmorras**: 12 tipos (Puerta, Torre, Cacería Exterior, Asedio, Santuario, Archivo Prohibido, Torre del Vigía, Guarida de los Gemelos, Laberinto, Abismo sin Fondo y 2 secretas), con costo de 1 a 3 llaves, requisitos, condiciones especiales (Gravedad, Contrarreloj, Niebla, Bendición, Codicia) y mecánicas distintas (pisos, oleadas cronometradas, salas ocultas, oleadas infinitas, recuperación, estudio). Hasta 2 por día. Con 15 llaves o más, las llaves que caen al azar se convierten en oro. Son opcionales.
- **Títulos y habilidades reequilibrados**: mismos nombres e identificadores, pero los que solo daban XP u oro ahora tienen efectos propios (botín garantizado, castigos más cortos, mazmorras secretas, maestría, delegar encargos…). Hay 9 títulos nuevos.
- **Paridad entre temas**: Solo Leveling ahora tiene Misiones Menores, Petición Semanal (personajes de Solo Leveling), Entrenamiento Mental (estudio con mentores de la Asociación de Cazadores), Protocolo de Rango S y el Mensaje del Sistema diario (70 frases). Mondstadt suma 40 cartas de Varka y 14 del régimen.
- **Datos**: la partida se migra a la versión 2 sin borrar nada, se guarda una copia de la partida anterior (`sl-system-v1-backup-v1`) y, si los datos guardados no se pueden leer, la app no los sobrescribe.

## Niveles avanzados y novedades (v3)

- **Más allá del canon**: al llegar a 100 / 100 / 100 / 10 km, cada 14 diarias se desbloquea una variante más difícil de un ejercicio (flexiones arqueras, sentadillas pistol, fartlek…). Respeta las lesiones y se elige en *System → Dificultad*. Cada nivel de variante suma XP a la diaria.
- **Ciclos mensuales**: cada mes tiene un foco (fuerza, resistencia, potencia o movilidad) que ordena el plan semanal y ajusta series, repeticiones y descansos. Se puede desactivar.
- **Segundo cambio de clase (nivel 70)**: Soberano de las Sombras, Asesino o Tanque (en Mondstadt: Capitán de Caballería, Explorador de la Orden o Caballero de la Catedral), con prueba de un día y árbol propio de 4 habilidades.
- **Ejército**: las sombras (o caballeros) ascienden de Soldado a General al repetirse y se asignan a 4 puestos con efectos.
- **Incursiones**: 4 días seguidos, 3 llaves, una fase por día; si faltás uno, fracasa.
- **Monarca del mes**: un jefe que se vence con los números de todo el mes.
- **Calor del Arquitecto (nivel 50)**: reglas voluntarias más duras a cambio de más XP.
- **Trascendencia**: quinto nivel de cada árbol (atributo 75) y maestría Ascendida (✦, efecto ×2,25).
- **Niveles de Monarca**: después del 100, cada nivel da un punto de talento.
- **Copia de seguridad**: botón para guardar la partida en Archivos/iCloud/Drive, recordatorio si pasan 14 días y 3 copias automáticas diarias restaurables.
- **Descanso y nutrición**: sueño, pasos, proteína y agua; completan misiones solas y alimentan el Análisis. Desde Atajos del iPhone: `https://agustinbacchiega.github.io/SL/?sueno=7.5&pasos=9000&proteina=1&agua=1`.
- **Gráfico de atributos**, **Crónica anual** compartible e **Historia** en 10 capítulos por tema que se desbloquean por nivel.

## ASCENSION 2.0

- La app pasa de cinco pestañas con módulos repetidos a las seis secciones de arriba.
- **El Pase de Temporada terminó.** Lo ganado se conserva; los talentos y títulos que daban puntos de temporada ahora dan XP.
- **Los créditos de estudio pasaron a oro** (1 crédito = 3,75 de oro, el cambio que ya compartían las dos tiendas). La Cápsula y el Elixir se compran en la tienda común.
- **Datos**: partida versión 3. La anterior se copia antes en `sl-system-v1-backup-v2`; lo que dejó de mostrarse sigue guardado y lo convertido queda anotado en `upgrade`.

## Bloqueo de apps en el castigo

Una app web no puede bloquear otras apps por sí sola, así que se apoya en el sistema del teléfono (configurable en *System → Zona de Castigo*):

- **iPhone**: la app ejecuta un Atajo y le pasa la hora de fin del castigo. Una automatización de Atajos te devuelve a la pantalla de inicio si abrís una app prohibida antes de esa hora. Los pasos están dentro de la app.
- **Android**: el botón abre Bienestar Digital para activar el Modo concentración con esas apps.
- **Solo por honor**: cuenta regresiva y lista de apps, sin bloqueo real.

## Secretos

- **Misión secreta "Superar los límites"**: hacer el doble de la misión diaria da una recompensa oculta (XP, oro y Caja Aleatoria) cada día que lo logres.
- **Mazmorras**: cada llave genera 2 oleadas y un jefe (Lycan, Kasaka, Igris, Cerbero, Vulcan, Baran) adaptados a tu objetivo y lesiones. Los ejercicios por tiempo usan cuenta regresiva y los jefes pueden soltar otra llave.

## Instalar

1. Activá GitHub Pages en *Settings → Pages → Source: GitHub Actions*. El workflow publica en cada push.
2. Abrí la URL en el celular:
   - **Android (Chrome)**: menú ⋮ → *Instalar app*.
   - **iPhone (Safari)**: Compartir → *Agregar a inicio*.

Para probarla en local: `python3 -m http.server` y entrá a `http://localhost:8000`.

## Código y pruebas

El código está en `js/`, dividido por área y cargado en orden (`01-data.js` … `09-input.js`, luego `11-tree.js`, `12-domains.js`, `13-content.js`, `14-insight.js`, `15-endgame.js`, `16-life.js` y por último `10-boot.js`). Las pruebas de punta a punta (`tests/e2e.js`, con Playwright) corren en GitHub Actions antes de cada publicación; si fallan, no se publica.

```
python3 -m http.server 8765 &
node tests/e2e.js        # todo
node tests/e2e.js 15 18  # solo esas secciones
```

Fan app sin afiliación oficial.
