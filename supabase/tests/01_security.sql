begin;
set local search_path = public, extensions;
select no_plan();

-- Structure: nothing exposed without RLS, nothing writable, nothing callable by mistake
select is((select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity), 0, 'RLS en todas las tablas públicas');
select is((select count(*)::int from information_schema.role_table_grants where table_schema = 'public' and grantee in ('anon', 'PUBLIC')), 0, 'anon no tiene permisos sobre tablas');
select is((select count(*)::int from information_schema.role_table_grants where table_schema = 'public' and grantee = 'authenticated' and privilege_type <> 'SELECT'), 0, 'authenticated solo puede leer tablas');
select is((select count(*)::int from information_schema.role_table_grants where table_schema = 'private' and grantee in ('anon', 'authenticated', 'PUBLIC')), 0, 'el esquema privado no se ve');
select is((select count(*)::int from pg_policies where schemaname = 'public' and cmd <> 'SELECT'), 0, 'no hay políticas de escritura');
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and p.prolang <> (select oid from pg_language where lanname = 'c') and has_function_privilege('anon', p.oid, 'execute')), 0, 'anon no puede ejecutar ninguna función');
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'private' and has_function_privilege('authenticated', p.oid, 'execute')), 0, 'las funciones internas no se pueden llamar');
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and p.prosecdef and not coalesce(p.proconfig, '{}') @> array['search_path=""']), 0, 'SECURITY DEFINER siempre con search_path vacío');
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.prosecdef and p.prosrc not like '%private.caller(%'), 0, 'toda función privilegiada valida al que llama');

select t.hunter('ana'), t.hunter('beto'), t.hunter('caro'), t.hunter('nuevo', false);
select t.points('ana', 500);

select t.as('ana');
select public.link_hunter('00000000-0000-0000-0000-000000000001', '{"level": 72, "total_daily": 120}', false);
select public.create_guild('Gremio Uno', '', 'wolf');
select public.invite_hunter('caro');
select public.submit_events(jsonb_build_array(t.ev('a1', 'pushups', 10)));

-- Direct writes, as a hostile client would try them
select throws_ok($$ insert into public.player_scores (user_id, points) values (auth.uid(), 9999) $$, '42501', null, 'no puede insertar puntos');
select throws_ok($$ update public.player_scores set points = 99999 $$, '42501', null, 'no puede cambiar puntos');
select throws_ok($$ update public.season_scores set points = 99999 $$, '42501', null, 'no puede cambiar puntos de temporada');
select throws_ok($$ insert into public.score_ledger (user_id, mission_id, season_id, points) values (auth.uid(), 1, 1, 100) $$, '42501', null, 'no puede darse recompensas');
select throws_ok($$ update public.mission_progress set completed_at = now(), progress = 999 $$, '42501', null, 'no puede completar misiones a mano');
select throws_ok($$ update public.guild_members set role = 'leader' $$, '42501', null, 'no puede hacerse líder');
select throws_ok($$ insert into public.guild_members (user_id, guild_id) select t.id('beto'), id from public.guilds $$, '42501', null, 'no puede meter gente en un gremio');
select throws_ok($$ update public.guilds set xp = 1000000 $$, '42501', null, 'no puede subir de nivel al gremio');
select throws_ok($$ update public.profiles set username = 'otro' $$, '42501', null, 'no puede editar perfiles sin la función');
select throws_ok($$ delete from public.profiles $$, '42501', null, 'no puede borrar perfiles');
select throws_ok($$ insert into public.missions (template_id, type, title, description, objective, target, reward, starts_on, ends_on) values ('d_push', 'daily', 'x', 'x', 'pushups', 1, 9999, '2030-01-01', '2030-01-01') $$, '42501', null, 'no puede crear misiones');
select throws_ok($$ select private.grant_reward(auth.uid(), 1, 9999) $$, '42501', null, 'no puede llamar a la función que da puntos');
select throws_ok($$ select * from private.event_rules $$, '42501', null, 'no puede leer tablas internas');
select throws_ok($$ select email from auth.users $$, '42501', null, 'no puede leer correos');

-- Reading other people's private data
select t.as('beto');
select is((select count(*)::int from public.hunter_history), 0, 'no ve el historial SOLO ajeno');
select is((select count(*)::int from public.mission_events), 0, 'no ve la actividad ajena');
select is((select count(*)::int from public.mission_progress), 0, 'no ve el progreso ajeno');
select is((select count(*)::int from public.score_ledger), 0, 'no ve el registro de puntos ajeno');
select is((select count(*)::int from public.guild_invites), 0, 'no ve invitaciones ajenas');
select is((select count(*)::int from public.guild_contributions), 0, 'no ve aportes de otro gremio');
select is((public.get_guild((select id from public.guilds)) ->> 'pending'), '[]', 'la ficha del gremio no muestra pendientes a extraños');
select is((public.get_hunter('ana') -> 'solo_level'), 'null'::jsonb, 'el nivel SOLO no se muestra sin permiso');
select is((select count(*)::int from public.profiles), 3, 'los perfiles públicos sí se ven');

-- No session, no profile
select t.as('nuevo');
select throws_ok($$ select public.submit_events('[]') $$, 'P0001', 'no_profile', 'sin perfil no se envía actividad');
reset role;
select t.as_anon();
select throws_ok($$ select * from public.profiles $$, '42501', null, 'sin sesión no se leen perfiles');
select throws_ok($$ select * from public.get_ranking() $$, '42501', null, 'sin sesión no se lee el ranking');
select throws_ok($$ select public.submit_events('[]') $$, '42501', null, 'sin sesión no se envía actividad');
reset role;
select set_config('request.jwt.claims', '{"role":"authenticated"}', true), set_config('role', 'authenticated', true);
select throws_ok($$ select public.save_profile('hola', 'Hola', 'wolf', '') $$, 'P0001', 'not_signed_in', 'token sin usuario: rechazado');
reset role;
select * from finish();
rollback;
