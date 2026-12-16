// Run the real UI and local relay against isolated loopback providers.
import { createServer } from "node:http";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const received = [];
const upstream = createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  let body = "";
  for await (const chunk of req) body += chunk;
  const input = body ? JSON.parse(body) : undefined;
  const name = url.pathname.split("/")[1];
  received.push({
    name,
    method: req.method,
    path: req.url,
    headers: req.headers,
    input,
  });
  if (req.method === "GET") {
    res.setHeader("Content-Type", "application/json");
    if (name === "gemini")
      return res.end(
        JSON.stringify(
          url.searchParams.has("pageToken")
            ? { models: [{ name: "models/b" }] }
            : {
                models: [
                  {
                    name: "models/a",
                    supportedGenerationMethods: ["generateContent"],
                  },
                  {
                    name: "models/embed",
                    supportedGenerationMethods: ["embedContent"],
                  },
                ],
                nextPageToken: "second",
              },
        ),
      );
    if (name === "anthropic")
      return res.end(
        JSON.stringify(
          url.searchParams.has("after_id")
            ? { data: [{ id: "b" }], has_more: false }
            : { data: [{ id: "a" }], last_id: "a", has_more: true },
        ),
      );
    if (name === "ollama")
      return res.end(
        JSON.stringify({ models: [{ name: "a" }, { name: "b" }] }),
      );
    return res.end(JSON.stringify({ data: [{ id: "a" }, { id: "b" }] }));
  }
  const id = input.model ?? url.pathname.split("/").pop().split(":")[0];
  const text = name + "-" + id + "-output";
  if (name === "ollama") {
    res.setHeader("Content-Type", "application/x-ndjson");
    res.write(
      JSON.stringify({ message: { content: text }, done: false }) + "\n",
    );
    return res.end(JSON.stringify({ done: true }));
  }
  const events = {
    gemini: [
      {
        candidates: [
          {
            content: { parts: [{ text: "exclude", thought: true }, { text }] },
            finishReason: "STOP",
          },
        ],
      },
    ],
    responses: [
      { type: "response.output_text.delta", delta: text },
      { type: "response.completed" },
    ],
    anthropic: [
      { type: "content_block_delta", delta: { type: "text_delta", text } },
      { type: "message_stop" },
    ],
    chat: [{ choices: [{ delta: { content: text }, finish_reason: "stop" }] }],
  };
  res.setHeader("Content-Type", "text/event-stream");
  for (const event of events[name])
    res.write("data: " + JSON.stringify(event) + "\n\n");
  res.end();
});
await new Promise((resolve) => upstream.listen(0, "127.0.0.1", resolve));
const base = "http://127.0.0.1:" + upstream.address().port;
const browser = await chromium.launch(
  process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: "chrome" },
);
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 960 },
  });
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const button = (name) => page.getByRole("button", { name, exact: true });
  const field = (name) => page.getByLabel(name, { exact: true });
  const picker = field("切换模型");
  await page.goto(process.env.CHATTREE_URL || "http://127.0.0.1:5173");
  await button("离线 · 模型设置").click();
  const protocols = ["chat", "responses", "anthropic", "gemini", "ollama"];
  for (const [i, protocol] of protocols.entries()) {
    if (i) {
      await button("模型设置").click();
      await button("新增连接").click();
    }
    await field("连接名称").fill(protocol);
    await page
      .getByRole("combobox", { name: "服务商" })
      .selectOption({ label: "自定义兼容接口" });
    await page
      .getByRole("combobox", { name: "接口格式" })
      .selectOption(protocol);
    await field("API 地址").fill(base + "/" + protocol + "/v1");
    if (protocol !== "ollama") await field("API Key").fill("test-" + protocol);
    await button("获取模型").click();
    await field("模型名称").selectOption("a");
    assert.equal(await field("模型名称").locator("optgroup option").count(), 2);
    await button("保存并启用").click();
    await page.locator("dialog").waitFor({ state: "hidden" });
  }
  assert.equal(await picker.locator("optgroup").count(), 5);
  assert.equal(await picker.locator("optgroup option").count(), 10);
  assert.ok(received.every((r) => r.method === "GET"));
  assert.ok(
    received.some((r) => r.path === "/gemini/v1/models?pageToken=second"),
  );
  assert.ok(received.some((r) => r.path === "/anthropic/v1/models?after_id=a"));
  assert.ok(received.some((r) => r.path === "/ollama/v1/api/tags"));
  const paths = {
    chat: "/chat/completions",
    responses: "/responses",
    anthropic: "/messages",
    gemini: "/models/b:streamGenerateContent?alt=sse",
    ollama: "/api/chat",
  };
  for (const protocol of protocols) {
    const before = received.length;
    await picker.selectOption({ label: protocol + " · b" });
    const box = field("发送给模型");
    await box.fill(protocol + " question");
    await box.press("Enter");
    await page.getByText(protocol + "-b-output", { exact: true }).waitFor();
    assert.equal(received.length, before + 1);
    const last = received.at(-1);
    assert.equal(last.path, "/" + protocol + "/v1" + paths[protocol]);
    assert.equal(last.method, "POST");
    const data = last.input;
    if (protocol === "gemini") {
      assert.equal(data.contents.at(-2).role, "model");
      assert.equal(data.contents.at(-1).parts[0].text, protocol + " question");
    } else {
      assert.equal(data.model, "b");
      assert.equal(
        (data.messages ?? data.input).at(-1).content,
        protocol + " question",
      );
    }
  }
  for (const { name, headers } of received) {
    assert.equal(
      headers["x-api-key"],
      name === "anthropic" ? "test-anthropic" : undefined,
    );
    assert.equal(
      headers["x-goog-api-key"],
      name === "gemini" ? "test-gemini" : undefined,
    );
    assert.equal(
      headers.authorization,
      ["chat", "responses"].includes(name) ? "Bearer test-" + name : undefined,
    );
  }
  // Even identical endpoints and model IDs can use different accounts.
  await button("模型设置").click();
  await button("新增连接").click();
  await field("连接名称").fill("chat-alt");
  await page
    .getByRole("combobox", { name: "服务商" })
    .selectOption({ label: "自定义兼容接口" });
  await field("API 地址").fill(base + "/chat/v1");
  await field("API Key").fill("other-account");
  await field("模型名称").fill("b");
  await button("保存并启用").click();
  assert.equal(await picker.locator("optgroup").count(), 6);
  for (const [account, auth, index] of [
    ["chat-alt", "other-account", 1],
    ["chat", "test-chat", 2],
  ]) {
    await picker.selectOption({ label: account + " · b" });
    const before = received.length;
    await field("发送给模型").fill(account + " second question");
    await field("发送给模型").press("Enter");
    await page.getByText("chat-b-output", { exact: true }).nth(index).waitFor();
    assert.equal(received.length, before + 1);
    assert.equal(received.at(-1).headers.authorization, "Bearer " + auth);
    assert.equal(received.at(-1).path, "/chat/v1/chat/completions");
  }
  await button("模型设置").click();
  await field("管理连接").selectOption({ label: "chat-alt · 1 个模型" });
  page.once("dialog", (dialog) => dialog.accept());
  await button("删除").click();
  await button("关闭").click();
  assert.equal(await picker.locator("option:checked").innerText(), "chat · b");
  await picker.selectOption("");
  await field("模拟消息").waitFor();
  await picker.selectOption({ label: "chat · a" });
  await button("模型设置").click();
  assert.equal(await field("模型名称").inputValue(), "a");
  assert.equal(await field("API Key").inputValue(), "test-chat");
  await button("手动输入 ID").click();
  await field("模型名称").fill("custom-model");
  await button("加入模型列表").click();
  await button("保存并启用").click();
  assert.equal(await picker.locator("optgroup option").count(), 11);
  await button("模型设置").click();
  await button("刷新模型").click();
  await page.getByText(/获取了 2 个模型/).waitFor();
  assert.equal(await field("模型名称").inputValue(), "custom-model");
  await button("移除手动添加的模型").click();
  await field("模型名称").selectOption("a");
  await button("保存并启用").click();
  assert.equal(await picker.locator("optgroup option").count(), 10);
  await button("模型设置").click();
  page.once("dialog", (dialog) => dialog.accept());
  await button("删除").click();
  await button("关闭").click();
  assert.equal(await picker.locator("optgroup").count(), 4);
  await field("模拟消息").waitFor();
  await page.reload();
  await button("离线 · 模型设置").waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Five protocols, model lists, isolated credentials, switching, offline mode and deletion passed.",
  );
} finally {
  await browser.close();
  upstream.closeAllConnections();
  upstream.close();
}
