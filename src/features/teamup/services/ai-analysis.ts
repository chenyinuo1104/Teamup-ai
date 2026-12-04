import type { Analysis, Position } from "../types";

/**
 * Pure request/response contract for the DeepSeek-backed recruitment analysis.
 * Kept free of server-only imports so the API route and the unit tests share it.
 */

export const AI_LIMITS = {
  need: 500,
  competitionName: 80,
  category: 40,
  projectName: 80,
  intro: 500,
  idea: 500,
  goal: 40,
  role: 40,
  members: 12,
  positions: 6,
  skillsPerPosition: 8,
  skill: 40,
  reason: 600,
  recruitmentIntro: 400,
  suggestions: 5,
  suggestion: 120,
  gaps: 6,
} as const;

export interface AnalyzeInput {
  competitionName: string;
  category: string;
  projectName: string;
  intro: string;
  idea: string;
  goal: string;
  target: number;
  hours: number;
  /** Only role labels are sent — never user ids, emails or tokens. */
  memberRoles: string[];
  need: string;
}

export interface AnalyzeInputError {
  ok: false;
  code: string;
  message: string;
}

export type AnalyzeInputResult =
  | { ok: true; value: AnalyzeInput }
  | AnalyzeInputError;

function record(value: unknown): Record<string, unknown> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return null;
  return value as Record<string, unknown>;
}

function text(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > max ? null : trimmed;
}

function optionalText(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, max);
}

function integer(value: unknown, min: number, max: number): number | null {
  const num = typeof value === "number" ? value : Number.NaN;
  if (!Number.isInteger(num) || num < min || num > max) return null;
  return num;
}

/** Remaining seats: the captain is already part of `target`. */
export function remainingSlots(
  target: number,
  memberCount: number,
): number {
  return Math.max(0, target - memberCount);
}

export function readAnalyzeInput(body: unknown): AnalyzeInputResult {
  const root = record(body);
  if (!root)
    return { ok: false, code: "INVALID_BODY", message: "请求内容格式有误" };

  const need = text(root.need, AI_LIMITS.need);
  if (need === null)
    return {
      ok: false,
      code: "INVALID_NEED",
      message: `请填写招募需求，且不超过 ${AI_LIMITS.need} 字`,
    };
  if (!need)
    return { ok: false, code: "INVALID_NEED", message: "请填写招募需求" };

  const target = integer(root.target, 2, 20);
  if (target === null)
    return {
      ok: false,
      code: "INVALID_TARGET",
      message: "目标人数必须是 2 到 20 之间的整数",
    };

  const hours = integer(root.hours, 1, 168);
  if (hours === null)
    return {
      ok: false,
      code: "INVALID_HOURS",
      message: "每周投入时间必须是 1 到 168 之间的整数",
    };

  const rawRoles = root.memberRoles ?? [];
  if (!Array.isArray(rawRoles))
    return {
      ok: false,
      code: "INVALID_MEMBERS",
      message: "现有成员数据格式有误",
    };
  if (rawRoles.length > AI_LIMITS.members)
    return {
      ok: false,
      code: "INVALID_MEMBERS",
      message: `现有成员不能超过 ${AI_LIMITS.members} 人`,
    };

  const memberRoles: string[] = [];
  for (const role of rawRoles) {
    const value = text(role, AI_LIMITS.role);
    if (value === null)
      return {
        ok: false,
        code: "INVALID_MEMBERS",
        message: "现有成员角色格式有误",
      };
    if (value) memberRoles.push(value);
  }
  if (memberRoles.length > target)
    return {
      ok: false,
      code: "INVALID_MEMBERS",
      message: "现有成员人数超过目标人数",
    };

  const competitionName = text(root.competitionName, AI_LIMITS.competitionName);
  const category = text(root.category, AI_LIMITS.category);
  const projectName = text(root.projectName, AI_LIMITS.projectName);
  const intro = text(root.intro, AI_LIMITS.intro);
  const idea = text(root.idea, AI_LIMITS.idea);
  const goal = text(root.goal, AI_LIMITS.goal);
  if (
    competitionName === null ||
    category === null ||
    projectName === null ||
    intro === null ||
    idea === null ||
    goal === null
  )
    return {
      ok: false,
      code: "INVALID_TEXT",
      message: "比赛或项目信息过长，请精简后重试",
    };

  return {
    ok: true,
    value: {
      competitionName,
      category,
      projectName,
      intro,
      idea,
      goal,
      target,
      hours,
      memberRoles,
      need,
    },
  };
}

export interface ChatMessage {
  role: "system" | "user";
  content: string;
}

export function buildAnalyzeMessages(input: AnalyzeInput): ChatMessage[] {
  const slots = remainingSlots(input.target, input.memberRoles.length);
  const system = [
    "你是一名大学生竞赛组队顾问，负责把队伍现状和招募需求转化为可执行的招募岗位建议。",
    "只输出一个 JSON 对象，不要输出 Markdown、代码块或任何多余文字。",
    "JSON 结构：",
    '{"reason":"需求分析理由","existing":["已有角色"],"gaps":["缺少的角色"],',
    '"positions":[{"role":"岗位名称","skills":["技能"],"totalCount":1}],',
    '"recruitmentIntro":"招募文案建议","suggestions":["协作建议"]}',
    "规则：",
    `1. 队伍目标人数为 ${input.target} 人且已包含队长，当前已有 ${input.memberRoles.length} 名成员，因此本次最多可招募 ${slots} 人。`,
    `2. positions 中所有 totalCount 之和必须小于等于 ${slots}；每个岗位 totalCount 必须是大于 0 的整数，禁止 0 或负数。`,
    slots === 0
      ? "3. 当前没有剩余名额，positions 必须返回空数组 []。"
      : "3. 岗位数量不超过 6 个，岗位名称和技能要贴合比赛与项目内容，不要套用固定模板。",
    "4. existing 只能填写“当前已有成员角色”中真实存在的角色，不得编造成员能力。",
    "5. 不得输出用户 id、邮箱、令牌等隐私信息，也不要编造用户未提供的事实。",
    "6. 所有文字使用简体中文，reason 和 recruitmentIntro 各不超过 200 字。",
  ].join("\n");

  const user = [
    "请分析以下组队信息并返回 JSON：",
    JSON.stringify(
      {
        比赛名称: input.competitionName,
        比赛类别: input.category,
        项目名称: input.projectName,
        项目简介: input.intro,
        项目构想: input.idea,
        参赛目标: input.goal,
        目标队伍人数: input.target,
        每周投入时间: input.hours,
        当前已有成员角色: input.memberRoles,
        可招募人数: slots,
        用户填写的招募需求: input.need,
      },
      null,
      2,
    ),
  ].join("\n");

  return [
    { role: "system", content: system },
    { role: "user", content: user },
  ];
}

export type ParseAnalysisResult =
  | { ok: true; value: Analysis }
  | { ok: false; code: string; message: string };

function uniqueStrings(
  value: unknown,
  maxItems: number,
  maxLength: number,
): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim().slice(0, maxLength);
    if (!trimmed || out.includes(trimmed)) continue;
    out.push(trimmed);
    if (out.length >= maxItems) break;
  }
  return out;
}

function extractJson(content: string): string {
  const trimmed = content.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenced) return fenced[1].trim();
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start >= 0 && end > start) return trimmed.slice(start, end + 1);
  return trimmed;
}

/**
 * Validates the model output and enforces the capacity contract.
 * Capacity overflow is trimmed instead of trusted; invalid items are dropped.
 */
export function parseModelAnalysis(
  content: string,
  input: AnalyzeInput,
): ParseAnalysisResult {
  let raw: unknown;
  try {
    raw = JSON.parse(extractJson(content)) as unknown;
  } catch {
    return {
      ok: false,
      code: "INVALID_JSON",
      message: "AI 返回内容不是合法 JSON，请重试",
    };
  }

  const root = record(raw);
  if (!root)
    return {
      ok: false,
      code: "INVALID_STRUCTURE",
      message: "AI 返回结构不符合约定，请重试",
    };

  const reason = text(root.reason, AI_LIMITS.reason);
  if (reason === null)
    return {
      ok: false,
      code: "INVALID_STRUCTURE",
      message: "AI 返回的需求分析理由缺失或过长，请重试",
    };
  if (!reason)
    return {
      ok: false,
      code: "INVALID_STRUCTURE",
      message: "AI 未返回需求分析理由，请重试",
    };

  if (!Array.isArray(root.positions))
    return {
      ok: false,
      code: "INVALID_STRUCTURE",
      message: "AI 返回的岗位列表格式不符合约定，请重试",
    };

  // Existing members always come from the real draft, never from the model.
  const existing = uniqueStrings(
    input.memberRoles,
    AI_LIMITS.members,
    AI_LIMITS.role,
  );
  const slots = remainingSlots(input.target, input.memberRoles.length);

  const positions: Position[] = [];
  let remaining = slots;
  for (const item of root.positions) {
    if (remaining <= 0) break;
    const entry = record(item);
    if (!entry) continue;

    const role = text(entry.role, AI_LIMITS.role);
    if (!role) continue;
    if (positions.some((p) => p.role === role)) continue;

    const rawCount = Number(entry.totalCount ?? entry.count);
    if (!Number.isFinite(rawCount)) continue;
    const requested = Math.floor(rawCount);
    if (requested < 1) continue;
    const count = Math.min(requested, remaining);
    if (count < 1) continue;

    positions.push({
      id: crypto.randomUUID(),
      role,
      skills: uniqueStrings(
        entry.skills,
        AI_LIMITS.skillsPerPosition,
        AI_LIMITS.skill,
      ),
      totalCount: count,
      count,
    });
    remaining -= count;
    if (positions.length >= AI_LIMITS.positions) break;
  }

  const modelGaps = uniqueStrings(root.gaps, AI_LIMITS.gaps, AI_LIMITS.role);
  const gaps = modelGaps.filter((gap) => !existing.includes(gap));
  const gapsFromPositions = positions
    .map((p) => p.role)
    .filter((role) => !existing.includes(role) && !gaps.includes(role));
  const finalGaps = [...gaps, ...gapsFromPositions].slice(0, AI_LIMITS.gaps);

  return {
    ok: true,
    value: {
      demo: false,
      existing,
      gaps: finalGaps,
      reason,
      positions,
      recruitmentIntro: optionalText(
        root.recruitmentIntro,
        AI_LIMITS.recruitmentIntro,
      ),
      suggestions: uniqueStrings(
        root.suggestions,
        AI_LIMITS.suggestions,
        AI_LIMITS.suggestion,
      ),
    },
  };
}
