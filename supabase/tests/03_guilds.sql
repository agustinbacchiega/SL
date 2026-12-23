begin;
set local search_path = public, extensions;
select no_plan();
select t.hunter('lider'), t.hunter('oficial'), t.hunter('uno'), t.hunter('dos'), t.hunter('rival');
select t.as('lider');
select throws_ok($$ select public.create_guild('Alfa', '', 'wolf') $$, 'P0001', 'not_enough_points', 'crear un gremio pide puntos verificados');
reset role; select t.points('lider', 50), t.points('rival', 50);
select t.as('lider');
select throws_ok($$ select public.create_guild(' A ', '', 'wolf') $$, 'P0001', 'bad_guild_name');
select throws_ok($$ select public.create_guild('Alfa', '', 'nada') $$, 'P0001', 'bad_guild');
select lives_ok($$ select public.create_guild('  Alfa   Uno ', 'Hola', 'wolf') $$);
select is((select name from public.guilds), 'Alfa Uno');
select throws_ok($$ select public.create_guild('Otro', '', 'wolf') $$, 'P0001', 'already_in_guild', 'un gremio por Hunter');
select t.as('rival');
select throws_ok($$ select public.create_guild('ALFA UNO', '', 'wolf') $$, 'P0001', 'guild_name_taken');
select lives_ok($$ select public.create_guild('Beta', '', 'moon') $$);

-- Invitations
select t.as('lider');
select throws_ok($$ select public.invite_hunter('nadie') $$, 'P0001', 'hunter_not_found');
select throws_ok($$ select public.invite_hunter('rival') $$, 'P0001', 'hunter_in_guild');
select lives_ok($$ select public.invite_hunter('oficial') $$);
select throws_ok($$ select public.invite_hunter('oficial') $$, 'P0001', 'already_invited');
select lives_ok($$ select public.invite_hunter('uno') $$);
select t.as('dos');
select throws_ok(format($$ select public.answer_invite(%L, true) $$, (select i.id from public.guild_invites i)), 'P0001', 'invite_not_found', 'no ve ni acepta invitaciones ajenas');
reset role; create temp table ids as select p.username, i.id from public.guild_invites i join public.profiles p using (user_id); grant select on ids to authenticated;
select t.as('dos');
select throws_ok(format($$ select public.answer_invite(%L, true) $$, (select id from ids where username = 'uno')), 'P0001', 'invite_not_found', 'aunque conozca el id');
select t.as('oficial');
select is((select guild_name from public.get_my_invites()), 'Alfa Uno', 'recibe la invitación');
select lives_ok($$ select public.answer_invite((select id from public.get_my_invites()), true) $$);
select throws_ok(format($$ select public.answer_invite(%L, true) $$, (select id from ids where username = 'oficial')), 'P0001', 'invite_closed', 'no se usa dos veces');
select t.as('uno');
select lives_ok($$ select public.answer_invite((select id from public.get_my_invites()), false) $$, 'rechazar');
select is((select count(*)::int from public.guild_members where user_id = auth.uid()), 0);

-- Requests
select lives_ok($$ select public.request_membership((select id from public.guilds where name = 'Alfa Uno')) $$);
select throws_ok($$ select public.request_membership((select id from public.guilds where name = 'Alfa Uno')) $$, 'P0001', 'already_requested');
select throws_ok($$ select public.answer_invite((select id from public.get_my_invites()), true) $$, 'P0001', 'not_in_guild', 'no puede aprobarse a sí mismo');
reset role; truncate ids; insert into ids select 'uno', id from public.guild_invites where kind = 'request';
select t.as('rival');
select throws_ok($$ select public.answer_invite((select id from ids), true) $$, 'P0001', 'not_allowed', 'el líder de otro gremio no decide');
select t.as('oficial');
select throws_ok($$ select public.answer_invite((select id from ids), true) $$, 'P0001', 'not_allowed', 'un miembro común no decide');
select throws_ok($$ select public.invite_hunter('dos') $$, 'P0001', 'not_allowed', 'un miembro común no invita');
select throws_ok($$ select public.edit_guild('x', 'wolf') $$, 'P0001', 'not_allowed');
select throws_ok($$ select public.delete_guild() $$, 'P0001', 'not_allowed');
select throws_ok($$ select public.set_member_role('oficial', 'leader') $$, 'P0001', 'not_allowed', 'no puede hacerse líder');
select t.as('lider');
select lives_ok($$ select public.set_member_role('oficial', 'officer') $$);
select t.as('oficial');
select is(jsonb_array_length(public.get_guild() -> 'pending'), 1, 'el oficial ve la solicitud');
select lives_ok($$ select public.answer_invite((select id from ids), true) $$, 'y la acepta');
select throws_ok($$ select public.remove_member('lider') $$, 'P0001', 'not_allowed', 'un oficial no echa al líder');
select throws_ok($$ select public.remove_member('rival') $$, 'P0001', 'hunter_not_found', 'ni a gente de otro gremio');

-- Expired
select t.as('dos'); select public.request_membership((select id from public.guilds where name = 'Alfa Uno'));
reset role; update public.guild_invites set expires_at = now() - interval '1 minute' where status = 'pending'; truncate ids; insert into ids select 'dos', id from public.guild_invites where status = 'pending';
select t.as('oficial');
select throws_ok($$ select public.answer_invite((select id from ids), true) $$, 'P0001', 'invite_expired');
select is(jsonb_array_length(public.get_guild() -> 'pending'), 0, 'las vencidas no se muestran');
select t.as('dos');
select lives_ok($$ select public.request_membership((select id from public.guilds where name = 'Alfa Uno')) $$, 'se puede pedir de nuevo');
select lives_ok($$ select public.cancel_invite((select id from public.get_my_invites())) $$);

-- Removing, leaving, handing over
select t.as('oficial');
select lives_ok($$ select public.remove_member('uno') $$, 'un oficial echa a un miembro');
select t.as('lider');
select lives_ok($$ select public.set_member_role('oficial', 'leader') $$, 'ceder el liderazgo');
select is((select string_agg(p.username || ':' || m.role, ' ' order by p.username) from public.guild_members m join public.profiles p using (user_id) join public.guilds g on g.id = m.guild_id where g.name = 'Alfa Uno'), 'lider:officer oficial:leader');
select t.as('oficial');
select lives_ok($$ select public.leave_guild() $$, 'el líder puede irse');
select is((select role from public.guild_members where user_id = t.id('lider')), 'leader', 'y hereda el oficial');
select t.as('lider');
select lives_ok($$ select public.leave_guild() $$);
select is((select count(*)::int from public.guilds where name = 'Alfa Uno'), 0, 'el último cierra el gremio');
select throws_ok($$ select public.leave_guild() $$, 'P0001', 'not_in_guild');

-- Deleting a guild frees its members
select t.as('rival'); select public.invite_hunter('uno');
select t.as('uno'); select public.answer_invite((select id from public.get_my_invites()), true);
select t.as('rival');
select lives_ok($$ select public.delete_guild() $$);
select is((select count(*)::int from public.guild_members), 0);
-- Capacity
reset role;
select t.hunter('lleno' || i) from generate_series(1, 30) i;
insert into public.guilds (id, name) values ('00000000-0000-0000-0000-0000000000ff', 'Lleno');
insert into public.guild_members (user_id, guild_id, role) select t.id('lleno' || i), '00000000-0000-0000-0000-0000000000ff', case i when 1 then 'leader' else 'member' end from generate_series(1, 30) i;
select t.as('uno'); select public.request_membership('00000000-0000-0000-0000-0000000000ff');
select t.as('lleno1');
select throws_ok($$ select public.answer_invite((select id from public.guild_invites where status = 'pending'), true) $$, 'P0001', 'guild_full');
select is((select count(*)::int from public.search_guilds('LLEN')), 1, 'buscar gremios');
select is((select count(*)::int from public.search_guilds('%')), 0, 'los comodines no se interpretan');
reset role;
select * from finish();
rollback;
