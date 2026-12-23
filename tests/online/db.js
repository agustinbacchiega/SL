// Database tests: pgTAP files plus the races that need several connections at once.
// Needs the stack running (tests/online/run.js starts it).
const fs = require('fs'), path = require('path');
const { sql, query, psqlArgs, execFile } = require('./stack.js');
const DIR = path.join(__dirname, '../../supabase/tests');

module.exports = async function db(check) {
  sql(fs.readFileSync(path.join(DIR, '00_helpers.sql'), 'utf8'));
  for (const f of fs.readdirSync(DIR).sort().slice(1)) {
    let out = '';
    try { out = sql(fs.readFileSync(path.join(DIR, f), 'utf8'), ['-tA']); } catch (e) { check(`${f} terminó`, false, e.stderr + e.stdout.slice(-600)); continue; }
    const bad = out.split('\n').filter((l, i, a) => /^not ok/.test(l) || (/^#/.test(l) && a.some((x) => /^not ok/.test(x))));
    check(`pgTAP ${f}: ${(out.match(/^ok/gm) || []).length} comprobaciones`, !bad.length && /^1\.\.\d+/m.test(out), bad.join('\n'));
  }

  // Runs one statement per connection, all at the same time, as the given hunters.
  const race = (jobs) => Promise.all(jobs.map(([who, stmt]) => new Promise((res) => {
    const p = execFile('docker', [...psqlArgs('postgres'), '-tA'], (e, out, err) => res(e ? (err.match(/ERROR: +(.*)/) || [0, err])[1] : 'ok'));
    p.stdin.end(`begin; select t.as('${who}'); select pg_sleep(greatest(0, extract(epoch from (date_trunc('second', clock_timestamp()) + interval '1 second' - clock_timestamp())))); ${stmt}; commit;`);
  })));
  const count = (r, x) => r.filter((y) => y === x).length;
  sql(`select t.hunter('hr' || i), t.points('hr' || i, 100) from generate_series(1, 6) i;`);
  query(`begin; select t.as('hr1'); select public.create_guild('Carrera A', '', 'wolf'); select t.as('hr2'); select public.create_guild('Carrera B', '', 'wolf');
    select t.as('hr3'); select public.request_membership(id) from public.guilds where name like 'Carrera%'; commit;`);
  const req = (g) => `select public.answer_invite((select i.id from public.guild_invites i join public.guilds x on x.id = i.guild_id where x.name = '${g}' and i.status = 'pending'), true)`;
  let r = await race([['hr1', req('Carrera A')], ['hr2', req('Carrera B')]]);
  check('dos gremios aceptan a la vez: entra en uno solo', count(r, 'ok') === 1 && query("select count(*) from public.guild_members where user_id = t.id('hr3')") === '1', r.join(' | '));

  const day = "(now() at time zone 'utc')::date";
  r = await race(Array(6).fill(['hr4', `select public.submit_events(jsonb_build_array(t.ev('same', 'pushups', 50), t.ev('same2', 'daily', 1)))`]));
  check('el mismo envío 6 veces a la vez cuenta una', count(r, 'ok') === 6 && query("select sum(accepted) from public.mission_events where user_id = t.id('hr4')") === '51', r.join(' | '));
  r = await race([1, 2, 3, 4, 5, 6].map((i) => ['hr5', `select public.submit_events(jsonb_build_array(t.ev('cap${i}', 'pushups', 200)))`]));
  check('envíos simultáneos no superan el tope diario', count(r, 'ok') === 6 && query("select sum(accepted) from public.mission_events where user_id = t.id('hr5')") === '500', r.join(' | '));
  check('puntaje = suma del registro para todos', query('select count(*) from public.player_scores s where s.user_id in (t.id(\'r4\'), t.id(\'r5\')) and points <> 100 + (select coalesce(sum(points), 0) from public.score_ledger l where l.user_id = s.user_id)') === '0');

  // The whole guild sends at once and finishes a guild mission together
  sql(`insert into public.guild_members (user_id, guild_id) select t.id(x), g.id from public.guilds g, unnest(array['hr4', 'hr5', 'hr6']) x where g.name = 'Carrera A';
    insert into private.mission_templates values ('race', 'guild', 'race', '', 'situps', 40, 100, 2, false);
    insert into public.missions (template_id, type, title, description, objective, target, reward, min_contributors, starts_on, ends_on) select 'race', 'guild', 'race', '', 'situps', 40, 100, 2, ${day}, ${day};`);
  r = await race(['hr1', 'hr4', 'hr5', 'hr6'].flatMap((w) => [1, 2].map((i) => [w, `select public.submit_events(jsonb_build_array(t.ev('gm${i}', 'situps', 10), t.ev('gd${i}', 'run', 500)))`])));
  check('gremio entero a la vez: sin bloqueos y una recompensa por persona', count(r, 'ok') === 8 && query("select count(*) || '/' || count(distinct user_id) from public.score_ledger l join public.missions m on m.id = l.mission_id where m.title = 'race'") === '4/4', r.join(' | '));
  r = await race([['hr1', 'select public.leave_guild()'], ['hr4', 'select public.leave_guild()'], ['hr5', 'select public.leave_guild()']]);
  check('se van tres a la vez: queda un líder', count(r, 'ok') === 3 && query("select count(*) filter (where role = 'leader') || '/' || count(*) from public.guild_members m join public.guilds g on g.id = m.guild_id where g.name = 'Carrera A'") === '1/' + query("select count(*) from public.guild_members m join public.guilds g on g.id = m.guild_id where g.name = 'Carrera A'"), r.join(' | '));
};
