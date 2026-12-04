import { createClient } from "@/lib/supabase/client";
import type {
  Commands,
  Profile,
  Results,
  Screen,
  ScreenQuery,
  Team,
} from "../types";
import {
  adaptSixTables,
  profileToRows,
  type MemberRow,
  type PreferenceRow,
  type ProfileRow,
  type PositionRow,
  type RequestRow,
  type SixTablePayload,
  type TeamRow,
} from "./six-table-adapter";
import { respondNotice } from "./invitation";
import { deadlineIsActive, todayInShanghai } from "./recruitment";
import {
  filterTalents,
  talentRowToPerson,
  type TalentRow,
} from "./talents";
import type { Person, RequestStatus } from "../types";

/**
 * Real Supabase implementation of the existing service surface.
 * Kept separate from mock/api so existing tests and page components stay intact.
 * Only the publishable (anon) key is used — never service_role.
 */

class SupabaseServiceError extends Error {
  constructor(
    message: string,
    public status = 0,
  ) {
    super(message);
  }
}

const rpcMessages: Record<string, string> = {
  NOT_AUTHENTICATED: "请先登录",
  INVALID_TYPE: "请求类型无效",
  INVALID_STATUS: "请求状态无效",
  TEAM_NOT_FOUND: "队伍不存在",
  POSITION_NOT_FOUND: "岗位不存在",
  TEAM_NOT_RECRUITING: "队伍当前不在招募中",
  DEADLINE_PASSED: "招募已截止",
  POSITION_CLOSED: "该岗位已停止招募",
  POSITION_ZERO_CAPACITY: "该岗位没有招募名额",
  ALREADY_MEMBER: "你已是该队伍成员",
  NOT_A_MEMBER: "你不是该队伍成员，无法退出",
  CAPTAIN_CANNOT_LEAVE: "队长不能退出队伍",
  POSITION_FULL: "该岗位已满",
  TEAM_FULL: "队伍人数已满",
  CANNOT_APPLY_TO_OWN_TEAM: "不能申请加入自己的队伍",
  NOT_CAPTAIN: "只有队长可以执行该操作",
  TARGET_IS_CAPTAIN: "不能邀请队长本人",
  SCHOOL_NOT_CONFIRMED: "双方学校信息未完善，无法判断跨校合作",
  CROSS_SCHOOL_NOT_ALLOWED_BY_TEAM: "该队伍不允许跨校组队",
  CROSS_SCHOOL_NOT_ACCEPTED_BY_PERSON: "对方未接受跨校组队",
  INVITATIONS_NOT_ACCEPTED: "对方未开启「接收组队邀请」，请对方在个人档案中开启后再邀请",
  NOT_SENDER: "只能由发起人撤回",
  NOT_RECIPIENT: "只有接收人可以处理该请求",
  ALREADY_HANDLED: "该请求已处理，请刷新查看",
  NOT_FOUND: "该请求不存在或已被删除",
  REQUEST_MODIFIED: "该请求已被修改，请刷新后重试",
  PENDING_ALREADY_EXISTS: "已有一条待处理的申请或邀请，请勿重复发送",
  REJECTED_CANNOT_RESEND: "该岗位此前已拒绝过，不能再次发送",
  DEADLINE_REQUIRED: "请填写招募截止日期",
  INVALID_OPERATION: "岗位操作无效",
  INVALID_POSITION_INPUTS: "岗位数据格式有误，请刷新后重试",
  INVALID_POSITION_OBJECT: "岗位数据格式有误，请刷新后重试",
  INVALID_POSITION_ROLE: "请填写有效的岗位名称",
  INVALID_POSITION_SKILLS: "岗位技能要求格式有误",
  INVALID_POSITION_COUNT: "岗位招募人数必须为 0 或正整数",
  INVALID_POSITION_ENABLED: "岗位开放状态有误",
  POSITIONS_EXCEED_TARGET: "岗位总人数超过队伍目标人数（不含队长）",
  CANNOT_REDUCE_BELOW_RECRUITED: "岗位人数不能低于已招人数",
  ROLE_REQUIRED: "请填写岗位名称",
  POSITION_COUNT_NEGATIVE: "岗位人数不能为负数",
  POSITION_HAS_MEMBERS: "该岗位已有成员，不能删除",
  POSITION_HAS_REQUEST_HISTORY: "该岗位有关联请求记录，不能删除",
  NAME_REQUIRED: "请填写队伍名称",
  TARGET_TOO_LOW: "目标人数至少为 2（含队长）",
  AT_LEAST_ONE_POSITION: "请至少添加一个招募岗位",
  NO_OPEN_POSITION: "请至少保留一个开放招募的岗位",
};

/** Supabase returns this as a normal "not signed in" state, not a system error. */
function isMissingSession(raw: string): boolean {
  return /auth session missing/i.test(raw);
}

function friendlyError(
  err: unknown,
  overrides?: Record<string, string>,
): SupabaseServiceError {
  const raw = err instanceof Error ? err.message : String(err || "操作失败");
  if (isMissingSession(raw))
    return new SupabaseServiceError("请先登录", 401);
  if (overrides?.[raw]) return new SupabaseServiceError(overrides[raw]);
  if (rpcMessages[raw]) return new SupabaseServiceError(rpcMessages[raw]);
  if (/invalid login credentials/i.test(raw))
    return new SupabaseServiceError("邮箱或密码错误", 401);
  if (/email not confirmed/i.test(raw))
    return new SupabaseServiceError("请先到邮箱验证后再登录", 403);
  if (/user already registered/i.test(raw))
    return new SupabaseServiceError("该邮箱已注册，请直接登录", 409);
  if (/password should be at least/i.test(raw))
    return new SupabaseServiceError("密码至少需要 6 位", 422);
  // Connection problems are reported as errors, never hidden behind demo data:
  // the deployed app has a single data source, so silence here would look like
  // "the product is empty" instead of "the database is unreachable".
  if (
    /failed to fetch|networkerror|network request failed|fetch failed|load failed|err_internet_disconnected|econnrefused/i.test(
      raw,
    )
  )
    return new SupabaseServiceError(
      "无法连接真实数据库，请检查网络后重试。如果持续失败，请联系管理员检查 Supabase 服务状态。",
      0,
    );
  if (/timeout|timed out|etimedout/i.test(raw))
    return new SupabaseServiceError("连接真实数据库超时，请稍后重试", 0);
  if (/invalid api key|invalid signature|no api key found in request/i.test(raw))
    return new SupabaseServiceError(
      "数据库凭据无效，请联系管理员检查部署环境变量。",
      403,
    );
  return new SupabaseServiceError(raw);
}

function checkSignal(signal?: AbortSignal) {
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
}

type QueryResult<T> = { data: T | null; error: { message: string } | null };
function unwrap<T>(res: QueryResult<T>): T {
  if (res.error) throw friendlyError(new Error(res.error.message));
  return (res.data ?? []) as T;
}

async function currentUser() {
  const supabase = createClient();
  const { data, error } = await supabase.auth.getUser();
  // A missing session is the expected "not signed in" state: return the
  // friendly error instead of surfacing Supabase's raw "Auth session missing".
  if (error && !isMissingSession(error.message)) throw friendlyError(error);
  if (!data.user) throw new SupabaseServiceError("请先登录", 401);
  return data.user;
}

function teamRowToTeam(row: Record<string, unknown>): Team {
  const positions = Array.isArray(row.positions) ? (row.positions as Team["positions"]) : [];
  return {
    id: String(row.id),
    captainId: String(row.captain_id),
    name: String(row.name ?? ""),
    intro: String(row.intro ?? ""),
    idea: String(row.idea ?? ""),
    target: Number(row.target_member_count ?? 2),
    goal: String(row.goal ?? ""),
    hours: Number(row.weekly_hours ?? 0),
    collaboration: String(row.collaboration_mode ?? ""),
    deadline: String(row.recruitment_deadline ?? ""),
    status: String(row.recruitment_status ?? "招募中"),
    competition: {
      name: String(row.competition_name ?? ""),
      category: String(row.competition_category ?? ""),
    },
    members: [],
    memberCount: Number(row.member_count ?? 1),
    roleSummary: Array.isArray(row.role_summary)
      ? (row.role_summary as string[])
      : [],
    positions,
  };
}

/** Public pages must use get_team_summary() — never position_counts under RLS. */
async function teamSummaries(teamIds: string[]) {
  const supabase = createClient();
  return Promise.all(
    teamIds.map(async (id) => {
      const { data, error } = await supabase.rpc("get_team_summary", {
        team_uuid: id,
      });
      if (error) throw friendlyError(new Error(error.message));
      const rows = Array.isArray(data) ? data : data ? [data] : [];
      return { teamId: id, summary: (rows[0] ?? {}) as Record<string, unknown> };
    }),
  );
}

function filterScreen(screen: Screen, query: ScreenQuery, userId: string | null): Screen {
  const today = todayInShanghai();
  let teams = screen.teams;
  if (query.path === "/") {
    teams = teams.filter((t) => t.status === "招募中").slice(0, 3);
  } else if (query.path === "/teams") {
    teams = teams.filter(
      (t) =>
        t.status === "招募中" && deadlineIsActive(t.deadline, today),
    );
  } else if (query.path.startsWith("/teams/")) {
    const id = query.path.split("/")[2];
    teams = teams.filter((t) => t.id === id);
  } else if (query.path === "/my-teams") {
    teams = userId
      ? teams.filter(
          (t) =>
            t.captainId === userId ||
            t.members.some((m) => m.userId === userId),
        )
      : [];
  }
  screen.teams = teams;
  return screen;
}

/**
 * Simple "找人才" list. The RPC is the single source of truth: under the
 * existing RLS a captain cannot read other users' profile_preferences, so the
 * SECURITY DEFINER function performs that narrow read in the database and
 * returns public profile columns only. No AI, scores or reasons involved.
 */
export async function loadSupabaseTalents(
  teamId: string,
  signal?: AbortSignal,
): Promise<Person[]> {
  checkSignal(signal);
  const user = await currentUser();
  const { data, error } = await supabaseRpc<TalentRow[]>(
    "list_invitable_talents",
    { p_team_id: teamId },
  );
  checkSignal(signal);
  if (error) throw friendlyError(new Error(error.message));
  const rows = Array.isArray(data) ? data : [];
  const people = rows
    .map((row) => talentRowToPerson(row))
    .filter((p): p is Person => p !== null);
  return filterTalents(people, user.id, []);
}

/** Thin typed wrapper so RPC payloads share the QueryResult unwrap contract. */
async function supabaseRpc<T>(
  fn: string,
  args: Record<string, unknown>,
): Promise<QueryResult<T>> {
  const supabase = createClient();
  return (await supabase.rpc(fn, args)) as QueryResult<T>;
}

export async function loadSupabaseScreen(
  query: ScreenQuery,
  signal?: AbortSignal,
): Promise<Screen> {
  checkSignal(signal);
  const supabase = createClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  // "Auth session missing" simply means the visitor is not signed in. Guests
  // may still browse public pages, so treat it as anonymous instead of failing
  // the whole screen load with a red error banner.
  if (authError && !isMissingSession(authError.message))
    throw friendlyError(authError);
  const user = authData?.user ?? null;
  if (user && query.path === "/messages") {
    const { error: readError } = await supabase.rpc("mark_requests_read", {
      category: query.messageTab ?? "applications",
    });
    if (readError) throw friendlyError(new Error(readError.message));
  }
  checkSignal(signal);

  const empty = Promise.resolve({ data: [], error: null });
  // profiles RLS only grants SELECT to authenticated users. Guests must not
  // query it at all (they cannot view full talent profiles), otherwise the
  // whole screen load fails with "permission denied for table profiles".
  const [profilesRes, prefsRes, teamsRes, positionsRes, membersRes, requestsRes] =
    await Promise.all([
      user ? supabase.from("profiles").select("*") : empty,
      user
        ? supabase
            .from("profile_preferences")
            .select("*")
            .eq("user_id", user.id)
        : empty,
      supabase.from("teams").select("*"),
      supabase.from("positions").select("*"),
      user ? supabase.from("team_members").select("*") : empty,
      user ? supabase.from("requests").select("*") : empty,
    ]);
  checkSignal(signal);

  const profileRows = unwrap<ProfileRow[]>(profilesRes as QueryResult<ProfileRow[]>);
  const prefRows = unwrap<PreferenceRow[]>(prefsRes as QueryResult<PreferenceRow[]>);
  const teamRows = unwrap<TeamRow[]>(teamsRes as QueryResult<TeamRow[]>);
  const positionRows = unwrap<PositionRow[]>(positionsRes as QueryResult<PositionRow[]>);
  const memberRows = unwrap<MemberRow[]>(membersRes as QueryResult<MemberRow[]>);
  const requestRows = unwrap<RequestRow[]>(requestsRes as QueryResult<RequestRow[]>);

  const summaries = await teamSummaries(teamRows.map((t) => t.id));
  checkSignal(signal);
  const summaryByTeam = new Map(summaries.map((s) => [s.teamId, s.summary]));

  const teams: TeamRow[] = teamRows.map((row) => {
    const summary = summaryByTeam.get(row.id) ?? {};
    return {
      ...row,
      member_count: Number(summary.member_count ?? 0),
      role_summary: Array.isArray(summary.role_summary)
        ? (summary.role_summary as string[])
        : [],
    } as TeamRow;
  });

  const positions: PositionRow[] = positionRows.map((row) => {
    const summary = summaryByTeam.get(row.team_id);
    const rows = Array.isArray(summary?.position_rows)
      ? (summary?.position_rows as Record<string, unknown>[])
      : [];
    const match = rows.find((r) => r.positionId === row.id);
    return {
      ...row,
      remaining_count: Number(match?.remainingCount ?? row.total_count),
    } as PositionRow;
  });

  const payload: SixTablePayload = {
    session: user ? { userId: user.id, email: user.email } : null,
    profiles: profileRows,
    profile_preferences: prefRows,
    teams,
    positions,
    team_members: memberRows,
    requests: requestRows,
  };
  return filterScreen(adaptSixTables(payload), query, user?.id ?? null);
}

/**
 * Calls the server-side DeepSeek route. The browser never sees the API key and
 * the request only carries the fields needed for the analysis (no user ids).
 */
async function analyzeWithAi(
  payload: Commands["analyze"],
): Promise<Results["analyze"]> {
  const draft = payload.draft;

  let response: Response;
  try {
    response = await fetch("/api/ai/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({
        competitionName: draft.competitionName,
        category: draft.category,
        projectName: draft.name,
        intro: draft.intro,
        idea: draft.idea,
        goal: draft.goal,
        target: draft.target,
        hours: draft.hours,
        memberRoles: draft.members.map((m) => m.role).filter(Boolean),
        need: payload.need,
      }),
    });
  } catch {
    throw new SupabaseServiceError("无法连接 AI 分析服务，请检查网络后重试", 0);
  }

  const data = (await response.json().catch(() => null)) as {
    analysis?: Results["analyze"];
    error?: { code?: string; message?: string };
  } | null;

  if (!response.ok) {
    throw new SupabaseServiceError(
      data?.error?.message || "AI 需求分析失败，请稍后重试",
      response.status,
    );
  }
  if (!data?.analysis || !Array.isArray(data.analysis.positions))
    throw new SupabaseServiceError("AI 返回的分析结果格式异常，请重试", 502);
  return data.analysis;
}

/** Pure mapping used by publish; exported so the payload contract is testable. */
export function buildPositionInputs(
  draft: Commands["publish"]["draft"],
): Array<{ role: string; skills: string[]; totalCount: number; recruitmentEnabled: boolean }> {
  const positions = draft?.positions;
  if (!Array.isArray(positions)) return [];
  return positions.map((p) => ({
    role: p.role,
    skills: p.skills ?? [],
    // The confirm-publish form edits `count` (see positionsFrom in TeamUp.tsx);
    // `totalCount` is the stale AI-analysis estimate. Prefer `count` so the
    // number the user actually entered reaches the RPC. Matches updateTeam.
    totalCount: Number(p.count ?? p.totalCount ?? 1),
    recruitmentEnabled: true,
  }));
}

async function publishTeam(draft: Commands["publish"]["draft"]): Promise<Team> {
  await currentUser();
  const position_inputs = buildPositionInputs(draft);
  if (!position_inputs.length) throw new SupabaseServiceError("请至少添加一个招募岗位");

  const supabase = createClient();
  const { data, error } = await supabase.rpc("create_team_with_captain", {
    team_name: draft.name,
    team_intro: draft.intro,
    team_idea: draft.idea,
    target_count: Number(draft.target),
    team_goal: draft.goal,
    team_hours: Number(draft.hours),
    collab_mode: draft.collaboration,
    cross_allowed: false,
    deadline: draft.deadline,
    comp_name: draft.competitionName,
    comp_category: draft.category,
    comp_intro: null,
    reg_deadline: null,
    sub_deadline: null,
    elig: null,
    min_limit: null,
    max_limit: null,
    web_url: null,
    position_inputs,
  });
  if (error) throw friendlyError(new Error(error.message));
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) throw new SupabaseServiceError("队伍创建失败，请重试");
  return teamRowToTeam(row as Record<string, unknown>);
}

async function updateTeam(payload: Commands["updateTeam"]): Promise<void> {
  const user = await currentUser();
  const supabase = createClient();
  const { id, patch } = payload;

  const { data: existing, error: loadError } = await supabase
    .from("teams")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (loadError) throw friendlyError(new Error(loadError.message));
  if (!existing) throw new SupabaseServiceError("队伍不存在");
  if (existing.captain_id !== user.id)
    throw new SupabaseServiceError("只有队长可以修改队伍", 403);

  if (
    patch.target !== undefined &&
    Number(patch.target) !== Number(existing.target_member_count)
  ) {
    throw new SupabaseServiceError(
      "修改队伍目标人数需要数据库层授权，当前 RPC 未开放该字段",
    );
  }

  const updates: Record<string, unknown> = {};
  const map: Record<string, string> = {
    name: "name",
    intro: "intro",
    idea: "idea",
    goal: "goal",
    hours: "weekly_hours",
    collaboration: "collaboration_mode",
    status: "recruitment_status",
    deadline: "recruitment_deadline",
    competitionName: "competition_name",
    category: "competition_category",
  };
  for (const [from, to] of Object.entries(map)) {
    if (patch[from as keyof typeof patch] !== undefined)
      updates[to] = patch[from as keyof typeof patch];
  }
  if (Object.keys(updates).length) {
    const { error } = await supabase
      .from("teams")
      .update(updates)
      .eq("id", id)
      .eq("captain_id", user.id);
    if (error) throw friendlyError(new Error(error.message));
  }

  if (patch.positions) {
    const { data: dbPositions, error: posError } = await supabase
      .from("positions")
      .select("*")
      .eq("team_id", id);
    if (posError) throw friendlyError(new Error(posError.message));
    const { data: summaryData, error: summaryError } = await supabase.rpc(
      "get_team_summary",
      { team_uuid: id },
    );
    if (summaryError) throw friendlyError(new Error(summaryError.message));
    const summaryRows = Array.isArray(summaryData)
      ? summaryData
      : summaryData
        ? [summaryData]
        : [];
    const summary = (summaryRows[0] ?? {}) as Record<string, unknown>;
    const summaryPositions = Array.isArray(summary.position_rows)
      ? (summary.position_rows as Record<string, unknown>[])
      : [];
    const remainingById = new Map(
      summaryPositions.map((p) => [String(p.positionId), Number(p.remainingCount ?? 0)]),
    );

    const existingIds = new Set((dbPositions ?? []).map((p) => p.id));
    const wantedIds = new Set<string>();

    for (const pos of patch.positions) {
      const role = String(pos.role || "").trim();
      if (!role) throw new SupabaseServiceError("请填写岗位名称");
      const skills = Array.isArray(pos.skills) ? pos.skills : [];
      const isExisting = existingIds.has(pos.id);
      if (isExisting) wantedIds.add(pos.id);
      // The form edits "招募人数" (remaining). If it changed, treat the new
      // value as the position's total capacity; otherwise keep the DB total.
      const before = remainingById.get(pos.id);
      const formCount = Number(pos.count ?? pos.totalCount ?? 1);
      const totalCount =
        before !== undefined && formCount !== before
          ? formCount
          : Number(pos.totalCount ?? formCount ?? 1);
      const { error } = await supabase.rpc("update_position", {
        op: isExisting ? "update" : "create",
        pos_team_id: id,
        pos_id: isExisting ? pos.id : null,
        pos_role: role,
        pos_skills: skills,
        pos_total_count: totalCount,
        pos_enabled: true,
      });
      if (error) throw friendlyError(new Error(error.message));
    }

    for (const oldId of existingIds) {
      if (wantedIds.has(oldId)) continue;
      const { error } = await supabase.rpc("update_position", {
        op: "delete",
        pos_team_id: id,
        pos_id: oldId,
        pos_role: null,
        pos_skills: null,
        pos_total_count: null,
        pos_enabled: null,
      });
      if (error) throw friendlyError(new Error(error.message));
    }
  }
}

export async function runSupabaseCommand<K extends keyof Commands>(
  operation: K,
  payload: Commands[K],
): Promise<Results[K]> {
  const supabase = createClient();
  switch (operation) {
    case "switchUser": {
      const p = payload as Commands["switchUser"];
      if (p.id !== null)
        throw new SupabaseServiceError("真实数据库模式不支持切换测试账号");
      const { error } = await supabase.auth.signOut();
      if (error) throw friendlyError(error);
      return undefined as Results[K];
    }
    case "auth": {
      const p = payload as Commands["auth"];
      if (p.register) {
        const { data, error } = await supabase.auth.signUp({
          email: p.email,
          password: p.password,
        });
        if (error) throw friendlyError(error);
        if (!data.session)
          throw new SupabaseServiceError("注册成功，请先到邮箱验证后再登录", 403);
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: p.email,
          password: p.password,
        });
        if (error) throw friendlyError(error);
      }
      return undefined as Results[K];
    }
    case "saveProfile": {
      const { profile } = payload as Commands["saveProfile"];
      const user = await currentUser();
      const rows = profileToRows(user.id, profile as Profile);
      const { user_id: _profileUserId, created_at: _pc, updated_at: _pu, ...profileUpdate } =
        rows.profile;
      void _profileUserId;
      void _pc;
      void _pu;
      const { error: profileError } = await supabase
        .from("profiles")
        .update(profileUpdate)
        .eq("user_id", user.id);
      if (profileError) throw friendlyError(new Error(profileError.message));
      const { user_id: prefUserId, updated_at: _prefAt, ...prefValues } =
        rows.preferences;
      void prefUserId;
      void _prefAt;
      const { error: prefError } = await supabase
        .from("profile_preferences")
        .upsert(
          { ...prefValues, user_id: user.id },
          { onConflict: "user_id" },
        );
      if (prefError) throw friendlyError(new Error(prefError.message));
      return undefined as Results[K];
    }
    case "analyze": {
      const p = payload as Commands["analyze"];
      return (await analyzeWithAi(p)) as Results[K];
    }
    case "publish":
      return (await publishTeam(
        (payload as Commands["publish"]).draft,
      )) as Results[K];
    case "updateTeam":
      await updateTeam(payload as Commands["updateTeam"]);
      return undefined as Results[K];
    case "send": {
      await currentUser();
      const p = payload as Commands["send"];
      const { error } = await supabase.rpc("create_request", {
        req_type: p.type,
        req_team_id: p.teamId,
        req_position_id: p.positionId,
        req_target_id: p.targetId,
        req_message: p.message,
      });
      if (error)
        throw friendlyError(
          new Error(error.message),
          // The same SQLSTATE means different things to the two sides.
          p.type === "invitation"
            ? { ALREADY_MEMBER: "对方已是该队伍成员，无需再邀请" }
            : undefined,
        );
      return undefined as Results[K];
    }
    case "respond": {
      await currentUser();
      const p = payload as Commands["respond"];
      const { data, error } = await supabase.rpc("respond_to_request", {
        request_id: p.id,
        new_status: p.status,
      });
      if (error) throw friendlyError(new Error(error.message));
      // The RPC may store 已失效 instead of 已接受 when capacity or consent
      // changed while the request was pending — report what the DB saved.
      const row = (Array.isArray(data) ? data[0] : data) as {
        status?: string;
      } | null;
      const saved = (row?.status ?? null) as RequestStatus | null;
      return respondNotice(p.status, saved) as Results[K];
    }
    case "markRead": {
      await currentUser();
      const p = payload as Commands["markRead"];
      const { error } = await supabase.rpc("mark_requests_read", {
        category: p.category,
      });
      if (error) throw friendlyError(new Error(error.message));
      return undefined as Results[K];
    }
    case "leave": {
      // The RPC derives the user from auth.uid() and only accepts teamId.
      // No direct DELETE on team_members / requests from the client.
      await currentUser();
      const p = payload as Commands["leave"];
      const { error } = await supabase.rpc("leave_team", {
        p_team_id: p.teamId,
      });
      if (error) throw friendlyError(new Error(error.message));
      return undefined as Results[K];
    }
    default:
      throw new SupabaseServiceError("该操作尚未接入真实数据库");
  }
}
