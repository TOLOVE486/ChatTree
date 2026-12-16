import { main, type Conversation } from "./model";
export interface Card {
  id: string;
  branchId: string;
  segmentId?: string;
  title: string;
  detail: string;
  depth: number;
  x: number;
  y: number;
  side: number;
  parent?: string;
  connector: "side" | "down";
  collapsible: boolean;
}
export function segmentFor(
  tree: Conversation,
  branchId: string,
  messageId?: string,
) {
  if (!messageId) return;
  const b = tree.branches.find((b) => b.id === branchId)!;
  const i = b.messages.findIndex((m) => m.id === messageId);
  return tree.segments.find(
    (s) =>
      s.branchId === branchId &&
      i >= b.messages.findIndex((m) => m.id === s.firstMessageId) &&
      i <= b.messages.findIndex((m) => m.id === s.lastMessageId),
  );
}
// Each side consumes disjoint vertical slots. The trunk reserves the larger of its two subtrees.
export function layout(
  tree: Conversation,
  folded: ReadonlySet<string>,
): Card[] {
  const cards: Card[] = [];
  const root = main(tree);
  const byId = new Map(tree.branches.map((b) => [b.id, b]));
  const descendants = new Map<string, typeof tree.branches>();
  const topics = new Map<string, typeof tree.segments>();
  function push<T>(map: Map<string, T[]>, key: string, value: T) {
    const items = map.get(key);
    if (items) items.push(value);
    else map.set(key, [value]);
  }
  for (const b of tree.branches)
    if (b.parentBranchId) push(descendants, b.parentBranchId, b);
  for (const s of tree.segments) push(topics, s.branchId, s);
  function visit(
    id: string,
    x: number,
    y: number,
    side: number,
    parent?: string,
    connector: Card["connector"] = "down",
  ): number {
    const b = byId.get(id)!;
    const children = descendants.get(id) ?? [];
    const segments = topics.get(id) ?? [];
    const card: Card = {
      id,
      branchId: id,
      title: b.title,
      detail: b.summary || b.messages.length + " 条消息",
      depth: b.depth,
      x,
      y,
      side,
      parent,
      connector,
      collapsible: !!(children.length || segments.length),
    };
    cards.push(card);
    if (folded.has(id)) return y + 110;
    let next = y + 110,
      prior = id,
      sibling = 0;
    const groups = new Map<string, typeof children>();
    for (const c of children) {
      const anchor =
        c.originSegmentId ?? segmentFor(tree, id, c.originMessageId!)?.id ?? id;
      push(groups, anchor, c);
    }
    const reserved = [y, y];
    function placeChildren(anchor: string, row: number) {
      const ends = reserved;
      for (const c of groups.get(anchor) ?? []) {
        const direction = side || (sibling++ % 2 === 0 ? -1 : 1);
        const lane = direction === -1 ? 0 : 1;
        const top = side
          ? Math.max(next, ends[lane])
          : Math.max(row, ends[lane]);
        ends[lane] = visit(
          c.id,
          x + direction * (side ? 28 : 228),
          top,
          direction,
          anchor,
          side ? "down" : "side",
        );
      }
      if (side) next = Math.max(next, ...ends);
    }
    placeChildren(id, y);
    for (const s of segments) {
      const row = next;
      cards.push({
        ...card,
        id: s.id,
        title: s.title,
        detail: s.summary,
        segmentId: s.id,
        parent: prior,
        y: row,
        connector: "down",
        collapsible: groups.has(s.id),
      });
      prior = s.id;
      next += 110;
      if (!folded.has(prior)) placeChildren(prior, row);
    }
    return Math.max(next, ...reserved);
  }
  visit(root.id, 0, 0, 0);
  return cards;
}
