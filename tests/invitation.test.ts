import { test } from "node:test";
import assert from "node:assert/strict";
import {
  invitationBlock,
  invitationBlockMessage,
  invitableTeams,
  openPositions,
  respondNotice,
  teamRemainingSlots,
} from "../src/features/teamup/services/invitation";
import type { Position, Team } from "../src/features/teamup/types";

const TODAY = "2026-12-01";

function pos(id: string, role: string, totalCount: number, count: number): Position {
  return { id, role, skills: [], totalCount, count };
}

/** target 3, two members (captain + one accepted applicant). */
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
    deadline: "2026-12-31",
    status: "招募中",
    competition: { name: "比赛", category: "科技创新" },
    members: [
      { userId: "captain", role: "队长" },
      { userId: "member2", role: "前端开发" },
    ],
    memberCount: 2,
    roleSummary: ["前端开发"],
    // 前端开发已招满，产品设计还剩 1 人 —— 邀请必须落在产品设计上。
    positions: [
      pos("p-front", "前端开发", 1, 0),
      pos("p-design", "产品设计", 1, 1),
    ],
    ...over,
  };
}

test("remaining slots exclude the captain and never go negative", () => {
  assert.equal(teamRemainingSlots(team()), 1);
  assert.equal(teamRemainingSlots(team({ memberCount: 3 })), 0);
  assert.equal(teamRemainingSlots(team({ memberCount: 4 })), 0);
});

test("only fully recruited positions are offered for an invitation", () => {
  const t = team();
  const open = openPositions(t);
  assert.deepEqual(
    open.map((p) => p.role),
    ["产品设计"],
  );
  assert.equal(open[0].count, 1);
  assert.equal(open[0].totalCount, 1);
});

test("invitable teams require captain ownership, recruiting status, deadline, slot and open position", () => {
  assert.deepEqual(
    invitableTeams([team()], "captain", TODAY).map((t) => t.id),
    ["t1"],
  );
  assert.deepEqual(invitableTeams([team()], "member2", TODAY), []);
  assert.deepEqual(invitableTeams([team()], undefined, TODAY), []);
  assert.deepEqual(invitableTeams([team({ status: "暂停招募" })], "captain", TODAY), []);
  assert.deepEqual(invitableTeams([team({ status: "已结束" })], "captain", TODAY), []);
  assert.deepEqual(
    invitableTeams([team({ deadline: "2026-11-30" })], "captain", TODAY),
    [],
  );
  assert.deepEqual(invitableTeams([team({ memberCount: 3 })], "captain", TODAY), []);
  assert.deepEqual(
    invitableTeams(
      [
        team({
          positions: [pos("p-front", "前端开发", 1, 0), pos("p-design", "产品设计", 1, 0)],
        }),
      ],
      "captain",
      TODAY,
    ),
    [],
  );
});

test("invitationBlock explains the first blocking reason instead of a raw RPC error", () => {
  assert.equal(invitationBlock([], "captain", TODAY), "no-team");
  assert.equal(invitationBlock([team()], "member2", TODAY), "no-team");
  assert.equal(invitationBlock([team()], "captain", TODAY), null);
  assert.equal(
    invitationBlock([team({ status: "暂停招募" })], "captain", TODAY),
    "not-recruiting",
  );
  assert.equal(
    invitationBlock([team({ deadline: "2026-11-01" })], "captain", TODAY),
    "deadline",
  );
  assert.equal(
    invitationBlock([team({ memberCount: 3 })], "captain", TODAY),
    "team-full",
  );
  assert.equal(
    invitationBlock(
      [team({ positions: [pos("p-front", "前端开发", 1, 0)] })],
      "captain",
      TODAY,
    ),
    "no-position",
  );
  // One invitable team is enough even when another team is full.
  assert.equal(
    invitationBlock(
      [team({ memberCount: 3 }), team({ id: "t2" })],
      "captain",
      TODAY,
    ),
    null,
  );
  assert.match(invitationBlockMessage("no-team")!, /队长/);
  assert.match(invitationBlockMessage("team-full")!, /已满/);
  assert.match(invitationBlockMessage("no-position")!, /岗位/);
  assert.equal(invitationBlockMessage(null), "");
});

test("respond notices never claim a member joined when the DB stored 已失效", () => {
  const accepted = respondNotice("已接受", "已接受");
  assert.match(accepted, /成员已加入/);

  const invalidated = respondNotice("已接受", "已失效");
  assert.match(invalidated, /已失效/);
  assert.doesNotMatch(invalidated, /已加入/);

  assert.match(respondNotice("已拒绝", "已拒绝"), /已拒绝/);
  assert.match(respondNotice("已撤回", "已撤回"), /已撤回/);
  assert.match(respondNotice("已接受", null), /刷新/);
  assert.match(respondNotice("已接受", "已拒绝"), /已拒绝/);
});
