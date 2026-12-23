-- ASCENSION ONLINE · 4. Guilds
-- Lock order everywhere: caller, then guild row, then the rest. It keeps two hunters acting
-- on the same guild from blocking each other.

create function private.guild_max_members() returns int language sql immutable set search_path = '' as $$ select 30 $$;
create function private.guild_create_points() returns int language sql immutable set search_path = '' as $$ select 50 $$;

-- A guild is never left without a leader: the longest-serving officer takes over, else the
-- longest-serving member. The last one out dissolves it. Runs for every way of leaving,
-- including a deleted account.
create function private.after_member_leaves() returns trigger
language plpgsql security definer set search_path = '' as $$
declare heir uuid;
begin
  perform 1 from public.guilds where id = old.guild_id for update;
  if not found then return null; end if; -- the guild itself is being deleted
  if not exists (select 1 from public.guild_members where guild_id = old.guild_id) then
    delete from public.guilds where id = old.guild_id;
  elsif not exists (select 1 from public.guild_members where guild_id = old.guild_id and role = 'leader') then
    select user_id into heir from public.guild_members where guild_id = old.guild_id
      order by (role = 'officer') desc, joined_at, user_id limit 1;
    update public.guild_members set role = 'leader' where user_id = heir;
  end if;
  return null;
end $$;
create trigger guild_succession after delete on public.guild_members
  for each row execute function private.after_member_leaves();

-- Guild and role of the caller, with the guild locked. Fails if the role is not allowed.
create function private.my_guild(p_me uuid, p_roles text[]) returns uuid
language plpgsql set search_path = '' as $$
declare g uuid; r text;
begin
  select guild_id into g from public.guild_members where user_id = p_me;
  if g is null then raise exception 'not_in_guild'; end if;
  perform 1 from public.guilds where id = g for update;
  select role into r from public.guild_members where user_id = p_me and guild_id = g; -- again, now that it can't change
  if r is null then raise exception 'not_in_guild'; end if;
  if not r = any (p_roles) then raise exception 'not_allowed'; end if;
  return g;
end $$;

-- Adds a hunter to a guild. Callers have already checked who authorised it.
create function private.join_guild(p_user uuid, p_guild uuid) returns void
language plpgsql set search_path = '' as $$
begin
  perform 1 from public.guilds where id = p_guild for update;
  if not found then raise exception 'guild_not_found'; end if;
  if (select count(*) from public.guild_members where guild_id = p_guild) >= private.guild_max_members() then raise exception 'guild_full'; end if;
  begin
    insert into public.guild_members (user_id, guild_id) values (p_user, p_guild);
  exception when unique_violation then raise exception 'already_in_guild';
  end;
  update public.guild_invites set status = 'cancelled' where user_id = p_user and status = 'pending';
end $$;

create function public.create_guild(p_name text, p_description text, p_emblem text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.caller(); g uuid; v_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
begin
  if exists (select 1 from public.guild_members where user_id = me) then raise exception 'already_in_guild'; end if;
  if coalesce((select points from public.player_scores where user_id = me), 0) < private.guild_create_points() then raise exception 'not_enough_points'; end if;
  if char_length(v_name) not between 3 and 24 then raise exception 'bad_guild_name'; end if;
  begin
    insert into public.guilds (name, description, emblem) values (v_name, btrim(coalesce(p_description, '')), coalesce(p_emblem, 'shield')) returning id into g;
    insert into public.guild_members (user_id, guild_id, role) values (me, g, 'leader');
  exception
    when unique_violation then
      if exists (select 1 from public.guild_members where user_id = me) then raise exception 'already_in_guild'; end if;
      raise exception 'guild_name_taken';
    when check_violation then raise exception 'bad_guild';
  end;
  update public.guild_invites set status = 'cancelled' where user_id = me and status = 'pending';
  return g;
end $$;

create function public.edit_guild(p_description text, p_emblem text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.caller(); g uuid := private.my_guild(me, array['leader']);
begin
  update public.guilds set description = btrim(coalesce(p_description, '')), emblem = coalesce(p_emblem, emblem) where id = g;
exception when check_violation then raise exception 'bad_guild';
end $$;

create function public.invite_hunter(p_username text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.caller(); g uuid := private.my_guild(me, array['leader', 'officer']); target uuid;
begin
  select user_id into target from public.profiles where username = lower(btrim(p_username));
  if target is null then raise exception 'hunter_not_found'; end if;
  if exists (select 1 from public.guild_members where user_id = target) then raise exception 'hunter_in_guild'; end if;
  update public.guild_invites set status = 'expired' where guild_id = g and status = 'pending' and expires_at <= now();
  if (select count(*) from public.guild_invites where guild_id = g and kind = 'invite' and status = 'pending') >= 50 then raise exception 'too_many_invites'; end if;
  insert into public.guild_invites (guild_id, user_id, created_by, kind) values (g, target, me, 'invite');
exception when unique_violation then raise exception 'already_invited';
end $$;

create function public.request_membership(p_guild uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.caller();
begin
  if exists (select 1 from public.guild_members where user_id = me) then raise exception 'already_in_guild'; end if;
  if not exists (select 1 from public.guilds where id = p_guild) then raise exception 'guild_not_found'; end if;
  update public.guild_invites set status = 'expired' where user_id = me and status = 'pending' and expires_at <= now();
  if (select count(*) from public.guild_invites where user_id = me and kind = 'request' and status = 'pending') >= 5 then raise exception 'too_many_requests'; end if;
  insert into public.guild_invites (guild_id, user_id, created_by, kind) values (p_guild, me, me, 'request');
exception when unique_violation then raise exception 'already_requested';
end $$;

-- One answer for both kinds: the hunter answers invitations; leader and officers answer requests.
create function public.answer_invite(p_id uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.caller(); i public.guild_invites;
begin
  select * into i from public.guild_invites where id = p_id;
  if not found then raise exception 'invite_not_found'; end if;
  if i.kind = 'invite' then
    if i.user_id <> me then raise exception 'invite_not_found'; end if;
    perform 1 from public.guilds where id = i.guild_id for update;
  elsif private.my_guild(me, array['leader', 'officer']) <> i.guild_id then
    raise exception 'not_allowed';
  end if;
  select * into i from public.guild_invites where id = p_id for update;
  if not found then raise exception 'invite_not_found'; end if;
  if i.status <> 'pending' then raise exception 'invite_closed'; end if;
  if i.expires_at <= now() then raise exception 'invite_expired'; end if;
  if coalesce(p_accept, false) then
    perform private.join_guild(i.user_id, i.guild_id);
    update public.guild_invites set status = 'accepted' where id = p_id;
  else
    update public.guild_invites set status = 'rejected' where id = p_id;
  end if;
end $$;

-- Withdraw an invitation (guild staff) or a request (its author).
create function public.cancel_invite(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.caller(); i public.guild_invites;
begin
  select * into i from public.guild_invites where id = p_id and status = 'pending';
  if not found then raise exception 'invite_not_found'; end if;
  if i.kind = 'request' then
    if i.user_id <> me then raise exception 'not_allowed'; end if;
  elsif private.my_guild(me, array['leader', 'officer']) <> i.guild_id then
    raise exception 'not_allowed';
  end if;
  update public.guild_invites set status = 'cancelled' where id = p_id and status = 'pending';
end $$;

create function public.leave_guild() returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.caller();
begin
  perform private.my_guild(me, array['leader', 'officer', 'member']);
  delete from public.guild_members where user_id = me; -- succession: see trigger
end $$;

create function public.remove_member(p_username text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.caller(); g uuid := private.my_guild(me, array['leader', 'officer']); t public.guild_members; mine text;
begin
  select m.* into t from public.guild_members m join public.profiles p using (user_id) where p.username = p_username and m.guild_id = g;
  if not found then raise exception 'hunter_not_found'; end if;
  select role into mine from public.guild_members where user_id = me;
  if t.user_id = me or t.role = 'leader' or (mine = 'officer' and t.role <> 'member') then raise exception 'not_allowed'; end if;
  delete from public.guild_members where user_id = t.user_id and guild_id = g;
end $$;

-- Leader only. 'leader' hands over the guild: the previous leader stays as officer.
create function public.set_member_role(p_username text, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.caller(); g uuid := private.my_guild(me, array['leader']); t uuid;
begin
  if p_role is null or p_role not in ('leader', 'officer', 'member') then raise exception 'bad_role'; end if;
  select m.user_id into t from public.guild_members m join public.profiles p using (user_id) where p.username = p_username and m.guild_id = g;
  if t is null then raise exception 'hunter_not_found'; end if;
  if t = me then raise exception 'not_allowed'; end if;
  if p_role = 'leader' then update public.guild_members set role = 'officer' where user_id = me; end if;
  update public.guild_members set role = p_role where user_id = t;
end $$;

create function public.delete_guild() returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.caller(); g uuid := private.my_guild(me, array['leader']);
begin
  delete from public.guilds where id = g;
end $$;
