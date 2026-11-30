import { test } from "node:test";
import assert from "node:assert/strict";
import {
  command,
  loadScreen,
  configureService,
  ServiceError,
} from "../src/features/teamup/services/service";
import {
  adaptSixTables,
  splitProfile,
  type SixTablePayload,
} from "../src/features/teamup/services/six-table-adapter";
const payload: SixTablePayload = {
  session: null,
  profiles: [
    {
      id: "u",
      name: "公开昵称",
      avatar: "",
      school: "学校",
      major: "专业",
      grade: "大三",
      bio: "",
      skills: [{ name: "Figma", level: "熟练", category: "设计" }],
      tools: "",
      experience: "",
      awards: "",
      portfolio: "",
    },
  ],
  profile_preferences: [
    {
      profile_id: "u",
      interests: "私密意向",
      category: "设计创意",
      role: "产品设计",
      hours: 12,
      goal: "冲击国奖",
      cross: true,
      online: true,
      invitations: true,
    },
  ],
  teams: [
    {
      id: "t",
      captainId: "u",
      name: "队伍",
      intro: "",
      idea: "",
      target: 5,
      goal: "作品落地",
      hours: 10,
      collaboration: "线上",
      deadline: "2027-01-01",
      status: "招募中",
      competition_name: "新比赛",
      competition_category: "设计创意",
      member_count: 3,
      role_summary: ["产品设计"],
    },
  ],
  positions: [
    {
      id: "p",
      team_id: "t",
      role: "前端开发",
      skills: ["JavaScript"],
      remaining_count: 1,
    },
  ],
  team_members: [
    {
      team_id: "t",
      profile_id: "u",
      position_id: "p",
      role: "前端开发",
      joined_at: "2026-11-30",
    },
  ],
  requests: [
    {
      id: "r",
      type: "invitation",
      team_id: "t",
      position_id: "p",
      person_id: "u",
      from_id: "captain",
      to_id: "u",
      message: "邀请",
      status: "已接受",
      created_at: "2026-11-30",
      event_version: 2,
      from_read_version: 2,
      to_read_version: 1,
    },
  ],
};
test("six-table adapter preserves server counts, embedded competition, skill categories and privacy", () => {
  const guest = adaptSixTables(payload);
  assert.equal(guest.teams[0].memberCount, 3);
  assert.equal(guest.teams[0].positions[0].count, 1);
  assert.equal(guest.teams[0].competition.name, "新比赛");
  assert.deepEqual(guest.people, []);
  assert.deepEqual(guest.teams[0].members, []);
  const logged = adaptSixTables({ ...payload, session: { userId: "u" } });
  assert.equal(logged.user?.profile.interests, "私密意向");
  assert.equal("interests" in logged.people[0].profile, false);
  assert.equal(logged.people[0].profile.skills[0].category, "设计");
  assert.equal(logged.teams[0].members[0].positionId, "p");
  assert.equal(logged.counts.invitations, 1);
  assert.equal(logged.requests[0].fromReadVersion, 2);
  assert.equal(logged.requests[0].toReadVersion, 1);
  assert.equal(splitProfile(logged.user!.profile).preferences.hours, 12);
  assert.equal("hours" in splitProfile(logged.user!.profile).profile, false);
});
test("Mock asynchronous boundary restricts guests and prohibits directly adding unconfirmed members", async () => {
  configureService({ mode: "mock" });
  await command("switchUser", { id: null });
  const guest = await loadScreen({ path: "/teams/t1" });
  assert.deepEqual(guest.people, []);
  assert.deepEqual(guest.teams[0].members, []);
  await command("switchUser", { id: "u1" });
  const screen = await loadScreen({ path: "/profile" });
  assert.ok(screen.user);
  assert.equal(
    "password" in screen.user!,
    false,
    "session DTO must not expose stored demo password",
  );
});
test("unconfigured API fails explicitly; configured AI fallback stays marked demo", async () => {
  configureService({ mode: "api" });
  await assert.rejects(
    loadScreen({ path: "/" }),
    (e) => e instanceof ServiceError && e.status === 501,
  );
  configureService({ mode: "api", mockAI: true });
  const analysis = await command("analyze", {
    draft: {
      competitionName: "x",
      category: "科技创新",
      name: "x",
      intro: "x",
      idea: "x",
      target: 3,
      goal: "作品落地",
      hours: 10,
      collaboration: "线上",
      deadline: "2027-01-01",
      members: [{ userId: "u", role: "产品设计" }],
      positions: [],
    },
    need: "前端开发",
  });
  assert.equal(analysis.demo, true);
  configureService({ mode: "mock" });
});
test("Mock flow A/B enforces invitation consent, capacity, event revisions and independent read states", async () => {
  configureService({ mode: "mock" });
  await command("switchUser", { id: "u1" });
  const draft = {
    competitionName: "独立流程竞赛",
    category: "科技创新",
    name: "独立流程队伍",
    intro: "测试",
    idea: "校园",
    target: 3,
    goal: "作品落地",
    hours: 10,
    collaboration: "线上",
    deadline: "2027-06-30",
    members: [{ userId: "u1", role: "产品设计" }],
    positions: [
      { id: "pos", role: "前端开发", skills: ["JavaScript"], count: 1 },
    ],
  };
  await assert.rejects(
    command("publish", {
      draft: {
        ...draft,
        members: [...draft.members, { userId: "u3", role: "前端开发" }],
      },
    }),
    /确认/,
  );
  const t = await command("publish", { draft });
  await command("send", {
    type: "invitation",
    teamId: t.id,
    positionId: "pos",
    targetId: "u3",
    message: "正式邀请",
  });
  let screen = await loadScreen({
    path: "/messages",
    messageTab: "sentinvites",
  });
  const r = screen.requests.find((r) => r.teamId === t.id)!;
  assert.equal(screen.teams.find((x) => x.id === t.id)!.memberCount, 1);
  await command("switchUser", { id: "u3" });
  await assert.rejects(
    command("respond", { id: r.id, status: "已撤回" }),
    /不能处理/,
  );
  await command("respond", { id: r.id, status: "已接受" });
  screen = await loadScreen({ path: `/teams/${t.id}` });
  assert.equal(screen.teams[0].memberCount, 2);
  assert.equal(screen.teams[0].positions[0].count, 0);
  assert.equal(screen.teams[0].members[1].positionId, "pos");
  await assert.rejects(
    command("respond", { id: r.id, status: "已接受" }),
    /重复/,
  );
  await command("switchUser", { id: "u1" });
  screen = await loadScreen({ path: "/my-teams" });
  assert.ok(
    screen.counts.sentinvites > 0,
    "recipient handling must not mark sender read",
  );
  await command("send", {
    type: "application",
    teamId: "t3",
    positionId: "p5",
    targetId: "t3",
    message: "闭环 B",
  });
  screen = await loadScreen({ path: "/messages", messageTab: "sentapps" });
  const app = screen.requests.find((r) => r.message === "闭环 B")!;
  await command("switchUser", { id: "u2" });
  await command("respond", { id: app.id, status: "已接受" });
  screen = await loadScreen({ path: "/teams/t3" });
  assert.ok(screen.teams[0].members.some((m) => m.userId === "u1"));
  assert.equal(screen.teams[0].positions.find((p) => p.id === "p5")?.count, 1);
});
test("API transport adapts six tables and distinguishes permission failures without writing Mock data", async () => {
  const original = globalThis.fetch;
  try {
    configureService({
      mode: "api",
      responseFormat: "six-tables",
      endpoints: { screen: { url: "/test-fixture-only", method: "GET" } },
    });
    globalThis.fetch = async () =>
      new Response(JSON.stringify(payload), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    const screen = await loadScreen({ path: "/teams/t" });
    assert.equal(screen.demo, false);
    assert.equal(screen.teams[0].memberCount, 3);
    assert.deepEqual(screen.people, []);
    for (const status of [401, 403, 500]) {
      globalThis.fetch = async () => new Response("", { status });
      await assert.rejects(
        loadScreen({ path: "/teams/t" }),
        (e) => e instanceof ServiceError && e.status === status,
      );
    }
  } finally {
    globalThis.fetch = original;
    configureService({ mode: "mock" });
  }
});

test("API AI simulation requires explicit opt-in and never replaces a failing real endpoint", async () => {
  const original = globalThis.fetch;
  const input = {
    draft: {
      competitionName: "验收",
      category: "科技创新",
      name: "验收",
      intro: "测试",
      idea: "测试",
      target: 3,
      goal: "作品落地",
      hours: 10,
      collaboration: "线上",
      deadline: "2027-06-30",
      members: [{ userId: "u1", role: "产品设计" }],
      positions: [],
    },
    need: "前端开发",
  };
  try {
    configureService({ mode: "api" });
    await assert.rejects(
      command("analyze", input),
      (e) => e instanceof ServiceError && e.status === 501,
    );
    configureService({
      mode: "api",
      mockAI: true,
      endpoints: { analyze: { url: "/test-fixture-only", method: "POST" } },
    });
    globalThis.fetch = async () => new Response("", { status: 500 });
    await assert.rejects(
      command("analyze", input),
      (e) => e instanceof ServiceError && e.status === 500,
    );
    globalThis.fetch = async () => {
      throw new TypeError("network unavailable");
    };
    await assert.rejects(command("analyze", input), /network unavailable/);
  } finally {
    globalThis.fetch = original;
    configureService({ mode: "mock" });
  }
});
