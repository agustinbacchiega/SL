begin;
set local search_path = public, extensions;
select no_plan();
-- Known missions, whatever today is
create function pg_temp.fixed(p_id text, p_type text, p_obj text, p_target int, p_reward int, p_min int default 1) returns void language sql as $$
  insert into private.mission_templates (id, type, title, description, objective, target, reward, min_contributors, active) values (p_id, p_type, p_id, '', p_obj, p_target, p_reward, p_min, false);
  insert into public.missions (template_id, type, title, description, objective, target, reward, min_contributors, starts_on, ends_on)
  select p_id, p_type, p_id, '', p_obj, p_target, p_reward, p_min, d, case when p_type = 'daily' then d else d + 6 end
  from (select case when p_type = 'daily' then (now() at time zone 'utc')::date else (now() at time zone 'utc')::date - 1 end as d) x $$;
select pg_temp.fixed('t_day', 'daily', 'pushups', 40, 15), pg_temp.fixed('t_week', 'weekly', 'pushups', 100, 60), pg_temp.fixed('t_guild', 'guild', 'pushups', 200, 100, 2);

select t.hunter('ana', false), t.hunter('beto'), t.hunter('caro');
select t.as('ana');

-- Profile
select throws_ok($$ select public.save_profile('A', 'Ana', 'wolf', '') $$, 'P0001', 'bad_username');
select throws_ok($$ select public.save_profile('ana<b>', 'Ana', 'wolf', '') $$, 'P0001', 'bad_username');
select throws_ok($$ select public.save_profile('BETO', 'Ana', 'wolf', '') $$, 'P0001', 'username_taken', 'nombre repetido aunque cambien mayúsculas');
select throws_ok($$ select public.save_profile('sistema', 'Ana', 'wolf', '') $$, 'P0001', 'username_taken', 'nombres reservados');
select throws_ok($$ select public.save_profile('ana', '   ', 'wolf', '') $$, 'P0001', 'bad_display_name');
select throws_ok($$ select public.save_profile('ana', 'Ana', 'http://x/y.png', '') $$, 'P0001', 'bad_profile', 'avatar fuera de la lista');
select lives_ok($$ select public.save_profile(' Ana ', ' Ana ', 'wolf', 'Hola') $$);
select lives_ok($$ select public.save_profile('ana_2', 'Ana', 'moon', '') $$, 'editar el perfil propio');
select is((select username || avatar from public.profiles where user_id = auth.uid()), 'ana_2moon');

-- History: declared, never points
select is(public.link_hunter('00000000-0000-0000-0000-00000000000a', '{"level": 80, "total_daily": 300, "best_streak": 40, "stats": {"str": 50, "hack": 1}, "xp": 999999, "points": 5000}', true) ->> 'status', 'linked');
select is((select count(*)::int from public.player_scores), 0, 'el historial SOLO no da puntos');
select is((select stats from public.hunter_history), '{"str": 50}'::jsonb, 'solo se guardan campos conocidos');
select is(public.link_hunter('00000000-0000-0000-0000-00000000000b', '{"level": 1}', true) ->> 'status', 'other_hunter', 'otro Hunter no pisa al vinculado');
select is((select level from public.hunter_history), 80, 'el historial sigue igual');
select is(public.link_hunter('00000000-0000-0000-0000-00000000000b', '{"level": 3}', false, true) ->> 'status', 'linked', 'solo con confirmación');
select is((select solo_level from public.profiles where user_id = auth.uid()), null, 'ocultar el nivel');
select throws_ok($$ select public.link_hunter('00000000-0000-0000-0000-00000000000b', '{"level": "x"}', true) $$, 'P0001', 'bad_history');
select throws_ok($$ select public.link_hunter('00000000-0000-0000-0000-00000000000b', '{}', true) $$, 'P0001', 'bad_history');

-- Events
select is(public.submit_events(jsonb_build_array(t.ev('e1', 'pushups', 30))) -> 'results' -> 0 ->> 'status', 'applied');
select is(public.submit_events(jsonb_build_array(t.ev('e1', 'pushups', 30))) -> 'results' -> 0 ->> 'status', 'duplicate', 'la misma clave no suma dos veces');
select is((select progress from public.mission_progress p join public.missions m on m.id = p.mission_id where m.title = 't_day'), 30);
select is(public.submit_events(jsonb_build_array(t.ev('e2', 'pushups', 20))) -> 'completed' -> 0 ->> 'title', 't_day', 'completa al llegar al objetivo');
select is((select points from public.player_scores where user_id = auth.uid()), (select sum(points)::int from public.score_ledger), 'puntaje = suma del registro');
select is((select points from public.score_ledger l join public.missions m on m.id = l.mission_id where m.title = 't_day'), 15);
select public.submit_events(jsonb_build_array(t.ev('e3', 'pushups', 5)));
select is((select count(*)::int from public.score_ledger l join public.missions m on m.id = l.mission_id where m.title = 't_day'), 1, 'recompensa una sola vez');

select is((select string_agg(x ->> 'status' || coalesce(':' || (x ->> 'reason'), ''), ' ') from jsonb_array_elements(public.submit_events(jsonb_build_array(
  t.ev('b1', 'pushups', -5), t.ev('b2', 'points', 5), jsonb_build_object('key', 'x', 'amount', 'many'), t.ev('b3', 'pushups', 1, '2020-01-01'), t.ev('b4', 'pushups', 1, current_date + 9), t.ev('b5', 'situps', 1))) -> 'results') x),
  'rejected:bad_event rejected:bad_event rejected:bad_event rejected:out_of_window rejected:out_of_window applied', 'un evento malo no frena a los demás');
select is(public.submit_events(jsonb_build_array(t.ev('b6', 'pushups', 1, (now() at time zone 'utc')::date - 3))) -> 'results' -> 0 ->> 'reason', 'before_joining', 'lo anterior a la cuenta no cuenta');
select throws_ok($$ select public.submit_events((select jsonb_agg(t.ev('m' || i, 'pushups', 1)) from generate_series(1, 51) i)) $$, 'P0001', 'too_many_events');

-- Daily limit
select is((public.submit_events(jsonb_build_array(t.ev('c1', 'pushups', 1000000))) -> 'results' -> 0 ->> 'accepted')::int, 500 - 55, 'el servidor recorta al tope diario');
select is(public.submit_events(jsonb_build_array(t.ev('c2', 'pushups', 10))) -> 'results' -> 0 ->> 'reason', 'daily_limit');
select is((select sum(accepted)::int from public.mission_events where event_type = 'pushups'), 500);

-- Generated missions
select is((select string_agg(k || n, ' ' order by k) from (select m ->> 'type' k, count(*) n from jsonb_array_elements(public.get_missions('2020-01-01') -> 'missions') m where m ->> 'title' not like 't\_%' group by 1) x), 'daily3 guild2 weekly3', 'tres diarias, tres semanales, dos de gremio; la fecha se limita a hoy');
select is((public.get_missions('2020-01-01') ->> 'day')::date, (now() at time zone 'utc')::date - 1);
select is(public.get_missions(current_date) -> 'missions', public.get_missions(current_date) -> 'missions', 'pedirlas otra vez no crea más');

-- Guild missions
reset role;
select t.points('ana', 100);
select t.as('ana'); select public.create_guild('Lobos', '', 'wolf'); select public.invite_hunter('beto');
select t.as('beto'); select public.answer_invite((select id from public.guild_invites), true);
select public.submit_events(jsonb_build_array(t.ev('g1', 'pushups', 250)));
select is((select progress from public.guild_mission_progress), 200, 'el progreso del gremio es colectivo y no pasa del objetivo');
select is((select completed_at from public.guild_mission_progress), null, 'uno solo no completa una misión de gremio');
reset role; delete from public.mission_events where user_id = t.id('ana'); -- a new day for Ana's limit
select t.as('ana');
select public.submit_events(jsonb_build_array(t.ev('g2', 'pushups', 3)));
select is((select completed_at from public.guild_mission_progress), null, 'un aporte simbólico no alcanza');
select is((select count(*)::int from jsonb_array_elements(public.submit_events(jsonb_build_array(t.ev('g3', 'pushups', 1))) -> 'completed') x where x ->> 'title' = 't_guild'), 1, 'dos con su parte: completa');
reset role;
select is((select count(*)::int from public.score_ledger l join public.missions m on m.id = l.mission_id where m.title = 't_guild'), 2, 'recompensa a los dos');
select t.as('ana');
select ok((select jsonb_array_length(m -> 'contributions') = 2 and (m ->> 'completed')::boolean and (m ->> 'rewarded')::boolean from jsonb_array_elements(public.get_missions(current_date) -> 'missions') m where m ->> 'title' = 't_guild'), 'muestra los aportes');
select ok((select count(*) >= 3 and bool_or(points = 100) from public.get_mission_history()), 'historial de misiones');

-- Rankings come from the server's own numbers
reset role;
update public.player_scores set points = 400 where user_id = t.id('beto');
select t.points('ana', 400), t.points('caro', 350);
select t.as('caro');
select is((select string_agg(pos || username || hunter_rank, ' ') from public.get_ranking()), '1ana_2D 1betoD 3caroD', 'empates comparten puesto');
select is((select username || pos || total from public.get_ranking(null, 1, 2)), 'caro33', 'paginado');
select is((select count(*)::int from public.get_ranking(null, 25, 50)), 0, 'página vacía');
select is((select username from public.get_ranking() where is_me), 'caro');
select is((public.get_my_standing() ->> 'pos')::int, 3);
select is((select guild_name from public.get_ranking() where username = 'beto'), 'Lobos');
select is((select count(*)::int from public.get_ranking((select id from public.seasons))), 2, 'ranking de temporada');
select is((select name || is_mine from public.get_guild_ranking()), 'Lobosfalse');
select t.as('ana');
select is(public.get_my_standing() #>> '{seasons,0,active}', 'true');

-- A closed season keeps its scores
reset role;
update public.seasons set starts_on = '2020-01-01', ends_on = '2020-01-31', name = 'Vieja';
select t.as('caro');
select public.submit_events(jsonb_build_array(t.ev('s1', 'pushups', 45)));
select is((select string_agg(name || status, ' ' order by starts_on) from public.get_seasons()), 'Viejaclosed Temporada ' || to_char(now() at time zone 'utc', 'MM/YYYY') || 'active');
select is((select count(*)::int from public.season_scores s join public.seasons e on e.id = s.season_id where e.name = 'Vieja' and s.user_id = auth.uid()), 0, 'los puntos nuevos no entran en una temporada cerrada');

-- Deleting the account removes the hunter and leaves the guild with a leader
select t.as('ana'); select public.delete_account();
reset role;
select is(t.id('ana'), null, 'cuenta borrada');
select is((select count(*)::int from public.profiles where username = 'ana_2'), 0);
select is((select role from public.guild_members where user_id = t.id('beto')), 'leader', 'el gremio sigue con otro líder');
select * from finish();
rollback;
