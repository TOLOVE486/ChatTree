import { branch, type Conversation, type Role } from "./model";
export type Config = { address: string; model: string; key: string };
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

export async function complete(
  config: Config,
  messages: Turn[],
  signal: AbortSignal,
  progress: (text: string) => void,
) {
  let response: Response;
  try {
    response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...config, messages }),
      signal,
    });
  } catch {
    throw Error("无法连接本地 ChatTree 服务");
  }
  const errors: Record<number, string> = {
    400: "请检查地址、模型名及请求参数",
    401: "请检查 API Key",
    403: "请检查访问权限并使用本机地址启动",
    404: "请检查接口路径和模型名称",
    413: "上下文过长",
    429: "请求过多或余额不足",
    502: "无法连接模型服务，请检查地址和网络",
    504: "生成超时",
  };
  if (!response.ok || !response.body)
    throw Error(
      "请求失败 " +
        response.status +
        " · " +
        (errors[response.status] ?? "请检查服务状态"),
    );
  let text = "";
  if (response.headers.get("content-type")?.includes("text/event-stream")) {
    const reader = response.body
      .pipeThrough(new TextDecoderStream())
      .getReader();
    let buffer = "",
      finished = false;
    try {
      while (true) {
        const { done, value } = await reader.read();
        buffer += done ? "\n" : value;
        const lines = buffer.split("\n");
        buffer = lines.pop()!;
        for (const line of lines) {
          if (!line.startsWith("data:")) continue;
          const data = line.slice(5).trim();
          if (!data) continue;
          if (data === "[DONE]") {
            finished = true;
            break;
          }
          const event = JSON.parse(data);
          if (event.error) throw Error();
          const choice = event.choices?.[0];
          if (choice?.finish_reason) finished = true;
          const part = choice?.delta?.content;
          if (typeof part === "string") {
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
      text = (await response.json()).choices[0].message.content;
    } catch {
      throw Error("需要 OpenAI Chat Completions 兼容接口");
    }
  }
  if (typeof text !== "string" || !text.trim()) throw Error("模型未返回文本");
  return text;
}
