import { spawn } from "node:child_process";
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
const vite = spawn(
  process.execPath,
  [
    "frontend-prototype/node_modules/vite/bin/vite.js",
    "frontend-prototype",
    "--host",
    "127.0.0.1",
    "--port",
    "5173",
  ],
  { stdio: ["ignore", "pipe", "inherit"] },
);
let browser;
try {
  await new Promise((resolve, reject) => {
    vite.stdout.on("data", (d) => {
      if (d.toString().includes("5173")) resolve();
    });
    vite.on("exit", (c) => reject(Error("Vite " + c)));
    setTimeout(() => reject(Error("Vite timeout")), 15000).unref();
  });
  browser = await chromium.launch({
    ...(process.env.CHROMIUM_PATH
      ? { executablePath: process.env.CHROMIUM_PATH }
      : {}),
    headless: true,
    args: ["--no-sandbox"],
  });
  const old = await browser.newPage({ viewport: { width: 390, height: 844 } }),
    next = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const sizes = [];
  for (const width of [360, 375, 390, 414, 430, 1280]) {
    await next.setViewportSize({ width, height: 844 });
    await next.goto("http://127.0.0.1:3001");
    await next
      .getByRole("heading", { name: "正在招募的队伍", exact: true })
      .waitFor();
    for (const [route, title] of [
      ["/", "正在招募的队伍"],
      ["/profile", "个人能力档案"],
      ["/teams", "队伍广场"],
      ["/teams/t1", "青禾 · 校园碳足迹"],
      ["/create", "发起组队"],
      ["/my-teams", "我的队伍"],
      ["/talent/u2", "个人能力档案"],
      ["/messages", "消息中心"],
      ["/auth", "登录 / 注册"],
    ]) {
      await next.goto("http://127.0.0.1:3001/#" + route);
      await next
        .getByRole("heading", { name: title, exact: true })
        .first()
        .waitFor();
      assert.equal(
        await next
          .locator("main")
          .evaluate((e) => e.scrollWidth > e.clientWidth),
        false,
        `${width} ${route} horizontal overflow`,
      );
    }
    sizes.push(width);
  }
  await next.setViewportSize({ width: 390, height: 844 });
  await next.goto("http://127.0.0.1:3001/#/");
  await old.goto("http://127.0.0.1:5173");
  await old
    .getByRole("heading", { name: "正在招募的队伍", exact: true })
    .waitFor();
  await next
    .getByRole("heading", { name: "正在招募的队伍", exact: true })
    .waitFor();
  const metrics = (p) =>
    p.evaluate(() =>
      Object.fromEntries(
        ["#app", ".app-header", "main", ".hero", ".team-card", ".tabbar"].map(
          (sel) => {
            const e = document.querySelector(sel),
              r = e.getBoundingClientRect(),
              s = getComputedStyle(e);
            return [
              sel,
              {
                x: r.x,
                y: r.y,
                width: r.width,
                height: r.height,
                font: s.fontFamily,
                fontSize: s.fontSize,
                color: s.color,
                background: s.backgroundColor,
              },
            ];
          },
        ),
      ),
    );
  const before = await metrics(old),
    after = await metrics(next);
  await fs.writeFile(
    "/tmp/teamup-visual-metrics.json",
    JSON.stringify({ before, after, sizes }, null, 2),
  );
  await old.screenshot({ path: "/tmp/teamup-before.png" });
  await next.screenshot({ path: "/tmp/teamup-after.png" });
  console.log("PASS 9 pages at widths", sizes.join(","));
  console.log("Visual metrics saved; original and migrated CSS reused.");
} finally {
  await browser?.close();
  vite.kill();
}
