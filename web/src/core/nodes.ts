import {
  main,
  branch,
  addMessage,
  type Conversation,
  type Metadata,
  type Role,
  type Depth,
} from "./model";
import { parseConversation, serialize } from "./storage";
import { segmentFor } from "./layout";

export function emptyTree(title: string): Conversation {
  const id = crypto.randomUUID(),
    now = new Date().toISOString();
  return {
    schemaVersion: 1,
    id: crypto.randomUUID(),
    activeBranchId: id,
    segments: [],
    branches: [
      {
        id,
        title,
        depth: 0,
        summary: "",
        keywords: [],
        messages: [],
        createdAt: now,
        updatedAt: now,
        parentBranchId: null,
        originMessageId: null,
      },
    ],
  };
}
export function append(
  tree: Conversation,
  id: string,
  text: string,
  role: Role,
  topic?: string,
) {
  const next = addMessage(tree, id, text, role);
  const s = tree.segments.find((s) => s.id === topic && s.branchId === id);
  if (!s) return next;
  const messages = branch(next, id).messages;
  const last = messages.pop()!;
  messages.splice(
    messages.findIndex((m) => m.id === s.lastMessageId) + 1,
    0,
    last,
  );
  return {
    ...next,
    segments: tree.segments.map((t) =>
      t === s ? { ...s, lastMessageId: last.id } : t,
    ),
  };
}
// Keep original positions so an interval cannot cross an occupied topic.
export function availableMessages(tree: Conversation) {
  const root = main(tree);
  const positions = new Map(root.messages.map((m, i) => [m.id, i]));
  const changes = new Int32Array(root.messages.length + 1);
  for (const s of tree.segments) {
    if (s.branchId !== root.id) continue;
    changes[positions.get(s.firstMessageId)!]++;
    changes[positions.get(s.lastMessageId)! + 1]--;
  }
  let used = 0;
  return root.messages.flatMap((message, index) => {
    used += changes[index];
    return used ? [] : [{ message, index }];
  });
}
export function rangeEnds(
  options: ReturnType<typeof availableMessages>,
  first: string,
) {
  const start = options.findIndex((o) => o.message.id === first);
  if (start < 0) return [];
  let end = start + 1;
  while (
    end < options.length &&
    options[end].index === options[end - 1].index + 1
  )
    end++;
  return options.slice(start, end);
}

export function topic(
  tree: Conversation,
  meta: Metadata,
  before: string,
  source: string | [string, string],
) {
  const root = main(tree);
  const segments = tree.segments.slice();
  const index = before
    ? segments.findIndex((s) => s.id === before && s.branchId === root.id)
    : segments.length;
  if (index < 0) throw Error("插入位置不存在");
  let next = tree;
  if (typeof source === "string") {
    next = addMessage(tree, root.id, source);
    const messages = main(next).messages;
    const item = messages.pop()!;
    messages.splice(
      before
        ? messages.findIndex((m) => m.id === segments[index].firstMessageId)
        : messages.length,
      0,
      item,
    );
    source = [item.id, item.id];
  } else {
    const [first, last] = source;
    if (
      !rangeEnds(availableMessages(tree), first).some(
        (o) => o.message.id === last,
      )
    )
      throw Error("消息范围无效或已用于其他主题");
  }
  const id = crypto.randomUUID();
  segments.splice(index, 0, {
    ...meta,
    id,
    branchId: root.id,
    firstMessageId: source[0],
    lastMessageId: source[1],
  });
  return {
    tree: parseConversation(
      serialize({
        ...next,
        segments,
        activeBranchId: root.id,
        branches: next.branches.map((b) => {
          if (b.parentBranchId !== root.id || b.originSegmentId) return b;
          const old = segmentFor(tree, root.id, b.originMessageId!);
          return old ? { ...b, originSegmentId: old.id } : b;
        }),
      }),
    ),
    id,
  };
}
export function removeNode(tree: Conversation, id: string, keep: boolean) {
  const segment = tree.segments.find((s) => s.id === id);
  const node = branch(tree, segment?.branchId ?? id);
  if (!segment && !node.parentBranchId) throw Error("请从工作区删除整棵树");
  const affected = new Set<string>();
  if (segment) {
    for (const b of tree.branches)
      if (
        b.parentBranchId === node.id &&
        (b.originSegmentId ??
          segmentFor(tree, node.id, b.originMessageId!)?.id) === id
      )
        affected.add(b.id);
  } else affected.add(id);
  for (let i = 0; i < 3; i++)
    for (const b of tree.branches)
      if (affected.has(b.parentBranchId!)) affected.add(b.id);
  const fallback = segment ? node.id : node.parentBranchId!;
  const branches = tree.branches
    .filter((b) => !affected.has(b.id) || (keep && b.id !== id))
    .map((b) => {
      if (segment && b.originSegmentId === id)
        return { ...b, originSegmentId: undefined };
      if (segment || !affected.has(b.id)) return b;
      return {
        ...b,
        depth: (b.depth - 1) as Depth,
        ...(b.parentBranchId === id
          ? {
              parentBranchId: fallback,
              originMessageId: node.originMessageId,
              originSegmentId: node.originSegmentId,
            }
          : {}),
      };
    });
  const remaining = new Set(branches.map((b) => b.id));
  return parseConversation(
    serialize({
      ...tree,
      branches,
      activeBranchId: fallback,
      segments: tree.segments.filter(
        (s) => s.id !== id && remaining.has(s.branchId),
      ),
    }),
  );
}
