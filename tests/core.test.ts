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

import { topic, append, removeNode } from "../web/src/core/nodes";
import { choices, paste } from "../web/src/core/import";
const meta = { title: "新增主题", summary: "主题摘要", keywords: ["主题"] };
test("主线连续新增 101 个节点与中间插入，主题内追加消息", () => {
  const original = fixture();
  let tree = original;
  for (let i = 0; i < 101; i++) tree = topic(tree, meta, "", "内容" + i).tree;
  assert.equal(tree.segments.length, 104);
  const added = topic(tree, meta, "q2", "中间插入");
  tree = append(added.tree, "exam", "回答", "assistant", added.id);
  assert.equal(tree.segments[1].id, added.id);
  assert.deepEqual(
    main(tree)
      .messages.slice(2, 4)
      .map((m) => m.content),
    ["中间插入", "回答"],
  );
  assert.equal(
    layout(tree, new Set()).find((c) => c.id === added.id)?.depth,
    0,
  );
  assert.equal(branch(tree, "constructor").originMessageId, "exam-m3");
  assert.equal(main(original).messages.length, 6);
  assert.throws(() => topic(tree, meta, "", ["exam-m3", "exam-m1"]));
});
test("重复主题范围保留原锚点，删除可提升子支线或移除子树", () => {
  const tree = fixture();
  assert.throws(() => topic(tree, meta, "q2", ["exam-m3", "exam-m4"]));
  // Older backups may contain overlapping ranges.
  tree.segments.unshift({ ...tree.segments[1], id: "older" });
  assert.equal(
    layout(tree, new Set()).find((c) => c.id === "constructor")?.parent,
    "q2",
  );
  const kept = removeNode(tree, "constructor", true);
  assert.equal(branch(kept, "super").depth, 1);
  assert.equal(branch(kept, "super").originMessageId, "exam-m3");
  assert.equal(branch(kept, "this").depth, 2);
  assert.equal(removeNode(tree, "q2", false).branches.length, 1);
  const detached = removeNode(tree, "q2", true);
  assert.equal(detached.branches.length, 5);
  assert.deepEqual(main(detached).messages, main(tree).messages);
  assert.throws(() => removeNode(tree, "exam", true));
  branch(tree, "constructor").originSegmentId = "q3";
  assert.throws(() => parseConversation(serialize(tree)));
});
test("粘贴与 ChatGPT 多路径、缺失附件、循环校验", async () => {
  assert.deepEqual(
    main(paste("用户：问题\n助手：回答")).messages.map((m) => m.role),
    ["user", "assistant"],
  );
  const mapping = {
    a: {
      message: {
        author: { role: "user" },
        content: {
          parts: ["问题", { asset_pointer: "file-service://file-x" }],
        },
      },
    },
    b: {
      parent: "a",
      message: { author: { role: "assistant" }, content: { parts: ["回答"] } },
    },
    c: {
      parent: "a",
      message: { author: { role: "assistant" }, content: { parts: ["其他"] } },
    },
  };
  const list = await choices(
    new File(
      [JSON.stringify([{ mapping, current_node: "c" }])],
      "conversations.json",
    ),
  );
  assert.equal(list.length, 2);
  const tree = await list[0].read();
  assert.equal(main(tree).messages[1].content, "其他");
  assert.deepEqual(main(tree).messages[0].files, [{ name: "file-x" }]);
  mapping.c.parent = "c";
  const broken = await choices(
    new File([JSON.stringify({ mapping, current_node: "c" })], "c.json"),
  );
  await assert.rejects(broken[0].read());
  main(tree).messages[0].files![0].data = "https://example.com/x";
  assert.throws(() => parseConversation(serialize(tree)));
});

import { contextFor } from "../web/src/core/chat";
test("三级支线只继承各祖先截至分叉点的文本", () => {
  const tree = fixture();
  const expected = [];
  let node = branch(tree, "this");
  let end = node.messages.at(-1)!.id;
  const last = end;
  while (true) {
    expected.unshift(
      ...node.messages
        .slice(0, node.messages.findIndex((m) => m.id === end) + 1)
        .map(({ role, content }) => ({ role, content })),
    );
    if (!node.parentBranchId) break;
    end = node.originMessageId!;
    node = branch(tree, node.parentBranchId);
  }
  assert.deepEqual(contextFor(tree, "this", last), expected);
  assert.throws(() => contextFor(tree, "this", "exam-m1"));
});
