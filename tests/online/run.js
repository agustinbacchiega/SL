// ONLINE tests against a real local Supabase (Docker). Needs no account and no secrets.
//   node tests/online/run.js            everything
//   node tests/online/run.js db         database only
//   node tests/online/run.js app        the app in a browser
//   NO_MAIL=1 node tests/online/run.js app nomail   accounts without email verification
//   node tests/online/run.js serve      leave it all running to try the app by hand
const http = require('http'), fs = require('fs'), path = require('path');
const PORT = 8770, ROOT = path.join(__dirname, '../..');
process.env.APP_URL = `http://localhost:${PORT}/`;
const stack = require('./stack.js');

// The app as published, except for the ONLINE configuration.
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname), file = path.join(ROOT, p === '/' ? 'index.html' : p);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  let body = fs.readFileSync(file);
  if (p.endsWith('online-config.js')) body = `const ONLINE_CONFIG = { url: '${stack.GATEWAY}', key: '${stack.ANON}', mail: ${!process.env.NO_MAIL} };`;
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' });
  res.end(body);
});

let failures = 0;
const check = (name, cond, detail = '') => { console.log(`${cond ? '✔' : '✖'} ${name}${cond ? '' : `  → ${detail}`}`); if (!cond) failures++; };

(async () => {
  const what = process.argv[2];
  await stack.start();
  await new Promise((r) => server.listen(PORT, r));
  if (what === 'serve') { console.log(`${process.env.APP_URL}`); process.on('SIGINT', () => { stack.stop(); process.exit(); }); return; }
  try {
    if (what !== 'app') await require('./db.js')(check);
    else stack.sql(fs.readFileSync(path.join(ROOT, 'supabase/tests/00_helpers.sql'), 'utf8'));
    if (what !== 'db') await require('./app.js')(check, stack, process.argv.slice(3));
  } catch (e) { check('las pruebas terminaron', false, e.stderr || e.stack); }
  server.close(); server.closeAllConnections(); stack.stop();
  console.log(failures ? `\n${failures} prueba(s) fallaron` : '\nTodas las pruebas ONLINE pasaron');
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e.stderr || e); stack.stop(); process.exit(1); });
