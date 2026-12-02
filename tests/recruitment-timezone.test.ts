import { test } from "node:test";
import assert from "node:assert/strict";
import {
  canRecruit,
  deadlineIsActive,
  todayInShanghai,
} from "../src/features/teamup/services/recruitment";
import {
  invitableTeams,
  invitationBlock,
} from "../src/features/teamup/services/invitation";
import type { Team } from "../src/features/teamup/types";

const DEADLINE = "2026-12-01";

function team(over: Partial<Team> = {}): Team {
  return {
    id: "t1",
    captainId: "captain",
    name: "测试队伍",
    intro: "",
    idea: "",
    target: 3,
    goal: "作品落地",
    hours: 10,
    collaboration: "线上协作",
    deadline: DEADLINE,
    status: "招募中",
    competition: { name: "比赛", category: "科技创新" },
    members: [
      { userId: "captain", role: "队长" },
      { userId: "member2", role: "前端开发" },
    ],
    memberCount: 2,
    roleSummary: ["前端开发"],
    positions: [{ id: "p1", role: "前端开发", skills: [], totalCount: 1, count: 1 }],
    ...over,
  };
}

const cases = [
  ["北京时间 00:30", "2026-11-30T16:30:00Z", DEADLINE, true],
  ["北京时间 07:30", "2026-11-30T23:30:00Z", DEADLINE, true],
  ["北京时间 08:30", "2026-12-01T00:30:00Z", DEADLINE, true],
  ["截止日当天 23:59", "2026-12-01T15:59:00Z", DEADLINE, true],
  ["截止日次日 00:00", "2026-12-01T16:00:00Z", "2026-12-02", false],
] as const;

test("front-end calendar date is computed in Asia/Shanghai at every boundary", () => {
  for (const [label, utc, expected] of cases) {
    assert.equal(todayInShanghai(new Date(utc)), expected, label);
  }
});

test("deadline stays active through 23:59 and expires at next-day 00:00", () => {
  for (const [label, utc, expectedDate, expectedActive] of cases) {
    const today = todayInShanghai(new Date(utc));
    assert.equal(deadlineIsActive(DEADLINE, today), expectedActive, label);
    assert.equal(expectedDate, today, label);
    assert.equal(canRecruit(team(), today), expectedActive, label);
  }
});

test("invitation entry uses the same Shanghai deadline window as apply entry", () => {
  for (const [label, utc, , expectedActive] of cases) {
    const today = todayInShanghai(new Date(utc));
    assert.equal(
      invitationBlock([team()], "captain", today),
      expectedActive ? null : "deadline",
      label,
    );
    assert.deepEqual(
      invitableTeams([team()], "captain", today).map((t) => t.id),
      expectedActive ? ["t1"] : [],
      label,
    );
  }
});

test("empty and past deadlines never count as active", () => {
  const today = DEADLINE;
  assert.equal(deadlineIsActive("", today), false);
  assert.equal(deadlineIsActive(undefined, today), false);
  assert.equal(deadlineIsActive("2026-11-30", today), false);
});
