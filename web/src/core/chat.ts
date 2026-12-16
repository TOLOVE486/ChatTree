import { branch, type Conversation, type Role } from "./model";
export const formats = {
  chat: "OpenAI Chat Completions",
  responses: "OpenAI Responses",
  anthropic: "Anthropic Messages",
  gemini: "Gemini generateContent",
  ollama: "Ollama Chat",
};
export type Protocol = keyof typeof formats;
export type Config = {
  address: string;
  model: string;
  key: string;
  protocol: Protocol;
};
type Turn = { role: Role; content: string };
export function contextFor(
  tree: Conversation,
  id: string,
  through: string,
): Turn[] {
  const b = branch(tree, id);
  const last = b.messages.findIndex((m) => m.id === through);
  if (last < 0) throw Error("找不到当前消息");
  const prior = b.parentBranchId
    ? contextFor(tree, b.parentBranchId, b.originMessageId!)
    : [];
  return prior.concat(
    b.messages
      .slice(0, last + 1)
      .map(({ role, content }) => ({ role, content })),
  );
}

const explanations: Record<string, string> = {
  invalid_api_key: "请检查 API Key 是否有效，是否属于当前服务商。",
  insufficient_quota: "API 可用额度不足，请检查服务商的账单、余额或用量上限。",
  rate_limit_exceeded: "请求达到速率上限，请稍后重试。",
  model_not_found: "本账号无法使用这个模型，请核对模型 ID 和项目权限。",
  context_length_exceeded: "上下文超过模型限制，请缩短对话。",
  unsupported_country_region_territory: "服务商不支持当前所在地区。",
  local_only: "请通过本机的 ChatTree 启动窗口打开页面。",
  unknown_host: "找不到服务商域名，请核对 API 地址和 DNS。",
  refused: "模型服务拒绝连接，请检查地址、端口和服务是否已启动。",
  invalid_list: "模型列表格式不符，请核对接口格式或手动填写模型 ID。",
  empty_response: "服务商返回空响应，请核对 API 地址。",
  400: "请检查 API 地址、模型名称和服务商支持的请求格式。",
  401: "请检查 API Key，确保只粘贴密钥本身。",
  402: "请检查服务商的 API 余额或付费状态。",
  403: "服务商拒绝访问，请检查项目和密钥的权限。",
  404: "请核对接口格式、地址路径和模型 ID。",
  405: "该接口不支持当前请求方式。",
  413: "请求内容过长，请缩短对话。",
  429: "请求过于频繁或额度不足，请检查 API 用量和余额。",
  502: "无法连接模型服务，请检查地址和网络。",
  504: "模型服务响应超时，请稍后重试。",
};

async function request(
  path: "/api/models" | "/api/chat",
  payload: object,
  signal: AbortSignal,
) {
  let response: Response;
  try {
    response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal,
    });
  } catch {
    throw Error("无法连接本地 ChatTree 服务，请确认启动窗口仍在运行。");
  }
  if (!response.ok || !response.body) {
    const code = response.headers.get("X-ChatTree-Error") ?? "";
    const fallback =
      path === "/api/models" && response.status === 404
        ? "未找到模型列表接口，请检查地址是否包含服务商要求的版本路径。"
        : explanations[response.status];
    throw Error(
      "请求失败 " +
        response.status +
        " · " +
        (explanations[code] ?? fallback ?? "请检查服务状态。"),
    );
  }
  return response;
}

export async function listModels(
  { address, key, protocol }: Pick<Config, "address" | "key" | "protocol">,
  signal: AbortSignal,
): Promise<string[]> {
  const response = await request(
    "/api/models",
    { address, key, protocol },
    signal,
  );
  const models = await response.json().catch(() => null);
  if (!Array.isArray(models) || !models.every((id) => typeof id === "string"))
    throw Error("模型列表格式不兼容。");
  if (!models.length)
    throw Error("服务商未返回可用模型，请核对账号权限或本地模型安装情况。");
  return models;
}

// Only visible answer text belongs in the transcript.
type Part = { type?: string; text?: string; thought?: boolean };
type Reply = {
  type?: string;
  error?: unknown;
  done?: boolean;
  message?: { content?: string };
  delta?: string | Part;
  content?: Part[];
  output?: { type: string; content?: Part[] }[];
  candidates?: { content?: { parts?: Part[] }; finishReason?: string }[];
  choices?: {
    delta?: { content?: string };
    message?: { content?: string };
    finish_reason?: string;
  }[];
};

function replyText(protocol: Protocol, value: Reply) {
  switch (protocol) {
    case "responses":
      return value.output
        ?.filter((o) => o.type === "message")
        .flatMap((o) => o.content ?? [])
        .filter((p) => p.type === "output_text")
        .map((p) => p.text)
        .join("");
    case "anthropic":
      return value.content
        ?.filter((p) => p.type === "text")
        .map((p) => p.text)
        .join("");
    case "gemini":
      return value.candidates?.[0]?.content?.parts
        ?.filter((p) => !p.thought)
        .map((p) => p.text)
        .join("");
    case "ollama":
      return value.message?.content;
    case "chat":
      return value.choices?.[0]?.message?.content;
  }
}

function streamPart(protocol: Protocol, event: Reply) {
  if (event.error || event.type === "error") throw Error();
  switch (protocol) {
    case "responses":
      if (
        event.type === "response.failed" ||
        event.type === "response.incomplete"
      )
        throw Error();
      return {
        part: event.type === "response.output_text.delta" ? event.delta : "",
        done: event.type === "response.completed",
      };
    case "anthropic":
      return {
        part:
          typeof event.delta === "object" && event.delta?.type === "text_delta"
            ? event.delta.text
            : "",
        done: event.type === "message_stop",
      };
    case "gemini":
      return {
        part: replyText(protocol, event),
        done: !!event.candidates?.[0]?.finishReason,
      };
    case "ollama":
      return { part: event.message?.content, done: event.done };
    case "chat":
      return {
        part: event.choices?.[0]?.delta?.content,
        done: !!event.choices?.[0]?.finish_reason,
      };
  }
}

export async function complete(
  config: Config,
  messages: Turn[],
  signal: AbortSignal,
  progress: (text: string) => void,
) {
  const { address, key, model, protocol } = config;
  const response = await request(
    "/api/chat",
    { address, key, model, protocol, messages },
    signal,
  );
  const body = response.body!;
  let text = "";
  const contentType = response.headers.get("content-type") ?? "";
  const ndjson = contentType.includes("ndjson");
  if (ndjson || contentType.includes("text/event-stream")) {
    const reader = body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "",
      finished = false;
    try {
      while (true) {
        const { done, value } = await reader.read();
        buffer += done ? "\n" : value;
        const lines = buffer.split("\n");
        buffer = lines.pop()!;
        for (const line of lines) {
          if (!ndjson && !line.startsWith("data:")) continue;
          const data = (ndjson ? line : line.slice(5)).trim();
          if (!data) continue;
          if (data === "[DONE]") {
            finished = true;
            break;
          }
          const { part, done: ended } = streamPart(protocol, JSON.parse(data));
          if (ended) finished = true;
          if (typeof part === "string" && part) {
            text += part;
            progress(text);
          }
        }
        if (finished || done) break;
      }
      if (!finished) throw Error();
    } catch {
      throw Error("响应中断或流式格式不兼容");
    } finally {
      await reader.cancel().catch(() => {});
    }
  } else {
    try {
      text = replyText(protocol, await response.json()) ?? "";
    } catch {
      throw Error("无法读取回答，请检查所选接口格式");
    }
  }
  if (typeof text !== "string" || !text.trim()) throw Error("模型未返回文本");
  return text;
}
