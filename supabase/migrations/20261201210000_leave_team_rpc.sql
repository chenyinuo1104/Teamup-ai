-- TeamUp AI: Migration v8 — ordinary member self-service leave
-- Generated: 2026-12-01
-- Depends on: 20261130170000_initial_six_table_schema.sql (Revised v7)
-- Scope: one controlled RPC only. NO schema changes, NO new columns,
--        NO table re-creation, NO data backfill.
--
-- Business rules implemented:
--   1. Only a non-captain member may leave their own team.
--   2. The caller is always derived from auth.uid(); p_team_id is the only
--      client-supplied argument. No user_id can be passed in.
--   3. Only the caller's team_members row is deleted. Teams, positions and
--      other members are untouched. Counts stay derived from team_members.
--   4. Pending requests for this person in this team are moved to the
--      existing '已失效' status so a stale request can never re-add them
--      without a fresh confirmation. Historical statuses are untouched.
--
-- Lock order matches respond_to_request / create_request / update_position:
--   teams (FOR UPDATE) FIRST → requests (FOR UPDATE, ordered by id).
-- Every writer acquires the team row lock first, so leave vs. accept is
-- serialized: either accept finishes before the leave, or it observes the
-- request as 已失效 and refuses to add the member.
--
-- WARNING: This file is a migration, NOT YET EXECUTED.
-- Review in the Supabase SQL Editor before running against the live project.
-- Do not include service_role keys or other secrets in this file.

create or replace function public.leave_team(p_team_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  t        public.teams%rowtype;
  m        public.team_members%rowtype;
  pending  public.requests%rowtype;
begin
  -- ── Step 0: identity and argument validation ────────────────────────────
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  if p_team_id is null then
    raise exception 'TEAM_NOT_FOUND';
  end if;

  -- ── Step 1: lock the team FIRST (same prefix as respond_to_request) ────
  -- teams → positions → requests → profiles(sorted) → profile_preferences
  -- is the project-wide order. leave_team never touches positions or
  -- profiles, so after this exclusive lock no writer can interleave.
  select * into t
    from public.teams
   where id = p_team_id
   for update;

  if t is null then
    raise exception 'TEAM_NOT_FOUND';
  end if;

  if t.captain_id = auth.uid() then
    raise exception 'CAPTAIN_CANNOT_LEAVE';
  end if;

  -- ── Step 2: lock and verify the caller's own membership ────────────────
  -- Primary key (team_id, user_id) guarantees at most one row. auth.uid()
  -- is the only user filter — the client cannot target another member.
  select * into m
    from public.team_members
   where team_id = p_team_id
     and user_id = auth.uid()
   for update;

  if m is null then
    raise exception 'NOT_A_MEMBER';
  end if;

  -- ── Step 3: invalidate pending requests for this person in this team ───
  -- Lock rows in a deterministic order (id) under the already-held team
  -- lock. This covers both applications (person = applicant) and
  -- invitations (person = invitee). Reusing '已失效' matches every other
  -- invalidation branch in respond_to_request. Both sides are marked
  -- unread so the change surfaces in the message centre; processed_at is
  -- stamped; from_is_read / to_is_read follow the same rule as the existing
  -- invalidation branches. 已接受 / 已拒绝 / 已撤回 / 已失效 are never
  -- modified, deleted or re-created here.
  for pending in
    select *
      from public.requests
     where team_id = p_team_id
       and person_id = auth.uid()
       and status = '待处理'
     order by id
     for update
  loop
    update public.requests
       set status       = '已失效',
           processed_at = now(),
           from_is_read = false,
           to_is_read   = false
     where id = pending.id;
  end loop;

  -- ── Step 4: remove only the caller's membership ─────────────────────────
  -- No counters are updated: member_count and remaining seats are derived
  -- from team_members by get_team_summary() / position_counts.
  delete from public.team_members
   where team_id = p_team_id
     and user_id = auth.uid();
end;
$$;

revoke all on function public.leave_team(uuid) from public, anon, authenticated;
grant execute on function public.leave_team(uuid) to authenticated;

comment on function public.leave_team is
  '普通成员主动退队：auth.uid() 校验本人成员身份，队长拒绝，'
  '同队本人待处理请求统一置为已失效并双方未读，历史记录保留；'
  '仅删除本人 team_members 记录。锁顺序 team → requests(id)，与 respond_to_request 一致。';
