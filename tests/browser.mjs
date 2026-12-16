import JSZip from "jszip";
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
  const divider = page.getByRole("separator", {
    name: "调整对话树和节点详情宽度",
  });
  const width = async () =>
    (await page.locator(".inspector").boundingBox()).width;
  const original = await width();
  const box = await divider.boundingBox();
  const x = box.x + 8,
    y = box.y + 100;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 200, y, { steps: 8 });
  await page.mouse.up();
  const wider = await width();
  assert.ok(wider > original + 190);
  await page.reload();
  await divider.waitFor();
  assert.ok(Math.abs((await width()) - wider) < 1);
  await divider.press("ArrowRight");
  assert.ok((await width()) < wider);
  await divider.dblclick();
  assert.ok(Math.abs((await width()) - original) < 1);
  await page.setViewportSize({ width: 540, height: 900 });
  await divider.waitFor({ state: "hidden" });
  await page.setViewportSize({ width: 1440, height: 960 });
  await divider.waitFor();
  const button = (name) => page.getByRole("button", { name, exact: true });
  const search = page.getByRole("textbox", { name: "搜索对话" });
  const state = () =>
    page.evaluate(async () => {
      const get = (key) =>
        new Promise((resolve) => {
          const db = indexedDB.open("keyval-store");
          db.onsuccess = () => {
            const r = db.result
              .transaction("keyval")
              .objectStore("keyval")
              .get(key);
            r.onsuccess = () => {
              db.result.close();
              resolve(r.result);
            };
          };
        });
      const lib = await get("chattree.library.v2");
      const space = lib.spaces[lib.active];
      return space.trees[space.index];
    });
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
  assert.ok(
    (await state()).branches.find((b) => b.id === "this").messages.at(-1)
      .content === "深度三的浏览器测试",
  );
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
  await page
    .locator(".detail-head")
    .getByText("手动编辑的摘要", { exact: true })
    .waitFor();
  const downloadPromise = page.waitForEvent("download");
  await button("导出 JSON").click();
  const download = await downloadPromise;
  assert.deepEqual(
    JSON.parse(await readFile(await download.path(), "utf8")),
    await state(),
  );
  await button("导入对话").click();
  await page.locator("input[type=file]").setInputFiles({
    name: "bad.json",
    mimeType: "application/json",
    buffer: Buffer.from("{}"),
  });
  await page.getByRole("alert").waitFor();
  assert.equal((await state()).activeBranchId, created.activeBranchId);

  await page
    .locator("input[type=file]")
    .setInputFiles("examples/java-practice-exam.json");
  await button("导入所选").click();
  await page.locator("dialog").waitFor({ state: "hidden" });
  await page.locator('[data-id="q2"]').waitFor();
  assert.equal((await state()).branches.length, 5);
  await page.locator(".add-main").click();
  await page.locator("[name=title]").fill("Q4 异常处理");
  await page.locator("[name=body]").fill("异常有哪些？");
  await button("创建节点").click();
  await page.locator(".highlight").getByText("异常有哪些？").waitFor();
  await button("编辑节点资料").click();
  await page.locator("[name=summary]").fill("主题摘要");
  await button("保存修改").click();
  await page.locator(".detail-head").getByText("主题摘要").waitFor();
  await page.locator(".chosen .card-body").click({ button: "right" });
  await button("删除节点").click();
  await button("删除并保留子支线").click();
  assert.equal((await state()).segments.length, 3);
  await button("工作区").click();
  page.once("dialog", (d) => d.accept("学习"));
  await button("新建工作区").click();
  await button("关闭").click();
  await button("个人设置").click();
  await page.getByLabel("昵称").fill("林");
  await button("关闭").click();
  const zip = new JSZip();
  const png =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
  zip.file("file-123-graph.png", png, { base64: true });
  zip.file(
    "conversations.json",
    JSON.stringify([
      {
        title: "真实格式测试",
        current_node: "b",
        mapping: {
          a: {
            message: {
              author: { role: "user" },
              content: {
                parts: [
                  "**原始问题**",
                  { asset_pointer: "file-service://file-123" },
                ],
              },
            },
          },
          b: {
            parent: "a",
            message: {
              author: { role: "assistant" },
              content: {
                parts: ["完整回答 $x^2$\n\n```js\nconst answer = 42\n```"],
              },
            },
          },
        },
      },
    ]),
  );
  await button("导入对话").click();
  await page.locator("input[type=file]").setInputFiles({
    name: "test.zip",
    mimeType: "application/zip",
    buffer: await zip.generateAsync({ type: "nodebuffer" }),
  });
  await button("导入所选").click();
  await page.locator(".rich strong").waitFor();
  await page.reload();
  await page.locator(".rich .katex").first().waitFor();
  await page.locator(".hljs-keyword").waitFor();
  await page.locator(".rich img").click();
  assert.equal(
    await page.locator(".photo img").evaluate((img) => img.naturalWidth),
    1,
  );
  await button("关闭原图").click();
  assert.equal((await state()).branches[0].messages.length, 2);
  const composer = page.getByLabel("模拟消息", { exact: true });
  await composer.fill("第一行");
  await composer.press("Shift+Enter");
  await composer.pressSequentially("abc");
  assert.equal(await composer.inputValue(), "第一行\nabc");
  await composer.dispatchEvent("keydown", { key: "Enter", isComposing: true });
  assert.equal(await composer.inputValue(), "第一行\nabc");
  await composer.press("Enter");
  await page.locator(".rich").filter({ hasText: "第一行" }).waitFor();
  await page.locator(".add-main").click();
  await page
    .locator("select")
    .filter({ hasText: "从已有消息创建" })
    .selectOption("1");
  const first = page.locator("[name=first]");
  const last = page.locator("[name=last]");
  assert.equal(await first.locator("option").count(), 3);
  await first.selectOption({ index: 1 });
  assert.equal(await last.locator("option").count(), 2);
  await page.locator("[name=title]").fill("中间主题");
  await button("创建节点").click();
  await page.locator(".add-main").click();
  await page
    .locator("select")
    .filter({ hasText: "从已有消息创建" })
    .selectOption("1");
  assert.equal(await first.locator("option").count(), 2);
  assert.equal(await last.locator("option").count(), 1);
  await button("取消").click();
  for (let d = 1; d <= 3; d++) {
    await button("创建子支线").click();
    await page.locator("[name=title]").fill("测试层级" + d);
    if (d > 1) await page.locator("[name=anchor]").fill("分叉起点" + d);
    await button("创建支线").click();
    await page
      .locator(".detail-head")
      .getByText("测试层级" + d)
      .waitFor();
    const tree = await state();
    assert.equal(tree.branches.at(-1).depth, d);
    assert.equal(tree.branches.at(-1).parentBranchId, tree.branches.at(-2).id);
  }
  assert.ok(await button("已达三级支线上限").isDisabled());
  assert.deepEqual(errors, []);
  console.log(
    "Browser flow passed: collapse, search reveal, depth guard, messages, reload, navigation, branch origin, edit, export and import.",
  );
} finally {
  await browser.close();
}
