import type { Position, RequestStatus, Team } from "../types";
import { deadlineIsActive, todayInShanghai } from "./recruitment";

/**
 * Pure helpers for the "captain invites talent" loop.
 *
 * These mirror the database rules in create_request() so the UI can explain
 * *why* an invitation cannot be sent instead of relying on a raw RPC error:
 *   - the caller must be the captain,
 *   - the team must still be 招募中 and before its deadline,
 *   - the team must have a free slot (target_member_count - member_count),
 *   - the position must still have remaining capacity.
 *
 * The database stays the final guard — nothing here replaces the RPC.
 */

export const RECRUITING = "招募中";

export type InvitationBlock =
  | "no-team"
  | "not-recruiting"
  | "deadline"
  | "team-full"
  | "no-position";

/** Slots left before the team reaches target_member_count (captain included). */
export function teamRemainingSlots(team: Team): number {
  return Math.max(
    0,
    Number(team.target || 0) - Number(team.memberCount || 0),
  );
}

/** Positions that can still receive a new member (`count` = remaining). */
export function openPositions(team: Team): Position[] {
  return (team.positions ?? []).filter((p) => Number(p.count) > 0);
}

function teamBlock(team: Team, today: string): InvitationBlock | null {
  if (team.status !== RECRUITING) return "not-recruiting";
  if (!deadlineIsActive(team.deadline, today)) return "deadline";
  if (teamRemainingSlots(team) === 0) return "team-full";
  if (!openPositions(team).length) return "no-position";
  return null;
}

/** Captain teams that can actually receive an invitation right now. */
export function invitableTeams(
  teams: Team[] | undefined,
  userId: string | undefined,
  today: string = todayInShanghai(),
): Team[] {
  if (!userId) return [];
  return (teams ?? []).filter(
    (t) => t.captainId === userId && teamBlock(t, today) === null,
  );
}

/**
 * Why the invite entry should be disabled. Returns null when at least one of
 * the caller's teams can receive an invitation.
 */
export function invitationBlock(
  teams: Team[] | undefined,
  userId: string | undefined,
  today: string = todayInShanghai(),
): InvitationBlock | null {
  if (!userId) return "no-team";
  const mine = (teams ?? []).filter((t) => t.captainId === userId);
  if (!mine.length) return "no-team";
  const blocks = mine.map((t) => teamBlock(t, today));
  if (blocks.includes(null)) return null;
  const order: InvitationBlock[] = [
    "not-recruiting",
    "deadline",
    "team-full",
    "no-position",
  ];
  return order.find((b) => blocks.includes(b)) ?? "no-position";
}

export function invitationBlockMessage(reason: InvitationBlock | null): string {
  switch (reason) {
    case "no-team":
      return "你还没有作为队长创建队伍，暂时无法发出邀请。";
    case "not-recruiting":
      return "你的队伍当前不在招募中，无法发出邀请。";
    case "deadline":
      return "你的队伍招募已截止，无法发出邀请。";
    case "team-full":
      return "你的队伍人数已满，没有剩余名额。";
    case "no-position":
      return "你的队伍没有仍开放且还有名额的招募岗位。";
    default:
      return "";
  }
}

/**
 * respond_to_request() may convert an accept into 已失效 when capacity or
 * consent changed while the request was pending. Never claim the member joined
 * unless the database actually stored 已接受.
 */
export function respondNotice(
  requested: RequestStatus,
  saved?: RequestStatus | null,
): string {
  if (saved === "已失效")
    return "该请求已失效：队伍或岗位名额已变化，未新增成员";
  if (!saved) return "已提交，请刷新确认处理结果";
  if (saved !== requested)
    return `请求状态已更新为「${saved}」，请刷新查看`;
  switch (requested) {
    case "已接受":
      return "已接受，成员已加入队伍";
    case "已拒绝":
      return "已拒绝该请求";
    case "已撤回":
      return "已撤回该请求";
    default:
      return "已处理";
  }
}
