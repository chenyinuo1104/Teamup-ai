export interface Skill {
  name: string;
  level: string;
  category?: string;
}
export interface Preferences {
  interests: string;
  category: string;
  role: string;
  hours: number;
  goal: string;
  cross: boolean;
  collaborationModes: string[];
  invitations: boolean;
}
export interface PublicProfile {
  name: string;
  avatar: string;
  school: string;
  major: string;
  grade: string;
  bio: string;
  skills: Skill[];
  tools: string;
  experience: string;
  awards: string;
  portfolio: string;
}
export type Profile = PublicProfile & Preferences;
export interface Person {
  id: string;
  profile: PublicProfile;
  email?: string;
}
export interface SessionUser extends Person {
  profile: Profile;
}
export interface Position {
  id: string;
  role: string;
  skills: string[];
  totalCount: number;
  count: number;
}
export interface Member {
  userId: string;
  role: string;
  positionId?: string;
  joinedAt?: string;
}
export interface Competition {
  name: string;
  category: string;
}
export interface Team {
  id: string;
  captainId: string;
  name: string;
  intro: string;
  idea: string;
  target: number;
  goal: string;
  hours: number;
  collaboration: string;
  deadline: string;
  status: string;
  competition: Competition;
  members: Member[];
  memberCount: number;
  roleSummary: string[];
  positions: Position[];
}
export interface Match {
  demo: boolean;
  score: number;
  dimensions: Record<string, number>;
  role: string;
  reason: string;
  risk: string;
}
export interface Analysis {
  demo: boolean;
  existing: string[];
  gaps: string[];
  reason: string;
  positions: Position[];
  /** Suggested wording for the recruitment post (real AI analyses only). */
  recruitmentIntro?: string;
  /** Optional collaboration tips returned by the model. */
  suggestions?: string[];
}
export interface Draft {
  competitionName: string;
  category: string;
  name: string;
  intro: string;
  idea: string;
  target: number;
  goal: string;
  hours: number;
  collaboration: string;
  deadline: string;
  members: Member[];
  positions: Position[];
  need?: string;
  analysis?: Analysis;
}
export type MessageTab =
  "applications" | "invitations" | "sentapps" | "sentinvites";
export type RequestStatus =
  "待处理" | "已接受" | "已拒绝" | "已撤回" | "已失效";
export interface TeamRequest {
  id: string;
  type: "application" | "invitation";
  teamId: string;
  positionId: string;
  personId: string;
  fromId: string;
  toId: string;
  message: string;
  status: RequestStatus;
  createdAt: string;
  processedAt?: string;
  fromIsRead: boolean;
  toIsRead: boolean;
}
export interface Screen {
  user: SessionUser | null;
  accounts: { id: string; name: string; school?: string }[];
  teams: Team[];
  people: Person[];
  requests: TeamRequest[];
  counts: Record<MessageTab, number>;
  matches: Record<string, Match>;
  intent?: { text: string; recognized: boolean; labels: string[] };
  demo: boolean;
}
export interface ScreenQuery {
  path: string;
  ai?: boolean;
  need?: string;
  manageId?: string;
  messageTab?: MessageTab;
}
export interface Commands {
  switchUser: { id: string | null };
  auth: { email: string; password: string; register: boolean };
  saveProfile: { profile: Profile };
  analyze: { draft: Draft; need: string };
  publish: { draft: Draft };
  updateTeam: { id: string; patch: Partial<Team> };
  send: {
    type: "application" | "invitation";
    teamId: string;
    positionId: string;
    targetId: string;
    message: string;
  };
  respond: { id: string; status: RequestStatus };
  markRead: { category: MessageTab };
  leave: { teamId: string };
}
export interface Results {
  switchUser: void;
  auth: void;
  saveProfile: void;
  analyze: Analysis;
  publish: Team;
  updateTeam: void;
  send: void;
  respond: string;
  markRead: void;
  leave: void;
}
