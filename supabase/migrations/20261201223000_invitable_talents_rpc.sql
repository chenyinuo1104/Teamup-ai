-- TeamUp AI: Migration v9 — read-only invitable talent list
-- Generated: 2026-12-01
-- Depends on: 20261130170000_initial_six_table_schema.sql (Revised v7)
--            20261201210000_leave_team_rpc.sql (v8)
-- Scope: ONE read-only RPC. NO table changes, NO new columns, NO RLS changes,
--        NO writes, NO backfill, NO data deletion.
--
-- WHY THIS EXISTS
--   profile_preferences is intentionally private: RLS policy
--   "preferences_self_only" (auth.uid() = user_id) means a captain CANNOT read
--   another user's accepts_invitations directly. The browser therefore cannot
--   build a "who is willing to be invited" list on its own without widening
--   that policy. This SECURITY DEFINER function performs the single, narrow
--   read inside the database and returns ONLY public profile columns.
--
-- PRIVACY BOUNDARY
--   - Inputs: p_team_id only. Caller identity always comes from auth.uid().
--   - The private preference row is used ONLY in the WHERE clause; none of
--     its columns (except the boolean filter) are returned.
--   - No email, no auth metadata, no preferences, no cross-school consent,
--     no request history is exposed.
--   - Only the captain of p_team_id may call it; anyone else gets NOT_CAPTAIN.
--
-- INVITATION RULES
--   - accepts_invitations IS TRUE (NULL / false are excluded).
--   - The caller (captain) is excluded.
--   - Existing members of p_team_id are excluded.
--   - Cross-school consent is NOT filtered here on purpose: it is private
--     and create_request() remains the final authority when inviting. A
--     captain may see a person but the RPC will refuse an invalid invite.
--
-- SECURITY
--   security definer + empty search_path + fully schema-qualified objects.
--   PUBLIC/anon/authenticated table rights are untouched; only EXECUTE on
--   this function is granted to authenticated.

create or replace function public.list_invitable_talents(p_team_id uuid)
returns table (
  user_id      uuid,
  name         text,
  school       text,
  major        text,
  grade        text,
  bio          text,
  avatar_url   text,
  skills       jsonb,
  tools        text,
  experience   text,
  awards       text,
  portfolio_url text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_captain public.teams.captain_id%type;
begin
  -- ── Step 0: identity and argument validation ────────────────────────────
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  if p_team_id is null then
    raise exception 'TEAM_NOT_FOUND';
  end if;

  -- ── Step 1: only the captain of this team may list talents ─────────────
  -- Read with the function owner's rights so the private preferences table
  -- never needs a broader RLS policy. No row from that table is returned.
  select t.captain_id into v_captain
    from public.teams t
   where t.id = p_team_id;

  if v_captain is null then
    raise exception 'TEAM_NOT_FOUND';
  end if;

  if v_captain <> auth.uid() then
    raise exception 'NOT_CAPTAIN';
  end if;

  -- ── Step 2: return public profiles only ─────────────────────────────────
  -- Deterministic order keeps the UI stable across refreshes.
  return query
  select p.user_id,
         p.name,
         p.school,
         p.major,
         p.grade,
         p.bio,
         p.avatar_url,
         p.skills,
         p.tools,
         p.experience,
         p.awards,
         p.portfolio_url
    from public.profiles p
    join public.profile_preferences pref
      on pref.user_id = p.user_id
   where pref.accepts_invitations is true
     and p.user_id <> auth.uid()
     and not exists (
       select 1
         from public.team_members m
        where m.team_id = p_team_id
          and m.user_id = p.user_id
     )
   order by p.name, p.user_id;
end;
$$;

revoke all on function public.list_invitable_talents(uuid) from public, anon, authenticated;
grant execute on function public.list_invitable_talents(uuid) to authenticated;

comment on function public.list_invitable_talents(uuid) is
  '只读：队长列出可接受邀请且未加入该队伍的公开人才档案；'
  '偏好表仅用于筛选，不返回任何私密字段；create_request 仍是邀请的最终防线。';
