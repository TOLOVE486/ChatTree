export type Depth = 0 | 1 | 2 | 3;
export type Role = "user" | "assistant";
export interface Metadata {
  title: string;
  summary: string;
  keywords: string[];
}
export interface Message {
  files?: { name: string; data?: string }[];
  id: string;
  branchId: string;
  role: Role;
  content: string;
  createdAt: string;
}
export interface Branch extends Metadata {
  id: string;
  parentBranchId: string | null;
  originMessageId: string | null;
  originSegmentId?: string;
  depth: Depth;
  messages: Message[];
  createdAt: string;
  updatedAt: string;
}
export interface Segment extends Metadata {
  id: string;
  branchId: string;
  firstMessageId: string;
  lastMessageId: string;
}
export interface Conversation {
  schemaVersion: 1;
  id: string;
  activeBranchId: string;
  branches: Branch[];
  segments: Segment[];
}
// Future adapters can resolve ancestor context without copying messages into a branch.
export type ContextProvider = (
  tree: Conversation,
  branchId: string,
) => readonly Message[];
export const main = (tree: Conversation) =>
  tree.branches.find((b) => b.depth === 0)!;
export function branch(tree: Conversation, id: string) {
  const found = tree.branches.find((b) => b.id === id);
  if (!found) throw new Error("分支不存在");
  return found;
}
export function select(tree: Conversation, id: string): Conversation {
  branch(tree, id);
  return { ...tree, activeBranchId: id };
}
function replace(tree: Conversation, next: Branch): Conversation {
  return {
    ...tree,
    branches: tree.branches.map((b) => (b.id === next.id ? next : b)),
  };
}
export function edit(tree: Conversation, id: string, metadata: Metadata) {
  if (!metadata.title.trim()) throw new Error("请输入标题");
  return replace(tree, {
    ...branch(tree, id),
    title: metadata.title.trim(),
    summary: metadata.summary,
    keywords: [...metadata.keywords],
    updatedAt: new Date().toISOString(),
  });
}
export function addMessage(
  tree: Conversation,
  id: string,
  content: string,
  role: Role = "user",
) {
  const b = branch(tree, id);
  if (!content.trim()) throw new Error("请输入消息");
  const createdAt = new Date().toISOString();
  return replace(tree, {
    ...b,
    updatedAt: createdAt,
    messages: [
      ...b.messages,
      {
        id: crypto.randomUUID(),
        branchId: id,
        role,
        content: content.trim(),
        createdAt,
      },
    ],
  });
}
export function createBranch(
  tree: Conversation,
  parentId: string,
  origin: string,
  title: string,
): Conversation {
  const parent = branch(tree, parentId);
  if (parent.depth >= 3) throw new Error("已达三级支线上限，仍可继续添加消息");
  if (!parent.messages.some((m) => m.id === origin))
    throw new Error("起点必须是父分支中的消息");
  if (!title.trim()) throw new Error("请输入标题");
  const id = crypto.randomUUID(),
    now = new Date().toISOString();
  return {
    ...tree,
    activeBranchId: id,
    branches: [
      ...tree.branches,
      {
        id,
        parentBranchId: parentId,
        originMessageId: origin,
        depth: (parent.depth + 1) as Depth,
        title: title.trim(),
        summary: "",
        keywords: [],
        messages: [],
        createdAt: now,
        updatedAt: now,
      },
    ],
  };
}
export interface Hit {
  branchId: string;
  segmentId?: string;
  messageId?: string;
  label: string;
  kind: string;
}
export function search(tree: Conversation, query: string): Hit[] {
  const q = query.trim().toLocaleLowerCase();
  if (!q) return [];
  const matches = (s: string) => s.toLocaleLowerCase().includes(q);
  const metadata = (m: Metadata) =>
    [m.title, m.summary, ...m.keywords].some(matches);
  const hits: Hit[] = [];
  for (const b of tree.branches) {
    if (metadata(b))
      hits.push({ branchId: b.id, label: b.title, kind: "分支" });
    for (const m of b.messages)
      if (matches(m.content))
        hits.push({
          branchId: b.id,
          messageId: m.id,
          label: m.content,
          kind: "消息",
        });
  }
  for (const s of tree.segments)
    if (metadata(s))
      hits.push({
        branchId: s.branchId,
        segmentId: s.id,
        messageId: s.firstMessageId,
        label: s.title,
        kind: "主题",
      });
  return hits;
}
