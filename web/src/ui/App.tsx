import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  GitFork,
  Network,
  GitBranch,
  MessagesSquare,
  Layers3,
  ChevronRight,
  HardDrive,
  PanelRight,
  Pencil,
  CornerUpLeft,
  Send,
  Bot,
  UserRound,
  X,
  Plus,
  ListTree,
  Check,
  BookOpen,
} from "lucide-react";
import example from "../../../examples/java-practice-exam.json";
import {
  addMessage,
  branch,
  createBranch,
  edit,
  main,
  select,
  type Role,
} from "../core/model";
import { parseConversation, serialize, load, save } from "../core/storage";
import { segmentFor, type Card } from "../core/layout";
import { SearchBox } from "./SearchBox";
import { TreeMap } from "./Map";

function initial() {
  const sample = parseConversation(JSON.stringify(example));
  try {
    return { tree: load(localStorage) ?? sample, problem: "" };
  } catch {
    return {
      tree: sample,
      problem:
        "无法读取本地数据。当前显示示例，原存档保留。请导入有效文件以恢复保存。",
    };
  }
}
function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} onCancel={close}>
      <header>
        <h2>{title}</h2>
        <button className="icon" onClick={close} aria-label="关闭">
          <X />
        </button>
      </header>
      {children}
    </dialog>
  );
}
export default function App() {
  const [boot] = useState(initial),
    [tree, setTree] = useState(boot.tree);
  const [issue, setIssue] = useState(boot.problem),
    [blocked, setBlocked] = useState(!!boot.problem);
  const [folded, setFolded] = useState(new Set<string>()),
    [focus, setFocus] = useState(tree.activeBranchId),
    [locate, setLocate] = useState(0);
  const [target, setTarget] = useState(""),
    [tab, setTab] = useState<"chat" | "info">("chat"),
    [modal, setModal] = useState<"create" | "edit" | null>(null);
  const [origin, setOrigin] = useState(""),
    [draft, setDraft] = useState(""),
    [role, setRole] = useState<Role>("user");
  const importer = useRef<HTMLInputElement>(null),
    end = useRef<HTMLDivElement>(null);
  const current = branch(tree, tree.activeBranchId),
    root = main(tree);
  const activeSegment = tree.segments.find((s) => s.id === focus);
  const lineage: (typeof current)[] = [];
  let ancestor = current;
  while (ancestor.parentBranchId) {
    ancestor = branch(tree, ancestor.parentBranchId);
    lineage.unshift(ancestor);
  }
  useEffect(() => {
    if (blocked) return;
    try {
      save(localStorage, tree);
    } catch {
      setIssue("本地保存失败。请导出 JSON 备份当前数据。");
    }
  }, [tree, blocked]);
  useEffect(() => {
    if (target)
      document
        .getElementById("message-" + target)
        ?.scrollIntoView({ block: "nearest" });
  }, [target, locate, focus, tab]);
  function go(id: string, segment?: string, message?: string, center = false) {
    const newFocus =
      segment ??
      (message ? segmentFor(tree, id, message)?.id : undefined) ??
      id;
    setTree((t) => select(t, id));
    setFocus(newFocus);
    setTarget(message ?? "");
    setTab("chat");
    setDraft("");
    setRole("user");
    setFolded((old) => {
      const next = new Set(old);
      let b = branch(tree, id);
      if (newFocus !== id) next.delete(id);
      while (b.parentBranchId) {
        next.delete(b.parentBranchId);
        b = branch(tree, b.parentBranchId);
      }
      return next;
    });
    if (center) setLocate((n) => n + 1);
  }
  function choose(c: Card) {
    const s = tree.segments.find((s) => s.id === c.segmentId);
    go(c.branchId, c.segmentId, s?.firstMessageId);
  }
  function openCreate(message?: string) {
    setOrigin(message ?? target ?? "");
    setModal("create");
  }
  function download() {
    const url = URL.createObjectURL(
      new Blob([serialize(tree)], { type: "application/json" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "chattree.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function importFile(file: File) {
    try {
      const imported = parseConversation(await file.text());
      if (
        !window.confirm("用此文件替换当前对话树？需要保留现有内容时请先导出。")
      )
        return;
      setTree(imported);
      setFocus(imported.activeBranchId);
      setFolded(new Set());
      setLocate(0);
      setTarget("");
      setDraft("");
      setModal(null);
      setTab("chat");
      setBlocked(false);
      setIssue("");
    } catch (e) {
      setIssue(
        "导入失败：" + (e instanceof Error ? e.message : "无法读取文件"),
      );
    }
  }
  const count = tree.branches.reduce((n, b) => n + b.messages.length, 0);
  return (
    <>
      <header className="topbar">
        <div className="brand">
          <span className="logo">
            <GitFork size={24} />
          </span>
          ChatTree
        </div>
        <div className="separator" />
        <span className="workspace-label">个人工作区</span>
        <div className="spacer" />
        <SearchBox
          tree={tree}
          go={(h) => go(h.branchId, h.segmentId, h.messageId, true)}
        />
        <div className="avatar" title="本地工作区">
          <UserRound size={18} />
        </div>
      </header>
      <main>
        <div className="crumb">
          <Network size={14} /> 工作区 <ChevronRight size={13} />{" "}
          <b>对话图谱</b>
        </div>
        <div className="hero">
          <div>
            <div className="eyebrow">
              <i />
              CONVERSATION ATLAS
            </div>
            <h1>{root.title}</h1>
            <div className="stats">
              <span>
                <GitBranch />
                {tree.branches.length - 1} 条支线
              </span>
              <i />
              <span>
                <MessagesSquare />
                {count} 条消息
              </span>
              <i />
              <span>
                <Layers3 />
                {tree.branches.reduce((d, b) => Math.max(d, b.depth), 0)} 层深度
              </span>
            </div>
          </div>
          <div className="actions">
            <button onClick={() => importer.current?.click()}>
              <ArrowUpFromLine />
              导入 JSON
            </button>
            <button className="primary" onClick={download}>
              <ArrowDownToLine />
              导出 JSON
            </button>
            <input
              hidden
              type="file"
              accept=".json,application/json"
              ref={importer}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void importFile(f);
                e.target.value = "";
              }}
            />
          </div>
        </div>
        {issue && (
          <div role="alert" className="notice">
            {issue}
            <button onClick={() => setIssue("")} aria-label="关闭提示">
              <X size={15} />
            </button>
          </div>
        )}
        <div className="workspace">
          <TreeMap
            tree={tree}
            focus={focus}
            locate={locate}
            folded={folded}
            choose={choose}
            toggle={(id) =>
              setFolded((old) => {
                const n = new Set(old);
                if (n.has(id)) n.delete(id);
                else n.add(id);
                return n;
              })
            }
          />
          <section className="inspector panel">
            <div className="panel-title">
              <span>
                <PanelRight />
                节点详情
              </span>
              <button
                className="icon"
                aria-label="编辑节点资料"
                onClick={() => setModal("edit")}
              >
                <Pencil size={16} />
              </button>
            </div>
            <div className="detail-head">
              <div className={"level level" + current.depth}>
                <i />
                {current.depth ? "第 " + current.depth + " 级支线" : "主线"}
                <span> / DEPTH {current.depth}</span>
              </div>
              <h2>{current.title}</h2>
              <p>{current.summary || "尚未填写摘要"}</p>
              <div className="tags">
                {current.keywords.map((k, i) => (
                  <span key={i}># {k}</span>
                ))}
              </div>
              {current.depth > 0 && (
                <div className="nav-row">
                  <button
                    onClick={() =>
                      go(
                        current.parentBranchId!,
                        undefined,
                        current.originMessageId!,
                        true,
                      )
                    }
                  >
                    <CornerUpLeft size={13} />
                    上一级
                  </button>
                  <button
                    onClick={() => go(root.id, undefined, undefined, true)}
                  >
                    返回主线
                  </button>
                </div>
              )}
            </div>
            <div className="tabs">
              <button
                className={tab === "chat" ? "active" : ""}
                onClick={() => setTab("chat")}
              >
                <MessagesSquare />
                对话记录 <em>{current.messages.length}</em>
              </button>
              <button
                className={tab === "info" ? "active" : ""}
                onClick={() => setTab("info")}
              >
                <ListTree />
                节点信息
              </button>
            </div>
            {tab === "chat" ? (
              <>
                <div className="history" key={current.id}>
                  {!current.messages.length && (
                    <p className="empty">在下方输入这条支线的第一条消息。</p>
                  )}
                  {current.messages.map((m) => (
                    <article
                      id={"message-" + m.id}
                      className={m.id === target ? "highlight" : ""}
                      key={m.id}
                    >
                      <div className={"speaker " + m.role}>
                        {m.role === "user" ? (
                          <UserRound size={14} />
                        ) : (
                          <Bot size={14} />
                        )}
                      </div>
                      <div className="message">
                        <div className="byline">
                          <b>{m.role === "user" ? "用户" : "助手"}</b>
                          <small>
                            {new Date(m.createdAt).toLocaleTimeString("zh-CN", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </small>
                          <button
                            disabled={current.depth === 3}
                            aria-label="从这条消息创建支线"
                            title="从这条消息创建支线"
                            onClick={() => openCreate(m.id)}
                          >
                            <GitBranch size={14} />
                          </button>
                        </div>
                        <p>{m.content}</p>
                      </div>
                    </article>
                  ))}
                  <div ref={end} />
                </div>
                <div className="composer">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!draft.trim()) return;
                      setTree(addMessage(tree, current.id, draft, role));
                      setDraft("");
                      requestAnimationFrame(() =>
                        end.current?.scrollIntoView({ block: "nearest" }),
                      );
                    }}
                  >
                    <textarea
                      aria-label="模拟消息"
                      placeholder="写一条模拟消息…"
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                    />
                    <div>
                      <select
                        aria-label="消息角色"
                        value={role}
                        onChange={(e) => setRole(e.target.value as Role)}
                      >
                        <option value="user">用户消息</option>
                        <option value="assistant">模拟助手消息</option>
                      </select>
                      <button
                        className="send"
                        disabled={!draft.trim()}
                        aria-label="添加消息"
                      >
                        <Send size={15} />
                      </button>
                    </div>
                  </form>
                </div>
              </>
            ) : (
              <div className="info">
                <BookOpen size={18} />
                <h3>{activeSegment?.title ?? "分支路径"}</h3>
                <p>{[...lineage, current].map((b) => b.title).join(" › ")}</p>
                {activeSegment && (
                  <p>
                    {activeSegment.summary} ·{" "}
                    {activeSegment.keywords.join("、")}
                  </p>
                )}
                {current.originMessageId && (
                  <>
                    <h3>创建位置</h3>
                    <button
                      onClick={() =>
                        go(
                          current.parentBranchId!,
                          undefined,
                          current.originMessageId!,
                          true,
                        )
                      }
                    >
                      {
                        branch(tree, current.parentBranchId!).messages.find(
                          (m) => m.id === current.originMessageId,
                        )?.content
                      }
                    </button>
                  </>
                )}
                <p>
                  创建于{" "}
                  {new Date(current.createdAt).toLocaleDateString("zh-CN")}
                </p>
              </div>
            )}
            <div className="create-row">
              <button
                disabled={current.depth === 3 || !current.messages.length}
                onClick={() => openCreate()}
              >
                <GitBranch size={15} />
                {current.depth === 3
                  ? "已达三级支线上限"
                  : !current.messages.length
                    ? "添加消息后可创建支线"
                    : "创建子支线"}
                {current.depth < 3 && <Plus size={14} />}
              </button>
            </div>
          </section>
        </div>
        <footer>
          <span>
            <HardDrive size={13} />
            {blocked ? "本地存档受保护" : "浏览器本地存储"}
          </span>
          <span>
            ChatTree <i /> v0.1.0
          </span>
        </footer>
      </main>
      {modal && (
        <Modal
          title={modal === "edit" ? "编辑节点资料" : "创建子支线"}
          close={() => setModal(null)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget),
                title = String(f.get("title")).trim();
              if (!title) return;
              if (modal === "create") {
                const next = createBranch(
                  tree,
                  current.id,
                  String(f.get("origin")),
                  title,
                );
                setTree(next);
                setFocus(next.activeBranchId);
                setFolded((n) => {
                  const a = new Set(n);
                  for (const b of [...lineage, current]) a.delete(b.id);
                  return a;
                });
                setLocate((i) => i + 1);
                setTarget("");
                setDraft("");
                setRole("user");
                setTab("chat");
              } else
                setTree(
                  edit(tree, current.id, {
                    title,
                    summary: String(f.get("summary")),
                    keywords: String(f.get("tags"))
                      .split(/[,，]/)
                      .map((k) => k.trim())
                      .filter(Boolean),
                  }),
                );
              setModal(null);
            }}
          >
            <label>
              标题
              <input
                autoFocus
                required
                pattern=".*\S.*"
                name="title"
                defaultValue={modal === "edit" ? current.title : ""}
              />
            </label>
            {modal === "create" ? (
              <label>
                从哪条消息创建
                <select
                  name="origin"
                  defaultValue={origin || current.messages.at(-1)?.id}
                >
                  {current.messages.map((m, i) => (
                    <option key={m.id} value={m.id}>
                      {i + 1}. {m.content.slice(0, 65)}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <>
                <label>
                  摘要
                  <textarea name="summary" defaultValue={current.summary} />
                </label>
                <label>
                  关键词（逗号分隔）
                  <input
                    name="tags"
                    defaultValue={current.keywords.join("，")}
                  />
                </label>
              </>
            )}
            <div className="actions">
              <button type="button" onClick={() => setModal(null)}>
                取消
              </button>
              <button className="primary">
                <Check size={15} />
                {modal === "edit" ? "保存修改" : "创建支线"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
