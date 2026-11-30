import type {
  Screen,
  Team,
  Profile,
  PublicProfile,
  Preferences,
  TeamRequest,
  Match,
} from "../types";
// Frontend DTO aliases only. Confirm DB column spelling in API.md before wiring SQL/API.
export interface ProfileRow extends PublicProfile {
  id: string;
}
export interface PreferenceRow extends Preferences {
  profile_id: string;
}
export interface TeamRow extends Omit<
  Team,
  "competition" | "members" | "positions" | "memberCount" | "roleSummary"
> {
  competition_name: string;
  competition_category: string;
  member_count: number;
  role_summary: string[];
}
export interface PositionRow {
  id: string;
  team_id: string;
  role: string;
  skills: string[];
  remaining_count: number;
}
export interface MemberRow {
  team_id: string;
  profile_id: string;
  position_id: string | null;
  role: string;
  joined_at: string;
}
export interface RequestRow extends Omit<
  TeamRequest,
  | "teamId"
  | "positionId"
  | "personId"
  | "fromId"
  | "toId"
  | "createdAt"
  | "eventVersion"
  | "fromReadVersion"
  | "toReadVersion"
> {
  team_id: string;
  position_id: string;
  person_id: string;
  from_id: string;
  to_id: string;
  created_at: string;
  event_version: number;
  from_read_version: number;
  to_read_version: number;
}
export interface SixTablePayload {
  session: { userId: string; email?: string } | null;
  profiles: ProfileRow[];
  profile_preferences: PreferenceRow[];
  teams: TeamRow[];
  positions: PositionRow[];
  team_members: MemberRow[];
  requests: RequestRow[];
  matches?: Record<string, Match>;
}
const defaults: Preferences = {
  interests: "",
  category: "",
  role: "",
  hours: 0,
  goal: "",
  cross: false,
  online: false,
  invitations: false,
};
function publicFields(p: ProfileRow): PublicProfile {
  return {
    name: p.name,
    avatar: p.avatar,
    school: p.school,
    major: p.major,
    grade: p.grade,
    bio: p.bio,
    skills: p.skills.map((s) => ({
      name: s.name,
      level: s.level,
      ...(s.category ? { category: s.category } : {}),
    })),
    tools: p.tools,
    experience: p.experience,
    awards: p.awards,
    portfolio: p.portfolio,
  };
}
export function adaptSixTables(payload: SixTablePayload): Screen {
  const id = payload.session?.userId;
  const self = id ? payload.profiles.find((p) => p.id === id) : undefined;
  const prefs = id
    ? payload.profile_preferences.find((p) => p.profile_id === id)
    : undefined;
  const user = self
    ? {
        id: self.id,
        email: payload.session?.email,
        profile: { ...publicFields(self), ...defaults, ...prefs } as Profile,
      }
    : null;
  if (user) Reflect.deleteProperty(user.profile, "profile_id");
  const requests: TeamRequest[] = user
    ? payload.requests
        .filter((r) => r.from_id === id || r.to_id === id)
        .map((r) => ({
          id: r.id,
          type: r.type,
          teamId: r.team_id,
          positionId: r.position_id,
          personId: r.person_id,
          fromId: r.from_id,
          toId: r.to_id,
          message: r.message,
          status: r.status,
          createdAt: r.created_at,
          eventVersion: r.event_version,
          fromReadVersion: r.from_read_version,
          toReadVersion: r.to_read_version,
        }))
    : [];
  const counts: Screen["counts"] = {
    applications: 0,
    invitations: 0,
    sentapps: 0,
    sentinvites: 0,
  };
  for (const r of requests) {
    const incoming = r.toId === id;
    const key = incoming
      ? r.type === "application"
        ? "applications"
        : "invitations"
      : r.type === "application"
        ? "sentapps"
        : "sentinvites";
    if ((incoming ? r.toReadVersion : r.fromReadVersion) !== r.eventVersion)
      counts[key]++;
  }
  return {
    user,
    accounts: [],
    teams: payload.teams.map((t) => ({
      id: t.id,
      captainId: t.captainId,
      name: t.name,
      intro: t.intro,
      idea: t.idea,
      target: t.target,
      goal: t.goal,
      hours: t.hours,
      collaboration: t.collaboration,
      deadline: t.deadline,
      status: t.status,
      competition: {
        name: t.competition_name,
        category: t.competition_category,
      },
      memberCount: t.member_count,
      roleSummary: t.role_summary,
      positions: payload.positions
        .filter((p) => p.team_id === t.id)
        .map((p) => ({
          id: p.id,
          role: p.role,
          skills: [...p.skills],
          count: p.remaining_count,
        })),
      members: user
        ? payload.team_members
            .filter((m) => m.team_id === t.id)
            .map((m) => ({
              userId: m.profile_id,
              role: m.role,
              positionId: m.position_id || undefined,
              joinedAt: m.joined_at,
            }))
        : [],
    })),
    people: user
      ? payload.profiles.map((p) => ({ id: p.id, profile: publicFields(p) }))
      : [],
    requests,
    counts,
    matches: payload.matches || {},
    demo: false,
  };
}
export function splitProfile(profile: Profile) {
  const {
    interests,
    category,
    role,
    hours,
    goal,
    cross,
    online,
    invitations,
    ...publicProfile
  } = profile;
  return {
    profile: publicProfile,
    preferences: {
      interests,
      category,
      role,
      hours,
      goal,
      cross,
      online,
      invitations,
    },
  };
}
