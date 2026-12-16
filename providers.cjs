// Convert the shared text conversation into each API's wire format.
const paths = {
  chat: "/chat/completions",
  responses: "/responses",
  anthropic: "/messages",
  gemini: "/models",
  ollama: "/api/chat",
};

function endpoint(address, protocol, model, list) {
  if (typeof protocol !== "string" || !Object.hasOwn(paths, protocol))
    throw Error("invalid protocol");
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
  const listPath = protocol === "ollama" ? "/api/tags" : "/models";
  let route = list ? listPath : paths[protocol];
  let base = url.pathname.replace(/\/+$/, "");
  // Accept either a base URL or an endpoint for this exact API format.
  for (const suffix of [paths[protocol], listPath]) {
    if (base.endsWith(suffix)) {
      base = base.slice(0, -suffix.length);
      break;
    }
  }
  if (protocol === "ollama") base = base.replace(/\/api$/, "");
  if (!base && ["api.openai.com", "api.anthropic.com"].includes(url.hostname))
    base = "/v1";
  if (!base && url.hostname === "generativelanguage.googleapis.com")
    base = "/v1beta";
  if (!list && protocol === "gemini") {
    const id = model.replace(/^models\//, "");
    if (!id || id.includes("/")) throw Error("invalid model");
    route += "/" + encodeURIComponent(id) + ":streamGenerateContent";
    url.searchParams.set("alt", "sse");
  }
  url.pathname = base + route;
  return url;
}

function headersFor(protocol, key) {
  if (protocol === "anthropic") {
    return {
      "anthropic-version": "2023-06-01",
      ...(key ? { "x-api-key": key } : {}),
    };
  }
  if (!key) return {};
  return protocol === "gemini"
    ? { "x-goog-api-key": key }
    : { Authorization: "Bearer " + key };
}

function requestBody(protocol, model, turns) {
  const messages = turns.map(({ role, content }) => ({ role, content }));
  switch (protocol) {
    case "anthropic":
      return { model, messages, max_tokens: 4096, stream: true };
    case "gemini":
      return {
        contents: messages.map(({ role, content }) => ({
          role: role === "assistant" ? "model" : "user",
          parts: [{ text: content }],
        })),
      };
    case "responses":
      return { model, input: messages, stream: true, store: false };
    default:
      return { model, messages, stream: true };
  }
}

function modelPage(protocol, body) {
  if (protocol === "gemini" || protocol === "ollama") {
    if (!Array.isArray(body?.models)) return null;
    if (protocol === "ollama")
      return { ids: body.models.map((m) => m?.name ?? m?.model) };
    return {
      ids: body.models
        .filter(
          (m) =>
            !m?.supportedGenerationMethods ||
            m.supportedGenerationMethods.includes("generateContent"),
        )
        .map((m) =>
          typeof m?.name === "string" ? m.name.replace(/^models\//, "") : null,
        ),
      cursor: body.nextPageToken,
      parameter: "pageToken",
    };
  }
  if (!Array.isArray(body?.data)) return null;
  return {
    ids: body.data.map((m) => m?.id),
    cursor:
      protocol === "anthropic" && body.has_more ? body.last_id : undefined,
    parameter: "after_id",
  };
}

module.exports = { endpoint, headersFor, requestBody, modelPage };
