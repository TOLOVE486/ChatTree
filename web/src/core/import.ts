import type JSZip from "jszip";
import { emptyTree } from "./nodes";
import { main, type Message } from "./model";
import { parseConversation, serialize } from "./storage";

export function paste(text: string) {
  const tree = emptyTree(text.trim().split("\n")[0].slice(0, 60));
  const root = main(tree);
  for (const chunk of text
    .trim()
    .split(/(?=^(?:用户|助手|ChatGPT|User|Assistant|You)[：:])/im)) {
    const label = chunk.match(
      /^(用户|助手|ChatGPT|User|Assistant|You)[：:]\s*/i,
    );
    const content = chunk.slice(label?.[0].length).trim();
    if (content)
      root.messages.push({
        id: crypto.randomUUID(),
        branchId: root.id,
        content,
        createdAt: root.createdAt,
        role: /^(助手|ChatGPT|Assistant)$/i.test(label?.[1] ?? "")
          ? "assistant"
          : "user",
      });
  }
  if (!root.messages.length) throw Error("请粘贴聊天内容");
  return tree;
}

type Asset = {
  id?: string;
  name?: string;
  asset_pointer?: string;
  text?: string;
};
type Entry = {
  parent?: string;
  message?: {
    author?: { role: string };
    metadata?: {
      attachments?: Asset[];
      is_visually_hidden_from_conversation?: boolean;
    };
    create_time?: number;
    content?: { parts?: (string | Asset)[]; text?: string };
  };
};
type Chat = {
  mapping: Record<string, Entry>;
  title?: string;
  current_node?: string;
};

async function attachment(a: Asset, zip?: JSZip) {
  const key = (a.asset_pointer || a.id || "").split("/").pop();
  const name = a.name || key || "附件";
  const entry =
    zip &&
    Object.values(zip.files).find((f) => {
      const file = f.name.split("/").pop()!;
      return (
        !f.dir &&
        (key
          ? file === key ||
            file.startsWith(key + "-") ||
            file.startsWith(key + ".") ||
            file.startsWith(key + "_")
          : file === name)
      );
    });
  if (!entry) return { name };
  const bytes = await entry.async("uint8array");
  const sig = String.fromCharCode(...bytes.slice(0, 12));
  const mime = sig.startsWith("\x89PNG")
    ? "image/png"
    : sig.startsWith("\xff\xd8\xff")
      ? "image/jpeg"
      : sig.startsWith("GIF8")
        ? "image/gif"
        : sig.slice(8) === "WEBP"
          ? "image/webp"
          : "application/octet-stream";
  return {
    name: a.name || entry.name.split("/").pop()!,
    data: "data:" + mime + ";base64," + (await entry.async("base64")),
  };
}

async function convert(chat: Chat, leaf: string, title: string, zip?: JSZip) {
  const tree = emptyTree(title),
    root = main(tree),
    seen = new Set<string>();
  let key: string | undefined = leaf;
  while (key) {
    if (seen.has(key) || !Object.hasOwn(chat.mapping, key))
      throw Error("聊天路径不完整或存在循环");
    seen.add(key);
    const item: Entry = chat.mapping[key];
    key = item.parent;
    const m = item.message,
      role = m?.author?.role;
    if (
      !m ||
      m.metadata?.is_visually_hidden_from_conversation ||
      !(role === "user" || role === "assistant" || role === "tool")
    )
      continue;
    const parts = m.content?.parts ?? [];
    const content =
      parts
        .map((p) => (typeof p === "string" ? p : p?.text))
        .filter(Boolean)
        .join("\n") ||
      m.content?.text ||
      "";
    const assets = [
      ...parts.filter(
        (p): p is Asset => typeof p === "object" && !!p?.asset_pointer,
      ),
      ...(m.metadata?.attachments ?? []),
    ];
    const files: Message["files"] = [];
    const ids = new Set<string>();
    for (const a of assets) {
      const id = a.asset_pointer?.split("/").pop() || a.id || a.name;
      if (id && !ids.has(id)) {
        files.push(await attachment(a, zip));
        ids.add(id);
      }
    }
    if ((!content.trim() || role === "tool") && !files.length) continue;
    root.messages.push({
      id: crypto.randomUUID(),
      branchId: root.id,
      role: role === "tool" ? "assistant" : role,
      content:
        content.trim() && role !== "tool"
          ? content
          : files.map((f) => f.name).join(", "),
      createdAt:
        typeof m.create_time === "number"
          ? new Date(m.create_time * 1000).toISOString()
          : root.createdAt,
      ...(files.length ? { files } : {}),
    });
  }
  root.messages.reverse();
  if (!root.messages.length) throw Error(title + " 没有可读取的对话消息");
  return parseConversation(serialize(tree));
}

export async function choices(file: File) {
  const zip = /\.zip$/i.test(file.name)
    ? await (await import("jszip")).default.loadAsync(await file.arrayBuffer())
    : undefined;
  const docs = zip
    ? await Promise.all(
        zip
          .file(/(^|\/)conversations(?:[-_]\d+)?\.json$/i)
          .map((f) => f.async("string")),
      )
    : [await file.text()];
  const rows = docs.flatMap((d) => JSON.parse(d));
  if (!rows.length) throw Error("未找到 conversations.json 中的聊天记录");
  return rows.flatMap((row) => {
    if (row?.schemaVersion === 1) {
      const tree = parseConversation(JSON.stringify(row));
      return [{ title: main(tree).title, read: async () => tree }];
    }
    const chat: Chat = row;
    if (!chat?.mapping) throw Error("无法识别聊天格式");
    const parents = new Set(Object.values(chat.mapping).map((n) => n.parent));
    const leaves = Object.keys(chat.mapping).filter((k) => !parents.has(k));
    if (chat.current_node) leaves.unshift(chat.current_node);
    if (!leaves.length) throw Error("无有效聊天路径");
    return [...new Set(leaves)].map((leaf, i) => {
      const title =
        (chat.title?.trim() || "未命名对话") + (i ? " · 其他路径 " + i : "");
      return { title, read: () => convert(chat, leaf, title, zip) };
    });
  });
}
