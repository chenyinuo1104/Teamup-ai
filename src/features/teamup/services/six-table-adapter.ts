import type {
  Screen,
  Profile,
  PublicProfile,
  Preferences,
  TeamRequest,
  Match,
  Position,
} from "../types";

// ── Database row types (snake_case = physical DB columns) ────────────────

export interface ProfileRow {
  user_id: string;
  name: string;
  avatar_url: string;
  school: string;
  major: string;
  grade: string;
  bio: string;
  skills: { name: string; level: string; category?: string }[];
  tools: string;
  experience: string;
  awards: string;
  portfolio_url: string;
  created_at?: string;
  updated_at?: string;
}

export interface PreferenceRow {
  user_id: string;
  interests: string;
  competition_category: string;
  desired_role: string;
  weekly_hours: number;
  goal: string;
  cross_school_accepted: boolean;
  collaboration_modes: string[];
  accepts_invitations: boolean;
  updated_at?: string;
}

export interface TeamRow {
  id: string;
  captain_id: string;
  name: string;
  intro: string;
  idea: string;
  target_member_count: number;
  goal: string;
  weekly_hours: number;
  collaboration_mode: string;
  cross_school_allowed: boolean;
  recruitment_deadline: string;
  recruitment_status: string;
  competition_name: string;
  competition_category: string;
  competition_intro?: string;
  registration_deadline?: string;
  submission_deadline?: string;
  eligibility?: string;
  member_limit_min?: number;
  member_limit_max?: number;
  website_url?: string;
  created_at?: string;
  updated_at?: string;
  // Derived (computed by query, not stored)
  member_count?: number;
  role_summary?: string[];
}

export interface PositionRow {
  id: string;
  team_id: string;
  role: string;
  skills: string[];
  total_count: number;
  recruitment_enabled: boolean;
  created_at?: string;
  updated_at?: string;
  // Derived (computed, not stored)
  remaining_count?: number;
}

export interface MemberRow {
  team_id: string;
  user_id: string;
  role: string;
  position_id: string | null;
  joined_at: string;
}

export interface RequestRow {
  id: string;
  type: "application" | "invitation";
  team_id: string;
  position_id: string;
  person_id: string;
  from_id: string;
  to_id: string;
  message: string;
  status: TeamRequest["status"];
  created_at: string;
  processed_at: string | null;
  from_is_read: boolean;
  to_is_read: boolean;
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

// ── Defaults ───────────────────────────────────────────────────────────────

const defaultPreferences: Preferences = {
  interests: "",
  category: "",
  role: "",
  hours: 0,
  goal: "",
  cross: false,
  collaborationModes: [],
  invitations: false,
};

// ── Mapping helpers ────────────────────────────────────────────────────────

function toPublicProfile(p: ProfileRow): PublicProfile {
  return {
    name: p.name,
    avatar: p.avatar_url,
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
    portfolio: p.portfolio_url,
  };
}

function toPreferences(pr: PreferenceRow): Preferences {
  return {
    interests: pr.interests,
    category: pr.competition_category,
    role: pr.desired_role,
    hours: pr.weekly_hours,
    goal: pr.goal,
    cross: pr.cross_school_accepted,
    collaborationModes: pr.collaboration_modes,
    invitations: pr.accepts_invitations,
  };
}

function toPosition(pos: PositionRow): Position {
  return {
    id: pos.id,
    role: pos.role,
    skills: [...pos.skills],
    totalCount: pos.total_count,
    count: pos.remaining_count ?? pos.total_count,
  };
}

function toTeamRequest(r: RequestRow): TeamRequest {
  return {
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
    processedAt: r.processed_at ?? undefined,
    fromIsRead: r.from_is_read,
    toIsRead: r.to_is_read,
  };
}

// ── Main adapter ───────────────────────────────────────────────────────────

export function adaptSixTables(payload: SixTablePayload): Screen {
  const id = payload.session?.userId;

  const selfRow = id
    ? payload.profiles.find((p) => p.user_id === id)
    : undefined;
  const prefsRow = id
    ? payload.profile_preferences.find((p) => p.user_id === id)
    : undefined;

  const user = selfRow
    ? {
        id: selfRow.user_id,
        email: payload.session?.email,
        profile: {
          ...toPublicProfile(selfRow),
          ...defaultPreferences,
          ...(prefsRow ? toPreferences(prefsRow) : {}),
        } as Profile,
      }
    : null;

  const requests: TeamRequest[] = user
    ? payload.requests
        .filter((r) => r.from_id === id || r.to_id === id)
        .map(toTeamRequest)
    : [];

  const counts: Screen["counts"] = {
    applications: 0,
    invitations: 0,
    sentapps: 0,
    sentinvites: 0,
  };

  for (const r of requests) {
    const incoming = r.toId === id;
    const key: MessageTabKey = incoming
      ? r.type === "application"
        ? "applications"
        : "invitations"
      : r.type === "application"
        ? "sentapps"
        : "sentinvites";
    const isUnread = incoming ? !r.toIsRead : !r.fromIsRead;
    if (isUnread) counts[key]++;
  }

  return {
    user,
    accounts: [],
    teams: payload.teams.map((t) => ({
      id: t.id,
      captainId: t.captain_id,
      name: t.name,
      intro: t.intro,
      idea: t.idea,
      target: t.target_member_count,
      goal: t.goal,
      hours: t.weekly_hours,
      collaboration: t.collaboration_mode,
      deadline: t.recruitment_deadline,
      status: t.recruitment_status,
      competition: {
        name: t.competition_name,
        category: t.competition_category,
      },
      memberCount: t.member_count ?? 0,
      roleSummary: t.role_summary ?? [],
      positions: payload.positions
        .filter((p) => p.team_id === t.id)
        .map(toPosition),
      members: user
        ? payload.team_members
            .filter((m) => m.team_id === t.id)
            .map((m) => ({
              userId: m.user_id,
              role: m.role,
              positionId: m.position_id || undefined,
              joinedAt: m.joined_at,
            }))
        : [],
    })),
    people: user
      ? payload.profiles.map((p) => ({
          id: p.user_id,
          profile: toPublicProfile(p),
        }))
      : [],
    requests,
    counts,
    matches: payload.matches || {},
    demo: false,
  };
}

type MessageTabKey = keyof Screen["counts"];

// ── splitProfile: Profile → public profile + preferences ──────────────────

export function splitProfile(profile: Profile) {
  const {
    interests,
    category,
    role,
    hours,
    goal,
    cross,
    collaborationModes,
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
      collaborationModes,
      invitations,
    },
  };
}

// ── profileToRow: reverse mapping for writes ──────────────────────────────

export function profileToRows(
  userId: string,
  profile: Profile,
): { profile: ProfileRow; preferences: PreferenceRow } {
  return {
    profile: {
      user_id: userId,
      name: profile.name,
      avatar_url: profile.avatar,
      school: profile.school,
      major: profile.major,
      grade: profile.grade,
      bio: profile.bio,
      skills: profile.skills,
      tools: profile.tools,
      experience: profile.experience,
      awards: profile.awards,
      portfolio_url: profile.portfolio,
    },
    preferences: {
      user_id: userId,
      interests: profile.interests,
      competition_category: profile.category,
      desired_role: profile.role,
      weekly_hours: profile.hours,
      goal: profile.goal,
      cross_school_accepted: profile.cross,
      collaboration_modes: profile.collaborationModes,
      accepts_invitations: profile.invitations,
    },
  };
}
