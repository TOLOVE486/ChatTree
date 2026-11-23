// In-process reference adapter for Skill hosts. The caller owns persistence and authentication.
import {
  branch,
  createBranch,
  main,
  select,
  search,
  type Conversation,
  type Hit,
} from "./model";
type Action =
  | {
      op: "create_branch";
      parentBranchId: string;
      originMessageId: string;
      title: string;
    }
  | { op: "switch_branch"; branchId: string }
  | { op: "return_main" | "return_parent" | "show_tree" }
  | { op: "summarize"; summary: string; keywords: string[] }
  | { op: "search"; query: string };
export interface Command {
  version: 1;
  requestId: string;
  conversationId: string;
  action: Action;
}
type Result =
  | { kind: "selection"; branchId: string }
  | {
      kind: "tree";
      nodes: Pick<
        Conversation["branches"][number],
        "id" | "parentBranchId" | "originMessageId" | "title" | "depth"
      >[];
    }
  | { kind: "matches"; hits: Hit[] }
  | {
      kind: "summary_draft";
      branchId: string;
      summary: string;
      keywords: string[];
    };
type Envelope = { version: 1; requestId: string; conversation: Conversation };
export type Response = Envelope &
  (
    | { ok: true; result: Result }
    | { ok: false; error: { code: "INVALID_COMMAND"; message: string } }
  );
export function execute(tree: Conversation, cmd: Command): Response {
  const envelope: Envelope = {
    version: 1,
    requestId: cmd.requestId,
    conversation: tree,
  };
  try {
    if (cmd.version !== 1 || !cmd.requestId || cmd.conversationId !== tree.id)
      throw new Error("命令版本或标识无效");
    const a = cmd.action,
      current = branch(tree, tree.activeBranchId);
    let next = tree,
      result: Result;
    switch (a.op) {
      case "create_branch":
        next = createBranch(tree, a.parentBranchId, a.originMessageId, a.title);
        break;
      case "return_main":
        next = select(tree, main(tree).id);
        break;
      case "return_parent":
        next = select(tree, current.parentBranchId ?? current.id);
        break;
      case "switch_branch":
        next = select(tree, a.branchId);
        break;
      case "search":
        return {
          ...envelope,
          ok: true,
          result: { kind: "matches", hits: search(tree, a.query) },
        };
      case "show_tree":
        result = {
          kind: "tree",
          nodes: tree.branches.map(
            ({ id, parentBranchId, originMessageId, title, depth }) => ({
              id,
              parentBranchId,
              originMessageId,
              title,
              depth,
            }),
          ),
        };
        return { ...envelope, ok: true, result };
      case "summarize":
        if (
          typeof a.summary !== "string" ||
          !Array.isArray(a.keywords) ||
          !a.keywords.every((k) => typeof k === "string")
        )
          throw new Error("摘要草稿字段无效");
        return {
          ...envelope,
          ok: true,
          result: {
            kind: "summary_draft",
            branchId: current.id,
            summary: a.summary,
            keywords: a.keywords,
          },
        };
      default:
        throw new Error("不支持的操作");
    }
    return {
      ...envelope,
      ok: true,
      conversation: next,
      result: { kind: "selection", branchId: next.activeBranchId },
    };
  } catch (e) {
    return {
      ...envelope,
      ok: false,
      error: {
        code: "INVALID_COMMAND",
        message: e instanceof Error ? e.message : "命令无效",
      },
    };
  }
}
