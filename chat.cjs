// Used by both the packaged loopback server and Vite. No credentials on disk.
const { Readable } = require("node:stream");
const { pipeline } = require("node:stream/promises");

function endpoint(address, list) {
  const url = new URL(address);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !(url.protocol === "https:" || (local && url.protocol === "http:"))
  ) {
    throw Error("invalid address");
  }
  let base = url.pathname
    .replace(/\/+$/, "")
    .replace(/\/(chat\/completions|models)$/, "");
  if (!base && url.hostname === "api.openai.com") base = "/v1";
  url.pathname = base + (list ? "/models" : "/chat/completions");
  return url;
}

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
      url = endpoint(input.address, list);
    } catch {
      return fail(400);
    }
    const { key, model, messages } = input;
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
    const response = await fetch(url, {
      method: list ? "GET" : "POST",
      redirect: "error",
      signal: controller.signal,
      headers: {
        ...(list
          ? { Accept: "application/json" }
          : { "Content-Type": "application/json" }),
        ...(key ? { Authorization: "Bearer " + key } : {}),
      },
      body: list
        ? undefined
        : JSON.stringify({
            model,
            messages: messages.map(({ role, content }) => ({ role, content })),
            stream: true,
          }),
    });
    if (!response.ok) {
      const code = await reason(response);
      return fail(response.status, code);
    }
    if (!response.body) return fail(502, "empty_response");
    if (list) {
      const body = await response.json().catch(() => null);
      if (!Array.isArray(body?.data)) return fail(502, "invalid_list");
      const ids = body.data
        .map((item) => item?.id)
        .filter((id) => typeof id === "string" && id.trim());
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify([...new Set(ids)].sort()));
    }
    const stream = response.headers
      .get("content-type")
      ?.includes("text/event-stream");
    res.writeHead(200, {
      "Content-Type": stream ? "text/event-stream" : "application/json",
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
