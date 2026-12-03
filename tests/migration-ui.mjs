import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  ...(process.env.CHROMIUM_PATH
    ? { executablePath: process.env.CHROMIUM_PATH }
    : {}),
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const base = process.env.TEST_BASE_URL || "http://127.0.0.1:3001";
await page.goto(base);
await page.evaluate(() => localStorage.clear());
await page.reload();
async function go(route, text) {
  await page.goto(base + "/#" + route);
  await page
    .getByRole("heading", { name: text, exact: true })
    .first()
    .waitFor({ timeout: 10000 });
  console.log("PAGE", route);
}
for (const [route, text] of [
  ["/", "正在招募的队伍"],
  ["/auth", "登录 / 注册"],
  ["/profile", "个人能力档案"],
  ["/teams", "队伍广场"],
  ["/teams/t1", "青禾 · 校园碳足迹"],
  ["/create", "发起组队"],
  ["/my-teams", "我的队伍"],
  ["/talent/u2", "个人能力档案"],
  ["/messages", "消息中心"],
]) {
  await go(route, text);
  assert.equal(
    await page.locator("main").evaluate((e) => e.scrollWidth > e.clientWidth),
    false,
    route + " overflow",
  );
}
// Summary/detail disclosure must retain content and remain keyboard operable.
await go("/", "正在招募的队伍");
// The discovery grid is addressed as .team-grid; .home-team-grid stays a
// supported legacy hook, so the check accepts either class.
const homeCards = page.locator(":is(.home-team-grid, .team-grid) > .team-card");
const firstCardBox = await homeCards.nth(0).boundingBox();
const secondCardBox = await homeCards.nth(1).boundingBox();
assert.ok(Math.abs(firstCardBox.y - secondCardBox.y) < 2, "two teams share a row");
assert.ok(secondCardBox.x > firstCardBox.x, "cards occupy separate columns");
const heroGap = await page.locator(".hero").evaluate(e => e.getBoundingClientRect().top - document.querySelector(".app-header").getBoundingClientRect().bottom);
assert.ok(heroGap >= 20, "entry panel separated from toolbar");
const compactCard = page.locator(".team-card").first();
const disclosure = compactCard.locator(".info-disclosure").first();
assert.equal(await disclosure.getAttribute("open"), null);
assert.equal(await compactCard.locator(".recruitment-grid").isVisible(), false);
assert.equal(await compactCard.locator(".vacancy-chips").count(), 0);
assert.equal(await page.locator(".app-header .logo").count(), 0);
assert.equal(
  await page
    .locator(".app-header")
    .evaluate((e) => getComputedStyle(e).backgroundColor),
  "rgb(255, 255, 255)",
);
await disclosure.locator("summary").focus();
await page.keyboard.press("Enter");
assert.equal(await compactCard.locator(".recruitment-grid").isVisible(), true);
await page.keyboard.press("Enter");
assert.equal(await compactCard.locator(".recruitment-grid").isVisible(), false);
assert.equal(
  await compactCard.evaluate((e) => getComputedStyle(e).backgroundColor),
  "rgb(255, 255, 255)",
);
console.log(
  "PASS compact cards: white background, retained details, keyboard expand/collapse",
);
// Regression checks for the reviewed interaction defects.
await go("/my-teams", "我的队伍");
const teamToggle = page.locator(".team-selector button").first();
await teamToggle.click();
await page.locator("#workspace-panel").waitFor({ state: "visible" });
assert.equal(await teamToggle.getAttribute("aria-expanded"), "true");
await teamToggle.click();
await page.locator("#workspace-panel").waitFor({ state: "detached" });
assert.equal(await teamToggle.getAttribute("aria-expanded"), "false");
await teamToggle.click();
await page.locator("#workspace-panel").waitFor({ state: "visible" });
await go("/teams", "队伍广场");
await page.getByRole("textbox", { name: "搜索队伍", exact: true }).fill("青禾");
await page.getByRole("button", { name: "筛选", exact: true }).click();
await page.getByRole("button", { name: "已筛选", exact: true }).waitFor();
assert.match(
  await page.locator(".result-count").innerText(),
  /筛选已应用.*找到 1 支队伍/,
);
await page.getByRole("button", { name: "清空筛选", exact: true }).click();
await page.getByRole("button", { name: "筛选", exact: true }).waitFor();
await page.getByRole("button", { name: "AI 为我推荐", exact: true }).click();
const needInput = page.getByRole("textbox", {
  name: "补充参赛需求",
  exact: true,
});
await needInput.fill("想参加数据科学类比赛，每周投入 8 小时");
const inputBox = await needInput.boundingBox();
assert.ok(
  inputBox.width >= 240 && inputBox.height >= 90,
  "need input must remain usable on mobile",
);
await page.getByRole("button", { name: "重新匹配", exact: true }).click();
await page
  .getByText("已识别需求：数据科学、每周 8 小时", { exact: true })
  .waitFor();
assert.match(await page.locator(".result-count").innerText(), /找到 1 支队伍/);
// The match analysis is a shared Disclosure titled 匹配分析 (the ring and the
// separate "为什么推荐" details were replaced by the horizontal score bar).
const analysisToggle = page
  .locator(".match-panel .info-disclosure > summary")
  .first();
await analysisToggle.click();
await page.getByText("匹配维度", { exact: true }).first().waitFor();
assert.equal(
  await page.getByText("补充需求", { exact: true }).first().isVisible(),
  true,
);
await analysisToggle.click();
await page.getByRole("button", { name: "全部队伍", exact: true }).click();
console.log(
  "PASS review regressions: team accordion, filter feedback, usable AI need input and rematch",
);
await go("/profile", "个人能力档案");
await page.getByRole("button", { name: "编辑档案", exact: true }).click();
await page.getByLabel("昵称", { exact: true }).fill("林予安验收");
await page.getByRole("button", { name: "保存档案", exact: true }).click();
await page.getByRole("heading", { name: "林予安验收", exact: true }).waitFor();
await go("/create", "发起组队");
for (const [label, value] of [
  ["比赛名称", "迁移验收竞赛"],
  ["队伍名称", "迁移验收小队"],
  ["项目简介", "校园协作"],
  ["项目方向", "校园服务"],
])
  await page.getByLabel(label, { exact: true }).fill(value);
await page.getByRole("button", { name: "下一步", exact: true }).click();
await page.getByRole("button", { name: "下一步", exact: true }).click();
await page
  .getByLabel("招募需求", { exact: true })
  .fill("需要前端开发和算法开发");
await page.getByRole("button", { name: "解析招募需求", exact: true }).click();
await page.getByRole("heading", { name: "已有能力", exact: true }).waitFor();
await page.getByRole("button", { name: "下一步", exact: true }).click();
await page.getByRole("button", { name: "发布队伍", exact: true }).click();
// The selector button now carries the member count next to the team name, so
// match on text instead of an exact accessible name.
const publishedTeam = page.locator(".team-selector > button", {
  hasText: "迁移验收小队",
});
await publishedTeam.waitFor();
assert.equal(
  await publishedTeam.getAttribute("aria-expanded"),
  "false",
  "newly published team details start collapsed",
);
await publishedTeam.click();
try {
  await page
    .getByRole("heading", { name: "迁移验收小队", exact: true })
    .waitFor({ timeout: 8000 });
} catch (e) {
  console.log(await page.locator("body").innerText());
  console.log(
    await page.evaluate(() => localStorage.getItem("teamup-next-mock-v2")),
  );
  throw e;
}
await page.getByRole("button", { name: "找人才", exact: true }).click();
await page.getByRole("link", { name: "查看档案", exact: true }).last().click();
await page.getByRole("button", { name: "邀请组队", exact: true }).click();
const invitedTeamId = await page
  .locator("#request-team option")
  .filter({ hasText: "迁移验收小队" })
  .getAttribute("value");
assert.ok(invitedTeamId, "published team is available for invitation");
await page.locator("#request-team").selectOption(invitedTeamId);
await page
  .getByLabel("邀请留言", { exact: true })
  .fill("邀请你一起完成迁移验收");
await page.getByRole("button", { name: "发送邀请", exact: true }).click();
const read = () =>
  page.evaluate(() => JSON.parse(localStorage.getItem("teamup-next-mock-v2")));
await page.waitForFunction(() =>
  JSON.parse(localStorage.getItem("teamup-next-mock-v2")).requests.some(
    (r) => r.message === "邀请你一起完成迁移验收",
  ),
);
let db = await read();
const req = db.requests.at(-1);
await page.getByLabel("切换测试账号", { exact: true }).selectOption(req.toId);
await go("/messages", "消息中心");
await page.getByRole("button", { name: /收到的组队邀请/ }).click();
const card = page
  .locator(".request-card")
  .filter({ hasText: "邀请你一起完成迁移验收" });
await card.getByRole("button", { name: "接受邀请", exact: true }).click();
await page.locator("[data-action=confirm-respond]").click();
await page.waitForFunction(
  () =>
    JSON.parse(localStorage.getItem("teamup-next-mock-v2")).teams.at(-1).members
      .length === 2,
);
db = await read();
assert.equal(db.teams.at(-1).members[1].positionId, req.positionId);
assert.ok(db.teams.at(-1).members[1].joinedAt);
console.log("PASS flow A: invite acceptance and member/position update");
await page.getByLabel("切换测试账号", { exact: true }).selectOption("u1");
await go("/teams/t3", "城市脉搏研究所");
await page.getByRole("button", { name: "申请加入", exact: true }).click();
await page.getByLabel("申请留言", { exact: true }).fill("迁移申请流程验收");
await page.getByRole("button", { name: "提交申请", exact: true }).click();
await page.getByLabel("切换测试账号", { exact: true }).selectOption("u2");
await go("/messages", "消息中心");
const app = page
  .locator(".request-card")
  .filter({ hasText: "迁移申请流程验收" });
await app.getByRole("button", { name: "通过申请", exact: true }).click();
await page.locator("[data-action=confirm-respond]").click();
await page.waitForFunction(() =>
  JSON.parse(localStorage.getItem("teamup-next-mock-v2"))
    .teams.find((t) => t.id === "t3")
    .members.some((m) => m.userId === "u1"),
);
console.log("PASS flow B: apply, review, join");
await page.getByRole("button", { name: "退出", exact: true }).click();
await go("/teams/t1", "青禾 · 校园碳足迹");
assert.equal(
  await page
    .getByRole("link", { name: "陈亦航 · 同济大学", exact: true })
    .count(),
  0,
);
await go("/talent/u2", "请登录后继续");
console.log("PASS guest profile/member protection");
await go("/auth", "登录 / 注册");
await page.getByRole("button", { name: "注册账号", exact: true }).click();
await page
  .getByLabel("邮箱", { exact: true })
  .fill("frontend-acceptance@example.com");
await page.getByLabel("密码（至少 6 位）", { exact: true }).fill("DemoOnly123");
await page.getByRole("button", { name: "注册", exact: true }).click();
await page.getByLabel("昵称", { exact: true }).waitFor();
await page.getByLabel("昵称", { exact: true }).fill("注册验收同学");
await page.getByRole("button", { name: "保存档案", exact: true }).click();
await page
  .getByRole("heading", { name: "注册验收同学", exact: true })
  .waitFor();
await page.getByRole("button", { name: "退出", exact: true }).click();
await go("/auth", "登录 / 注册");
await page.getByRole("button", { name: "邮箱登录", exact: true }).click();
await page
  .getByLabel("邮箱", { exact: true })
  .fill("frontend-acceptance@example.com");
await page
  .getByLabel("密码（至少 6 位）", { exact: true })
  .fill("wrong-demo-password");
await page.getByRole("button", { name: "登录", exact: true }).click();
await page.getByText("邮箱或密码错误", { exact: true }).waitFor();
await page.getByLabel("密码（至少 6 位）", { exact: true }).fill("DemoOnly123");
await page.getByRole("button", { name: "登录", exact: true }).click();
await page
  .getByRole("heading", { name: "注册验收同学", exact: true })
  .waitFor();
await page.reload();
await page
  .getByRole("heading", { name: "注册验收同学", exact: true })
  .waitFor();
console.log(
  "PASS Mock register, logout, wrong-password rejection, login and session reload",
);
assert.deepEqual(errors, []);
console.log("PASS 9 pages; no browser errors");
await browser.close();
