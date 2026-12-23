-- ASCENSION ONLINE · 3. Hunters: profile, local history, account
-- Errors are short codes that the app translates.
-- Every SECURITY DEFINER function has an empty search_path, uses qualified names and
-- starts by asking who is calling.

-- The caller, or an error. Also serialises calls of the same hunter.
create function private.caller(p_needs_profile boolean default true) returns uuid
language plpgsql set search_path = '' as $$
declare v uuid := auth.uid();
begin
  if v is null then raise exception 'not_signed_in'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v::text, 1));
  if p_needs_profile and not exists (select 1 from public.profiles where user_id = v) then
    raise exception 'no_profile';
  end if;
  return v;
end $$;

-- Rank earned with verified points only.
create function public.hunter_rank(p_points int) returns text
language sql immutable set search_path = '' as $$
  select case when p_points >= 50000 then 'Nivel Nacional' when p_points >= 20000 then 'S'
    when p_points >= 8000 then 'A' when p_points >= 3000 then 'B' when p_points >= 1000 then 'C'
    when p_points >= 300 then 'D' else 'E' end
$$;

create function public.guild_level(p_xp int) returns int
language sql immutable set search_path = '' as $$ select floor(sqrt(p_xp / 250.0))::int + 1 $$;

create function public.save_profile(p_username text, p_display_name text, p_avatar text, p_bio text) returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.caller(false);
  v_user text := lower(btrim(coalesce(p_username, '')));
  v_name text := btrim(coalesce(p_display_name, ''));
  r public.profiles;
begin
  if v_user !~ '^[a-z0-9_]{3,20}$' then raise exception 'bad_username'; end if;
  if v_user in ('admin', 'administrator', 'system', 'sistema', 'ascension', 'support', 'soporte', 'moderator', 'moderador', 'official', 'oficial') then
    raise exception 'username_taken';
  end if;
  if char_length(v_name) not between 1 and 24 or v_name ~ '[[:cntrl:]]' then raise exception 'bad_display_name'; end if;
  if char_length(coalesce(p_bio, '')) > 160 then raise exception 'bad_bio'; end if;
  begin
    insert into public.profiles as p (user_id, username, display_name, avatar, bio)
    values (me, v_user, v_name, coalesce(p_avatar, 'wolf'), btrim(coalesce(p_bio, '')))
    on conflict (user_id) do update set username = excluded.username, display_name = excluded.display_name,
      avatar = excluded.avatar, bio = excluded.bio, updated_at = now()
    returning * into r;
  exception
    when unique_violation then raise exception 'username_taken';
    when check_violation then raise exception 'bad_profile';
  end;
  return r;
end $$;

-- Links the Hunter of a device to the account and stores what the player declares about it.
-- This is history: it never touches a score. If the account is already linked to another
-- Hunter nothing changes unless p_replace says so.
create function public.link_hunter(p_hunter_id uuid, p_summary jsonb, p_show_level boolean, p_replace boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.caller();
  h public.hunter_history;
  v_level int; v_daily int; v_streak int; v_stats jsonb := '{}'; k text;
begin
  if p_hunter_id is null or p_summary is null or jsonb_typeof(p_summary) <> 'object' then raise exception 'bad_history'; end if;
  select * into h from public.hunter_history where user_id = me;
  if found and h.hunter_id <> p_hunter_id and not coalesce(p_replace, false) then
    return jsonb_build_object('status', 'other_hunter', 'level', h.level, 'total_daily', h.total_daily, 'imported_at', h.imported_at);
  end if;
  begin
    v_level := (p_summary ->> 'level')::int;
    v_daily := coalesce((p_summary ->> 'total_daily')::int, 0);
    v_streak := coalesce((p_summary ->> 'best_streak')::int, 0);
    foreach k in array array['str', 'vit', 'agi', 'int', 'per', 'wil'] loop
      if p_summary -> 'stats' ->> k is not null then
        v_stats := v_stats || jsonb_build_object(k, greatest(0, least(99999, (p_summary -> 'stats' ->> k)::int)));
      end if;
    end loop;
    insert into public.hunter_history as x (user_id, hunter_id, level, total_daily, best_streak, stats)
    values (me, p_hunter_id, v_level, v_daily, v_streak, v_stats)
    on conflict (user_id) do update set hunter_id = excluded.hunter_id, level = excluded.level,
      total_daily = excluded.total_daily, best_streak = excluded.best_streak, stats = excluded.stats, updated_at = now(),
      imported_at = case when x.hunter_id = excluded.hunter_id then x.imported_at else now() end;
  exception when check_violation or not_null_violation or invalid_text_representation or numeric_value_out_of_range then
    raise exception 'bad_history';
  end;
  update public.profiles set solo_level = case when coalesce(p_show_level, false) then v_level end, updated_at = now() where user_id = me;
  return jsonb_build_object('status', 'linked', 'level', v_level);
end $$;

-- Removes the account and everything online. SOLO lives on the device and is not affected.
create function public.delete_account() returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.caller(false);
begin
  delete from auth.users where id = me;
end $$;
