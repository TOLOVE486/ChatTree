// Used by both the packaged loopback server and Vite. No credentials on disk.
const { Readable } = require("node:stream");
const { pipeline } = require("node:stream/promises");
module.exports = async function chat(req, res, next) {
  if (req.url !== "/api/chat") return next();
  const fail = (status) => {
    if (!res.headersSent) res.writeHead(status);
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
    return fail(403);
  res.setHeader("Cache-Control", "no-store");
  const controller = new AbortController();
  res.on("close", () => controller.abort());
  const timeout = setTimeout(() => controller.abort(), 180000);
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 16 * 1024 * 1024) return fail(413);
      chunks.push(chunk);
    }
    const { address, key, model, messages } = JSON.parse(
      Buffer.concat(chunks).toString(),
    );
    const url = new URL(address);
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      !(url.protocol === "https:" || (local && url.protocol === "http:")) ||
      typeof key !== "string" ||
      !model?.trim() ||
      !Array.isArray(messages) ||
      !messages.length ||
      !messages.every(
        (m) =>
          ["user", "assistant"].includes(m.role) &&
          typeof m.content === "string",
      )
    )
      return fail(400);
    url.pathname = url.pathname.replace(/\/+$/, "");
    if (!url.pathname.endsWith("/chat/completions"))
      url.pathname = url.pathname.replace(/\/+$/, "") + "/chat/completions";
    const response = await fetch(url, {
      method: "POST",
      redirect: "error",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        ...(key ? { Authorization: "Bearer " + key } : {}),
      },
      body: JSON.stringify({
        model,
        messages: messages.map(({ role, content }) => ({ role, content })),
        stream: true,
      }),
    });
    if (!response.ok || !response.body) {
      await response.body?.cancel();
      return fail(response.ok ? 502 : response.status);
    }
    const stream = response.headers
      .get("content-type")
      ?.includes("text/event-stream");
    res.writeHead(200, {
      "Content-Type": stream ? "text/event-stream" : "application/json",
    });
    await pipeline(Readable.fromWeb(response.body), res);
  } catch {
    if (!res.destroyed) fail(controller.signal.aborted ? 504 : 502);
  } finally {
    clearTimeout(timeout);
  }
};
