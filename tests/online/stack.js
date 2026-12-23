// A local Supabase for the ONLINE tests: the real Postgres, Auth and PostgREST images, plus
// a small gateway that routes like the hosted service and keeps the emails Auth sends.
//   node tests/online/stack.js up      start everything (stays running until Ctrl-C)
//   node tests/online/stack.js down    remove the containers
const { execFileSync, execFile } = require('child_process');
const crypto = require('crypto'), fs = require('fs'), http = require('http'), net = require('net'), path = require('path');

const IMAGES = { db: 'supabase/postgres:17.12.0.013', auth: 'supabase/gotrue:v2.200.0', rest: 'postgrest/postgrest:v16.8' };
const PORT = { db: 54322, auth: 54399, rest: 54330, gateway: 54321, smtp: 54325 };
const SECRET = 'local-tests-only-secret-of-at-least-32-characters', PW = 'postgres';
const APP = process.env.APP_URL || 'http://localhost:8765/';
const GATEWAY = `http://localhost:${PORT.gateway}`;

const b64 = (x) => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
function jwt(claims) {
  const body = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ iss: 'supabase', exp: Math.floor(Date.now() / 1000) + 86400, ...claims })}`;
  return `${body}.${crypto.createHmac('sha256', SECRET).update(body).digest('base64url')}`;
}
const ANON = jwt({ role: 'anon' });

const docker = (...a) => execFileSync('docker', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const psqlArgs = (user, db = 'postgres') => ['exec', '-i', '-e', `PGPASSWORD=${PW}`, 'asc-db', 'psql', '-h', '127.0.0.1', '-p', String(PORT.db), '-U', user, '-d', db, '-X', '-q', '-v', 'ON_ERROR_STOP=1'];
// SQL as the project owner, like the dashboard's SQL editor.
const sql = (text, extra = [], db) => execFileSync('docker', [...psqlArgs('postgres', db), ...extra], { input: text, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
const query = (text) => sql(text, ['-tA']).trim();

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(what, fn) {
  for (let i = 0; i < 240; i++) { try { if (await fn()) return; } catch (e) { /* not yet */ } await sleep(250); }
  throw new Error(`${what} did not start`);
}

const MIGRATIONS = path.join(__dirname, '../../supabase/migrations');
const migrate = (db) => { for (const f of fs.readdirSync(MIGRATIONS).sort()) sql(fs.readFileSync(path.join(MIGRATIONS, f), 'utf8'), ['-1'], db); };

/* ---------- mail ---------- */
const mails = [];
const decodeQP = (s) => s.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
const smtp = net.createServer((c) => {
  let data = null, buf = '', to = '';
  c.on('error', () => {});
  c.write('220 test\r\n');
  c.on('data', (d) => {
    buf += d;
    for (let i; (i = buf.indexOf('\r\n')) >= 0;) {
      const line = buf.slice(0, i); buf = buf.slice(i + 2);
      if (data !== null) {
        if (line === '.') { mails.push({ to, body: decodeQP(data) }); data = null; c.write('250 ok\r\n'); } else data += `${line}\r\n`;
      } else if (/^DATA/i.test(line)) { data = ''; c.write('354 go\r\n'); } else {
        if (/^RCPT/i.test(line)) to = line.match(/<(.*)>/)[1].toLowerCase();
        c.write(/^QUIT/i.test(line) ? '221 bye\r\n' : '250 ok\r\n');
      }
    }
  });
});
async function mailFor(address) {
  for (let i = 0; i < 100; i++) {
    const k = mails.findIndex((m) => m.to === address.toLowerCase());
    if (k >= 0) {
      const { body } = mails.splice(k, 1)[0];
      return { body, code: (body.match(/code: (\d{6,8})/) || [])[1], link: (body.match(/href="([^"]+)"/) || [])[1].replace(/&amp;/g, '&') };
    }
    await sleep(100);
  }
  throw new Error(`no mail for ${address}`);
}

/* ---------- gateway ---------- */
// `down` makes it drop connections and `lose` drops the answer after the server did the work.
const net_ = { down: false, lose: 0 };
const gateway = http.createServer((req, res) => {
  if (net_.down) { req.destroy(); return; }
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization, apikey, x-client-info, content-type, content-profile, accept-profile, x-supabase-api-version, x-retry-count', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
  if (req.method === 'OPTIONS') { res.writeHead(200, cors); res.end(); return; }
  const m = req.url.match(/^\/(auth|rest)\/v1(\/.*)?$/);
  if (!m) { res.writeHead(404); res.end(); return; }
  const templ = req.url.match(/^\/auth\/v1\/verify/);
  const headers = { ...req.headers, host: '127.0.0.1' };
  if (m[1] === 'rest' && !headers.authorization) headers.authorization = `Bearer ${req.headers.apikey || ''}`;
  const up = http.request({ host: '127.0.0.1', port: PORT[m[1]], path: m[2] || '/', method: req.method, headers }, (r) => {
    if (net_.lose > 0 && /submit_events/.test(req.url)) { net_.lose--; r.resume(); r.on('end', () => req.destroy()); return; }
    const h = { ...r.headers }; for (const k of Object.keys(h)) if (k.startsWith('access-control')) delete h[k];
    res.writeHead(r.statusCode, templ ? h : { ...h, ...cors }); r.pipe(res);
  });
  up.on('error', () => { res.writeHead(502, cors); res.end('{}'); });
  req.pipe(up);
});

function down() { try { docker('rm', '-fv', 'asc-rest', 'asc-auth', 'asc-db'); } catch (e) { /* none */ } }

// Mail templates that also show the code, as docs/ONLINE.md asks to configure.
const templates = http.createServer((req, res) => { res.end('<p><a href="{{ .ConfirmationURL }}">Seguir</a></p><p>code: {{ .Token }}</p>'); });

async function start() {
  down();
  const run = (name, image, env, ...cmd) => docker('run', '-d', '--name', name, '--network', 'host', ...Object.entries(env).flatMap(([k, v]) => ['-e', `${k}=${v}`]), image, ...cmd);
  run('asc-db', IMAGES.db, { POSTGRES_PASSWORD: PW, POSTGRES_HOST: '/var/run/postgresql', PGPORT: PORT.db, POSTGRES_PORT: PORT.db, JWT_SECRET: SECRET });
  await until('Postgres', () => { execFileSync('docker', [...psqlArgs('supabase_admin'), '-tAc', "select 1 from pg_roles where rolname = 'supabase_auth_admin'"], { stdio: 'pipe' }); return true; });
  await sleep(1500); // the image restarts once after its own setup
  await until('Postgres', () => { execFileSync('docker', [...psqlArgs('supabase_admin'), '-c', `alter role authenticator password '${PW}'; alter role supabase_auth_admin password '${PW}';`], { stdio: 'pipe' }); return true; });
  await Promise.all([new Promise((r) => smtp.listen(PORT.smtp, r)), new Promise((r) => gateway.listen(PORT.gateway, r)), new Promise((r) => templates.listen(PORT.smtp + 1, r))]);
  const tpl = `http://127.0.0.1:${PORT.smtp + 1}/`;
  run('asc-auth', IMAGES.auth, {
    GOTRUE_API_HOST: '0.0.0.0', GOTRUE_API_PORT: PORT.auth, API_EXTERNAL_URL: `${GATEWAY}/auth/v1`, GOTRUE_SITE_URL: APP, GOTRUE_URI_ALLOW_LIST: `${APP}**`,
    GOTRUE_DB_DRIVER: 'postgres', GOTRUE_DB_DATABASE_URL: `postgres://supabase_auth_admin:${PW}@127.0.0.1:${PORT.db}/postgres`,
    GOTRUE_JWT_SECRET: SECRET, GOTRUE_JWT_EXP: 3600, GOTRUE_JWT_AUD: 'authenticated', GOTRUE_JWT_DEFAULT_GROUP_NAME: 'authenticated', GOTRUE_JWT_ADMIN_ROLES: 'service_role',
    GOTRUE_EXTERNAL_EMAIL_ENABLED: 'true', GOTRUE_MAILER_AUTOCONFIRM: 'false', GOTRUE_PASSWORD_MIN_LENGTH: 8,
    GOTRUE_SMTP_HOST: '127.0.0.1', GOTRUE_SMTP_PORT: PORT.smtp, GOTRUE_SMTP_ADMIN_EMAIL: 'system@example.com', GOTRUE_SMTP_MAX_FREQUENCY: '1ms',
    GOTRUE_MAILER_URLPATHS_CONFIRMATION: '/auth/v1/verify', GOTRUE_MAILER_URLPATHS_RECOVERY: '/auth/v1/verify', GOTRUE_MAILER_TEMPLATES_CONFIRMATION: tpl, GOTRUE_MAILER_TEMPLATES_RECOVERY: tpl,
    GOTRUE_RATE_LIMIT_EMAIL_SENT: 10000, GOTRUE_RATE_LIMIT_VERIFY: 10000, GOTRUE_RATE_LIMIT_TOKEN_REFRESH: 10000, GOTRUE_RATE_LIMIT_OTP: 10000,
  });
  await until('Auth', async () => (await fetch(`${GATEWAY}/auth/v1/health`)).ok);
  migrate();
  run('asc-rest', IMAGES.rest, { PGRST_DB_URI: `postgres://authenticator:${PW}@127.0.0.1:${PORT.db}/postgres`, PGRST_DB_SCHEMAS: 'public', PGRST_DB_ANON_ROLE: 'anon', PGRST_JWT_SECRET: SECRET, PGRST_SERVER_PORT: PORT.rest, PGRST_SERVER_HOST: '127.0.0.1' });
  await until('PostgREST', async () => (await fetch(`${GATEWAY}/rest/v1/`, { headers: { apikey: ANON } })).status < 500);
}
function stop() { smtp.close(); gateway.close(); gateway.closeAllConnections(); templates.close(); templates.closeAllConnections(); down(); }

module.exports = { start, stop, sql, query, mailFor, net: net_, GATEWAY, ANON, SECRET, jwt, sleep, psqlArgs, execFile, migrate };
if (require.main === module) {
  if (process.argv[2] === 'down') down();
  else start().then(() => console.log(`ready: ${GATEWAY}\nanon key: ${ANON}`)).catch((e) => { console.error(e.stderr || e); down(); process.exit(1); });
}
