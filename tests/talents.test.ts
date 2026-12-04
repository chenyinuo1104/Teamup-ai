import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  filterTalents,
  talentRowToPerson,
  type TalentRow,
} from "../src/features/teamup/services/talents";
import type { Person } from "../src/features/teamup/types";

const MIGRATION = "supabase/migrations/20261201223000_invitable_talents_rpc.sql";

function row(over: Partial<TalentRow> = {}): TalentRow {
  return {
    user_id: "u9",
    name: "测试人才",
    school: "测试大学",
    major: "计算机科学",
    grade: "大三",
    bio: "",
    avatar_url: null,
    skills: [{ name: "JavaScript", level: "熟练" }],
    tools: "",
    experience: "",
    awards: "",
    portfolio_url: null,
    ...over,
  };
}

test("talentRowToPerson maps public profile fields and drops malformed skills", () => {
  const p = talentRowToPerson(row());
  assert.equal(p?.id, "u9");
  assert.equal(p?.profile.name, "测试人才");
  assert.equal(p?.profile.school, "测试大学");
  assert.equal(p?.profile.major, "计算机科学");
  assert.equal(p?.profile.grade, "大三");
  assert.deepEqual(p?.profile.skills, [{ name: "JavaScript", level: "熟练" }]);
  assert.equal(p?.profile.portfolio, "");
  assert.equal(p?.profile.avatar, "");

  const bad = talentRowToPerson(
    row({
      skills: [
        null as never,
        { name: "  ", level: "" },
        { name: "Go", level: "" },
      ],
    }),
  );
  assert.deepEqual(bad?.profile.skills, [{ name: "Go", level: "" }]);
  // Broken rows never become phantom cards.
  assert.equal(talentRowToPerson(row({ user_id: "" })), null);
  assert.equal(talentRowToPerson(null as never), null);
});

test("filterTalents excludes self, existing members and duplicates", () => {
  const mk = (id: string): Person => ({
    id,
    profile: {
      name: id,
      avatar: "",
      school: "",
      major: "",
      grade: "",
      bio: "",
      skills: [],
      tools: "",
      experience: "",
      awards: "",
      portfolio: "",
    },
  });
  const list = [mk("u1"), mk("u2"), mk("u3"), mk("u3"), mk("u4")];
  const result = filterTalents(list, "u1", ["u2"]);
  assert.deepEqual(
    result.map((p) => p.id),
    ["u3", "u4"],
  );
});

test("Migration v9 defines a narrow read-only invitable-talents RPC", () => {
  const sql = readFileSync(MIGRATION, "utf8");
  assert.match(
    sql,
    /create or replace function public\.list_invitable_talents\(p_team_id uuid\)/,
  );
  assert.match(
    sql,
    /language plpgsql\s+security definer\s+set search_path = ''/,
  );
  // Identity and captain checks come from the server, never the client.
  assert.match(sql, /if auth\.uid\(\) is null then/);
  assert.match(sql, /TEAM_NOT_FOUND/);
  assert.match(sql, /NOT_CAPTAIN/);
  assert.match(sql, /if v_captain <> auth\.uid\(\) then/);
  // Only users who explicitly opted in, excluding caller and team members.
  assert.match(sql, /where pref\.accepts_invitations is true/);
  assert.match(sql, /and p\.user_id <> auth\.uid\(\)/);
  assert.match(sql, /where m\.team_id = p_team_id/);
  assert.match(sql, /and m\.user_id = p\.user_id/);
  // No private preference column is returned — the row is only filtered on.
  const returnQuery = sql.slice(sql.indexOf("return query"));
  assert.doesNotMatch(returnQuery, /pref\.(interests|goal|cross_school_accepted|collaboration_modes|weekly_hours)/);
  assert.doesNotMatch(returnQuery, /auth\.users/);
  // Read-only: no writes anywhere in the migration.
  assert.doesNotMatch(sql, /\binsert into\b|\bupdate\s+public\.|\bdelete from\b/i);
  // Least privilege on the function.
  assert.match(
    sql,
    /revoke all on function public\.list_invitable_talents\(uuid\) from public, anon, authenticated;/,
  );
  assert.match(
    sql,
    /grant execute on function public\.list_invitable_talents\(uuid\) to authenticated;/,
  );
});
