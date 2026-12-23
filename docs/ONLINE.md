# ASCENSION ONLINE

SOLO es la base: funciona sin cuenta, sin Internet y sin backend. ONLINE se agrega encima y **solo lee** la partida; nunca la modifica ni la reemplaza.

## Puesta en marcha

El proyecto `ascension` (São Paulo, plan gratuito) ya existe, con los pasos 1, 2 y 5 hechos. Lo que sigue sirve para completarlo o para montar otro desde cero.

### 1. Crear el proyecto

En [supabase.com](https://supabase.com/dashboard) → *New project*. Guardá la contraseña de la base: no va en el repositorio.

### 2. Crear las tablas y funciones

*SQL Editor → New query*. Pegá y ejecutá **en este orden** cada archivo de `supabase/migrations/`:

1. `20261223234009_schema.sql`
2. `20261223234022_security.sql`
3. `20261223234054_hunters.sql`
4. `20261223234100_guilds.sql`
5. `20261223234147_missions.sql`

Son para un proyecto nuevo: crean todo y no borran nada. Con la CLI es equivalente: `supabase link --project-ref …` y `supabase db push`.

### 3. Autenticación

*Authentication → URL Configuration*:

- **Site URL**: `https://agustinbacchiega.github.io/SL/`
- **Redirect URLs**: `https://agustinbacchiega.github.io/SL/**`

*Authentication → Sign In / Providers → Email*: activado, con *Confirm email* según el paso 4 y mínimo de 8 caracteres.

### 4. Correos

**Modo actual: sin verificación** (`mail: false` en `online-config.js`). *Confirm email* va apagado en *Authentication → Sign In / Providers → Email*. Cualquiera crea su cuenta al instante, pero una contraseña olvidada no se puede recuperar y la app lo avisa. Para pasar a correos verificados: configurar lo que sigue, encender *Confirm email* y cambiar a `mail: true`.

El correo incluido en Supabase es para pruebas: solo entrega a miembros del equipo del proyecto y con un límite muy bajo por hora. Para jugadores reales, configurá un **SMTP propio** en la sección de correos de *Authentication*. Hasta entonces nadie de afuera puede verificar su cuenta ni recuperar la contraseña.

En las plantillas **Confirm signup** y **Reset password** agregá el código, además del enlace. En iPhone el enlace abre Safari y no la app instalada; con el código se termina todo dentro de la app:

```html
<p>Código: <b>{{ .Token }}</b></p>
```

### 5. Conectar la app

*Project Settings → API Keys*. Copiá la URL del proyecto y la clave **publishable** (`sb_publishable_…`) o la `anon` clásica en `js/online/online-config.js`:

```js
const ONLINE_CONFIG = { url: 'https://xxxx.supabase.co', key: 'sb_publishable_…' };
```

Esas dos son públicas por diseño: lo que protege los datos es RLS. **Nunca** pongas la `service_role` ni una `sb_secret_…`. Si se pega una por error la app la rechaza y ONLINE no se activa, pero la clave ya estaría expuesta y habría que rotarla.

### 6. Publicar

En GitHub, *Settings → Pages → Source: GitHub Actions*. Cada push a `master` corre las pruebas SOLO y ONLINE, y publica solo si pasan todas. Al cambiar archivos de la app hay que subir el número de `CACHE` en `sw.js`.

### 7. Verificar

Crear una cuenta real, confirmar el correo, vincular el Hunter, registrar una actividad y ver que la misión avance.

## Arquitectura

| Archivo | Qué hace |
|---|---|
| `js/online/online-config.js` | URL y clave pública. Vacío = ONLINE apagado |
| `online-client.js` | Cliente de Supabase (se carga recién al usarse), almacenamiento propio, errores |
| `online-sync.js` | Diferencia entre lo registrado en SOLO y lo ya informado, cola, reintentos |
| `online-auth.js` | Registro, sesión, recuperación, enlaces de correo |
| `online-profile.js` | Perfil, vinculación del Hunter, cuenta |
| `online-rankings.js`, `online-guilds.js`, `online-missions.js` | Una sección cada uno |
| `online-ui.js` | Navegación, carga de datos, acciones |

En el dispositivo: `sl-system-v1` es la partida SOLO, sin cambios; `sl-online-v1` tiene la cola, las marcas y la última información vista; `sl-online-auth` es la sesión.

### Sincronización

Después de cada guardado, la app compara los totales del día con lo ya informado y encola la diferencia. Cada evento lleva su propia clave única y **sale de la cola solo cuando el servidor respondió por él**. Si la respuesta se pierde, se reenvía con la misma clave y el servidor no lo cuenta dos veces.

Estados: `CONNECTED`, `SYNC PENDING`, `OFFLINE`, `SYNC ERROR`.

### Jugadores existentes

Al vincular se guarda un resumen **declarado** (nivel, atributos, diarias, mejor racha), privado salvo que el jugador elija mostrar su nivel. No da puntos. Si la cuenta ya tenía otro Hunter, la app pregunta y no pisa nada.

## Seguridad

- Un visitante sin sesión no puede leer ni ejecutar nada.
- Con sesión solo hay lectura, limitada por RLS. No existe ninguna escritura directa: todo pasa por funciones que validan identidad, rol y límites.
- Puntos, puestos, niveles de Gremio y recompensas los calcula la base. Cada misión se cobra una sola vez por jugador.
- Topes diarios por tipo de actividad, y solo se aceptan registros de los últimos 3 días.
- Correo, historial y actividad individual son privados.

**Límite conocido**: el servidor controla reglas, topes y duplicados, pero no puede saber si las flexiones se hicieron. La actividad la declara el jugador.

## Pruebas

```bash
node tests/online/run.js
```

Levanta en Docker las imágenes oficiales de Supabase (Postgres, Auth, PostgREST), aplica las migraciones y prueba base, seguridad y app. No necesita cuenta ni claves. Con `serve` queda todo encendido para probar a mano en `http://localhost:8770/`.
