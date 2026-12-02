import type { Person } from "../types";

/**
 * Pure helpers for the simple "找人才" (find talent) screen.
 *
 * This feature intentionally has NO AI, match score or recommendation reason.
 * It just lists public profiles that are willing to receive invitations, so a
 * captain can open a real profile and use the already-wired invitation RPC.
 *
 * In Supabase mode the server-side RPC `list_invitable_talents` is the source
 * of truth: it already filters `accepts_invitations IS TRUE`, excludes the
 * caller and existing members, and returns only public columns (RLS keeps
 * profile_preferences private). These helpers only shape/defend that payload
 * for the UI. The database stays the final authority.
 */

export interface TalentRow {
  user_id: string;
  name: string;
  school: string;
  major: string;
  grade: string;
  bio: string;
  avatar_url: string | null;
  skills: Array<{ name: string; level: string; category?: string }>;
  tools: string;
  experience: string;
  awards: string;
  portfolio_url: string | null;
}

/** Map one RPC row to the UI Person model, tolerating malformed JSON skills. */
export function talentRowToPerson(row: TalentRow): Person | null {
  if (!row || typeof row.user_id !== "string" || !row.user_id) return null;
  const skills = Array.isArray(row.skills)
    ? row.skills.filter(
        (s) => s && typeof s.name === "string" && s.name.trim() !== "",
      )
    : [];
  return {
    id: row.user_id,
    profile: {
      name: row.name || "未填写姓名",
      avatar: row.avatar_url || "",
      school: row.school || "未填写学校",
      major: row.major || "未填写专业",
      grade: row.grade || "未填写年级",
      bio: row.bio || "",
      skills: skills.map((s) => ({
        name: s.name,
        level: s.level || "",
        ...(s.category ? { category: s.category } : {}),
      })),
      tools: row.tools || "",
      experience: row.experience || "",
      awards: row.awards || "",
      portfolio: row.portfolio_url || "",
    },
  };
}

/**
 * Client-side safety net for the talent list. The RPC already applies these
 * rules; re-checking here protects against a stale or hand-crafted payload.
 */
export function filterTalents(
  people: Person[],
  currentUserId: string,
  memberIds: string[],
): Person[] {
  const members = new Set(memberIds);
  const seen = new Set<string>();
  return people.filter((p) => {
    if (!p || typeof p.id !== "string" || !p.id) return false;
    if (p.id === currentUserId || members.has(p.id) || seen.has(p.id))
      return false;
    seen.add(p.id);
    return true;
  });
}
