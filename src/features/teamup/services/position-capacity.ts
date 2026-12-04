import type { Position } from "../types";

/**
 * Pure helpers for the "招募岗位管理" capacity rule.
 *
 * target_member_count includes the captain, so every position's planned
 * recruitment count adds up to at most `target - 1`. These helpers are shared
 * by the wizard UI and the tests; the SQL RPC remains the final authority.
 */

/** A team needs the captain plus at least one other member. */
export const MIN_TEAM_TARGET = 2;

/** Normalize any form/DB value into a non-negative integer headcount. */
export function toPositionCount(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.trunc(n);
}

/** Seats that can be offered to candidates = target_member_count - 1. */
export function recruitableSlots(target: number): number {
  if (!Number.isFinite(target)) return 0;
  return Math.max(0, Math.trunc(target) - MIN_TEAM_TARGET + 1);
}

/** Sum of every position's headcount — never a per-position maximum. */
export function positionCountSum(positions: readonly Position[]): number {
  return positions.reduce(
    (sum, p) => sum + toPositionCount(p.count ?? p.totalCount),
    0,
  );
}

/**
 * Largest value allowed for one position, calculated from the seats left by
 * ALL other positions. Adding/deleting a position therefore changes every
 * remaining row's limit without any artificial cap on the number of rows.
 */
export function positionMaxFor(
  positions: readonly Position[],
  index: number,
  target: number,
): number {
  const others = positions.reduce(
    (sum, p, i) =>
      i === index ? sum : sum + toPositionCount(p.count ?? p.totalCount),
    0,
  );
  return Math.max(0, recruitableSlots(target) - others);
}

export function capacityHint(
  positions: readonly Position[],
  target: number,
): string {
  const capacity = recruitableSlots(target);
  const used = positionCountSum(positions);
  return `岗位招募人数合计：${used}/${capacity}，剩余可招募：${Math.max(0, capacity - used)}人`;
}

export interface CapacityValidationOptions {
  /** Creation requires at least one open position; an existing team may be full. */
  requireOpenPosition?: boolean;
}

/**
 * Return a user-facing error, or null when the whole position list is valid.
 * Call this again right before publish/update so a stale number can never be
 * silently cut down to fit.
 */
export function validatePositionCapacity(
  positions: readonly Position[],
  target: number,
  { requireOpenPosition = true }: CapacityValidationOptions = {},
): string | null {
  if (!Number.isFinite(target) || Math.trunc(target) < MIN_TEAM_TARGET)
    return `队伍目标人数至少为 ${MIN_TEAM_TARGET} 人（含队长）`;
  if (!positions.length) return "请至少添加一个招募岗位";
  if (positions.some((p) => !String(p.role ?? "").trim()))
    return "请填写岗位名称";

  const capacity = recruitableSlots(target);
  const used = positionCountSum(positions);
  if (requireOpenPosition && used === 0)
    return "请至少设置一个招募人数大于 0 的岗位";
  if (used > capacity)
    return `岗位招募人数合计 ${used} 人，超过可招募上限 ${capacity} 人，请减少 ${used - capacity} 人后再发布`;
  return null;
}

/**
 * Read every position row out of the form. The editor writes `position_count`
 * plus one `position_id_i / role_i / skills_i / count_i` group per row, so
 * adding, editing and deleting rows all survive the submit unchanged.
 *
 * Existing rows keep their database `totalCount` (the plan) while `count` is
 * the value the form edits; new rows start both at the entered value. That
 * keeps the remaining-count semantics of the team-management screen intact.
 */
export function readPositionsFromForm(
  f: FormData,
  fallback: readonly Position[] = [],
): Position[] {
  const declared = Number(f.get("position_count") ?? fallback.length);
  const rows = Number.isFinite(declared) && declared > 0 ? Math.trunc(declared) : 0;

  return Array.from({ length: rows }, (_, i) => {
    const id = String(f.get(`position_id_${i}`) ?? "");
    const base = id ? fallback.find((p) => p.id === id) : undefined;
    const value = toPositionCount(f.get(`count_${i}`));
    const skills = String(f.get(`skills_${i}`) ?? "")
      .split(/[,，]/)
      .map((s) => s.trim())
      .filter(Boolean);
    return {
      ...(base ?? {}),
      id:
        id ||
        base?.id ||
        (typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `position-${Date.now()}-${i}`),
      role: String(f.get(`role_${i}`) ?? ""),
      skills,
      count: value,
      totalCount: base?.totalCount ?? value,
    } as Position;
  });
}
