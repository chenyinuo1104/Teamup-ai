import type { Team } from "../types";

/**
 * Shared calendar-date helpers for recruitment Windows.
 *
 * The database compares recruitment_deadline (a date column) against
 * Asia/Shanghai's current date. Browsers may run in any time zone, so all
 * front-end checks must use the same zone to avoid being one day early or
 * late around midnight.
 */
const TIME_ZONE = "Asia/Shanghai";
const formatter = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Current date as YYYY-MM-DD in Asia/Shanghai. */
export function todayInShanghai(now: Date = new Date()): string {
  const parts = formatter.formatToParts(now);
  const year = parts.find((p) => p.type === "year")?.value;
  const month = parts.find((p) => p.type === "month")?.value;
  const day = parts.find((p) => p.type === "day")?.value;
  if (!year || !month || !day) throw new Error("无法计算上海时区日期");
  return `${year}-${month}-${day}`;
}

/**
 * A date-only deadline stays valid through 23:59:59 on that calendar day in
 * Asia/Shanghai. Deadlines are compared as YYYY-MM-DD strings.
 */
export function deadlineIsActive(
  deadline: string | null | undefined,
  today: string,
): boolean {
  return !!deadline && deadline >= today;
}

/** Single source of truth for the existing "can apply" button rule. */
export function canRecruit(team: Team, today: string = todayInShanghai()): boolean {
  return (
    team.status === "招募中" &&
    deadlineIsActive(team.deadline, today) &&
    team.memberCount < team.target &&
    team.positions.some((p) => p.count > 0)
  );
}
