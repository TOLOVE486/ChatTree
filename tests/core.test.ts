import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  main,
  branch,
  addMessage,
  createBranch,
  select,
  search,
  edit,
  type Conversation,
} from "../web/src/core/model";
import {
  parseConversation,
  serialize,
  load,
  save,
} from "../web/src/core/storage";
import { layout, segmentFor } from "../web/src/core/layout";
function fixture() {
  return parseConversation(
    readFileSync(
      new URL("../examples/java-practice-exam.json", import.meta.url),
      "utf8",
    ),
  );
}
function child(t: Conversation, id = t.activeBranchId) {
  return createBranch(t, id, branch(t, id).messages[0].id, "手动支线");
}
for (const [i, parent] of ["exam", "constructor", "super"].entries()) {
  test("从 depth " + i + " 创建下一级，不改动来源", () => {
    const t = fixture(),
      before = serialize(t),
      out = child(t, parent),
      b = branch(out, out.activeBranchId);
    assert.equal(b.depth, i + 1);
    assert.equal(b.parentBranchId, parent);
    assert.equal(b.originMessageId, branch(t, parent).messages[0].id);
    assert.deepEqual(b.messages, []);
    assert.equal(serialize(t), before);
  });
}
test("禁止第四级和跨分支消息起点", () => {
  assert.throws(() => child(fixture(), "this"), /三级/);
  assert.throws(
    () => createBranch(fixture(), "exam", "poly-m1", "支线"),
    /父分支/,
  );
});
test("三级可以持续追加消息", () => {
  let t = fixture();
  for (let i = 0; i < 1000; i++) t = addMessage(t, "this", "message " + i);
  assert.equal(branch(t, "this").messages.length, 1002);
  assert.equal(branch(t, "this").depth, 3);
});
test("同级可继续并列，布局无重叠", () => {
  let t = fixture();
  for (let i = 0; i < 70; i++) t = child(t, "exam");
  const cards = layout(t, new Set());
  assert.equal(t.branches.filter((b) => b.depth === 1).length, 72);
  for (const [i, c] of cards.entries())
    for (const other of cards.slice(i + 1))
      assert.ok(
        Math.abs(c.x - other.x) >= 178 || Math.abs(c.y - other.y) >= 80,
      );
});
test("切换不串消息，元数据可独立修改", () => {
  const t = fixture(),
    next = addMessage(select(t, "poly"), "poly", "独立记录");
  assert.deepEqual(main(select(next, "exam")).messages, main(t).messages);
  assert.equal(branch(next, "poly").messages.at(-1)?.content, "独立记录");
  assert.equal(
    branch(
      edit(next, "poly", {
        title: "标题",
        summary: "自定义",
        keywords: ["词"],
      }),
      "poly",
    ).summary,
    "自定义",
  );
});
test("序列化与存储往返保留当前分支和全部内容", () => {
  const t = select(fixture(), "this"),
    cache = new Map<string, string>();
  save({ setItem: (k, v) => cache.set(k, v) }, t);
  assert.deepEqual(load({ getItem: (k) => cache.get(k) ?? null }), t);
  assert.deepEqual(parseConversation(serialize(t)), t);
});
test("正文和元数据结果定位到真实分支、消息和主题", () => {
  const t = fixture();
  const [hit] = search(t, "关键字可以");
  assert.equal(hit.branchId, "exam");
  assert.equal(segmentFor(t, hit.branchId, hit.messageId)?.id, "q1");
  for (const query of ["继承与多态", "区分引用类型", "动态绑定"])
    assert.ok(search(t, query).some((h) => h.branchId === "poly"));
  assert.ok(search(t, "实现图形面积计算").some((h) => h.segmentId === "q3"));
  assert.ok(!layout(t, new Set(["constructor"])).some((c) => c.id === "this"));
});
test("导入拒绝孤立父节点、错误深度、跨支线起点、循环、悬空范围和重复 ID", () => {
  const mutations: ((t: Conversation) => void)[] = [
    (t) => {
      t.branches = t.branches.filter((b) => b.id !== "constructor");
    },
    (t) => {
      branch(t, "super").depth = 3;
    },
    (t) => {
      branch(t, "poly").originMessageId = "super-m1";
    },
    (t) => {
      branch(t, "poly").parentBranchId = "poly";
    },
    (t) => {
      t.segments[0].lastMessageId = "missing";
    },
    (t) => {
      t.segments[0].id = "exam";
    },
    (t) => {
      branch(t, "poly").messages[0].branchId = "exam";
    },
    (t) => {
      t.activeBranchId = "missing";
    },
  ];
  for (const mutate of mutations) {
    const t = fixture();
    mutate(t);
    assert.throws(() => parseConversation(serialize(t)));
  }
});
import { execute, type Command } from "../web/src/core/protocol";
test("Skill v1 七种指令与错误响应", () => {
  const start = fixture();
  const run = (action: Command["action"], tree = start) =>
    execute(tree, {
      version: 1,
      requestId: "r1",
      conversationId: tree.id,
      action,
    });
  const child = run({
    op: "create_branch",
    parentBranchId: "exam",
    originMessageId: "exam-m3",
    title: "追问",
  });
  assert.ok(child.ok);
  for (const op of ["return_main", "return_parent"] as const)
    assert.equal(
      run({ op }, child.conversation).conversation.activeBranchId,
      "exam",
    );
  assert.equal(
    run({ op: "switch_branch", branchId: "this" }).conversation.activeBranchId,
    "this",
  );
  for (const [op, kind] of [
    ["show_tree", "tree"],
    ["search", "matches"],
    ["summarize", "summary_draft"],
  ] as const) {
    const out = run({ op, query: "Java", summary: "草稿", keywords: ["Java"] });
    assert.ok(out.ok);
    assert.equal(out.result.kind, kind);
    assert.equal(out.conversation, start);
  }
  const failure = run({
    op: "create_branch",
    parentBranchId: "this",
    originMessageId: "this-m1",
    title: "失败",
  });
  assert.equal(failure.ok, false);
  assert.equal(failure.conversation, start);
});
