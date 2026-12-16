import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { complete, formats, type Protocol } from "../web/src/core/chat";

const { endpoint, requestBody, headersFor } = createRequire(import.meta.url)(
  "../providers.cjs",
);

test("Provider base paths, gateway prefixes and full endpoints", () => {
  const routes = [
    ["https://api.deepseek.com", "chat", "/chat/completions", "/models"],
    ["https://api.openai.com", "responses", "/v1/responses", "/v1/models"],
    [
      "https://api.anthropic.com/v1/messages/",
      "anthropic",
      "/v1/messages",
      "/v1/models",
    ],
    [
      "https://generativelanguage.googleapis.com",
      "gemini",
      "/v1beta/models/example:streamGenerateContent?alt=sse",
      "/v1beta/models",
    ],
    ["http://127.0.0.1:11434/api", "ollama", "/api/chat", "/api/tags"],
    [
      "https://gateway.example/messages",
      "chat",
      "/messages/chat/completions",
      "/messages/models",
    ],
  ];
  for (const [address, protocol, chat, list] of routes) {
    const origin = new URL(address).origin;
    assert.equal(
      endpoint(address, protocol, "example", false).href,
      origin + chat,
    );
    assert.equal(
      endpoint(address, protocol, undefined, true).href,
      origin + list,
    );
  }
  assert.throws(() => endpoint("https://example.com", "other", "example"));
  for (const address of [
    "http://example.com",
    "https://example.com?key=test",
    "https://me@example.com",
  ]) {
    assert.throws(() => endpoint(address, "chat", "example"));
  }
});

test("Native provider parameters and only text go upstream", () => {
  const turns = [
    { role: "assistant", content: "prior", files: [{ name: "photo.jpeg" }] },
    { role: "user", content: "next" },
  ];
  const messages = turns.map(({ role, content }) => ({ role, content }));
  assert.deepEqual(requestBody("responses", "x", turns), {
    model: "x",
    input: messages,
    stream: true,
    store: false,
  });
  assert.deepEqual(requestBody("anthropic", "x", turns), {
    model: "x",
    messages,
    stream: true,
    max_tokens: 4096,
  });
  assert.equal(
    headersFor("anthropic", "dummy")["anthropic-version"],
    "2023-06-01",
  );
  assert.deepEqual(requestBody("gemini", "x", turns), {
    contents: [
      { role: "model", parts: [{ text: "prior" }] },
      { role: "user", parts: [{ text: "next" }] },
    ],
  });
});

test("Non-streaming replies only retain visible text", async (t) => {
  const replies: Record<Protocol, unknown> = {
    chat: {
      choices: [{ message: { content: "ok", reasoning_content: "hidden" } }],
    },
    responses: {
      output: [
        { type: "message", content: [{ type: "output_text", text: "ok" }] },
      ],
    },
    anthropic: {
      content: [
        { type: "thinking", text: "hidden" },
        { type: "text", text: "ok" },
      ],
    },
    gemini: {
      candidates: [
        {
          content: {
            parts: [{ thought: true, text: "hidden" }, { text: "ok" }],
          },
        },
      ],
    },
    ollama: { message: { content: "ok", thinking: "hidden" } },
  };
  let protocol: Protocol;
  t.mock.method(globalThis, "fetch", async () =>
    Response.json(replies[protocol]),
  );
  for (protocol of Object.keys(formats) as Protocol[]) {
    const result = await complete(
      { protocol, address: "https://example.com", key: "", model: "example" },
      [{ role: "user", content: "hello" }],
      new AbortController().signal,
      () => {},
    );
    assert.equal(result, "ok");
  }
});
