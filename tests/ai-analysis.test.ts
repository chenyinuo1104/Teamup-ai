import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildAnalyzeMessages,
  parseModelAnalysis,
  readAnalyzeInput,
  remainingSlots,
  type AnalyzeInput,
} from "../src/features/teamup/services/ai-analysis";
import {
  DeepSeekError,
  DEFAULT_DEEPSEEK_BASE_URL,
  DEFAULT_DEEPSEEK_MODEL,
  buildDeepSeekRequestBody,
  requestDeepSeekAnalysis,
  resolveDeepSeekConfig,
  type DeepSeekConfig,
  type FetchLike,
} from "../src/features/teamup/services/deepseek";
import { analysisIsDemo } from "../src/features/teamup/services/analysis";

function input(over: Partial<AnalyzeInput> = {}): AnalyzeInput {
  return {
    competitionName: "中国国际大学生创新大赛",
    category: "科技创新",
    projectName: "校园二手书循环平台",
    intro: "面向校内学生的二手书交易与循环利用平台",
    idea: "先做小程序，再扩展到多校区",
    goal: "作品落地",
    target: 4,
    hours: 10,
    memberRoles: ["产品设计"],
    need: "还需要前端开发和后端开发各一名",
    ...over,
  };
}

function modelJson(over: Record<string, unknown> = {}): string {
  return JSON.stringify({
    reason: "项目需要前端展示与后端接口能力，现有成员只覆盖产品设计。",
    existing: ["架构师", "产品设计"],
    gaps: ["前端开发", "后端开发"],
    positions: [
      { role: "前端开发", skills: ["JavaScript", "React"], totalCount: 1 },
      { role: "后端开发", skills: ["Python", "数据库"], totalCount: 1 },
    ],
    recruitmentIntro: "一起把校园二手书平台做上线。",
    suggestions: ["每周同步一次进度"],
    ...over,
  });
}

const config: DeepSeekConfig = {
  apiKey: "test-key-not-real",
  baseUrl: "https://api.deepseek.com",
  model: "deepseek-flash",
};

test("valid model output becomes an Analysis with demo: false", () => {
  const result = parseModelAnalysis(modelJson(), input());
  assert.ok(result.ok);
  const a = result.value;
  assert.equal(a.demo, false);
  assert.equal(a.positions.length, 2);
  assert.deepEqual(
    a.positions.map((p) => p.role),
    ["前端开发", "后端开发"],
  );
  assert.equal(a.positions[0].count, 1);
  assert.equal(a.positions[0].totalCount, 1);
  assert.ok(a.positions[0].id.length > 0);
  assert.deepEqual(a.positions[0].skills, ["JavaScript", "React"]);
  assert.equal(a.recruitmentIntro, "一起把校园二手书平台做上线。");
  assert.deepEqual(a.suggestions, ["每周同步一次进度"]);
  assert.equal(typeof a.reason, "string");
  assert.ok(a.reason.length > 0);
});

test("position headcount never exceeds target - existing members", () => {
  const raw = modelJson({
    positions: [
      { role: "前端开发", skills: ["React"], totalCount: 2 },
      { role: "后端开发", skills: ["Python"], totalCount: 2 },
      { role: "测试", skills: ["Playwright"], totalCount: 2 },
    ],
  });
  const result = parseModelAnalysis(raw, input());
  assert.ok(result.ok);
  assert.equal(result.value.positions.reduce((n, p) => n + p.count, 0), 3);
  assert.equal(remainingSlots(4, 1), 3);
  assert.deepEqual(
    result.value.positions.map((p) => [p.role, p.count]),
    [
      ["前端开发", 2],
      ["后端开发", 1],
    ],
  );
});

test("no positions are generated when the team has no free seat", () => {
  const raw = modelJson({
    positions: [{ role: "前端开发", skills: ["React"], totalCount: 1 }],
  });
  const result = parseModelAnalysis(
    raw,
    input({ target: 2, memberRoles: ["产品设计", "前端开发"] }),
  );
  assert.ok(result.ok);
  assert.deepEqual(result.value.positions, []);
});

test("zero, negative and malformed positions are dropped", () => {
  const raw = modelJson({
    positions: [
      { role: "前端开发", skills: ["React"], totalCount: 0 },
      { role: "后端开发", skills: ["Python"], totalCount: -1 },
      { role: "  ", skills: ["x"], totalCount: 1 },
      { role: "测试", skills: ["Playwright"], totalCount: 1 },
    ],
  });
  const result = parseModelAnalysis(raw, input());
  assert.ok(result.ok);
  assert.deepEqual(
    result.value.positions.map((p) => p.role),
    ["测试"],
  );
});

test("existing roles always come from the real members, not the model", () => {
  const result = parseModelAnalysis(
    modelJson({ existing: ["CEO", "架构师"] }),
    input({ memberRoles: ["产品设计", "产品设计"] }),
  );
  assert.ok(result.ok);
  assert.deepEqual(result.value.existing, ["产品设计"]);
  assert.equal(result.value.gaps.includes("产品设计"), false);
});

test("missing need, wrong types and out-of-range numbers are rejected", () => {
  const base = {
    competitionName: "比赛",
    category: "科技创新",
    projectName: "项目",
    intro: "简介",
    idea: "构想",
    goal: "作品落地",
    target: 4,
    hours: 10,
    memberRoles: ["产品设计"],
  };
  assert.equal(readAnalyzeInput({ ...base, need: "" }).ok, false);
  assert.equal(readAnalyzeInput({ ...base, need: "x".repeat(501) }).ok, false);
  assert.equal(readAnalyzeInput({ ...base, need: "x", target: 1 }).ok, false);
  assert.equal(readAnalyzeInput({ ...base, need: "x", hours: 0 }).ok, false);
  assert.equal(
    readAnalyzeInput({ ...base, need: "x", memberRoles: "产品设计" }).ok,
    false,
  );
  assert.equal(
    readAnalyzeInput({
      ...base,
      need: "x",
      target: 2,
      memberRoles: ["a", "b", "c"],
    }).ok,
    false,
  );
  assert.equal(
    readAnalyzeInput({ ...base, need: "x", intro: "x".repeat(501) }).ok,
    false,
  );
  assert.equal(readAnalyzeInput(null).ok, false);
});

test("valid input is trimmed and only sends analysis fields", () => {
  const parsed = readAnalyzeInput({
    competitionName: " 比赛 ",
    category: " 科技创新 ",
    projectName: " 项目 ",
    intro: " 简介 ",
    idea: " 构想 ",
    goal: " 作品落地 ",
    target: 4,
    hours: 10,
    memberRoles: [" 产品设计 "],
    need: " 需要前端 ",
    userId: "should-be-ignored",
    email: "leak@example.com",
  });
  assert.ok(parsed.ok);
  assert.equal(parsed.value.need, "需要前端");
  assert.deepEqual(parsed.value.memberRoles, ["产品设计"]);
  assert.equal("userId" in parsed.value, false);
  assert.equal(JSON.stringify(parsed.value).includes("leak@example.com"), false);
});

test("prompt states the capacity rule and never includes secrets", () => {
  const messages = buildAnalyzeMessages(input());
  assert.equal(messages.length, 2);
  const system = messages[0].content;
  assert.match(system, /最多可招募 3 人/);
  assert.match(system, /禁止 0 或负数/);
  assert.match(system, /不得编造/);
  const user = messages[1].content;
  assert.match(user, /可招募人数/);
  assert.equal(user.includes("userId"), false);
  assert.equal(user.includes("test-key"), false);
});

test("missing API key reports a configuration error instead of falling back", () => {
  const missing = resolveDeepSeekConfig({});
  assert.equal(missing.ok, false);
  if (!missing.ok) assert.match(missing.message, /DEEPSEEK_API_KEY/);

  const blank = resolveDeepSeekConfig({ DEEPSEEK_API_KEY: "   " });
  assert.equal(blank.ok, false);
});

test("base URL and model fall back to documented defaults", () => {
  const parsed = resolveDeepSeekConfig({ DEEPSEEK_API_KEY: "key" });
  assert.ok(parsed.ok);
  assert.equal(parsed.value.baseUrl, DEFAULT_DEEPSEEK_BASE_URL);
  assert.equal(parsed.value.model, DEFAULT_DEEPSEEK_MODEL);

  const custom = resolveDeepSeekConfig({
    DEEPSEEK_API_KEY: "key",
    DEEPSEEK_BASE_URL: "https://proxy.example.com/",
    DEEPSEEK_MODEL: "deepseek-chat",
  });
  assert.ok(custom.ok);
  assert.equal(custom.value.baseUrl, "https://proxy.example.com");
  assert.equal(custom.value.model, "deepseek-chat");
});

test("request body disables streaming, thinking and forces JSON output", () => {
  const body = buildDeepSeekRequestBody("deepseek-flash", [
    { role: "user", content: "hi" },
  ]);
  assert.equal(body.stream, false);
  assert.deepEqual(body.response_format, { type: "json_object" });
  assert.deepEqual(body.thinking, { type: "disabled" });
  assert.equal(body.model, "deepseek-flash");
});

test("upstream failures throw instead of returning a fake success", async () => {
  const failing: FetchLike = async () =>
    new Response(JSON.stringify({ error: "boom" }), { status: 500 });
  await assert.rejects(
    () => requestDeepSeekAnalysis(config, buildAnalyzeMessages(input()), {
      fetchImpl: failing,
    }),
    (error: unknown) =>
      error instanceof DeepSeekError &&
      error.code === "AI_UPSTREAM_ERROR" &&
      error.status === 502,
  );

  const noQuota: FetchLike = async () => new Response("{}", { status: 402 });
  await assert.rejects(
    () => requestDeepSeekAnalysis(config, [], { fetchImpl: noQuota }),
    (error: unknown) =>
      error instanceof DeepSeekError &&
      error.code === "AI_INSUFFICIENT_QUOTA",
  );

  const offline: FetchLike = async () => {
    throw new TypeError("fetch failed");
  };
  await assert.rejects(
    () => requestDeepSeekAnalysis(config, [], { fetchImpl: offline }),
    (error: unknown) =>
      error instanceof DeepSeekError && error.code === "AI_NETWORK_ERROR",
  );
});

test("a timeout is reported as an error", async () => {
  const hanging: FetchLike = (_url, init) =>
    new Promise((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () =>
        reject(new DOMException("Aborted", "AbortError")),
      );
    });
  await assert.rejects(
    () =>
      requestDeepSeekAnalysis(config, [], {
        fetchImpl: hanging,
        timeoutMs: 10,
      }),
    (error: unknown) =>
      error instanceof DeepSeekError && error.code === "AI_TIMEOUT",
  );
});

test("a successful call returns the model content and sends the key only server-side", async () => {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fetchImpl: FetchLike = async (url, init) => {
    calls.push({ url, init });
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: modelJson() } }],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };

  const content = await requestDeepSeekAnalysis(
    config,
    buildAnalyzeMessages(input()),
    { fetchImpl },
  );
  assert.match(content, /前端开发/);
  assert.equal(calls[0].url, "https://api.deepseek.com/chat/completions");

  const headers = new Headers(calls[0].init?.headers);
  assert.equal(headers.get("Authorization"), "Bearer test-key-not-real");
  const body = JSON.parse(String(calls[0].init?.body)) as Record<
    string,
    unknown
  >;
  assert.equal(body.stream, false);
});

test("invalid JSON and wrong structures are rejected", () => {
  const badJson = parseModelAnalysis("这不是 JSON", input());
  assert.equal(badJson.ok, false);
  if (!badJson.ok) assert.equal(badJson.code, "INVALID_JSON");

  const badPositions = parseModelAnalysis(
    modelJson({ positions: "前端开发" }),
    input(),
  );
  assert.equal(badPositions.ok, false);
  if (!badPositions.ok) assert.equal(badPositions.code, "INVALID_STRUCTURE");

  const noReason = parseModelAnalysis(modelJson({ reason: "" }), input());
  assert.equal(noReason.ok, false);
  if (!noReason.ok) assert.equal(noReason.code, "INVALID_STRUCTURE");

  const notObject = parseModelAnalysis("[]", input());
  assert.equal(notObject.ok, false);
});

test("fenced JSON from the model is still parsed", () => {
  const result = parseModelAnalysis(
    "```json\n" + modelJson() + "\n```",
    input(),
  );
  assert.ok(result.ok);
  assert.equal(result.value.positions.length, 2);
});

test("demo flag reflects the real source of the analysis", () => {
  const real = parseModelAnalysis(modelJson(), input());
  assert.ok(real.ok);
  assert.equal(real.value.demo, false);
  // Supabase mode used to force the "模拟结果" label; a real result must win.
  assert.equal(analysisIsDemo(real.value, true), false);
  assert.equal(analysisIsDemo({ ...real.value, demo: true }, false), true);
  assert.equal(analysisIsDemo(undefined, true), true);
  assert.equal(analysisIsDemo(undefined, false), false);
});
