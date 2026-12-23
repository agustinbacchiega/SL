-- ASCENSION ONLINE · 1. Tables
-- Nothing here is written directly by the app. Clients read through RLS (file 2) and
-- change data only through the functions of files 3 to 5.
-- Dates: a mission belongs to calendar days (starts_on..ends_on), because SOLO days follow
-- the player's own midnight. Seasons follow UTC months.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

/* ---------- hunters ---------- */

-- Public profile: every column is meant to be seen by other hunters.
create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique,
  display_name text not null,
  avatar text not null default 'wolf',
  bio text not null default '',
  -- Self-reported level from SOLO. Only filled in if the player chooses to show it.
  solo_level int,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint username_format check (username ~ '^[a-z0-9_]{3,20}$'),
  constraint display_name_format check (char_length(display_name) between 1 and 24 and display_name = btrim(display_name) and display_name !~ '[[:cntrl:]]'),
  constraint avatar_known check (avatar in ('wolf', 'blade', 'shield', 'flame', 'frost', 'bolt', 'moon', 'eagle', 'dragon', 'crown', 'bow', 'eye')),
  constraint bio_format check (char_length(bio) <= 160),
  constraint solo_level_range check (solo_level between 1 and 9999)
);

-- What the player declared when linking their local Hunter. Private, and never a
-- source of points.
create table public.hunter_history (
  user_id uuid primary key references public.profiles (user_id) on delete cascade,
  hunter_id uuid not null,
  level int not null check (level between 1 and 9999),
  total_daily int not null default 0 check (total_daily between 0 and 100000),
  best_streak int not null default 0 check (best_streak between 0 and 100000),
  stats jsonb not null default '{}',
  imported_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

/* ---------- guilds ---------- */

create table public.guilds (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null default '',
  emblem text not null default 'shield',
  xp int not null default 0 check (xp >= 0),
  created_at timestamptz not null default now(),
  constraint guild_name_format check (char_length(name) between 3 and 24 and name = btrim(name) and name !~ '[[:cntrl:]]'),
  constraint guild_description_format check (char_length(description) <= 200),
  constraint emblem_known check (emblem in ('wolf', 'blade', 'shield', 'flame', 'frost', 'bolt', 'moon', 'eagle', 'dragon', 'crown', 'bow', 'eye'))
);
create unique index guilds_name_key on public.guilds (lower(name));

-- user_id is the primary key: a Hunter belongs to one Guild at a time, always.
-- The leader is the member with role 'leader' (at most one, by index).
create table public.guild_members (
  user_id uuid primary key references public.profiles (user_id) on delete cascade,
  guild_id uuid not null references public.guilds (id) on delete cascade,
  role text not null default 'member' check (role in ('leader', 'officer', 'member')),
  joined_at timestamptz not null default now()
);
create index guild_members_guild on public.guild_members (guild_id, joined_at);
create unique index guild_one_leader on public.guild_members (guild_id) where role = 'leader';

-- Invitations (guild to hunter) and membership requests (hunter to guild).
create table public.guild_invites (
  id uuid primary key default gen_random_uuid(),
  guild_id uuid not null references public.guilds (id) on delete cascade,
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  created_by uuid references public.profiles (user_id) on delete set null,
  kind text not null check (kind in ('invite', 'request')),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected', 'cancelled', 'expired')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days'
);
create unique index guild_invites_one_pending on public.guild_invites (guild_id, user_id, kind) where status = 'pending';
create index guild_invites_user on public.guild_invites (user_id, status);

/* ---------- seasons and scores ---------- */

create table public.seasons (
  id int generated always as identity primary key,
  name text not null,
  starts_on date not null unique,
  ends_on date not null,
  check (ends_on >= starts_on)
);

create table public.player_scores (
  user_id uuid primary key references public.profiles (user_id) on delete cascade,
  points int not null default 0 check (points >= 0),
  updated_at timestamptz not null default now()
);
create index player_scores_rank on public.player_scores (points desc);

create table public.season_scores (
  season_id int not null references public.seasons (id),
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  points int not null default 0 check (points >= 0),
  updated_at timestamptz not null default now(),
  primary key (season_id, user_id)
);
create index season_scores_rank on public.season_scores (season_id, points desc);
create index season_scores_user on public.season_scores (user_id);

create table public.guild_season_scores (
  season_id int not null references public.seasons (id),
  guild_id uuid not null references public.guilds (id) on delete cascade,
  points int not null default 0 check (points >= 0),
  updated_at timestamptz not null default now(),
  primary key (season_id, guild_id)
);
create index guild_season_scores_rank on public.guild_season_scores (season_id, points desc);
create index guild_season_scores_guild on public.guild_season_scores (guild_id);

/* ---------- missions ---------- */

-- Limits for what one day of activity can be worth, whatever a client sends.
create table private.event_rules (
  event_type text primary key,
  daily_cap int not null check (daily_cap > 0)
);

create table private.mission_templates (
  id text primary key,
  type text not null check (type in ('daily', 'weekly', 'guild')),
  title text not null,
  description text not null,
  objective text not null references private.event_rules (event_type),
  target int not null check (target > 0),
  reward int not null check (reward > 0),
  min_contributors int not null default 1 check (min_contributors > 0),
  active boolean not null default true
);

create table public.missions (
  id bigint generated always as identity primary key,
  template_id text not null references private.mission_templates (id),
  type text not null check (type in ('daily', 'weekly', 'guild')),
  title text not null,
  description text not null,
  objective text not null,
  target int not null check (target > 0),
  reward int not null check (reward > 0),
  min_contributors int not null default 1,
  starts_on date not null,
  ends_on date not null,
  created_at timestamptz not null default now(),
  unique (template_id, starts_on),
  check (ends_on >= starts_on)
);
create index missions_window on public.missions (starts_on, ends_on);

create table public.mission_progress (
  mission_id bigint not null references public.missions (id) on delete cascade,
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  progress int not null default 0 check (progress >= 0),
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (mission_id, user_id)
);
create index mission_progress_user on public.mission_progress (user_id, mission_id desc);

create table public.guild_mission_progress (
  mission_id bigint not null references public.missions (id) on delete cascade,
  guild_id uuid not null references public.guilds (id) on delete cascade,
  progress int not null default 0 check (progress >= 0),
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (mission_id, guild_id)
);
create index guild_mission_progress_guild on public.guild_mission_progress (guild_id);

create table public.guild_contributions (
  mission_id bigint not null,
  guild_id uuid not null,
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  amount int not null default 0 check (amount >= 0),
  updated_at timestamptz not null default now(),
  primary key (mission_id, guild_id, user_id),
  foreign key (mission_id, guild_id) references public.guild_mission_progress (mission_id, guild_id) on delete cascade
);
create index guild_contributions_user on public.guild_contributions (user_id);

-- One row per activity event received. The key makes a repeated delivery harmless.
create table public.mission_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  idempotency_key text not null check (char_length(idempotency_key) between 8 and 64),
  event_type text not null references private.event_rules (event_type),
  amount int not null check (amount > 0),
  accepted int not null check (accepted >= 0 and accepted <= amount),
  occurred_on date not null,
  created_at timestamptz not null default now(),
  unique (user_id, idempotency_key)
);
create index mission_events_day on public.mission_events (user_id, occurred_on, event_type);

-- Every point ever granted, once per hunter and mission. Scores are sums of this table.
create table public.score_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  mission_id bigint not null references public.missions (id),
  season_id int not null references public.seasons (id),
  points int not null check (points > 0),
  created_at timestamptz not null default now(),
  unique (user_id, mission_id)
);
create index score_ledger_season on public.score_ledger (season_id);
create index score_ledger_mission on public.score_ledger (mission_id);

/* ---------- catalogue ---------- */

insert into private.event_rules (event_type, daily_cap) values
  ('pushups', 500), ('situps', 500), ('squats', 500), -- repetitions
  ('run', 30000),   -- meters
  ('study', 480),   -- minutes
  ('routine', 4), ('dungeon', 3), ('side', 10), ('daily', 1);

insert into private.mission_templates (id, type, title, description, objective, target, reward, min_contributors) values
  ('d_push', 'daily', 'Fuerza del Gremio', 'Hacé 40 flexiones hoy.', 'pushups', 40, 15, 1),
  ('d_sit', 'daily', 'Núcleo Firme', 'Hacé 40 abdominales hoy.', 'situps', 40, 15, 1),
  ('d_squat', 'daily', 'Paso Pesado', 'Hacé 40 sentadillas hoy.', 'squats', 40, 15, 1),
  ('d_run', 'daily', 'Patrulla', 'Corré o caminá 2 km hoy.', 'run', 2000, 15, 1),
  ('d_routine', 'daily', 'Entrenamiento Conjunto', 'Completá una rutina hoy.', 'routine', 1, 20, 1),
  ('d_study', 'daily', 'Informe de Campo', 'Estudiá 25 minutos hoy.', 'study', 25, 15, 1),
  ('d_daily', 'daily', 'Preparativos', 'Completá tu misión diaria de SOLO.', 'daily', 1, 25, 1),
  ('d_dungeon', 'daily', 'Puerta Abierta', 'Despejá una mazmorra hoy.', 'dungeon', 1, 20, 1),
  ('d_side', 'daily', 'Encargos Menores', 'Completá 2 misiones secundarias hoy.', 'side', 2, 10, 1),
  ('w_push', 'weekly', 'Doscientos Golpes', 'Hacé 200 flexiones esta semana.', 'pushups', 200, 60, 1),
  ('w_squat', 'weekly', 'Piernas de Acero', 'Hacé 250 sentadillas esta semana.', 'squats', 250, 60, 1),
  ('w_run', 'weekly', 'Expedición', 'Recorré 10 km esta semana.', 'run', 10000, 70, 1),
  ('w_routine', 'weekly', 'Disciplina de Cazador', 'Completá 3 rutinas esta semana.', 'routine', 3, 70, 1),
  ('w_daily', 'weekly', 'Constancia', 'Completá 5 misiones diarias de SOLO esta semana.', 'daily', 5, 90, 1),
  ('w_study', 'weekly', 'Archivo de la Asociación', 'Estudiá 120 minutos esta semana.', 'study', 120, 60, 1),
  ('w_dungeon', 'weekly', 'Cadena de Puertas', 'Despejá 3 mazmorras esta semana.', 'dungeon', 3, 70, 1),
  ('g_push', 'guild', 'Mil Quinientos Golpes', 'El Gremio suma 1.500 flexiones.', 'pushups', 1500, 100, 2),
  ('g_squat', 'guild', 'Marcha del Gremio', 'El Gremio suma 2.000 sentadillas.', 'squats', 2000, 100, 2),
  ('g_run', 'guild', 'Frontera Lejana', 'El Gremio recorre 40 km.', 'run', 40000, 120, 2),
  ('g_routine', 'guild', 'Escuadrón Entrenado', 'El Gremio completa 15 rutinas.', 'routine', 15, 120, 2),
  ('g_daily', 'guild', 'Ningún Día Perdido', 'El Gremio completa 20 misiones diarias.', 'daily', 20, 120, 2);
