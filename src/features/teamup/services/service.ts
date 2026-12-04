import {
  adaptSixTables,
  splitProfile,
  type SixTablePayload,
} from "./six-table-adapter";
import { api } from "../mock/api.js";
import {
  loadSupabaseScreen,
  loadSupabaseTalents,
  runSupabaseCommand,
} from "./supabase-service";
import { IS_PRODUCTION_BUILD } from "./mode";
import { filterTalents } from "./talents";
import { deadlineIsActive, todayInShanghai } from "./recruitment";
import type {
  Commands,
  Results,
  Screen,
  ScreenQuery,
  Team,
  Person,
  SessionUser,
  Profile,
  PublicProfile,
  TeamRequest,
  Match,
} from "../types";
// No endpoint is assumed: backend-confirmed operation URLs are supplied in this map.
export interface Endpoint {
  url: string;
  method: "GET" | "POST" | "PATCH";
}
export interface ServiceConfig {
  mode: "mock" | "api" | "supabase";
  responseFormat?: "screen" | "six-tables";
  mockAI?: boolean;
  endpoints?: Partial<Record<keyof Commands | "screen", Endpoint>>;
}
// Only the local development and test modes can start on Mock; a deployed
// build starts on the real database even before configureService() runs.
let configuration: ServiceConfig = {
  mode: IS_PRODUCTION_BUILD ? "supabase" : "mock",
};
export function configureService(config: ServiceConfig) {
  // Last line of defence: the deployed app has exactly one data source, so no
  // caller (a stale stored config, an old component, a test leftover) can put
  // it on demo data.
  configuration = IS_PRODUCTION_BUILD ? { mode: "supabase" } : config;
}
export function serviceMode() {
  return configuration.mode;
}
export class ServiceError extends Error {
  constructor(
    message: string,
    public status = 0,
  ) {
    super(message);
  }
}
async function remote(
  operation: string,
  payload: unknown,
  signal?: AbortSignal,
): Promise<unknown> {
  const endpoint =
    configuration.endpoints?.[
      operation as keyof NonNullable<ServiceConfig["endpoints"]>
    ];
  if (!endpoint)
    throw new ServiceError(
      "该接口尚未配置，请与后端确认 API.md；可切回 Mock 模式继续开发",
      501,
    );
  const url =
    endpoint.method === "GET"
      ? `${endpoint.url}${endpoint.url.includes("?") ? "&" : "?"}query=${encodeURIComponent(JSON.stringify(payload))}`
      : endpoint.url;
  const res = await fetch(url, {
    method: endpoint.method,
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    ...(endpoint.method === "GET" ? {} : { body: JSON.stringify(payload) }),
    signal,
  });
  if (!res.ok)
    throw new ServiceError(
      res.status === 401
        ? "请先登录"
        : res.status === 403
          ? "没有访问权限"
          : `请求失败（${res.status}）`,
      res.status,
    );
  if (res.status === 204) return null;
  return res.json();
}
const preferences = [
  "interests",
  "category",
  "role",
  "hours",
  "goal",
  "cross",
  "collaborationModes",
  "invitations",
] as const;
function publicPerson(u: { id: string; profile: Profile }): Person {
  const p = { ...u.profile };
  for (const key of preferences) Reflect.deleteProperty(p, key);
  return { id: u.id, profile: p as PublicProfile };
}
// Adapter accepts teams with embedded competition and no competitionId. Counts remain authoritative.
export function adaptTeam(
  t: Omit<Team, "memberCount" | "roleSummary"> &
    Partial<Pick<Team, "memberCount" | "roleSummary">>,
): Team {
  return {
    ...t,
    competition: t.competition || { name: "未提供比赛名称", category: "" },
    memberCount: t.memberCount ?? t.members.length,
    roleSummary: t.roleSummary ?? [...new Set(t.members.map((m) => m.role))],
  };
}
export async function loadScreen(
  query: ScreenQuery,
  signal?: AbortSignal,
): Promise<Screen> {
  await Promise.resolve();
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
  if (configuration.mode === "supabase")
    return loadSupabaseScreen(query, signal);
  if (configuration.mode === "api") {
    if (query.path === "/messages" && configuration.endpoints?.markRead)
      await remote(
        "markRead",
        { category: query.messageTab || "applications" },
        signal,
      );
    const response = await remote("screen", query, signal);
    const screen =
      configuration.responseFormat === "six-tables"
        ? adaptSixTables(response as SixTablePayload)
        : (response as Screen);
    if (!screen || !Array.isArray(screen.teams) || !screen.counts)
      throw new ServiceError("后端数据结构尚未匹配，请确认 API.md", 502);
    screen.teams = screen.teams.map(adaptTeam);
    screen.accounts = [];
    screen.people = screen.user
      ? screen.people.map((p) => publicPerson(p as SessionUser))
      : [];
    screen.teams = screen.teams.map((t) =>
      screen.user ? t : { ...t, members: [] },
    );
    screen.demo = false;
    return screen;
  }
  const rawUser = api.user() as SessionUser | undefined;
  const user = rawUser
    ? { id: rawUser.id, email: rawUser.email, profile: rawUser.profile }
    : undefined;
  // Examples are explicitly Mock fixtures, never inserted into API data.
  if (query.path === "/messages" && user) {
    api.ensureMessageExamples();
    api.markMessageCategoryRead(query.messageTab || "applications");
  }
  const db = api.read() as {
    users: SessionUser[];
    teams: Team[];
    requests: TeamRequest[];
  };
  let teams = db.teams.map((t) => adaptTeam(t));
  if (query.path === "/")
    teams = teams.filter((t) => t.status === "招募中").slice(0, 3);
  if (query.path.startsWith("/teams/"))
    teams = teams.filter((t) => t.id === query.path.split("/")[2]);
  if (query.path === "/my-teams")
    teams = user
      ? teams.filter(
          (t) =>
            t.captainId === user.id ||
            t.members.some((m) => m.userId === user.id),
        )
      : [];
  if (query.path === "/teams") {
    const today = todayInShanghai();
    teams = teams.filter(
      (t) =>
        t.status === "招募中" &&
        deadlineIsActive(t.deadline, today) &&
        (!query.ai ||
          api.matchesNeed(
            db.teams.find((r) => r.id === t.id),
            query.need || "",
          )),
    );
  }
  const matches: Record<string, Match> = {};
  if (user && query.ai)
    for (const t of teams)
      matches[t.id] = api.match(
        db.teams.find((r) => r.id === t.id),
        user,
        query.need || "",
      ) as Match;
  const own = db.teams.find(
    (t) => t.id === query.manageId && t.captainId === user?.id,
  );
  const eligible = own
    ? db.users.filter(
        (p) =>
          p.id !== user?.id &&
          p.profile.invitations &&
          !own.members.some((m) => m.userId === p.id),
      )
    : [];
  if (own) for (const p of eligible) matches[p.id] = api.match(own, p) as Match;
  const relatedIds = new Set(
    teams.flatMap((t) => t.members.map((m) => m.userId)),
  );
  const requests =
    user && query.path === "/messages"
      ? db.requests.filter((r) => r.fromId === user.id || r.toId === user.id)
      : [];
  for (const r of requests) {
    relatedIds.add(r.fromId);
    relatedIds.add(r.toId);
  }
  const people = user
    ? db.users
        .filter(
          (p) =>
            relatedIds.has(p.id) ||
            eligible.some((e) => e.id === p.id) ||
            query.path === `/talent/${p.id}`,
        )
        .map((p) => publicPerson(p as unknown as SessionUser))
    : [];
  if (!user) teams = teams.map((t) => ({ ...t, members: [] }));
  return {
    user: user || null,
    accounts: db.users.map((u) => ({
      id: u.id,
      name: u.profile.name,
      school: u.profile.school,
    })),
    teams,
    people,
    requests,
    counts: api.messageCounts() as Screen["counts"],
    matches,
    intent: api.parseNeed(query.need || ""),
    demo: true,
  };
}
/**
 * Load the simple "找人才" list for a team.
 * Supabase: a read-only SECURITY DEFINER RPC (see Migration v9) is the only
 *           way to filter accepts_invitations under the private-preferences RLS.
 * Mock/API: reuse the already-loaded public profiles, then apply the same
 *           exclusions locally so demo mode shows the same behaviour.
 */
export async function loadTalents(
  teamId: string,
  signal?: AbortSignal,
): Promise<Person[]> {
  await Promise.resolve();
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
  if (configuration.mode === "supabase")
    return loadSupabaseTalents(teamId, signal);
  if (configuration.mode === "mock") {
    // Use the raw fixture users: their profile still carries `invitations`,
    // which publicPerson() strips from the screen view model.
    const rawUser = api.user() as SessionUser | undefined;
    if (!rawUser) return [];
    const db = api.read() as { users: SessionUser[]; teams: Team[] };
    const team = db.teams.find(
      (t) => t.id === teamId && t.captainId === rawUser.id,
    );
    if (!team) return [];
    const memberIds = team.members.map((m) => m.userId);
    const people = db.users
      .filter(
        (u) =>
          u.id !== rawUser.id &&
          !memberIds.includes(u.id) &&
          u.profile.invitations === true,
      )
      .map((u) => publicPerson(u));
    return filterTalents(people, rawUser.id, memberIds);
  }
  // API mode: the backend screen already applied its own eligibility rules;
  // defensively strip self / existing members from what it returned.
  const screen = await loadScreen(
    { path: "/my-teams", manageId: teamId },
    signal,
  );
  if (!screen.user) return [];
  const team = screen.teams.find((t) => t.id === teamId);
  const memberIds = team?.members.map((m) => m.userId) ?? [];
  return filterTalents(screen.people, screen.user.id, memberIds);
}

export async function command<K extends keyof Commands>(
  operation: K,
  payload: Commands[K],
): Promise<Results[K]> {
  await Promise.resolve();
  if (configuration.mode === "supabase")
    return runSupabaseCommand(operation, payload);
  if (configuration.mode === "api") {
    if (
      operation === "analyze" &&
      !configuration.endpoints?.analyze &&
      configuration.mockAI === true
    ) {
      const p = payload as Commands["analyze"];
      const slots = Math.max(0, p.draft.target - p.draft.members.length);
      const roles = ["前端开发", "算法开发", "产品设计", "商业策划"].filter(
        (r) => p.need.includes(r),
      );
      const selected = roles.length ? roles : ["前端开发"];
      return {
        demo: true,
        existing: [],
        gaps: selected,
        reason: p.need,
        positions: selected.slice(0, slots).map((role, i) => ({
          id: crypto.randomUUID(),
          role,
          skills:
            role === "算法开发"
              ? ["Python"]
              : role === "前端开发"
                ? ["JavaScript"]
                : role === "产品设计"
                  ? ["Figma"]
                  : ["商业分析"],
          totalCount: i === 0 ? slots - Math.min(selected.length, slots) + 1 : 1,
          count: i === 0 ? slots - Math.min(selected.length, slots) + 1 : 1,
        })),
      } as unknown as Results[K];
    }
    const body =
      operation === "saveProfile"
        ? splitProfile((payload as Commands["saveProfile"]).profile)
        : payload;
    return (await remote(operation, body)) as Results[K];
  }
  // Mock internals are confined to this adapter; components receive scoped view models only.
  const p = payload as Commands[keyof Commands];
  let result: unknown;
  switch (operation) {
    case "switchUser":
      api.switchUser((p as Commands["switchUser"]).id);
      break;
    case "auth": {
      const a = p as Commands["auth"];
      api.auth(a.email, a.password, a.register);
      break;
    }
    case "saveProfile":
      api.saveProfile((p as Commands["saveProfile"]).profile);
      break;
    case "analyze": {
      const a = p as Commands["analyze"];
      result = api.analyze(a.draft, a.need);
      break;
    }
    case "publish": {
      const t = api.publish((p as Commands["publish"]).draft);
      result = adaptTeam(t as unknown as Team);
      break;
    }
    case "updateTeam": {
      const a = p as Commands["updateTeam"];
      api.updateTeam(a.id, a.patch);
      break;
    }
    case "send": {
      const a = p as Commands["send"];
      api.send(a.type, a.teamId, a.positionId, a.targetId, a.message);
      break;
    }
    case "respond": {
      const a = p as Commands["respond"];
      result = api.respond(a.id, a.status);
      break;
    }
    case "markRead":
      api.markMessageCategoryRead((p as Commands["markRead"]).category);
      break;
    case "leave":
      api.leave((p as Commands["leave"]).teamId);
      break;
  }
  return result as Results[K];
}
