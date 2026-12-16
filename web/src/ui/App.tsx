import { useChat } from "./useChat";
import type { Connections } from "./useConnections";
import { ModelSwitcher } from "./ModelSwitcher";
import { SplitView } from "./SplitView";
import { useMemo, useEffect, useRef, useState, type ReactNode } from "react";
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
import Body from "./Body";
import {
  availableMessages,
  rangeEnds,
  append,
  topic,
  removeNode,
} from "../core/nodes";
import type { Conversation } from "../core/model";
import {
  branch,
  createBranch,
  edit,
  main,
  select,
  type Role,
} from "../core/model";
import { serialize } from "../core/storage";
import { segmentFor, type Card } from "../core/layout";
import { SearchBox } from "./SearchBox";
import { TreeMap } from "./Map";

export function Modal({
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
export function Editor({
  connections,
  tree,
  setTree,
  workspace,
  name,
  show,
  removeTree,
}: {
  connections: Connections;
  tree: Conversation;
  setTree: React.Dispatch<React.SetStateAction<Conversation>>;
  workspace: string;
  name: string;
  show: (v: string) => void;
  removeTree: () => void;
}) {
  const config = connections.current;
  const [range, setRange] = useState(false),
    [before, insert] = useState(""),
    [menu, context] = useState(false);
  function addTopic(at = "") {
    insert(at);
    setRange(false);
    setFirst(target);
    setModal("topic");
  }
  const [folded, setFolded] = useState(new Set<string>()),
    [focus, setFocus] = useState(tree.activeBranchId),
    [locate, setLocate] = useState(0);
  const [target, setTarget] = useState(""),
    [tab, setTab] = useState<"chat" | "info">("chat"),
    [modal, setModal] = useState<"create" | "edit" | "topic" | "delete" | null>(
      null,
    );
  const [origin, setOrigin] = useState(""),
    [draft, setDraft] = useState(""),
    [role, setRole] = useState<Role>("user");
  const end = useRef<HTMLDivElement>(null);
  const current = branch(tree, tree.activeBranchId),
    root = main(tree);
  const activeSegment = tree.segments.find((s) => s.id === focus);
  const { ask, stop, stream, error } = useChat(
    tree,
    focus,
    config,
    (next, id) => {
      setTree(next);
      setTarget(id);
      setLocate((n) => n + 1);
    },
  );
  const busy = stream !== null;
  const lastIndex = activeSegment
    ? current.messages.findIndex((m) => m.id === activeSegment.lastMessageId)
    : current.messages.length - 1;
  const last = current.messages[lastIndex];
  const previous = current.messages[lastIndex - 1];
  const canReplace =
    last?.role === "assistant" &&
    !last.files?.length &&
    previous?.role === "user" &&
    !tree.branches.some((b) => b.originMessageId === last.id) &&
    (!activeSegment || last.id !== activeSegment.firstMessageId);
  useEffect(() => {
    if (stream !== null) end.current?.scrollIntoView({ block: "nearest" });
  }, [stream]);
  const detail = activeSegment ?? current;
  const [first, setFirst] = useState("");
  const options = useMemo(
    () => (modal === "topic" ? availableMessages(tree) : []),
    [tree, modal],
  );
  const startId =
    options.find((o) => o.message.id === first)?.message.id ??
    options[0]?.message.id ??
    "";
  const ends = rangeEnds(options, startId);

  const lineage: (typeof current)[] = [];
  let ancestor = current;
  while (ancestor.parentBranchId) {
    ancestor = branch(tree, ancestor.parentBranchId);
    lineage.unshift(ancestor);
  }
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
        next.delete(
          b.originSegmentId ??
            segmentFor(tree, b.parentBranchId, b.originMessageId!)?.id ??
            "",
        );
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
  const count = tree.branches.reduce((n, b) => n + b.messages.length, 0);
  return (
    <>
      <header className="topbar">
        <div className="brand">
          <span className="logo">
            <GitFork size={24} />
          </span>
          ChatTree <small className="version">v0.4.0</small>
        </div>
        <div className="separator" />
        <button className="workspace-label" onClick={() => show("工作区")}>
          {workspace} ▾
        </button>
        <div className="spacer" />
        <SearchBox
          tree={tree}
          go={(h) => go(h.branchId, h.segmentId, h.messageId, true)}
        />
        <button
          className="avatar"
          aria-label="个人设置"
          onClick={() => show("个人设置")}
        >
          {name.slice(0, 1) || <UserRound size={18} />}
        </button>
      </header>
      <main>
        <div className="crumb">
          <Network size={14} />{" "}
          <button onClick={() => show("工作区")}>工作区</button>{" "}
          <ChevronRight size={13} /> <b>对话图谱</b>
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
            <button onClick={() => show("导入对话")}>
              <ArrowUpFromLine />
              导入对话
            </button>
            <button className="primary" onClick={download}>
              <ArrowDownToLine />
              导出 JSON
            </button>
          </div>
        </div>
        <SplitView>
          <TreeMap
            add={() => addTopic()}
            menu={(c) => {
              choose(c);
              context(true);
            }}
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
              <h2>{detail.title}</h2>
              <p>{detail.summary || "尚未填写摘要"}</p>
              <div className="tags">
                {detail.keywords.map((k, i) => (
                  <span key={i}># {k}</span>
                ))}
              </div>
              {current.depth > 0 && (
                <div className="nav-row">
                  <button
                    onClick={() =>
                      go(
                        current.parentBranchId!,
                        current.originSegmentId,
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
                        <Body message={m} />
                      </div>
                    </article>
                  ))}
                  {busy && (
                    <div className="answer">
                      {stream || "正在等待模型回答…"}
                    </div>
                  )}
                  <div ref={end} />
                </div>
                <div className="composer">
                  <div className="model-row">
                    <ModelSwitcher
                      connections={connections}
                      disabled={busy}
                      settings={() => show("模型设置")}
                    />
                    {busy ? (
                      <button onClick={stop}>停止生成</button>
                    ) : config && last?.role === "user" ? (
                      <button onClick={() => ask(tree, last.id)}>
                        请求回答
                      </button>
                    ) : config && canReplace ? (
                      <button
                        onClick={() => {
                          if (
                            confirm(
                              "新回答成功后将替换当前最后一条回答，继续？",
                            )
                          )
                            void ask(tree, previous.id, last.id);
                        }}
                      >
                        重新生成
                      </button>
                    ) : null}
                  </div>
                  {error && <p role="alert">{error}</p>}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (busy || !draft.trim()) return;
                      const next = append(
                        tree,
                        current.id,
                        draft,
                        config ? "user" : role,
                        activeSegment?.id,
                      );
                      setTree(next);
                      setDraft("");
                      const latest = next.segments.find(
                        (s) => s.id === focus,
                      )?.lastMessageId;
                      setTarget(latest ?? "");
                      if (config)
                        void ask(
                          next,
                          latest ??
                            branch(next, current.id).messages.at(-1)!.id,
                        );
                      if (!latest)
                        requestAnimationFrame(() =>
                          end.current?.scrollIntoView({ block: "nearest" }),
                        );
                    }}
                  >
                    <textarea
                      aria-label={config ? "发送给模型" : "模拟消息"}
                      placeholder="Enter 发送，Shift + Enter 换行"
                      onKeyDown={(e) => {
                        if (
                          e.key !== "Enter" ||
                          e.shiftKey ||
                          e.nativeEvent.isComposing ||
                          e.nativeEvent.keyCode === 229
                        )
                          return;
                        e.preventDefault();
                        if (!e.repeat && draft.trim())
                          e.currentTarget.form?.requestSubmit();
                      }}
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                    />
                    <div>
                      {config ? (
                        <small>发送文本至 {new URL(config.address).host}</small>
                      ) : (
                        <select
                          aria-label="消息角色"
                          value={role}
                          onChange={(e) => setRole(e.target.value as Role)}
                        >
                          <option value="user">用户消息</option>
                          <option value="assistant">模拟助手消息</option>
                        </select>
                      )}
                      <button
                        className="send"
                        disabled={busy || !draft.trim()}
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
                          current.originSegmentId,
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
              <button onClick={() => addTopic()}>＋ 新增主线节点</button>
              <button aria-label="节点菜单" onClick={() => context(true)}>
                •••
              </button>
              <button
                disabled={current.depth === 3}
                onClick={() => openCreate()}
              >
                <GitBranch size={15} />
                {current.depth === 3 ? "已达三级支线上限" : "创建子支线"}
                {current.depth < 3 && <Plus size={14} />}
              </button>
            </div>
          </section>
        </SplitView>
        <footer>
          <span>
            <HardDrive size={13} />
            IndexedDB 本地存储
          </span>
          <span>
            ChatTree <i /> v0.4.0
          </span>
        </footer>
      </main>
      {menu && (
        <Modal title={detail.title} close={() => context(false)}>
          <div className="node-menu" onClick={() => context(false)}>
            <button onClick={() => setModal("edit")}>编辑节点与摘要</button>
            {!current.depth && (
              <button onClick={() => addTopic(activeSegment?.id)}>
                插入主线节点{activeSegment ? "到此节点之前" : ""}
              </button>
            )}
            {!!current.depth && (
              <button
                onClick={() => {
                  go(
                    current.parentBranchId!,
                    current.originSegmentId,
                    current.originMessageId!,
                  );
                  openCreate(current.originMessageId!);
                }}
              >
                创建并列支线
              </button>
            )}
            <button disabled={current.depth === 3} onClick={() => openCreate()}>
              创建子支线
            </button>
            <button
              onClick={() =>
                go(
                  current.id,
                  activeSegment?.id,
                  activeSegment?.firstMessageId,
                  true,
                )
              }
            >
              查看完整对话
            </button>
            <button
              onClick={() => {
                const next = new Set(folded);
                if (next.has(focus)) next.delete(focus);
                else next.add(focus);
                setFolded(next);
              }}
            >
              {folded.has(focus) ? "展开" : "折叠"}子树
            </button>
            <button
              className="danger"
              onClick={() =>
                !activeSegment && !current.depth
                  ? removeTree()
                  : setModal("delete")
              }
            >
              删除节点
            </button>
          </div>
        </Modal>
      )}
      {modal === "delete" ? (
        <Modal title={"删除 · " + detail.title} close={() => setModal(null)}>
          <p>
            {activeSegment
              ? "删除主题标记，保留原文。保留的支线继续关联原消息。"
              : "此支线的消息将永久删除。保留的子支线会移到上一级原分叉点。"}
          </p>
          <div className="node-menu">
            {[true, false].map((keep) => (
              <button
                key={String(keep)}
                onClick={() => {
                  const next = removeNode(tree, focus, keep);
                  setTree(next);
                  setFocus(next.activeBranchId);
                  setTarget("");
                  setDraft("");
                  setModal(null);
                  setFolded(new Set());
                }}
              >
                {keep ? "删除并保留子支线" : "删除整棵子树"}
              </button>
            ))}
          </div>
        </Modal>
      ) : (
        modal && (
          <Modal
            title={
              modal === "topic"
                ? "新增主线节点"
                : modal === "edit"
                  ? "编辑节点资料"
                  : "创建子支线"
            }
            close={() => setModal(null)}
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget),
                  title = String(f.get("title")).trim();
                if (!title) return;
                const meta = {
                  title,
                  summary: String(f.get("summary") ?? ""),
                  keywords: String(f.get("tags") ?? "")
                    .split(/[,，]/)
                    .map((k) => k.trim())
                    .filter(Boolean),
                };
                if (modal === "topic") {
                  try {
                    const result = topic(
                      tree,
                      meta,
                      String(f.get("before")),
                      range
                        ? [String(f.get("first")), String(f.get("last"))]
                        : String(f.get("body")),
                    );
                    setTree(result.tree);
                    setFocus(result.id);
                    setTarget(
                      result.tree.segments.find((s) => s.id === result.id)!
                        .firstMessageId,
                    );
                    setTab("chat");
                    setDraft("");
                    setFolded(new Set());
                    setLocate((n) => n + 1);
                  } catch {
                    alert("请输入消息，或选择顺序正确的首尾消息");
                    return;
                  }
                } else if (modal === "create") {
                  const empty = !current.messages.length;
                  const text = String(f.get("anchor") ?? "").trim();
                  if (empty && !text) {
                    alert("请填写当前分支的首条消息");
                    return;
                  }
                  const base = empty
                    ? append(tree, current.id, text, "user")
                    : tree;
                  const parent = branch(base, current.id);
                  const next = createBranch(
                    base,
                    current.id,
                    empty ? parent.messages[0].id : String(f.get("origin")),
                    title,
                  );
                  const child = branch(next, next.activeBranchId);
                  const index = (id: string) =>
                    parent.messages.findIndex((m) => m.id === id);
                  const at = index(child.originMessageId!);
                  if (
                    activeSegment &&
                    index(activeSegment.firstMessageId) <= at &&
                    at <= index(activeSegment.lastMessageId)
                  )
                    child.originSegmentId = activeSegment.id;
                  setTree(next);
                  setFocus(next.activeBranchId);
                  setFolded((n) => {
                    const a = new Set(n);
                    a.delete(
                      child.originSegmentId ??
                        segmentFor(tree, current.id, child.originMessageId!)
                          ?.id ??
                        "",
                    );
                    for (const b of [...lineage, current]) {
                      a.delete(b.id);
                      if (b.parentBranchId)
                        a.delete(
                          b.originSegmentId ??
                            segmentFor(
                              tree,
                              b.parentBranchId,
                              b.originMessageId!,
                            )?.id ??
                            "",
                        );
                    }
                    return a;
                  });
                  setLocate((i) => i + 1);
                  setTarget("");
                  setDraft("");
                  setRole("user");
                  setTab("chat");
                } else
                  setTree(
                    activeSegment
                      ? {
                          ...tree,
                          segments: tree.segments.map((s) =>
                            s === activeSegment ? { ...s, ...meta } : s,
                          ),
                        }
                      : edit(tree, current.id, meta),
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
                  defaultValue={modal === "edit" ? detail.title : ""}
                />
              </label>
              {modal === "topic" && (
                <>
                  <label>
                    插入位置
                    <select name="before" defaultValue={before}>
                      <option value="">主线末尾</option>
                      {tree.segments
                        .filter((s) => s.branchId === root.id)
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            在 {s.title} 之前
                          </option>
                        ))}
                    </select>
                  </label>
                  <label>
                    创建方式
                    <select
                      value={Number(range)}
                      onChange={(e) => setRange(!!Number(e.target.value))}
                    >
                      <option value="0">新建主题</option>
                      <option value="1" disabled={!options.length}>
                        从已有消息创建（剩余 {options.length} 条）
                      </option>
                    </select>
                  </label>
                  {range ? (
                    ["first", "last"].map((key, i) => (
                      <label key={key}>
                        {i ? "结束消息" : "起始消息"}
                        <select
                          name={key}
                          key={i ? startId : key}
                          value={i ? undefined : startId}
                          onChange={
                            i ? undefined : (e) => setFirst(e.target.value)
                          }
                        >
                          {(i ? ends : options).map(
                            ({ message: m, index: j }) => (
                              <option key={m.id} value={m.id}>
                                {j + 1}. {m.content.slice(0, 48)}
                              </option>
                            ),
                          )}
                        </select>
                      </label>
                    ))
                  ) : (
                    <label>
                      首条用户消息
                      <textarea name="body" required />
                    </label>
                  )}
                </>
              )}
              {modal === "create" ? (
                !current.messages.length ? (
                  <label>
                    当前分支的首条用户消息（作为分叉起点）
                    <textarea name="anchor" required defaultValue={draft} />
                  </label>
                ) : (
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
                )
              ) : (
                <>
                  <label>
                    摘要
                    <textarea
                      name="summary"
                      defaultValue={modal === "edit" ? detail.summary : ""}
                    />
                  </label>
                  <label>
                    关键词（逗号分隔）
                    <input
                      name="tags"
                      defaultValue={
                        modal === "edit" ? detail.keywords.join("，") : ""
                      }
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
                  {modal === "edit"
                    ? "保存修改"
                    : modal === "topic"
                      ? "创建节点"
                      : "创建支线"}
                </button>
              </div>
            </form>
          </Modal>
        )
      )}
    </>
  );
}
