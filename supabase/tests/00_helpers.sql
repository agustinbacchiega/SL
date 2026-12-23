-- Test helpers. Loaded only into test databases, never part of a migration.
create extension if not exists pgtap with schema extensions;
create schema if not exists t;
grant usage on schema t to authenticated, anon;

-- Creates an account and, unless p_profile is false, its public profile.
create or replace function t.hunter(p_name text, p_profile boolean default true) returns uuid language plpgsql as $$
declare v uuid := gen_random_uuid();
begin
  insert into auth.users (id, email, aud, role) values (v, p_name || '@example.com', 'authenticated', 'authenticated');
  if p_profile then insert into public.profiles (user_id, username, display_name) values (v, p_name, p_name); end if;
  return v;
end $$;
create or replace function t.id(p_name text) returns uuid language sql security definer as $$ select id from auth.users where email = p_name || '@example.com' $$;
create or replace function t.points(p_name text, p int) returns void language sql as $$
  insert into public.player_scores (user_id, points) values (t.id(p_name), p) on conflict (user_id) do update set points = excluded.points $$;

-- From here on, act as this hunter through the same role the API uses.
create or replace function t.as(p_name text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', t.id(p_name), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create or replace function t.as_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('role', 'anon', true);
end $$;
create or replace function t.ev(p_key text, p_type text, p_amount int, p_day date default (now() at time zone 'utc')::date) returns jsonb language sql as $$
  select jsonb_build_object('key', p_key || '-00000000', 'type', p_type, 'amount', p_amount, 'day', p_day) $$;
grant execute on all functions in schema t to authenticated, anon;
