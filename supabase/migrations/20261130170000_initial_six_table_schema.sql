-- TeamUp AI: Initial Six-Table Schema (Revised v7)
-- Generated: 2026-11-30
-- Scope: profiles, profile_preferences, teams, positions, team_members, requests
-- Revision 4: Lock ordering fix, school normalization, position write tightening,
--             is_team_member hardening, explicit REVOKE/GRANT, security definer hardening.
-- Revision 5: Position skills preservation, NULL op validation, position deletion
--             vs request history, narrow cross-school exception handling,
--             historical-user backfill, strict position JSON validation,
--             and authorization-before-anomaly ordering in respond_to_request.
-- Revision 6: Deterministic FOR SHARE locks on captain/target profiles and target
--             preferences during cross-school / invitation validation, request-row
--             lock + re-verification in the orphaned-team branch, and explicit
--             NULL parameter validation on the three main RPCs.
-- Revision 7: Fixed update_position capacity check to use the position's NEW
--             total_count instead of a delta; no schema or interface changes.
--
-- WARNING: This is a migration file, NOT YET EXECUTED.
-- Review carefully before running against a live Supabase project.
-- Do not include service_role keys or other secrets in this file.
-- Status: Draft — to be verified on a real Supabase instance.

-- ── 0. Extensions ─────────────────────────────────────────────────────────
create extension if not exists "pgcrypto";

-- ── 1. profiles ───────────────────────────────────────────────────────────
-- Public capability profile, one per auth.user.
-- Readable by authenticated users only (not anon/guests).
-- Writable only by self (UPDATE only).

create table public.profiles (
  user_id         uuid primary key references auth.users(id) on delete cascade,
  name            text not null default '',
  school          text not null default '',
  major           text not null default '',
  grade           text not null default '',
  bio             text not null default '',
  avatar_url      text,
  skills          jsonb not null default '[]'::jsonb,
  tools           text not null default '',
  experience      text not null default '',
  awards          text not null default '',
  portfolio_url   text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

comment on table  public.profiles is '公开个人能力档案，与 auth.users 一对一；仅登录用户可读';
comment on column public.profiles.skills is 'JSONB 数组，每项 { name, level, category? }';

alter table public.profiles
  add constraint profiles_skills_is_array
  check (jsonb_typeof(skills) = 'array');

-- ── 2. profile_preferences ───────────────────────────────────────────────
-- Private matching preferences.  Only the owner can read or write.
-- Null boolean values mean "not set" and must NOT be treated as consent.

create table public.profile_preferences (
  user_id                uuid primary key references public.profiles(user_id) on delete cascade,
  interests              text not null default '',
  competition_category   text not null default '',
  desired_role           text not null default '',
  weekly_hours           numeric(5,2),
  goal                   text not null default '',
  cross_school_accepted  boolean,
  collaboration_modes    text[] not null default '{}',
  accepts_invitations    boolean,
  updated_at             timestamptz not null default now()
);

comment on table public.profile_preferences is '私密匹配意向与偏好，仅本人可见';
comment on column public.profile_preferences.cross_school_accepted is 'null = 未设置，不默认同意或拒绝';
comment on column public.profile_preferences.accepts_invitations is 'null = 未设置，不默认同意';
comment on column public.profile_preferences.collaboration_modes is '线上协作/线下协作/混合协作 多选';

-- ── 3. teams ──────────────────────────────────────────────────────────────
-- Team + embedded competition info.
-- recruitment_status: 招募中 / 暂停招募 / 已结束 (no 招募完成 state).
-- Protected columns: id, captain_id, target_member_count, created_at — not updatable directly.

create table public.teams (
  id                      uuid primary key default gen_random_uuid(),
  captain_id              uuid not null references public.profiles(user_id),
  name                    text not null,
  intro                   text not null default '',
  idea                    text not null default '',
  target_member_count     integer not null,
  goal                    text not null default '',
  weekly_hours            numeric(5,2),
  collaboration_mode      text,
  cross_school_allowed    boolean,
  recruitment_deadline    date not null,
  recruitment_status      text not null default '招募中'
                          check (recruitment_status in ('招募中','暂停招募','已结束')),
  -- ── Embedded competition data ──
  competition_name        text not null default '',
  competition_category    text not null default '',
  competition_intro       text,
  registration_deadline   date,
  submission_deadline     date,
  eligibility             text,
  member_limit_min        integer,
  member_limit_max        integer,
  website_url             text,
  -- ── Timestamps ──
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);

comment on table public.teams is '队伍及内嵌比赛资料';
comment on column public.teams.recruitment_status is '招募中 / 暂停招募 / 已结束。满员不自动变更状态。';
comment on column public.teams.cross_school_allowed is 'null = 未设置，不默认允许跨校';

alter table public.teams
  add constraint teams_target_positive check (target_member_count >= 2);

alter table public.teams
  add constraint teams_member_limit_min_positive
  check (member_limit_min is null or member_limit_min >= 1);

alter table public.teams
  add constraint teams_member_limit_order
  check (member_limit_max is null or member_limit_min is null or member_limit_max >= member_limit_min);

create index teams_captain_id_idx          on public.teams (captain_id);
create index teams_recruitment_status_idx  on public.teams (recruitment_status);
create index teams_recruitment_deadline_idx on public.teams (recruitment_deadline);
create index teams_competition_name_idx    on public.teams (competition_name);

-- ── 4. positions ──────────────────────────────────────────────────────────
-- Recruitment positions within a team.
-- Writes go through RPC only — authenticated users have NO direct write access.
-- total_count, team_id immutability and capacity rules enforced in update_position() RPC.

create table public.positions (
  id                   uuid primary key default gen_random_uuid(),
  team_id              uuid not null references public.teams(id) on delete restrict,
  role                 text not null,
  skills               text[] not null default '{}',
  total_count          integer not null default 1,
  recruitment_enabled  boolean not null default true,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  unique (team_id, id)
);

comment on table public.positions is '队伍招募岗位；写入必须通过受控 RPC';
comment on column public.positions.total_count is '计划招募总人数；已招/剩余从 team_members 实时计算，不落库';

alter table public.positions
  add constraint positions_total_count_nonneg check (total_count >= 0);

create index positions_team_id_idx on public.positions (team_id);

-- ── 5. team_members ───────────────────────────────────────────────────────
-- Active members of a team.
-- Full list visible only to team members (enforced via RLS using helper fn).
-- Public summary via get_team_summary() SECURITY DEFINER function.

create table public.team_members (
  team_id       uuid not null references public.teams(id) on delete cascade,
  user_id       uuid not null references public.profiles(user_id),
  role          text not null,
  position_id   uuid,
  joined_at     timestamptz not null default now(),
  primary key (team_id, user_id),
  foreign key (team_id, position_id) references public.positions(team_id, id) on delete restrict
);

comment on table public.team_members is '队伍正式成员；完整列表仅队员可见；写入必须通过 RPC';
comment on column public.team_members.position_id is '申请/邀请入队时必填；队长初始记录允许为空';

create index team_members_user_id_idx     on public.team_members (user_id);
create index team_members_position_id_idx on public.team_members (position_id);

-- ── 6. requests ───────────────────────────────────────────────────────────
-- Applications and invitations share the same table / state machine.
-- from_is_read defaults true (sender sees their own message).
-- to_is_read defaults false (recipient hasn't read yet).
-- Duplicate prevention covers 待处理 + 已拒绝 (but NOT 已撤回).

create table public.requests (
  id             uuid primary key default gen_random_uuid(),
  type           text not null check (type in ('application','invitation')),
  team_id        uuid not null references public.teams(id) on delete cascade,
  position_id    uuid not null,
  person_id      uuid not null references public.profiles(user_id),
  from_id        uuid not null references public.profiles(user_id),
  to_id          uuid not null references public.profiles(user_id),
  message        text not null default '',
  status         text not null default '待处理'
                 check (status in ('待处理','已接受','已拒绝','已撤回','已失效')),
  created_at     timestamptz not null default now(),
  processed_at   timestamptz,
  from_is_read   boolean not null default true,
  to_is_read     boolean not null default false,
  foreign key (team_id, position_id) references public.positions(team_id, id) on delete restrict
);

comment on table public.requests is '申请与邀请统一表，共用状态机';
comment on column public.requests.person_id is '即将入队的人：申请=申请人，邀请=被邀请人';

-- Unique index: pending AND rejected both block re-submission.
-- Withdrawn requests allow re-creation.
create unique index requests_no_duplicate_idx
  on public.requests (team_id, position_id, person_id)
  where status in ('待处理', '已拒绝');

create index requests_to_id_created_idx   on public.requests (to_id, created_at desc);
create index requests_from_id_created_idx on public.requests (from_id, created_at desc);
create index requests_team_position_idx   on public.requests (team_id, position_id);
create index requests_person_id_idx       on public.requests (person_id);

-- ── 7. auto-updated_at triggers ──────────────────────────────────────────

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

revoke all on function public.set_updated_at() from public, anon, authenticated;
-- Trigger-only function — no direct execute grant needed.

create trigger set_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create trigger set_profile_preferences_updated_at
  before update on public.profile_preferences
  for each row execute function public.set_updated_at();

create trigger set_teams_updated_at
  before update on public.teams
  for each row execute function public.set_updated_at();

create trigger set_positions_updated_at
  before update on public.positions
  for each row execute function public.set_updated_at();

-- ── 8. Helper: is_team_member (SECURITY DEFINER) ─────────────────────────
-- Returns whether the CURRENT authenticated user is a member of the given team.
-- Single-argument form prevents callers from probing other users' membership.
-- Used by RLS policy on team_members to avoid recursive policy evaluation.

create or replace function public.is_team_member(tid uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
stable
as $$
begin
  if auth.uid() is null then
    return false;
  end if;

  return exists (
    select 1 from public.team_members
    where team_id = tid
      and user_id = auth.uid()
  );
end;
$$;

revoke all on function public.is_team_member(uuid) from public, anon, authenticated;
grant execute on function public.is_team_member(uuid) to authenticated;

comment on function public.is_team_member is
  '判断当前登录用户是否为队伍成员。用于 RLS 策略避免递归。单参数，不可探测他人。';

-- ── 8.5 Backfill default data for pre-existing auth users ─────────────────
-- handle_new_user() only fires for users created AFTER this migration.
-- Seed a default public profile and private preferences for every auth user
-- that already existed before the six tables were created.  Existing rows
-- are never overwritten.  Runs before RLS is enabled, so no policy blocks it.

insert into public.profiles (user_id, name, school)
select u.id, '', ''
from auth.users u
where not exists (
  select 1 from public.profiles p where p.user_id = u.id
)
on conflict (user_id) do nothing;

insert into public.profile_preferences (user_id)
select u.id
from auth.users u
where not exists (
  select 1 from public.profile_preferences pp where pp.user_id = u.id
)
on conflict (user_id) do nothing;

-- ── 9. Row Level Security (RLS) ──────────────────────────────────────────

alter table public.profiles             enable row level security;
alter table public.profile_preferences  enable row level security;
alter table public.teams                enable row level security;
alter table public.positions            enable row level security;
alter table public.team_members         enable row level security;
alter table public.requests             enable row level security;

-- 9.1 profiles ── authenticated read; self update only
create policy "profiles_authenticated_read"
  on public.profiles for select
  using (auth.role() = 'authenticated');

create policy "profiles_self_update"
  on public.profiles for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- No INSERT policy — inserts via auth trigger handle_new_user().
-- No DELETE policy — deletion only via cascade from auth.users.

-- 9.2 profile_preferences ── self only (all operations)
create policy "preferences_self_only"
  on public.profile_preferences for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 9.3 teams ── public read; captain can update (column-level GRANT restricts fields)
create policy "teams_public_read"
  on public.teams for select
  using (true);

create policy "teams_captain_update"
  on public.teams for update
  using (auth.uid() = captain_id)
  with check (auth.uid() = captain_id);

-- No INSERT policy — teams created via create_team_with_captain() RPC.
-- No DELETE policy — use 已结束 status instead of deletion.

-- 9.4 positions ── public read ONLY; writes via RPC (update_position)
create policy "positions_public_read"
  on public.positions for select
  using (true);

-- No insert/update/delete policies — all writes via update_position() RPC.

-- 9.5 team_members ── only team members can read the full list
-- Uses is_team_member() helper to avoid RLS recursion.
create policy "team_members_team_read"
  on public.team_members for select
  using (public.is_team_member(team_id));

-- No insert/update/delete policies — all writes via RPC.

-- 9.6 requests ── only participants can read
create policy "requests_participants_read"
  on public.requests for select
  using (auth.uid() = from_id or auth.uid() = to_id);

-- No insert/update/delete policies — all writes via RPC.

-- ── 10. position_counts view (security_invoker) ──────────────────────────
-- Aggregated position counts.  security_invoker ensures RLS applies to
-- the underlying team_members table — non-members won't see real counts.
-- Guests should use get_team_summary() instead.

create or replace view public.position_counts
with (security_invoker = on)
as
select
  p.id as position_id,
  p.team_id,
  p.total_count,
  count(m.user_id) as recruited_count,
  greatest(p.total_count - count(m.user_id), 0) as remaining_count,
  case
    when p.recruitment_enabled = false then '已关闭'
    when count(m.user_id) >= p.total_count then '已招满'
    else '招募中'
  end as position_status
from public.positions p
left join public.team_members m on m.position_id = p.id
group by p.id, p.team_id, p.total_count, p.recruitment_enabled;

comment on view public.position_counts is
  '岗位派生计数。security_invoker=on，受底层 RLS 限制。非队员看不到真实计数。';

-- ── 11. SECURITY DEFINER: get_team_summary ────────────────────────────────
-- Safe public summary for guests and non-members.
-- Returns: member count, role summary list, position counts.
-- Does NOT leak member identities.
-- Available to both anon and authenticated.

create or replace function public.get_team_summary(team_uuid uuid)
returns table (
  team_id        uuid,
  member_count   integer,
  role_summary   text[],
  position_rows  jsonb
)
language plpgsql
security definer
set search_path = ''
stable
as $$
begin
  return query
  select
    t.id as team_id,
    (select count(*)::integer from public.team_members tm where tm.team_id = t.id) as member_count,
    coalesce(
      array(
        select distinct tm.role
        from public.team_members tm
        where tm.team_id = t.id
        order by tm.role
      ),
      '{}'::text[]
    ) as role_summary,
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'positionId', p.id,
          'role', p.role,
          'skills', p.skills,
          'totalCount', p.total_count,
          'recruitedCount', (
            select count(*)::integer
            from public.team_members tm
            where tm.position_id = p.id
          ),
          'remainingCount', greatest(p.total_count - (
            select count(*)::integer
            from public.team_members tm
            where tm.position_id = p.id
          ), 0),
          'status', case
            when p.recruitment_enabled = false then '已关闭'
            when (select count(*) from public.team_members tm where tm.position_id = p.id) >= p.total_count then '已招满'
            else '招募中'
          end
        ) order by p.created_at
      ) filter (where p.id is not null),
      '[]'::jsonb
    ) as position_rows
  from public.teams t
  left join public.positions p on p.team_id = t.id
  where t.id = team_uuid
  group by t.id;
end;
$$;

revoke all on function public.get_team_summary(uuid) from public, anon, authenticated;
grant execute on function public.get_team_summary(uuid) to anon, authenticated;

comment on function public.get_team_summary is
  '公开安全的队伍摘要：成员数+角色列表+岗位计数。游客可调用，不泄露成员身份。';

-- ── 12. RPC: create_team_with_captain ─────────────────────────────────────
-- Atomically create team + positions + captain member record.
-- Only authenticated users; captain is always auth.uid().
-- Validation: at least 1 open position, total position capacity <= target - 1.

create or replace function public.create_team_with_captain(
  team_name           text,
  team_intro          text,
  team_idea           text,
  target_count        integer,
  team_goal           text,
  team_hours          numeric,
  collab_mode         text,
  cross_allowed       boolean,
  deadline            date,
  comp_name           text,
  comp_category       text,
  comp_intro          text default null,
  reg_deadline        date default null,
  sub_deadline        date default null,
  elig                text default null,
  min_limit           integer default null,
  max_limit           integer default null,
  web_url             text default null,
  position_inputs     jsonb  default '[]'::jsonb
)
returns public.teams
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_team     public.teams%rowtype;
  pos          jsonb;
  v_validated  jsonb := '[]'::jsonb;
  pos_total    bigint := 0;
  has_open_pos boolean := false;
begin
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  -- NULL must fail here, not at the target_member_count NOT NULL constraint.
  if target_count is null or target_count < 2 then
    raise exception 'TARGET_TOO_LOW';
  end if;

  if deadline is null then
    raise exception 'DEADLINE_REQUIRED';
  end if;

  if team_name is null or length(trim(team_name)) = 0 then
    raise exception 'NAME_REQUIRED';
  end if;

  -- position_inputs must be a non-null JSON array, and not empty.
  if position_inputs is null
     or jsonb_typeof(position_inputs) is distinct from 'array' then
    raise exception 'INVALID_POSITION_INPUTS';
  end if;

  if jsonb_array_length(position_inputs) = 0 then
    raise exception 'AT_LEAST_ONE_POSITION';
  end if;

  -- Validate every field explicitly.  Do NOT rely on JSON casts,
  -- jsonb_array_elements_text() or NOT NULL constraints for validation.
  for pos in select * from jsonb_array_elements(position_inputs) loop
    declare
      v_count_raw jsonb;
      v_num       numeric;
      v_count     integer;
      v_enabled   boolean;
      v_role      text;
      v_skills    jsonb;
    begin
      if jsonb_typeof(pos) is distinct from 'object' then
        raise exception 'INVALID_POSITION_OBJECT';
      end if;

      -- role: must be a non-empty string
      if jsonb_typeof(pos->'role') is distinct from 'string' then
        raise exception 'INVALID_POSITION_ROLE';
      end if;
      v_role := pos->>'role';
      if length(btrim(v_role)) = 0 then
        raise exception 'INVALID_POSITION_ROLE';
      end if;

      -- skills: optional; if present must be a JSON array of strings
      if pos ? 'skills'
         and jsonb_typeof(pos->'skills') is distinct from 'null' then
        if jsonb_typeof(pos->'skills') is distinct from 'array' then
          raise exception 'INVALID_POSITION_SKILLS';
        end if;
        if exists (
          select 1 from jsonb_array_elements(pos->'skills') s
          where jsonb_typeof(s) is distinct from 'string'
        ) then
          raise exception 'INVALID_POSITION_SKILLS';
        end if;
        v_skills := pos->'skills';
      else
        v_skills := '[]'::jsonb;
      end if;

      -- totalCount / total_count: optional; if present must be a
      -- non-negative JSON integer that fits in an integer column.
      if pos ? 'totalCount'
         and jsonb_typeof(pos->'totalCount') is distinct from 'null' then
        v_count_raw := pos->'totalCount';
      elsif pos ? 'total_count'
            and jsonb_typeof(pos->'total_count') is distinct from 'null' then
        v_count_raw := pos->'total_count';
      else
        v_count_raw := null;
      end if;

      if v_count_raw is null then
        v_count := 1;
      else
        if jsonb_typeof(v_count_raw) is distinct from 'number' then
          raise exception 'INVALID_POSITION_COUNT';
        end if;
        v_num := v_count_raw::text::numeric;
        if v_num <> trunc(v_num) or v_num < 0 or v_num > 2147483647 then
          raise exception 'INVALID_POSITION_COUNT';
        end if;
        v_count := v_num::integer;
      end if;

      -- recruitmentEnabled: optional; if present must be a real JSON boolean
      if pos ? 'recruitmentEnabled'
         and jsonb_typeof(pos->'recruitmentEnabled') is distinct from 'null' then
        if jsonb_typeof(pos->'recruitmentEnabled') is distinct from 'boolean' then
          raise exception 'INVALID_POSITION_ENABLED';
        end if;
        v_enabled := (pos->>'recruitmentEnabled')::boolean;
      else
        v_enabled := true;
      end if;

      if v_enabled and v_count > 0 then
        has_open_pos := true;
      end if;
      pos_total := pos_total + v_count;

      -- Normalized row reused by the INSERT below; no second validation.
      v_validated := v_validated || jsonb_build_array(
        jsonb_build_object(
          'role', v_role,
          'skills', v_skills,
          'totalCount', v_count,
          'recruitmentEnabled', v_enabled
        )
      );
    end;
  end loop;

  if not has_open_pos then
    raise exception 'NO_OPEN_POSITION';
  end if;

  if pos_total > target_count - 1 then
    raise exception 'POSITIONS_EXCEED_TARGET';
  end if;

  -- Insert team
  insert into public.teams (
    captain_id, name, intro, idea, target_member_count, goal,
    weekly_hours, collaboration_mode, cross_school_allowed,
    recruitment_deadline, recruitment_status,
    competition_name, competition_category, competition_intro,
    registration_deadline, submission_deadline, eligibility,
    member_limit_min, member_limit_max, website_url
  ) values (
    auth.uid(), team_name, team_intro, team_idea, target_count, team_goal,
    team_hours, collab_mode, cross_allowed,
    deadline, '招募中',
    comp_name, comp_category, comp_intro,
    reg_deadline, sub_deadline, elig,
    min_limit, max_limit, web_url
  ) returning * into new_team;

  -- Insert only the already-validated / normalized position rows
  for pos in select * from jsonb_array_elements(v_validated) loop
    insert into public.positions (team_id, role, skills, total_count, recruitment_enabled)
    values (
      new_team.id,
      pos->>'role',
      array(select jsonb_array_elements_text(pos->'skills')),
      (pos->>'totalCount')::integer,
      (pos->>'recruitmentEnabled')::boolean
    );
  end loop;

  -- Insert captain as member
  insert into public.team_members (team_id, user_id, role, position_id, joined_at)
  values (new_team.id, auth.uid(), '队长', null, now());

  return new_team;
end;
$$;

revoke all on function public.create_team_with_captain(text,text,text,integer,text,numeric,text,boolean,date,text,text,text,date,date,text,integer,integer,text,jsonb) from public, anon, authenticated;
grant execute on function public.create_team_with_captain(text,text,text,integer,text,numeric,text,boolean,date,text,text,text,date,date,text,integer,integer,text,jsonb) to authenticated;

comment on function public.create_team_with_captain is
  '创建队伍：原子写入队伍+岗位+队长。仅登录用户。';

-- ── 13. RPC: update_position ─────────────────────────────────────────────
-- Controlled position write: create / update / delete a position.
-- All operations:
--   - Verify caller is team captain (via RLS on teams SELECT)
--   - Lock the team row first (consistent lock order: team → position)
--   - Validate capacity invariants
--
-- Operation types:
--   - 'create': inserts a new position
--   - 'update': updates role / skills / total_count / recruitment_enabled
--   - 'delete': deletes the position (must have 0 members & 0 request history)

create or replace function public.update_position(
  op              text,
  pos_team_id     uuid,
  pos_id          uuid default null,
  pos_role        text default null,
  pos_skills      text[] default null,
  pos_total_count integer default null,
  pos_enabled     boolean default null
)
returns public.positions
language plpgsql
security definer
set search_path = ''
as $$
declare
  t           public.teams%rowtype;
  p           public.positions%rowtype;
  v_recruited integer;
  v_req_count integer;
  v_total_pos integer;
begin
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  if op is null or op not in ('create', 'update', 'delete') then
    raise exception 'INVALID_OPERATION';
  end if;

  -- ── Lock team row first (consistent lock order: team → position) ──
  select * into t from public.teams where id = pos_team_id for update;

  if t is null then
    raise exception 'TEAM_NOT_FOUND';
  end if;

  if t.captain_id <> auth.uid() then
    raise exception 'NOT_CAPTAIN';
  end if;

  if op = 'create' then
    -- Validate inputs
    if pos_role is null or length(trim(pos_role)) = 0 then
      raise exception 'ROLE_REQUIRED';
    end if;

    if pos_total_count is null then
      pos_total_count := 1;
    end if;

    if pos_total_count < 0 then
      raise exception 'POSITION_COUNT_NEGATIVE';
    end if;

    -- Check total capacity including this new position
    select coalesce(sum(total_count), 0) + pos_total_count into v_total_pos
      from public.positions where team_id = t.id;

    if v_total_pos > t.target_member_count - 1 then
      raise exception 'POSITIONS_EXCEED_TARGET';
    end if;

    -- Insert
    insert into public.positions (team_id, role, skills, total_count, recruitment_enabled)
    values (t.id, pos_role, coalesce(pos_skills, '{}'::text[]), pos_total_count, coalesce(pos_enabled, true))
    returning * into p;

  elsif op = 'update' then
    -- Load existing position (must belong to this team)
    select * into p from public.positions
      where id = pos_id and team_id = t.id;

    if p is null then
      raise exception 'POSITION_NOT_FOUND';
    end if;

    -- team_id is immutable — already guaranteed by team_id = t.id filter

    -- Determine new values
    p.role := coalesce(pos_role, p.role);
    p.skills := coalesce(pos_skills, p.skills);
    p.total_count := coalesce(pos_total_count, p.total_count);
    p.recruitment_enabled := coalesce(pos_enabled, p.recruitment_enabled);

    -- Validate total_count >= recruited count
    select count(*) into v_recruited from public.team_members
      where position_id = p.id;

    if p.total_count < v_recruited then
      raise exception 'CANNOT_REDUCE_BELOW_RECRUITED';
    end if;

    -- Validate total position capacity across team:
    -- other positions' capacity + this position's NEW total_count.
    select coalesce(sum(total_count), 0)
      into v_total_pos
      from public.positions
      where team_id = t.id
        and id <> p.id;
    v_total_pos := v_total_pos + p.total_count;
    if v_total_pos > t.target_member_count - 1 then
      raise exception 'POSITIONS_EXCEED_TARGET';
    end if;

    -- Apply update
    update public.positions
    set role = p.role,
        skills = p.skills,
        total_count = p.total_count,
        recruitment_enabled = p.recruitment_enabled,
        updated_at = now()
    where id = p.id
    returning * into p;

  elsif op = 'delete' then
    -- Load position
    select * into p from public.positions
      where id = pos_id and team_id = t.id;

    if p is null then
      raise exception 'POSITION_NOT_FOUND';
    end if;

    -- Cannot delete if has active members
    select count(*) into v_recruited from public.team_members
      where position_id = p.id;
    if v_recruited > 0 then
      raise exception 'POSITION_HAS_MEMBERS';
    end if;

    -- Cannot delete if has ANY associated request, regardless of status.
    -- Historical requests keep their position reference (no cascade delete),
    -- so the FK would block deletion too; return a clear business error first.
    select count(*) into v_req_count from public.requests
      where position_id = p.id;
    if v_req_count > 0 then
      raise exception 'POSITION_HAS_REQUEST_HISTORY';
    end if;

    delete from public.positions where id = p.id;
  end if;

  return p;
end;
$$;

revoke all on function public.update_position(text,uuid,uuid,text,text[],integer,boolean) from public, anon, authenticated;
grant execute on function public.update_position(text,uuid,uuid,text,text[],integer,boolean) to authenticated;

comment on function public.update_position is
  '受控岗位写入：创建/修改/删除。先锁队伍行，再操作岗位，保证容量约束。仅队长。';

-- ── 14. Internal helper: normalize_school ────────────────────────────────
-- Trim + nullif to normalize school strings.
-- Returns null for empty/whitespace-only strings.

create or replace function public._normalize_school(s text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(btrim(s), '');
$$;

revoke all on function public._normalize_school(text) from public, anon, authenticated;
-- No grant — internal helper used only by other SECURITY DEFINER functions.

comment on function public._normalize_school is
  '内部工具：规范化学校名称。空字符串/空白转为 null。';

-- ── 15. Internal helper: schools_are_equal ───────────────────────────────
-- Compare two school names case-insensitively after trimming.
-- Returns true if both are non-null and equal (case-insensitive).
-- Returns false if either is null.

create or replace function public._schools_equal(s1 text, s2 text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select s1 is not null
     and s2 is not null
     and lower(btrim(s1)) = lower(btrim(s2));
$$;

revoke all on function public._schools_equal(text, text) from public, anon, authenticated;
-- No grant — internal helper.

comment on function public._schools_equal is
  '内部工具：比较两个学校名称是否相同（不区分大小写，去空白）。';

-- ── 16. Internal helper: validate_cross_school ───────────────────────────
-- Validate cross-school rules for a team + person pair.
-- Raises exceptions on failure.
--
-- Rules:
--   - Either school empty/unknown → SCHOOL_NOT_CONFIRMED
--   - Same school → ok (no cross-school check needed)
--   - Different schools → team.cross_school_allowed IS TRUE
--                    AND person.cross_school_accepted IS TRUE

create or replace function public._validate_cross_school(
  team_id_val     uuid,
  person_id_val   uuid
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_team_school     text;
  v_person_school   text;
  v_team_cross      boolean;
  v_person_cross    boolean;
  v_captain_id      uuid;
  v_first_user      uuid;
  v_second_user     uuid;
begin
  -- Get team captain (team school = captain's school).
  -- The team row is already locked by the calling RPC.
  select captain_id into v_captain_id from public.teams where id = team_id_val;

  -- Lock BOTH profile rows in a deterministic order (sorted by UUID) before
  -- reading either school.  FOR SHARE conflicts with the row lock taken by a
  -- profile UPDATE, so a concurrent school change cannot interleave with a
  -- cross-school decision.  Sorting guarantees all transactions acquire the
  -- two locks in the same order — no opposite-order deadlock.
  if v_captain_id <= person_id_val then
    v_first_user  := v_captain_id;
    v_second_user := person_id_val;
  else
    v_first_user  := person_id_val;
    v_second_user := v_captain_id;
  end if;

  perform 1 from public.profiles where user_id = v_first_user  for share;
  perform 1 from public.profiles where user_id = v_second_user for share;

  select public._normalize_school(school) into v_team_school
    from public.profiles where user_id = v_captain_id;
  select public._normalize_school(school) into v_person_school
    from public.profiles where user_id = person_id_val;

  -- Either side empty → not confirmed → block
  if v_team_school is null or v_person_school is null then
    raise exception 'SCHOOL_NOT_CONFIRMED' using errcode = 'CS001';
  end if;

  -- Same school → ok
  if public._schools_equal(v_team_school, v_person_school) then
    return;
  end if;

  -- Different schools → both must explicitly consent
  select cross_school_allowed into v_team_cross
    from public.teams where id = team_id_val;

  if v_team_cross is not true then
    raise exception 'CROSS_SCHOOL_NOT_ALLOWED_BY_TEAM' using errcode = 'CS002';
  end if;

  -- Lock the target user's preference row before reading cross-school consent,
  -- so a concurrent toggle cannot change it mid-decision.
  -- Lock order stays consistent: team/position/request (caller) → profiles (sorted) → preferences.
  perform 1 from public.profile_preferences
    where user_id = person_id_val for share;
  select cross_school_accepted into v_person_cross
    from public.profile_preferences where user_id = person_id_val;

  if v_person_cross is not true then
    raise exception 'CROSS_SCHOOL_NOT_ACCEPTED_BY_PERSON' using errcode = 'CS003';
  end if;
end;
$$;

revoke all on function public._validate_cross_school(uuid, uuid) from public, anon, authenticated;
-- No grant — internal helper.

comment on function public._validate_cross_school is
  '内部工具：校验跨校组队规则。空学校报错，同校放行，异校需双方明确同意。'
  ' 业务错误使用专用 SQLSTATE：CS001=SCHOOL_NOT_CONFIRMED, '
  'CS002=CROSS_SCHOOL_NOT_ALLOWED_BY_TEAM, CS003=CROSS_SCHOOL_NOT_ACCEPTED_BY_PERSON。'
  ' 读取学校前按 UUID 顺序对双方 profiles 加 FOR SHARE，读取跨校意愿前对目标'
  ' profile_preferences 加 FOR SHARE，避免与资料修改并发竞态。';

-- ── 17. RPC: create_request ──────────────────────────────────────────────
-- Create an application or invitation.
-- from_id is derived from auth.uid() — never trust the client.
--
-- Lock order: team → position → profiles (sorted by UUID) → profile_preferences.
-- The new request row is inserted last; duplicate prevention uses the unique index.
-- Consistent across all RPCs that touch user consent state.
--
-- Cross-school validation:
--   - Empty school → SCHOOL_NOT_CONFIRMED
--   - Same school → ok
--   - Different schools → team.cross_school_allowed=true AND person.cross_school_accepted=true
--
-- Invitation extra: target's accepts_invitations must be explicitly true.
--
-- Concurrency: catches unique_violation and returns a friendly error.

create or replace function public.create_request(
  req_type        text,
  req_team_id     uuid,
  req_position_id uuid,
  req_target_id   uuid,
  req_message     text default ''
)
returns public.requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_req         public.requests%rowtype;
  t               public.teams%rowtype;
  pos             public.positions%rowtype;
  v_from_id       uuid;
  v_to_id         uuid;
  v_person_id     uuid;
  v_accept_invite boolean;
  shanghai_date   date;
begin
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  if req_type is null or req_type not in ('application', 'invitation') then
    raise exception 'INVALID_TYPE';
  end if;

  -- ── Lock team first (consistent lock order: team → position → request) ──
  select * into t from public.teams where id = req_team_id for update;
  if t is null then
    raise exception 'TEAM_NOT_FOUND';
  end if;

  -- ── Load position (must belong to this team) ──
  select * into pos from public.positions
    where id = req_position_id and team_id = req_team_id;
  if pos is null then
    raise exception 'POSITION_NOT_FOUND';
  end if;

  -- ── Determine from / to / person ──
  if req_type = 'application' then
    v_from_id   := auth.uid();
    v_to_id     := t.captain_id;
    v_person_id := auth.uid();

    if auth.uid() = t.captain_id then
      raise exception 'CANNOT_APPLY_TO_OWN_TEAM';
    end if;
  else -- invitation
    if auth.uid() <> t.captain_id then
      raise exception 'NOT_CAPTAIN';
    end if;

    v_from_id   := auth.uid();
    v_to_id     := req_target_id;
    v_person_id := req_target_id;

    if req_target_id = t.captain_id then
      raise exception 'TARGET_IS_CAPTAIN';
    end if;
  end if;

  -- ── Team must be recruiting ──
  if t.recruitment_status <> '招募中' then
    raise exception 'TEAM_NOT_RECRUITING';
  end if;

  -- ── Deadline check (Asia/Shanghai) ──
  select (now() at time zone 'Asia/Shanghai')::date into shanghai_date;
  if t.recruitment_deadline < shanghai_date then
    raise exception 'DEADLINE_PASSED';
  end if;

  -- ── Position must be open ──
  if pos.recruitment_enabled = false then
    raise exception 'POSITION_CLOSED';
  end if;

  if pos.total_count <= 0 then
    raise exception 'POSITION_ZERO_CAPACITY';
  end if;

  -- ── Person must not already be a member ──
  if exists (
    select 1 from public.team_members
    where team_id = t.id and user_id = v_person_id
  ) then
    raise exception 'ALREADY_MEMBER';
  end if;

  -- ── Position capacity check ──
  if (select count(*) from public.team_members where position_id = pos.id) >= pos.total_count then
    raise exception 'POSITION_FULL';
  end if;

  -- ── Team total capacity check ──
  if (select count(*) from public.team_members where team_id = t.id) >= t.target_member_count then
    raise exception 'TEAM_FULL';
  end if;

  -- ── Cross-school validation ──
  perform public._validate_cross_school(t.id, v_person_id);

  -- ── Invitation: check target user accepts invitations ──
  if req_type = 'invitation' then
    -- Same row already share-locked by _validate_cross_school() when the
    -- cross-school branch ran; re-lock here for the same-school path so the
    -- consent value is stable across the whole transaction.
    select accepts_invitations into v_accept_invite
      from public.profile_preferences
      where user_id = v_person_id for share;

    if v_accept_invite is not true then
      raise exception 'INVITATIONS_NOT_ACCEPTED';
    end if;
  end if;

  -- ── Insert with duplicate catch ──
  begin
    insert into public.requests (
      type, team_id, position_id, person_id, from_id, to_id, message,
      status, from_is_read, to_is_read
    ) values (
      req_type, req_team_id, req_position_id, v_person_id, v_from_id, v_to_id,
      coalesce(req_message, ''),
      '待处理', true, false
    ) returning * into new_req;
  exception
    when unique_violation then
      if exists (
        select 1 from public.requests
        where team_id = req_team_id
          and position_id = req_position_id
          and person_id = v_person_id
          and status = '已拒绝'
      ) then
        raise exception 'REJECTED_CANNOT_RESEND';
      else
        raise exception 'PENDING_ALREADY_EXISTS';
      end if;
  end;

  return new_req;
end;
$$;

revoke all on function public.create_request(text,uuid,uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.create_request(text,uuid,uuid,uuid,text) to authenticated;

comment on function public.create_request is
  '创建申请或邀请。锁顺序：team→position→request。校验跨校/防重/容量。';

-- ── 18. RPC: respond_to_request ──────────────────────────────────────────
-- Accept / reject / withdraw a request atomically.
--
-- Lock order: team → position → request (consistent with create_request).
-- To avoid deadlock, we first read the request without locking to find
-- team_id / position_id, then lock team, position, request in order,
-- then re-verify the request still exists and is still pending.
--
-- On accept: re-validates ALL conditions after acquiring locks, including
-- cross-school consent and invitation acceptance.
-- Client cannot set status = '已失效' — only server sets that.

create or replace function public.respond_to_request(
  request_id   uuid,
  new_status   text
)
returns public.requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  req                 public.requests%rowtype;
  req_team            uuid;
  req_position        uuid;
  req_type_saved      text;
  req_person          uuid;
  req_from            uuid;
  req_to              uuid;
  pos                 public.positions%rowtype;
  t                   public.teams%rowtype;
  shanghai_date       date;
begin
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  -- Client can never set 已失效. NULL must fail as a business error,
  -- not slip through and hit a constraint later.
  if new_status is null or new_status not in ('已接受', '已拒绝', '已撤回') then
    raise exception 'INVALID_STATUS';
  end if;

  -- ── Step 1: Read request WITHOUT locking to get team_id / position_id ──
  -- This lets us establish the correct lock order: team → position → request
  select team_id, position_id, type, person_id, from_id, to_id
    into req_team, req_position, req_type_saved, req_person, req_from, req_to
  from public.requests where id = request_id;

  if req_team is null then
    raise exception 'NOT_FOUND';
  end if;

  -- ── Step 1.5: Authorization FIRST ──
  -- Unauthorized callers must never change any request state — including the
  -- orphaned-team branch below, which marks a request as 已失效.  Check the
  -- participants read in step 1, before any team/position state is touched.
  if new_status = '已撤回' then
    if req_from <> auth.uid() then
      raise exception 'NOT_SENDER';
    end if;
  else
    if req_to <> auth.uid() then
      raise exception 'NOT_RECIPIENT';
    end if;
  end if;

  -- ── Step 2: Lock in consistent order: team → position → request ──
  select * into t from public.teams where id = req_team for update;

  if t is null then
    -- Never mutate a request without holding its row lock and re-verifying.
    -- NOTE: requests.team_id cascades on team deletion, so in practice the
    -- request row is already gone when this branch is reached.
    select * into req from public.requests where id = request_id for update;
    if req is null then
      raise exception 'NOT_FOUND';
    end if;
    if req.status <> '待处理' then
      raise exception 'ALREADY_HANDLED';
    end if;
    -- Re-verify the caller is still a legitimate participant, even though
    -- Step 1.5 already checked the snapshot read before the team lock.
    if new_status = '已撤回' then
      if req.from_id <> auth.uid() then
        raise exception 'NOT_SENDER';
      end if;
    else
      if req.to_id <> auth.uid() then
        raise exception 'NOT_RECIPIENT';
      end if;
    end if;

    update public.requests set status = '已失效', processed_at = now(),
      from_is_read = false, to_is_read = false
    where id = request_id returning * into req;
    return req;
  end if;

  select * into pos from public.positions
    where id = req_position and team_id = req_team for update;

  -- Lock the request row
  select * into req from public.requests where id = request_id for update;

  if req is null then
    raise exception 'NOT_FOUND';
  end if;

  -- ── Step 3: Re-verify request after locking ──
  -- Guard against concurrent changes between step 1 and step 2.
  if req.status <> '待处理' then
    raise exception 'ALREADY_HANDLED';
  end if;

  if req.team_id <> req_team or req.position_id <> req_position then
    -- Request was modified between reads — should not happen normally
    raise exception 'REQUEST_MODIFIED';
  end if;

  -- ── Step 4: Re-verify identity on the locked row ──
  -- Step 1.5 already rejected unauthorized callers before any state change;
  -- this repeat under lock guards against concurrent modification.
  if new_status = '已撤回' then
    if req.from_id <> auth.uid() then
      raise exception 'NOT_SENDER';
    end if;
  else
    -- Accept or reject — only recipient
    if req.to_id <> auth.uid() then
      raise exception 'NOT_RECIPIENT';
    end if;
  end if;

  -- ── Step 5: For accept — re-validate ALL conditions ──
  if new_status = '已接受' then
    -- Position exists? (handled above — pos loaded, if null request is invalid)
    if pos is null then
      update public.requests set status = '已失效', processed_at = now(),
        from_is_read = false, to_is_read = false
      where id = request_id returning * into req;
      return req;
    end if;

    -- 1. Team recruiting status
    if t.recruitment_status <> '招募中' then
      update public.requests set status = '已失效', processed_at = now(),
        from_is_read = false, to_is_read = false
      where id = request_id returning * into req;
      return req;
    end if;

    -- 2. Deadline (Asia/Shanghai)
    select (now() at time zone 'Asia/Shanghai')::date into shanghai_date;
    if t.recruitment_deadline < shanghai_date then
      update public.requests set status = '已失效', processed_at = now(),
        from_is_read = false, to_is_read = false
      where id = request_id returning * into req;
      return req;
    end if;

    -- 3. Position enabled
    if pos.recruitment_enabled = false then
      update public.requests set status = '已失效', processed_at = now(),
        from_is_read = false, to_is_read = false
      where id = request_id returning * into req;
      return req;
    end if;

    -- 4. Person not already a member
    if exists (
      select 1 from public.team_members
      where team_id = t.id and user_id = req.person_id
    ) then
      update public.requests set status = '已失效', processed_at = now(),
        from_is_read = false, to_is_read = false
      where id = request_id returning * into req;
      return req;
    end if;

    -- 5. Team total capacity (re-count with lock held)
    if (select count(*) from public.team_members where team_id = t.id) >= t.target_member_count then
      update public.requests set status = '已失效', processed_at = now(),
        from_is_read = false, to_is_read = false
      where id = request_id returning * into req;
      return req;
    end if;

    -- 6. Position capacity (re-count with lock held)
    if (select count(*) from public.team_members where position_id = pos.id) >= pos.total_count then
      update public.requests set status = '已失效', processed_at = now(),
        from_is_read = false, to_is_read = false
      where id = request_id returning * into req;
      return req;
    end if;

    -- 7. Cross-school re-validation
    -- Only the three expected business errors may invalidate the request.
    -- SQL errors, permission errors and programming errors must propagate.
    begin
      perform public._validate_cross_school(t.id, req.person_id);
    exception
      when sqlstate 'CS001'
        or sqlstate 'CS002'
        or sqlstate 'CS003' then
        update public.requests set status = '已失效', processed_at = now(),
          from_is_read = false, to_is_read = false
        where id = request_id returning * into req;
        return req;
    end;

    -- 8. Invitation: re-check target still accepts invitations
    if req.type = 'invitation' then
      declare
        v_accept boolean;
      begin
        -- Same row already share-locked by _validate_cross_school(); the
        -- explicit FOR SHARE keeps the consent value stable until commit.
        select accepts_invitations into v_accept
          from public.profile_preferences
          where user_id = req.person_id for share;

        if v_accept is not true then
          update public.requests set status = '已失效', processed_at = now(),
            from_is_read = false, to_is_read = false
          where id = request_id returning * into req;
          return req;
        end if;
      end;
    end if;

    -- ── All checks passed — add member ──
    insert into public.team_members (team_id, user_id, role, position_id, joined_at)
    values (t.id, req.person_id, pos.role, pos.id, now());
  end if;

  -- ── Step 6: Update request status + read flags ──
  -- Operator reads their own action; other side gets "new info" (unread).
  update public.requests
  set status = new_status,
      processed_at = now(),
      from_is_read = case
        when auth.uid() = from_id then true
        else false
      end,
      to_is_read = case
        when auth.uid() = to_id then true
        else false
      end
  where id = request_id
  returning * into req;

  return req;
end;
$$;

revoke all on function public.respond_to_request(uuid, text) from public, anon, authenticated;
grant execute on function public.respond_to_request(uuid, text) to authenticated;

comment on function public.respond_to_request is
  '接受/拒绝/撤回请求。锁顺序 team→position→request→profiles(按UUID排序)→preferences。'
  '接受时重新校验全部条件；队伍不存在分支也会先锁请求行并复核身份与状态。';

-- ── 19. RPC: mark_requests_read ──────────────────────────────────────────

create or replace function public.mark_requests_read(category text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  if category in ('applications', 'invitations') then
    update public.requests
    set to_is_read = true
    where to_id = auth.uid()
      and type = case when category = 'applications' then 'application' else 'invitation' end;
  elsif category in ('sentapps', 'sentinvites') then
    update public.requests
    set from_is_read = true
    where from_id = auth.uid()
      and type = case when category = 'sentapps' then 'application' else 'invitation' end;
  end if;
end;
$$;

revoke all on function public.mark_requests_read(text) from public, anon, authenticated;
grant execute on function public.mark_requests_read(text) to authenticated;

-- ── 20. Auth trigger: auto-create profile on signup ──────────────────────
-- Creates profile + preferences rows when a new user signs up.
-- The trigger is on auth.users — requires auth schema access.
-- If trigger creation fails, migration FAILS (no silent failure).

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id, name, school)
  values (new.id, '', '');

  insert into public.profile_preferences (user_id)
  values (new.id);

  return new;
end;
$$;

-- Revoke all default/existing privileges
revoke all on function public.handle_new_user() from public, anon, authenticated;
-- Only supabase_auth_admin (the role that fires auth triggers) can execute this
grant execute on function public.handle_new_user() to supabase_auth_admin;

-- Create trigger directly — fail loudly if auth schema is not accessible.
-- On Supabase Dashboard SQL Editor (postgres role), this should succeed.
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ── 21. Table-level REVOKE / GRANT ───────────────────────────────────────
-- Explicitly revoke everything first, then grant minimum needed.
-- Ensures no residual or default permissions bypass RLS intent.

-- 21.1 profiles ──────────────────────────────────────────────────────────
-- anon: nothing — guests cannot browse profiles
-- authenticated: select (any profile) + update (own profile, enforced by RLS)
revoke all on public.profiles from public, anon, authenticated;
grant select, update on public.profiles to authenticated;

-- 21.2 profile_preferences ───────────────────────────────────────────────
-- anon: nothing
-- authenticated: select/insert/update (self only, enforced by RLS)
revoke all on public.profile_preferences from public, anon, authenticated;
grant select, insert, update on public.profile_preferences to authenticated;

-- 21.3 teams ─────────────────────────────────────────────────────────────
-- anon: select only (public read via RLS)
-- authenticated: select + column-level update (captain only, enforced by RLS)
-- Protected columns (NOT updatable): id, captain_id, target_member_count, created_at
revoke all on public.teams from public, anon, authenticated;
grant select on public.teams to anon, authenticated;
grant update (
  name, intro, idea, goal, weekly_hours, collaboration_mode,
  cross_school_allowed, recruitment_deadline, recruitment_status,
  competition_name, competition_category, competition_intro,
  registration_deadline, submission_deadline, eligibility,
  member_limit_min, member_limit_max, website_url
) on public.teams to authenticated;

-- 21.4 positions ─────────────────────────────────────────────────────────
-- anon: select only (public read via RLS)
-- authenticated: select only — NO direct write access
-- Writes go through update_position() RPC
revoke all on public.positions from public, anon, authenticated;
grant select on public.positions to anon, authenticated;

-- 21.5 team_members ──────────────────────────────────────────────────────
-- anon: nothing — no public member list
-- authenticated: select only (team members only, enforced by RLS)
-- No write access — all writes through RPC
revoke all on public.team_members from public, anon, authenticated;
grant select on public.team_members to authenticated;

-- 21.6 requests ──────────────────────────────────────────────────────────
-- anon: nothing
-- authenticated: select only (participants only, enforced by RLS)
-- No write access — all writes through RPC
revoke all on public.requests from public, anon, authenticated;
grant select on public.requests to authenticated;

-- 21.7 position_counts view ──────────────────────────────────────────────
-- anon: nothing — guests use get_team_summary() instead
-- authenticated: select (security_invoker respects team_members RLS)
revoke all on public.position_counts from public, anon, authenticated;
grant select on public.position_counts to authenticated;

-- ── end ───────────────────────────────────────────────────────────────────
--
-- Verification status:
--   ⚠️  DRAFT — NOT YET EXECUTED on a real Supabase instance.
--
-- Lock order summary (consistent across all RPCs):
--   teams → positions → requests  (existing order, unchanged)
--   → profiles (both users, sorted by UUID, FOR SHARE)
--   → profile_preferences (target user, FOR SHARE)
--   create_request has no pre-existing request row: the insert happens last.
--   No code takes FOR UPDATE on user rows — only plain UPDATEs from the
--   profile-edit path, which conflict with FOR SHARE but cannot form a cycle.
--
-- Items requiring runtime verification:
--   1. auth.users trigger creation (requires auth schema write access)
--   2. Asia/Shanghai timezone availability in Postgres
--   3. supabase_auth_admin role existence & trigger execution
--   4. security_invoker view behavior with team_members RLS (PG 15+)
--   5. Cross-school edge cases (null school, case sensitivity, whitespace)
--   6. Concurrent accept race condition under load
--   7. Unique violation exception handling in PL/pgSQL
--   8. Column-level UPDATE GRANT works as expected with RLS
--   9. Empty search_path in SECURITY DEFINER functions works correctly
--  10. update_position RPC validates all capacity invariants under concurrency
--
-- Known blockers for production:
--   ⚠️  No known static blockers. Every P0 issue identified in reviews v5/v6 is
--       addressed below. Runtime verification is still REQUIRED before
--       production use — this file has NOT been executed against Supabase.
--   Additional v5 runtime checks:
--  11. Backfill insert from auth.users succeeds with migration-role privileges
--  12. Custom SQLSTATEs CS001/CS002/CS003 are accepted by Postgres
--  13. Strict JSON validation rejects malformed position_inputs as expected
--   Additional v6 runtime checks:
--  14. FOR SHARE on profiles / profile_preferences is permitted under RLS when
--      called from SECURITY DEFINER functions
--  15. Concurrent profile/preferences edit vs request accept serializes correctly
--  16. NULL RPC parameters return business errors before any constraint error
--
-- Next step: Execute in Supabase SQL Editor and verify each feature
--           with test accounts before production use.
