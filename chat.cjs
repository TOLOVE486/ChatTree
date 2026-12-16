// Used by both the packaged loopback server and Vite. No credentials on disk.
const { Readable } = require("node:stream");
const { pipeline } = require("node:stream/promises");

const {
  endpoint,
  headersFor,
  requestBody,
  modelPage,
} = require("./providers.cjs");

// Do not return provider error messages that may contain credentials or prompts.
async function reason(response) {
  const error = (await response.json().catch(() => null))?.error;
  const known = [
    "insufficient_quota",
    "model_not_found",
    "invalid_api_key",
    "rate_limit_exceeded",
    "context_length_exceeded",
    "unsupported_country_region_territory",
  ];
  return known.find((code) => code === error?.code || code === error?.type);
}

module.exports = async function chat(req, res, next) {
  const list = req.url === "/api/models";
  if (!list && req.url !== "/api/chat") return next();
  res.setHeader("Cache-Control", "no-store");
  const fail = (status, code) => {
    if (!res.headersSent)
      res.writeHead(status, code ? { "X-ChatTree-Error": code } : {});
    res.end();
  };
  const host = req.headers.host;
  if (
    req.method !== "POST" ||
    !["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(
      req.socket.remoteAddress,
    ) ||
    !/^(localhost|127\.0\.0\.1|\[::1\]):\d+$/.test(host) ||
    req.headers.origin !== "http://" + host ||
    req.headers["content-type"] !== "application/json"
  )
    return fail(403, "local_only");
  const controller = new AbortController();
  res.on("close", () => controller.abort());
  const timeout = setTimeout(() => controller.abort(), list ? 20000 : 180000);
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 16 * 1024 * 1024) return fail(413);
      chunks.push(chunk);
    }
    let url, input;
    try {
      input = JSON.parse(Buffer.concat(chunks).toString());
      url = endpoint(
        input.address,
        input.protocol ?? "chat",
        input.model,
        list,
      );
    } catch {
      return fail(400);
    }
    const { key, model, messages, protocol = "chat" } = input;
    if (typeof key !== "string" || /[\r\n]/.test(key)) return fail(400);
    if (
      !list &&
      (typeof model !== "string" ||
        !model.trim() ||
        !Array.isArray(messages) ||
        !messages.length ||
        !messages.every(
          (m) =>
            ["user", "assistant"].includes(m?.role) &&
            typeof m.content === "string",
        ))
    )
      return fail(400);
    const headers = headersFor(protocol, key);
    const init = { redirect: "error", signal: controller.signal, headers };
    if (list) {
      const models = new Set();
      const seen = new Set();
      headers.Accept = "application/json";
      for (;;) {
        const response = await fetch(url, init);
        if (!response.ok) return fail(response.status, await reason(response));
        const page = modelPage(
          protocol,
          await response.json().catch(() => null),
        );
        if (!page) return fail(502, "invalid_list");
        for (const id of page.ids)
          if (typeof id === "string" && id.trim()) models.add(id.trim());
        if (!page.cursor) break;
        if (typeof page.cursor !== "string" || seen.has(page.cursor))
          return fail(502, "invalid_list");
        seen.add(page.cursor);
        url.searchParams.set(page.parameter, page.cursor);
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify([...models].sort()));
    }
    headers["Content-Type"] = "application/json";
    const response = await fetch(url, {
      ...init,
      method: "POST",
      body: JSON.stringify(requestBody(protocol, model, messages)),
    });
    if (!response.ok) return fail(response.status, await reason(response));
    if (!response.body) return fail(502, "empty_response");
    const type = response.headers.get("content-type") ?? "";
    res.writeHead(200, {
      "Content-Type": type.includes("text/event-stream")
        ? "text/event-stream"
        : type.includes("ndjson")
          ? "application/x-ndjson"
          : "application/json",
    });
    await pipeline(Readable.fromWeb(response.body), res);
  } catch (error) {
    if (!res.destroyed) {
      if (controller.signal.aborted) return fail(504);
      const code = error.cause?.code;
      return fail(
        502,
        code === "ENOTFOUND"
          ? "unknown_host"
          : code === "ECONNREFUSED"
            ? "refused"
            : undefined,
      );
    }
  } finally {
    clearTimeout(timeout);
  }
};
