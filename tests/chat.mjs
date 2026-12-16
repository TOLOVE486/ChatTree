import { createServer } from "node:http";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const requests = [];
const listings = [];
const mock = createServer(async (req, res) => {
  let body = "";
  for await (const chunk of req) body += chunk;
  if (req.method === "GET") {
    listings.push({ body, path: req.url, auth: req.headers.authorization });
    if (req.url === "/missing/models") {
      res.writeHead(404);
      return res.end();
    }
    if (req.url === "/billing/models") {
      res.writeHead(429);
      return res.end(
        JSON.stringify({
          error: { code: "insufficient_quota", message: "do-not-display" },
        }),
      );
    }
    if (req.url === "/empty/models")
      return res.end(JSON.stringify({ data: [] }));
    return res.end(
      JSON.stringify({
        data: [
          { id: "test-model" },
          { id: "another-model" },
          { id: "test-model" },
          { id: null },
        ],
      }),
    );
  }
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
  const provider = page.getByRole("combobox", { name: "服务商" });
  const model = field("模型名称");
  // Intercept both local calls before using the official preset. No external calls.
  const deepSeek = "https://api.deepseek.com";
  const dummy = "dummy-ds-value";
  assert.equal(await provider.inputValue(), deepSeek);
  assert.equal(await field("API 地址").inputValue(), deepSeek);
  assert.equal(
    await page
      .getByRole("link", { name: /获取 DeepSeek API Key/ })
      .getAttribute("href"),
    "https://platform.deepseek.com/api_keys",
  );
  assert.equal(await model.isDisabled(), true);
  await button("获取模型").click();
  await page.getByText(/DeepSeek 官方 API 需要先填写/).waitFor();
  await page.route("**/api/models", async (route) => {
    assert.deepEqual(route.request().postDataJSON(), {
      address: deepSeek,
      protocol: "chat",
      key: dummy,
    });
    await route.fulfill({ json: ["mock-ds-model", "mock-ds-other"] });
  });
  await page.route("**/api/chat", async (route) => {
    const body = route.request().postDataJSON();
    assert.equal(body.address, deepSeek);
    assert.equal(body.key, dummy);
    assert.equal(body.model, "mock-ds-model");
    const data = [
      { choices: [{ delta: { reasoning_content: "not for the transcript" } }] },
      { choices: [{ delta: { content: "OK" }, finish_reason: "stop" }] },
    ];
    await route.fulfill({
      contentType: "text/event-stream",
      body:
        data
          .map((chunk) => "data: " + JSON.stringify(chunk) + "\n\n")
          .join("") + "data: [DONE]\n\n",
    });
  });
  await field("API Key").fill(dummy);
  await button("获取模型").click();
  await model.selectOption("mock-ds-model");
  await button("测试连接").click();
  await page.getByText("连接成功，模型已返回文本").waitFor();
  await button("保存并启用").click();
  await button("模型设置").click();
  assert.equal(await provider.inputValue(), deepSeek);
  assert.equal(await model.inputValue(), "mock-ds-model");
  await page.unroute("**/api/models");
  await page.unroute("**/api/chat");
  await button("新增连接").click();
  await provider.selectOption({ label: "OpenAI 官方" });
  assert.equal(await field("API Key").inputValue(), "");
  assert.equal(await model.inputValue(), "");
  assert.equal(
    await field("API 地址").inputValue(),
    "https://api.openai.com/v1",
  );
  await model.selectOption("gpt-4.1-mini");
  await button("获取模型").click();
  await page.getByText(/需要先填写 API Key/).waitFor();
  await button("手动输入 ID").click();
  await model.fill("my-id");
  await button("从列表选择").click();
  assert.equal(await model.inputValue(), "my-id");
  // Simulate this account's list in the browser. Never call a real provider.
  await page.route("**/api/models", async (route) => {
    assert.deepEqual(route.request().postDataJSON(), {
      address: "https://api.openai.com/v1",
      protocol: "chat",
      key: "dummy-test-value",
    });
    await route.fulfill({ json: ["account-model"] });
  });
  await field("API Key").fill("dummy-test-value");
  await button("获取模型").click();
  await model.selectOption("account-model");
  assert.equal(await model.locator("optgroup option").count(), 1);
  assert.equal(await model.inputValue(), "account-model");
  await page.unroute("**/api/models");
  await provider.selectOption({ label: "自定义兼容接口" });
  assert.equal(await field("API 地址").inputValue(), "");
  assert.equal(await field("API Key").inputValue(), "");
  const origin = "http://127.0.0.1:" + mock.address().port;
  for (const [path, expected] of [
    ["missing", /手动输入/],
    ["billing", /额度不足/],
    ["empty", /未返回可用模型/],
  ]) {
    await field("API 地址").fill(origin + "/" + path);
    assert.equal(await field("API Key").inputValue(), "");
    await button("获取模型").click();
    await page.getByText(expected).waitFor();
    assert.ok(
      !(await page.locator("dialog").innerText()).includes("do-not-display"),
    );
    await model.fill("manual-model");
  }
  await field("API 地址").fill(origin + "/v1/chat/completions/");
  await field("API Key").fill("dummy-test-value");
  await button("获取模型").click();
  await page.getByText(/获取了 2 个模型/).waitFor();
  assert.deepEqual(listings.at(-1), {
    body: "",
    path: "/v1/models",
    auth: "Bearer dummy-test-value",
  });
  assert.equal(requests.length, 0);
  assert.equal(await model.locator("optgroup option").count(), 2);
  await model.selectOption("test-model");
  await button("刷新模型").click();
  await button("刷新模型").waitFor();
  assert.equal(await model.inputValue(), "test-model");
  await field("API Key").fill("other-key");
  assert.equal(await model.locator("option").count(), 0);
  await field("API Key").fill("dummy-test-value");
  await button("获取模型").click();
  await model.selectOption("test-model");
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
