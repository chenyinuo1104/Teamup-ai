import { test } from "node:test";
import assert from "node:assert/strict";
import type { Position } from "../src/features/teamup/types";
import {
  capacityHint,
  positionMaxFor,
  readPositionsFromForm,
  recruitableSlots,
  validatePositionCapacity,
} from "../src/features/teamup/services/position-capacity";

const pos = (id: string, count: number, totalCount = count): Position => ({
  id,
  role: id,
  skills: [],
  totalCount,
  count,
});

test("capacity rule: target member count includes the captain", () => {
  assert.equal(recruitableSlots(3), 2);
  assert.equal(recruitableSlots(5), 4);
  assert.equal(recruitableSlots(10), 9);
  assert.equal(recruitableSlots(1), 0);
});

test("acceptance: single position, target 3", () => {
  assert.equal(validatePositionCapacity([pos("a", 2)], 3), null);
  assert.match(validatePositionCapacity([pos("a", 3)], 3)!, /超过可招募上限 2 人/);
});

test("acceptance: two positions, target 3 — sum is checked, not each row", () => {
  assert.equal(validatePositionCapacity([pos("a", 1), pos("b", 1)], 3), null);
  assert.match(
    validatePositionCapacity([pos("a", 2), pos("b", 1)], 3)!,
    /岗位招募人数合计 3 人，超过可招募上限 2 人，请减少 1 人/,
  );
  assert.match(
    validatePositionCapacity([pos("a", 1), pos("b", 1), pos("c", 1)], 3)!,
    /岗位招募人数合计 3 人/,
  );
});

test("acceptance: two positions, target 5", () => {
  assert.equal(validatePositionCapacity([pos("a", 2), pos("b", 2)], 5), null);
  assert.equal(validatePositionCapacity([pos("a", 3), pos("b", 1)], 5), null);
  assert.match(
    validatePositionCapacity([pos("a", 3), pos("b", 2)], 5)!,
    /合计 5 人，超过可招募上限 4 人/,
  );
});

test("minimum team size and at least one open position", () => {
  assert.match(
    validatePositionCapacity([pos("a", 1)], 1)!,
    /目标人数至少为 2 人/,
  );
  assert.match(
    validatePositionCapacity([], 3)!,
    /请至少添加一个招募岗位/,
  );
  assert.match(
    validatePositionCapacity([pos("a", 0)], 3)!,
    /至少设置一个招募人数大于 0 的岗位/,
  );
  assert.equal(
    validatePositionCapacity([pos("a", 0)], 3, { requireOpenPosition: false }),
    null,
  );
});

test("per-position maximum follows the remaining total capacity", () => {
  assert.equal(positionMaxFor([pos("a", 1), pos("b", 1)], 0, 3), 1);
  assert.equal(positionMaxFor([pos("a", 1), pos("b", 1)], 1, 3), 1);
  assert.equal(positionMaxFor([pos("a", 2), pos("b", 0)], 0, 3), 2);
  assert.equal(positionMaxFor([pos("a", 2), pos("b", 0)], 1, 3), 0);
  assert.equal(positionMaxFor([pos("a", 2), pos("b", 2)], 0, 5), 2);
  assert.equal(positionMaxFor([pos("a", 1), pos("b", 1), pos("c", 1)], 2, 3), 0);
  // A 0-count row still gets the whole remaining capacity.
  assert.equal(positionMaxFor([pos("a", 1), pos("b", 0)], 1, 3), 1);
});

test("capacity hint reports the sum and the remaining seats", () => {
  assert.equal(
    capacityHint([pos("a", 1)], 3),
    "岗位招募人数合计：1/2，剩余可招募：1人",
  );
  assert.equal(
    capacityHint([pos("a", 2), pos("b", 1)], 3),
    "岗位招募人数合计：3/2，剩余可招募：0人",
  );
});

function form(rows: Array<{ id: string; role: string; skills: string; count: number }>) {
  const f = new FormData();
  f.set("position_count", String(rows.length));
  rows.forEach((r, i) => {
    f.set(`position_id_${i}`, r.id);
    f.set(`role_${i}`, r.role);
    f.set(`skills_${i}`, r.skills);
    f.set(`count_${i}`, String(r.count));
  });
  return f;
}

test("form mapping keeps every position row independent", () => {
  const f = form([
    { id: "p1", role: "前端开发", skills: "JavaScript, React", count: 2 },
    { id: "p2", role: "后端开发", skills: "Node.js", count: 1 },
    { id: "p3", role: "产品设计", skills: "", count: 0 },
  ]);
  const rows = readPositionsFromForm(f);
  assert.equal(rows.length, 3);
  assert.deepEqual(
    rows.map((r) => r.role),
    ["前端开发", "后端开发", "产品设计"],
  );
  assert.deepEqual(rows[0].skills, ["JavaScript", "React"]);
  assert.deepEqual(rows[2].skills, []);
  assert.deepEqual(
    rows.map((r) => r.count),
    [2, 1, 0],
  );
  // New rows carry the same value in both fields so the RPC and Mock agree.
  assert.deepEqual(
    rows.map((r) => r.totalCount),
    [2, 1, 0],
  );
  assert.equal(validatePositionCapacity(rows, 4), null);
  assert.match(validatePositionCapacity(rows, 3)!, /合计 3 人，超过可招募上限 2 人/);
});

test("deleting one position does not alter the others, and keeps DB totals", () => {
  const fallback = [
    pos("p1", 1, 3),
    pos("p2", 1, 2),
    pos("p3", 0, 1),
  ];
  // The editor renumbers fields after p2 is removed.
  const f = form([
    { id: "p1", role: "前端开发", skills: "Vue", count: 1 },
    { id: "p3", role: "产品设计", skills: "Figma", count: 0 },
  ]);
  const rows = readPositionsFromForm(f, fallback);
  assert.equal(rows.length, 2);
  assert.deepEqual(
    rows.map((r) => r.id),
    ["p1", "p3"],
  );
  assert.equal(rows[0].totalCount, 3, "existing plan must not be overwritten");
  assert.equal(rows[0].count, 1);
  assert.deepEqual(rows[1].skills, ["Figma"]);
  assert.equal(rows[1].totalCount, 1);
});

test("publish guard is applied after the form is read, not before", () => {
  const f = form([
    { id: "a", role: "前端开发", skills: "JS", count: 2 },
    { id: "b", role: "后端开发", skills: "Go", count: 1 },
  ]);
  const rows = readPositionsFromForm(f);
  assert.match(validatePositionCapacity(rows, 3)!, /合计 3 人/);
});
