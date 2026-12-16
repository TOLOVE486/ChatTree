import type { Conversation } from "./model";
export const storageKey = "chattree.conversation.v1";
const invalid = (): never => {
  throw new Error("无效的 ChatTree v1 文件：请检查字段、层级和消息关联");
};
const object = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null;
const string = (v: unknown): v is string => typeof v === "string";
const nonempty = (v: unknown): v is string => string(v) && !!v.trim();
const date = (v: unknown) => string(v) && Number.isFinite(Date.parse(v));
const metadata = (v: Record<string, unknown>) =>
  nonempty(v.title) &&
  string(v.summary) &&
  Array.isArray(v.keywords) &&
  v.keywords.every(string);

export function parseConversation(json: string): Conversation {
  const v: unknown = JSON.parse(json);
  if (
    !object(v) ||
    v.schemaVersion !== 1 ||
    !nonempty(v.id) ||
    !Array.isArray(v.branches) ||
    !Array.isArray(v.segments)
  )
    return invalid();
  const ids = new Set<string>();
  function unique(id: unknown) {
    if (!nonempty(id) || ids.has(id)) return invalid();
    ids.add(id);
  }
  for (const b of v.branches) {
    if (
      !object(b) ||
      !metadata(b) ||
      ![0, 1, 2, 3].includes(Number(b.depth)) ||
      typeof b.depth !== "number" ||
      !date(b.createdAt) ||
      !date(b.updatedAt) ||
      !Array.isArray(b.messages)
    )
      return invalid();
    unique(b.id);
    for (const m of b.messages) {
      if (
        !object(m) ||
        (m.files !== undefined &&
          (!Array.isArray(m.files) ||
            !m.files.every(
              (f) =>
                object(f) &&
                nonempty(f.name) &&
                (f.data === undefined ||
                  (string(f.data) &&
                    /^data:(image\/(jpeg|png|webp|gif)|application\/octet-stream);base64,[A-Za-z0-9+\/=]+$/.test(
                      f.data,
                    ))),
            ))) ||
        m.branchId !== b.id ||
        !["assistant", "user"].includes(String(m.role)) ||
        typeof m.role !== "string" ||
        !nonempty(m.content) ||
        !date(m.createdAt)
      )
        return invalid();
      unique(m.id);
    }
  }
  // All branch and message fields have been checked. Validate cross-references before returning.
  const tree = v as unknown as Conversation;
  const byId = new Map(tree.branches.map((b) => [b.id, b]));
  if (
    tree.branches.filter((b) => b.depth === 0).length !== 1 ||
    !byId.has(tree.activeBranchId)
  )
    return invalid();
  for (const b of tree.branches) {
    if (!b.depth) {
      if (b.parentBranchId !== null || b.originMessageId !== null)
        return invalid();
    } else {
      const p = byId.get(b.parentBranchId!);
      if (
        !p ||
        p.depth + 1 !== b.depth ||
        !p.messages.some((m) => m.id === b.originMessageId)
      )
        return invalid();
    }
  }
  for (const s of v.segments) {
    if (!object(s) || !metadata(s) || !string(s.branchId)) return invalid();
    unique(s.id);
    const messages = byId.get(s.branchId)?.messages;
    if (!messages) return invalid();
    const start = messages.findIndex((m) => m.id === s.firstMessageId);
    if (
      start < 0 ||
      messages.findIndex((m) => m.id === s.lastMessageId) < start
    )
      return invalid();
  }
  const topics = new Map(tree.segments.map((s) => [s.id, s]));
  for (const b of tree.branches) {
    if (b.originSegmentId === undefined) continue;
    const s = topics.get(b.originSegmentId);
    if (!s || s.branchId !== b.parentBranchId) return invalid();
    const messages = byId.get(s.branchId)!.messages;
    const index = messages.findIndex((m) => m.id === b.originMessageId);
    if (
      index < messages.findIndex((m) => m.id === s.firstMessageId) ||
      index > messages.findIndex((m) => m.id === s.lastMessageId)
    )
      return invalid();
  }
  return tree;
}
export const serialize = (tree: Conversation) => JSON.stringify(tree, null, 2);
export function load(store: Pick<Storage, "getItem">) {
  const raw = store.getItem(storageKey);
  return raw === null ? null : parseConversation(raw);
}
export function save(store: Pick<Storage, "setItem">, tree: Conversation) {
  store.setItem(storageKey, serialize(tree));
}
