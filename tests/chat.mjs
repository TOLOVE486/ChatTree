import { createServer } from "node:http";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const requests = [];
const mock = createServer(async (req, res) => {
  let body = "";
  for await (const chunk of req) body += chunk;
  const input = JSON.parse(body);
  requests.push({ input, path: req.url, auth: req.headers.authorization });
  if (requests.length === 1) {
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(
      JSON.stringify({ choices: [{ message: { content: "OK" } }] }),
    );
  }
  if (input.messages.at(-1).content === "失败") {
    res.writeHead(401);
    return res.end("not shown");
  }
  res.writeHead(200, { "Content-Type": "text/event-stream" });
  const delta = (content) =>
    "data: " +
    JSON.stringify({ choices: [{ delta: { content } }] }) +
    "\r\n\r\n";
  const bytes = Buffer.from(delta("测试流"));
  res.write(bytes.subarray(0, bytes.length - 11));
  res.write(bytes.subarray(bytes.length - 11));
  if (input.messages.at(-1).content === "暂停") return;
  res.end(delta("回答" + requests.length) + "data: [DONE]\n\n");
});
await new Promise((resolve) => mock.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch(
  process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: "chrome" },
);
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 960 },
  });
  page.setDefaultTimeout(5000);
  const button = (name) => page.getByRole("button", { name, exact: true });
  const field = (name) => page.getByLabel(name, { exact: true });
  await page.goto(process.env.CHATTREE_URL || "http://127.0.0.1:5173");
  await page.locator('[data-id="constructor"] .card-body').click();
  await button("个人设置").click();
  await button("模型设置").click();
  await field("API 地址").fill(
    "http://127.0.0.1:" + mock.address().port + "/v1/",
  );
  await field("模型名称").fill("test-model");
  await field("API Key").fill("dummy-test-value");
  await button("测试连接").click();
  await page.getByText("连接成功，模型已返回文本").waitFor();
  assert.equal(requests[0].input.messages.length, 1);
  await button("保存并启用").click();
  const send = async (text) => {
    const box = field("发送给模型");
    await box.fill(text);
    await box.press("Enter");
  };
  await send("分支问题");
  await page.getByText("测试流回答2", { exact: true }).waitFor();
  const sample = JSON.parse(
    await readFile("examples/java-practice-exam.json", "utf8"),
  );
  const request = requests[1];
  assert.equal(request.path, "/v1/chat/completions");
  assert.equal(request.auth, "Bearer dummy-test-value");
  assert.equal(request.input.model, "test-model");
  assert.deepEqual(
    request.input.messages,
    [
      ...sample.branches[0].messages.slice(0, 3),
      ...sample.branches.find((b) => b.id === "constructor").messages,
      { role: "user", content: "分支问题" },
    ].map(({ role, content }) => ({ role, content })),
  );
  page.once("dialog", (d) => d.accept());
  await button("重新生成").click();
  await page.getByText("测试流回答3", { exact: true }).waitFor();
  await send("暂停");
  await page.locator(".answer").getByText("测试流").waitFor();
  await button("停止生成").click();
  await send("失败");
  await page.getByText(/请检查 API Key/).waitFor();
  await send("暂停");
  await page.locator(".answer").getByText("测试流").waitFor();
  await button("返回主线").click();
  await page.locator(".answer").waitFor({ state: "hidden" });
  const download = page.waitForEvent("download");
  await button("导出 JSON").click();
  const backup = await readFile(await (await download).path(), "utf8");
  assert.ok(
    !backup.includes("dummy-test-value") && !backup.includes("测试流回答2"),
  );
  assert.deepEqual(
    JSON.parse(backup).branches[0].messages,
    sample.branches[0].messages,
  );
  await page.reload();
  await button("离线 · 模型设置").waitFor();
  console.log("Local chat integration passed");
} finally {
  await browser.close();
  mock.closeAllConnections();
  mock.close();
}
