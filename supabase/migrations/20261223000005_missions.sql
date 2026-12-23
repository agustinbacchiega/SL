-- ASCENSION ONLINE · 5. Seasons, missions and scoring

-- Seasons are UTC months, created the first time they are needed (no scheduled jobs).
create function private.current_season() returns int
language plpgsql set search_path = '' as $$
declare d date := date_trunc('month', now() at time zone 'utc')::date; s int;
begin
  select id into s from public.seasons where starts_on = d;
  if s is null then
    insert into public.seasons (name, starts_on, ends_on) values ('Temporada ' || to_char(d, 'MM/YYYY'), d, (d + interval '1 month - 1 day')::date)
      on conflict (starts_on) do nothing;
    select id into s from public.seasons where starts_on = d;
  end if;
  return s;
end $$;

-- Missions of a day and its week, the same for everyone: 3 daily, 3 weekly and 2 for guilds,
-- each with a different objective, picked by date.
create function private.ensure_missions(p_day date) returns void
language plpgsql set search_path = '' as $$
declare k record;
begin
  for k in select * from (values ('daily', p_day, p_day, 3),
      ('weekly', date_trunc('week', p_day)::date, date_trunc('week', p_day)::date + 6, 3),
      ('guild', date_trunc('week', p_day)::date, date_trunc('week', p_day)::date + 6, 2)) as v (kind, d1, d2, n) loop
    continue when exists (select 1 from public.missions where type = k.kind and starts_on = k.d1);
    perform pg_advisory_xact_lock(hashtextextended('missions', 2));
    continue when exists (select 1 from public.missions where type = k.kind and starts_on = k.d1);
    insert into public.missions (template_id, type, title, description, objective, target, reward, min_contributors, starts_on, ends_on)
    select id, type, title, description, objective, target, reward, min_contributors, k.d1, k.d2 from (
      select distinct on (objective) * from private.mission_templates where active and type = k.kind order by objective, md5(id || k.d1)
    ) t order by md5(t.id || k.d1::text) limit k.n;
  end loop;
end $$;

-- The only place that grants points. Once per hunter and mission: the ledger's unique key
-- decides, so a repeat does nothing.
create function private.grant_reward(p_user uuid, p_mission bigint, p_points int) returns boolean
language plpgsql set search_path = '' as $$
declare s int := private.current_season(); g uuid;
begin
  insert into public.score_ledger (user_id, mission_id, season_id, points) values (p_user, p_mission, s, p_points)
    on conflict (user_id, mission_id) do nothing;
  if not found then return false; end if;
  insert into public.player_scores as t (user_id, points) values (p_user, p_points)
    on conflict (user_id) do update set points = t.points + excluded.points, updated_at = now();
  insert into public.season_scores as t (season_id, user_id, points) values (s, p_user, p_points)
    on conflict (season_id, user_id) do update set points = t.points + excluded.points, updated_at = now();
  select guild_id into g from public.guild_members where user_id = p_user;
  if g is not null then
    update public.guilds set xp = xp + p_points where id = g;
    insert into public.guild_season_scores as t (season_id, guild_id, points) values (s, g, p_points)
      on conflict (season_id, guild_id) do update set points = t.points + excluded.points, updated_at = now();
  end if;
  return true;
end $$;

-- What a member must add to share a guild reward: 2% of the target.
create function private.min_share(p_target int) returns int language sql immutable set search_path = '' as $$ select greatest(1, p_target / 50) $$;

-- Receives activity done in SOLO. The client says what was done and when; the server decides
-- what counts, moves the missions and grants the rewards. Safe to send again.
--   event: { key, type, amount, day }
--   result per event: applied | duplicate | rejected (with a reason). All three are final.
create function public.submit_events(p_events jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.caller();
  utc_today date := (now() at time zone 'utc')::date;
  joined date; g uuid; g_joined date;
  e jsonb; v_key text; v_type text; v_amount int; v_day date; v_cap int; used int; ok int; ev bigint;
  why text; results jsonb := '[]'; completed jsonb := '[]';
  m record; r record; done timestamptz;
begin
  if p_events is null or jsonb_typeof(p_events) <> 'array' then raise exception 'bad_events'; end if;
  if jsonb_array_length(p_events) > 50 then raise exception 'too_many_events'; end if;
  select (created_at at time zone 'utc')::date into joined from public.profiles where user_id = me;
  -- Lock the guild first (see file 4), then read the membership again.
  select guild_id into g from public.guild_members where user_id = me;
  if g is not null then
    perform 1 from public.guilds where id = g for update;
    select guild_id, (joined_at at time zone 'utc')::date into g, g_joined from public.guild_members where user_id = me and guild_id = g;
  end if;

  for e in select * from jsonb_array_elements(p_events) loop
    why := null; v_cap := null; v_key := null;
    begin
      v_key := e ->> 'key'; v_type := e ->> 'type'; v_amount := (e ->> 'amount')::int; v_day := (e ->> 'day')::date;
    exception when others then why := 'bad_event';
    end;
    if why is null then
      select daily_cap into v_cap from private.event_rules where event_type = v_type;
      if v_cap is null or v_key is null or char_length(v_key) not between 8 and 64 or v_amount is null or v_amount <= 0 or v_day is null then why := 'bad_event';
      -- Three days of margin for phones that were offline; one ahead for time zones.
      elsif v_day < utc_today - 3 or v_day > utc_today + 1 then why := 'out_of_window';
      elsif v_day < joined - 1 then why := 'before_joining';
      end if;
    end if;
    if why is not null then
      results := results || jsonb_build_object('key', v_key, 'status', 'rejected', 'reason', why);
      continue;
    end if;

    select coalesce(sum(accepted), 0) into used from public.mission_events where user_id = me and occurred_on = v_day and event_type = v_type;
    ok := greatest(0, least(v_amount, v_cap - used));
    insert into public.mission_events (user_id, idempotency_key, event_type, amount, accepted, occurred_on)
      values (me, v_key, v_type, v_amount, ok, v_day) on conflict (user_id, idempotency_key) do nothing returning id into ev;
    if not found then
      results := results || jsonb_build_object('key', v_key, 'status', 'duplicate');
      continue;
    end if;
    if ok = 0 then
      results := results || jsonb_build_object('key', v_key, 'status', 'rejected', 'reason', 'daily_limit');
      continue;
    end if;
    results := results || jsonb_build_object('key', v_key, 'status', 'applied', 'accepted', ok);

    perform private.ensure_missions(v_day);
    for m in select * from public.missions where objective = v_type and v_day between starts_on and ends_on order by id loop
      if m.type <> 'guild' then
        done := null;
        insert into public.mission_progress as t (mission_id, user_id, progress) values (m.id, me, least(m.target, ok))
          on conflict (mission_id, user_id) do update set progress = least(m.target, t.progress + ok), updated_at = now();
        update public.mission_progress set completed_at = now() where mission_id = m.id and user_id = me and completed_at is null and progress >= m.target
          returning completed_at into done;
        if done is not null and private.grant_reward(me, m.id, m.reward) then
          completed := completed || jsonb_build_object('title', m.title, 'type', m.type, 'points', m.reward);
        end if;
      elsif g is not null and v_day >= g_joined - 1 then
        insert into public.guild_mission_progress as t (mission_id, guild_id, progress) values (m.id, g, least(m.target, ok))
          on conflict (mission_id, guild_id) do update set progress = least(m.target, t.progress + ok), updated_at = now();
        insert into public.guild_contributions as t (mission_id, guild_id, user_id, amount) values (m.id, g, me, ok)
          on conflict (mission_id, guild_id, user_id) do update set amount = t.amount + ok, updated_at = now();
        update public.guild_mission_progress p set completed_at = now()
          where p.mission_id = m.id and p.guild_id = g and p.completed_at is null and p.progress >= m.target
            and (select count(*) from public.guild_contributions c where c.mission_id = m.id and c.guild_id = g and c.amount >= private.min_share(m.target)) >= m.min_contributors;
        -- Everyone still in the guild who did their share gets the reward, also those who
        -- reach it after the guild already finished.
        if exists (select 1 from public.guild_mission_progress where mission_id = m.id and guild_id = g and completed_at is not null) then
          for r in select c.user_id from public.guild_contributions c join public.guild_members gm on gm.user_id = c.user_id and gm.guild_id = c.guild_id
              where c.mission_id = m.id and c.guild_id = g and c.amount >= private.min_share(m.target) order by c.user_id loop
            if private.grant_reward(r.user_id, m.id, m.reward) and r.user_id = me then
              completed := completed || jsonb_build_object('title', m.title, 'type', m.type, 'points', m.reward);
            end if;
          end loop;
        end if;
      end if;
    end loop;
  end loop;
  return jsonb_build_object('results', results, 'completed', completed,
    'points', coalesce((select points from public.player_scores where user_id = me), 0));
end $$;

/* ---------- reads ---------- */

-- Current missions with the caller's progress. Definer because it may have to create them.
create function public.get_missions(p_day date) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.caller(); utc_today date := (now() at time zone 'utc')::date; d date; g uuid;
begin
  d := greatest(utc_today - 1, least(utc_today + 1, coalesce(p_day, utc_today)));
  perform private.ensure_missions(d);
  select guild_id into g from public.guild_members where user_id = me;
  return jsonb_build_object('day', d, 'in_guild', g is not null, 'missions', (
    select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'type', m.type, 'title', m.title, 'description', m.description,
        'objective', m.objective, 'target', m.target, 'reward', m.reward, 'ends_on', m.ends_on,
        'progress', coalesce(case when m.type = 'guild' then gp.progress else mp.progress end, 0),
        'completed', case when m.type = 'guild' then gp.completed_at is not null else mp.completed_at is not null end,
        'rewarded', exists (select 1 from public.score_ledger l where l.user_id = me and l.mission_id = m.id),
        'min_contributors', m.min_contributors, 'min_share', private.min_share(m.target),
        'contributions', case when m.type = 'guild' and g is not null then (
          select coalesce(jsonb_agg(jsonb_build_object('username', p.username, 'display_name', p.display_name, 'amount', c.amount, 'is_me', c.user_id = me) order by c.amount desc, p.username), '[]')
          from public.guild_contributions c join public.profiles p using (user_id) where c.mission_id = m.id and c.guild_id = g) end
      ) order by m.id), '[]')
    from public.missions m
    left join public.mission_progress mp on mp.mission_id = m.id and mp.user_id = me
    left join public.guild_mission_progress gp on gp.mission_id = m.id and gp.guild_id = g
    where (m.type = 'daily' and m.starts_on = d) or (m.type <> 'daily' and d between m.starts_on and m.ends_on)));
end $$;

-- Everything below runs with the caller's own permissions (RLS applies).

create function public.get_mission_history(p_limit int default 20, p_offset int default 0)
returns table (title text, type text, starts_on date, ends_on date, progress int, target int, completed boolean, points int)
language sql stable set search_path = '' as $$
  select m.title, m.type, m.starts_on, m.ends_on, x.progress, m.target, x.completed, l.points
  from (
    select mission_id, progress, completed_at is not null as completed from public.mission_progress where user_id = auth.uid()
    union all
    select c.mission_id, gp.progress, gp.completed_at is not null from public.guild_contributions c
      join public.guild_mission_progress gp using (mission_id, guild_id) where c.user_id = auth.uid()
  ) x join public.missions m on m.id = x.mission_id
  left join public.score_ledger l on l.mission_id = m.id and l.user_id = auth.uid()
  order by m.ends_on desc, m.id desc limit least(greatest(p_limit, 1), 50) offset greatest(p_offset, 0)
$$;

-- p_season null: all time.
create function public.get_ranking(p_season int default null, p_limit int default 25, p_offset int default 0)
returns table (pos bigint, username text, display_name text, avatar text, points int, hunter_rank text, guild_name text, guild_emblem text, is_me boolean, total bigint)
language sql stable set search_path = '' as $$
  with s as (
    select user_id, points from public.player_scores where p_season is null and points > 0
    union all
    select user_id, points from public.season_scores where season_id = p_season and points > 0
  ), r as (select user_id, points, rank() over (order by points desc) as pos, count(*) over () as total from s)
  select r.pos, p.username, p.display_name, p.avatar, r.points, public.hunter_rank(coalesce(ps.points, 0)), g.name, g.emblem, r.user_id = auth.uid(), r.total
  from r join public.profiles p using (user_id)
  left join public.player_scores ps using (user_id)
  left join public.guild_members gm using (user_id) left join public.guilds g on g.id = gm.guild_id
  order by r.pos, p.username limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0)
$$;

create function public.get_guild_ranking(p_season int default null, p_limit int default 25, p_offset int default 0)
returns table (pos bigint, id uuid, name text, emblem text, level int, points int, members bigint, is_mine boolean, total bigint)
language sql stable set search_path = '' as $$
  with s as (
    select g.id, g.xp as points from public.guilds g where p_season is null and g.xp > 0
    union all
    select guild_id, points from public.guild_season_scores where season_id = p_season and points > 0
  ), r as (select s.id, s.points, rank() over (order by s.points desc) as pos, count(*) over () as total from s)
  select r.pos, g.id, g.name, g.emblem, public.guild_level(g.xp), r.points,
    (select count(*) from public.guild_members m where m.guild_id = g.id),
    exists (select 1 from public.guild_members m where m.guild_id = g.id and m.user_id = auth.uid()), r.total
  from r join public.guilds g using (id) order by r.pos, g.name limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0)
$$;

-- My position now and in every season I scored in.
create function public.get_my_standing() returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'points', coalesce(me.points, 0), 'rank', public.hunter_rank(coalesce(me.points, 0)),
    'pos', case when me.points > 0 then 1 + (select count(*) from public.player_scores o where o.points > me.points) end,
    'seasons', (select coalesce(jsonb_agg(jsonb_build_object('id', se.id, 'name', se.name, 'active', (now() at time zone 'utc')::date between se.starts_on and se.ends_on,
        'points', s.points, 'pos', 1 + (select count(*) from public.season_scores o where o.season_id = s.season_id and o.points > s.points)) order by se.starts_on desc), '[]')
      from public.season_scores s join public.seasons se on se.id = s.season_id where s.user_id = auth.uid()))
  from (select 1) one left join public.player_scores me on me.user_id = auth.uid()
$$;

create function public.get_seasons() returns table (id int, name text, starts_on date, ends_on date, status text)
language sql stable set search_path = '' as $$
  select id, name, starts_on, ends_on, case when (now() at time zone 'utc')::date > ends_on then 'closed' else 'active' end
  from public.seasons order by starts_on desc limit 24
$$;

create function public.get_hunter(p_username text) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('username', p.username, 'display_name', p.display_name, 'avatar', p.avatar, 'bio', p.bio, 'solo_level', p.solo_level,
    'since', p.created_at, 'points', coalesce(s.points, 0), 'rank', public.hunter_rank(coalesce(s.points, 0)), 'is_me', p.user_id = auth.uid(),
    'guild', case when g.id is not null then jsonb_build_object('id', g.id, 'name', g.name, 'emblem', g.emblem, 'role', m.role) end)
  from public.profiles p left join public.player_scores s using (user_id)
  left join public.guild_members m using (user_id) left join public.guilds g on g.id = m.guild_id
  where p.username = lower(p_username)
$$;

create function public.search_guilds(p_query text default '', p_limit int default 20, p_offset int default 0)
returns table (id uuid, name text, description text, emblem text, level int, members bigint, max_members int, total bigint)
language sql stable set search_path = '' as $$
  select g.id, g.name, g.description, g.emblem, public.guild_level(g.xp), (select count(*) from public.guild_members m where m.guild_id = g.id), 30, count(*) over ()
  from public.guilds g where strpos(lower(g.name), lower(btrim(coalesce(p_query, '')))) > 0 or btrim(coalesce(p_query, '')) = ''
  order by g.xp desc, g.name limit least(greatest(p_limit, 1), 50) offset greatest(p_offset, 0)
$$;

-- p_id null: my guild.
create function public.get_guild(p_id uuid default null) returns jsonb
language sql stable set search_path = '' as $$
  with me as (select guild_id, role from public.guild_members where user_id = auth.uid()),
  se as (select id from public.seasons where (now() at time zone 'utc')::date between starts_on and ends_on)
  select jsonb_build_object('id', g.id, 'name', g.name, 'description', g.description, 'emblem', g.emblem, 'level', public.guild_level(g.xp), 'xp', g.xp,
    'created_at', g.created_at, 'max_members', 30, 'my_role', (select role from me where guild_id = g.id),
    'pos', case when g.xp > 0 then 1 + (select count(*) from public.guilds o where o.xp > g.xp) end,
    'members', (select jsonb_agg(jsonb_build_object('username', p.username, 'display_name', p.display_name, 'avatar', p.avatar, 'role', m.role, 'joined_at', m.joined_at,
        'points', coalesce(s.points, 0), 'is_me', m.user_id = auth.uid()) order by array_position(array['leader', 'officer', 'member'], m.role), coalesce(s.points, 0) desc, p.username)
      from public.guild_members m join public.profiles p using (user_id) left join public.season_scores s on s.user_id = m.user_id and s.season_id = (select id from se) where m.guild_id = g.id),
    -- RLS: empty unless I am staff of this guild, or the invitation or request is mine.
    'pending', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'kind', i.kind, 'username', p.username, 'display_name', p.display_name, 'avatar', p.avatar, 'expires_at', i.expires_at, 'is_me', i.user_id = auth.uid()) order by i.created_at), '[]')
      from public.guild_invites i join public.profiles p using (user_id) where i.guild_id = g.id and i.status = 'pending' and i.expires_at > now()))
  from public.guilds g where g.id = coalesce(p_id, (select guild_id from me))
$$;

create function public.get_my_invites() returns table (id uuid, kind text, guild_id uuid, guild_name text, guild_emblem text, expires_at timestamptz)
language sql stable set search_path = '' as $$
  select i.id, i.kind, g.id, g.name, g.emblem, i.expires_at from public.guild_invites i join public.guilds g on g.id = i.guild_id
  where i.user_id = auth.uid() and i.status = 'pending' and i.expires_at > now() order by i.created_at desc
$$;

/* ---------- who may call what ---------- */

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'private') or (n.nspname = 'public' and p.proname in ('hunter_rank', 'guild_level', 'save_profile', 'link_hunter', 'delete_account',
      'create_guild', 'edit_guild', 'invite_hunter', 'request_membership', 'answer_invite', 'cancel_invite', 'leave_guild', 'remove_member', 'set_member_role', 'delete_guild',
      'submit_events', 'get_missions', 'get_mission_history', 'get_ranking', 'get_guild_ranking', 'get_my_standing', 'get_seasons', 'get_hunter', 'search_guilds', 'get_guild', 'get_my_invites')) loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    if f::text not like 'private.%' then execute format('grant execute on function %s to authenticated', f); end if;
  end loop;
end $$;
