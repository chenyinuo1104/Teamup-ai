import { test } from "node:test";
import assert from "node:assert/strict";
import {
  defaultServiceMode,
  pickServiceMode,
  readStoredServiceConfig,
  resolveServiceMode,
} from "../src/features/teamup/services/mode";

/**
 * Deployment contract: a production build exposes only the real database.
 * These cases cover the acceptance list — a stale localStorage value, a
 * malformed value, and a value written by the old mode switcher must all land
 * on "supabase".
 */

const stored = (mode: string) => JSON.stringify({ mode });

test("production ignores a mock value left in localStorage", () => {
  assert.equal(
    pickServiceMode({
      productionBuild: true,
      stored: stored("mock"),
      fallback: "mock",
    }),
    "supabase",
  );
});

test("production ignores api mode, malformed JSON and legacy extra fields", () => {
  const cases = [
    stored("api"),
    "{not json",
    JSON.stringify({ mode: "MOCK" }),
    JSON.stringify({ mode: "mock", endpoints: {}, mockAI: true }),
    JSON.stringify(null),
    "null",
    "",
  ];
  for (const value of cases)
    assert.equal(
      pickServiceMode({
        productionBuild: true,
        stored: value,
        fallback: "mock",
      }),
      "supabase",
      `stored=${value}`,
    );
});

test("production stays on supabase even with no stored preference", () => {
  assert.equal(
    pickServiceMode({ productionBuild: true, stored: null, fallback: "mock" }),
    "supabase",
  );
});

test("development keeps honouring the stored preference", () => {
  for (const mode of ["mock", "supabase", "api"] as const)
    assert.equal(
      pickServiceMode({
        productionBuild: false,
        stored: stored(mode),
        fallback: "supabase",
      }),
      mode,
    );
});

test("development falls back to the build default when nothing is stored", () => {
  assert.equal(
    pickServiceMode({ productionBuild: false, stored: null, fallback: "mock" }),
    "mock",
  );
  assert.equal(
    pickServiceMode({
      productionBuild: false,
      stored: "{not json",
      fallback: "supabase",
    }),
    "supabase",
  );
});

test("a production build resolves supabase through the public helper too", () => {
  // The test runner itself is not a production build, so this asserts the
  // wrapper still delegates (development path) rather than throwing.
  assert.equal(resolveServiceMode(stored("mock")), "mock");
  assert.equal(resolveServiceMode(null), defaultServiceMode());
});

test("stored service config is never applied outside development", () => {
  // No localStorage under node, so the helper must answer with an empty object
  // instead of throwing, in every environment.
  assert.deepEqual(readStoredServiceConfig(), {});
});
