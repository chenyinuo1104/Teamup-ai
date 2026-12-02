import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { command, configureService, loadScreen } from "../src/features/teamup/services/service";
import { api } from "../src/features/teamup/mock/api.js";
import type { Draft } from "../src/features/teamup/types";

const MIGRATION =
  "supabase/migrations/20261201210000_leave_team_rpc.sql";

function draft(): Draft {
  return {
    competitionName: "退队验收竞赛",
    category: "科技创新",
    name: "退队验收队伍",
    intro: "",
    idea: "",
    target: 3,
    goal: "作品落地",
    hours: 10,
    collaboration: "线上协作",
    deadline: "2027-12-31",
    members: [{ userId: "u1", role: "产品设计" }],
    positions: [
      { id: "leave-p1", role: "前端开发", skills: ["JavaScript"], totalCount: 1, count: 1 },
      { id: "leave-p2", role: "后端开发", skills: ["Go"], totalCount: 1, count: 1 },
    ],
  };
}

test("Migration v8 defines a controlled leave_team RPC with team-first locking and no client-supplied user", () => {
  // Normalise CRLF so the ordering assertions also hold on Windows checkouts.
  const sql = readFileSync(MIGRATION, "utf8").replace(/\r\n/g, "\n");
  assert.match(sql, /create or replace function public\.leave_team\(p_team_id uuid\)/);
  assert.match(sql, /language plpgsql\s+security definer\s+set search_path = ''/);
  assert.match(sql, /if auth\.uid\(\) is null then/);
  // Only one argument: the user is never accepted from the caller.
  assert.doesNotMatch(sql, /leave_team\([^)]*user_id/i);
  assert.match(sql, /where id = p_team_id\s+for update/);
  assert.match(sql, /TEAM_NOT_FOUND/);
  assert.match(sql, /CAPTAIN_CANNOT_LEAVE/);
  assert.match(sql, /NOT_A_MEMBER/);
  assert.match(sql, /and user_id = auth\.uid\(\)/);
  assert.match(sql, /and person_id = auth\.uid\(\)/);
  assert.match(sql, /and status = '待处理'/);
  assert.match(sql, /status\s+= '已失效'/);
  assert.match(sql, /from_is_read = false/);
  assert.match(sql, /to_is_read\s+= false/);
  assert.match(sql, /delete from public\.team_members/);
  // Team lock must be acquired before request rows are locked.
  assert.ok(
    sql.indexOf("where id = p_team_id\n   for update") <
      sql.indexOf("order by id\n     for update"),
    "team row must be locked before pending request rows",
  );
  // Nothing else is deleted or written by this migration.
  assert.doesNotMatch(sql, /delete from public\.(teams|positions|requests|profiles)/);
  assert.doesNotMatch(sql, /insert into public\.team_members/);
  assert.match(
    sql,
    /revoke all on function public\.leave_team\(uuid\) from public, anon, authenticated;/,
  );
  assert.match(sql, /grant execute on function public\.leave_team\(uuid\) to authenticated;/);
});

test("Mock leave removes only the caller, restores the seat, invalidates pending requests and keeps history", async () => {
  configureService({ mode: "mock" });
  await command("switchUser", { id: "u1" });
  const team = await command("publish", { draft: draft() });

  await command("send", {
    type: "invitation",
    teamId: team.id,
    positionId: "leave-p1",
    targetId: "u3",
    message: "加入前端岗位",
  });
  await command("switchUser", { id: "u3" });
  let screen = await loadScreen({ path: "/messages", messageTab: "invitations" });
  const invite = screen.requests.find((r) => r.teamId === team.id)!;
  await command("respond", { id: invite.id, status: "已接受" });
  screen = await loadScreen({ path: `/teams/${team.id}` });
  assert.equal(screen.teams[0].members.length, 2);
  assert.equal(screen.teams[0].positions.find((p) => p.id === "leave-p1")!.count, 0);

  // A request created before joining may still be pending on another
  // position. Seed it directly in the mock DB (the real RPC forbids creating
  // a second pending request, but this fixture models a legal DB state).
  const db = api.read();
  db.requests.push({
    id: "leave-pending-legacy",
    type: "application",
    teamId: team.id,
    positionId: "leave-p2",
    personId: "u3",
    fromId: "u3",
    toId: "u1",
    message: "旧申请",
    status: "待处理",
    createdAt: new Date().toISOString(),
    fromIsRead: true,
    toIsRead: false,
  } as never);
  api.write(db);

  await command("leave", { teamId: team.id });

  screen = await loadScreen({ path: `/teams/${team.id}` });
  assert.equal(screen.teams[0].members.length, 1, "only the caller is removed");
  assert.equal(screen.teams[0].members[0].userId, "u1", "captain stays");
  assert.equal(
    screen.teams[0].positions.find((p) => p.id === "leave-p1")!.count,
    1,
    "the vacated position recovers one seat",
  );
  assert.equal(
    screen.teams[0].positions.find((p) => p.id === "leave-p2")!.count,
    1,
    "other positions are unchanged",
  );

  // Read the raw rows first: loading /messages marks the current tab read.
  const raw = api.read() as { requests: Array<Record<string, unknown>> };
  const staleRaw = raw.requests.find((r) => r.id === "leave-pending-legacy")!;
  assert.equal(staleRaw.status, "已失效");
  assert.equal(staleRaw.fromIsRead, false);
  assert.equal(staleRaw.toIsRead, false);
  assert.ok(staleRaw.processedAt);
  assert.equal(
    raw.requests.find((r) => r.id === invite.id)!.status,
    "已接受",
    "historical request is preserved",
  );

  screen = await loadScreen({ path: "/messages", messageTab: "sentapps" });
  assert.equal(
    screen.requests.find((r) => r.id === "leave-pending-legacy")!.status,
    "已失效",
    "invalidated request is visible in the message centre",
  );

  // The invalidated request can no longer add the leaver back.
  await command("switchUser", { id: "u1" });
  await assert.rejects(
    command("respond", { id: "leave-pending-legacy", status: "已接受" }),
    /已处理/,
  );
});

test("Mock leave rejects captain, non-member, unknown team and repeated calls", async () => {
  configureService({ mode: "mock" });
  await command("switchUser", { id: "u1" });
  const team = await command("publish", {
    draft: { ...draft(), name: "退队拒绝用例" },
  });
  await assert.rejects(
    command("leave", { teamId: team.id }),
    /队长不能退出/,
  );
  await assert.rejects(
    command("leave", { teamId: "no-such-team" }),
    /队伍不存在/,
  );
  await command("switchUser", { id: "u2" });
  await assert.rejects(
    command("leave", { teamId: team.id }),
    /不是该队伍成员/,
  );

  await command("switchUser", { id: "u1" });
  await command("send", {
    type: "invitation",
    teamId: team.id,
    positionId: "leave-p1",
    targetId: "u3",
    message: "加入",
  });
  await command("switchUser", { id: "u3" });
  const screen = await loadScreen({ path: "/messages", messageTab: "invitations" });
  await command("respond", {
    id: screen.requests.find((r) => r.teamId === team.id)!.id,
    status: "已接受",
  });
  await command("leave", { teamId: team.id });
  await assert.rejects(
    command("leave", { teamId: team.id }),
    /不是该队伍成员/,
    "double-click must not delete anything twice",
  );
});
