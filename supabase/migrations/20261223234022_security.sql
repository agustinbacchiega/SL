-- ASCENSION ONLINE · 2. Row Level Security and grants
-- Rule: signed-in hunters may read what is listed here. Nobody writes to a table directly,
-- not even their own row. Visitors without an account (anon) get nothing.

do $$
declare t text;
begin
  foreach t in array array['profiles', 'hunter_history', 'guilds', 'guild_members', 'guild_invites', 'seasons',
    'player_scores', 'season_scores', 'guild_season_scores', 'missions', 'mission_progress',
    'guild_mission_progress', 'guild_contributions', 'mission_events', 'score_ledger'] loop
    execute format('alter table public.%I enable row level security', t);
    -- Supabase projects may grant everything to these roles by default.
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;

revoke all on all tables in schema private from public, anon, authenticated;

-- Shared information
create policy "hunters are public" on public.profiles for select to authenticated using (true);
create policy "guilds are public" on public.guilds for select to authenticated using (true);
create policy "member lists are public" on public.guild_members for select to authenticated using (true);
create policy "seasons are public" on public.seasons for select to authenticated using (true);
create policy "scores are public" on public.player_scores for select to authenticated using (true);
create policy "season scores are public" on public.season_scores for select to authenticated using (true);
create policy "guild scores are public" on public.guild_season_scores for select to authenticated using (true);
create policy "missions are public" on public.missions for select to authenticated using (true);

-- Only the owner
create policy "own history" on public.hunter_history for select to authenticated using (user_id = (select auth.uid()));
create policy "own progress" on public.mission_progress for select to authenticated using (user_id = (select auth.uid()));
create policy "own events" on public.mission_events for select to authenticated using (user_id = (select auth.uid()));
create policy "own ledger" on public.score_ledger for select to authenticated using (user_id = (select auth.uid()));

-- Only the guild
create policy "guild sees its missions" on public.guild_mission_progress for select to authenticated using (
  exists (select 1 from public.guild_members m where m.user_id = (select auth.uid()) and m.guild_id = guild_mission_progress.guild_id));
create policy "guild sees its contributions" on public.guild_contributions for select to authenticated using (
  exists (select 1 from public.guild_members m where m.user_id = (select auth.uid()) and m.guild_id = guild_contributions.guild_id));

-- The hunter concerned, and who can answer for the guild
create policy "own invites or guild staff" on public.guild_invites for select to authenticated using (
  user_id = (select auth.uid())
  or exists (select 1 from public.guild_members m where m.user_id = (select auth.uid())
    and m.guild_id = guild_invites.guild_id and m.role in ('leader', 'officer')));
