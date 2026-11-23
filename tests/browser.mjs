// Run against the local Vite server. All edits stay in an ephemeral browser context.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const browser = await chromium.launch(
  process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: "chrome" },
);
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 960 },
    acceptDownloads: true,
  });
  page.setDefaultTimeout(7000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://localhost:5173");
  const button = (name) => page.getByRole("button", { name, exact: true });
  const search = page.getByRole("textbox", { name: "搜索对话" });
  const state = () =>
    page.evaluate(() =>
      JSON.parse(localStorage.getItem("chattree.conversation.v1")),
    );
  await page.locator('[data-id="q2"] .card-body').click();
  await page.locator("#message-exam-m3.highlight").waitFor();
  await page.locator('[data-id="super"] .card-body').click();
  await button("上一级").click();
  await page.locator("#message-constructor-m2.highlight").waitFor();
  await button("返回主线").click();
  await button("折叠构造器").click();
  assert.equal(await page.locator('[data-id="this"]').count(), 0);
  await search.fill("this() 与 super() 分别");
  await page.locator(".results button").first().click();
  await page.locator('[data-id="this"] .chosen').waitFor();
  assert.equal(await button("已达三级支线上限").isDisabled(), true);
  assert.match(await page.locator(".highlight").innerText(), /分别指向哪里/);
  await page.getByLabel("模拟消息", { exact: true }).fill("深度三的浏览器测试");
  await button("添加消息").click();
  await page.reload();
  await page.getByText("深度三的浏览器测试", { exact: true }).waitFor();
  await button("返回主线").click();
  assert.equal(
    await page.getByText("深度三的浏览器测试", { exact: true }).count(),
    0,
  );
  const before = await state();
  await button("从这条消息创建支线").nth(2).click();
  await page.getByLabel("标题", { exact: true }).fill("界面测试");
  await button("创建支线").click();
  await page.getByRole("heading", { name: "界面测试", exact: true }).waitFor();
  const created = await state();
  assert.equal(created.branches.at(-1).originMessageId, "exam-m3");
  assert.deepEqual(created.branches[0].messages, before.branches[0].messages);
  await button("编辑节点资料").click();
  await page.getByLabel("摘要", { exact: true }).fill("手动编辑的摘要");
  await page.getByLabel("关键词（逗号分隔）").fill("关键词测试");
  await button("保存修改").click();
  await page.getByText("手动编辑的摘要", { exact: true }).waitFor();
  const downloadPromise = page.waitForEvent("download");
  await button("导出 JSON").click();
  const download = await downloadPromise;
  assert.deepEqual(
    JSON.parse(await readFile(await download.path(), "utf8")),
    await state(),
  );
  await page.locator("input[type=file]").setInputFiles({
    name: "bad.json",
    mimeType: "application/json",
    buffer: Buffer.from("{}"),
  });
  await page.getByRole("alert").waitFor();
  assert.equal((await state()).activeBranchId, created.activeBranchId);
  page.once("dialog", (dialog) => dialog.accept());
  await page
    .locator("input[type=file]")
    .setInputFiles("examples/java-practice-exam.json");
  await page.waitForFunction(
    () =>
      JSON.parse(localStorage.getItem("chattree.conversation.v1"))
        .activeBranchId === "exam",
  );
  assert.equal((await state()).branches.length, 5);
  assert.deepEqual(errors, []);
  console.log(
    "Browser flow passed: collapse, search reveal, depth guard, messages, reload, navigation, branch origin, edit, export and import.",
  );
} finally {
  await browser.close();
}
