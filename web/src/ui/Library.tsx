import { ModelSettings } from "./ModelSettings";
import type { Config } from "../core/chat";
import { useEffect, useState } from "react";
import { get, set } from "idb-keyval";
import { main, type Conversation } from "../core/model";
import { emptyTree } from "../core/nodes";
import { load, parseConversation } from "../core/storage";
import example from "../../../examples/java-practice-exam.json";
import { Editor, Modal } from "./App";
import { choices, paste } from "../core/import";
type Library = {
  spaces: { name: string; trees: Conversation[]; index: number }[];
  active: number;
  name: string;
  dark: boolean;
};
const key = "chattree.library.v2";
function fresh(name: string, tree: Conversation) {
  return { name, trees: [tree], index: 0 };
}
export default function App() {
  const [config, configure] = useState<Config | null>(null);
  const [lib, update] = useState<Library>(),
    [issue, warn] = useState(""),
    [panel, show] = useState(""),
    [revision, bump] = useState(0);
  useEffect(() => {
    get<Library>(key)
      .then((saved) => {
        if (saved) {
          update(saved);
          return;
        }
        let tree = parseConversation(JSON.stringify(example));
        try {
          tree = load(localStorage) ?? tree;
        } catch {
          warn("旧存档读取失败，原数据仍保留在 localStorage。");
        }
        update({
          spaces: [fresh("个人工作区", tree)],
          active: 0,
          name: "",
          dark: false,
        });
      })
      .catch(() => warn("无法打开本地数据库，请允许浏览器存储后刷新。"));
  }, []);
  useEffect(() => {
    if (lib) {
      document.documentElement.classList.toggle("night", lib.dark);
      set(key, lib).catch(() =>
        warn("保存失败，请立即导出当前树并检查浏览器可用空间。"),
      );
    }
  }, [lib]);
  if (!lib) return <main>{issue || "正在读取工作区…"}</main>;
  const { spaces, active } = lib,
    space = spaces[active],
    tree = space.trees[space.index];
  const patch = (values: Partial<typeof space>) =>
    update({
      ...lib,
      spaces: spaces.map((s, i) => (i === active ? { ...s, ...values } : s)),
    });
  const close = () => show("");
  const open = (trees: Conversation[], index: number) => {
    patch({ trees, index });
    bump((n) => n + 1);
    close();
  };
  function remove(i: number) {
    if (
      !confirm(
        "永久删除「" + main(space.trees[i]).title + "」及所有消息和支线？",
      )
    )
      return;
    const trees = space.trees.filter((_, j) => j !== i);
    if (!trees.length) trees.push(emptyTree("新对话"));
    open(trees, Math.max(0, trees.indexOf(tree)));
  }
  return (
    <>
      {issue && (
        <div role="alert" className="notice">
          {issue}
        </div>
      )}
      <Editor
        config={config}
        key={active + "-" + revision}
        tree={tree}
        setTree={(value) =>
          update((old) => {
            if (
              !old ||
              old.active !== active ||
              old.spaces[active].trees[space.index] !== tree
            )
              return old;
            const item = old.spaces[active];
            const trees = item.trees.slice();
            trees[item.index] =
              typeof value === "function" ? value(tree) : value;
            return {
              ...old,
              spaces: old.spaces.map((s, i) =>
                i === active ? { ...s, trees } : s,
              ),
            };
          })
        }
        workspace={space.name}
        name={lib.name}
        show={show}
        removeTree={() => remove(space.index)}
      />
      {panel && (
        <Modal title={panel} close={close}>
          {panel === "模型设置" ? (
            <ModelSettings
              config={config}
              save={(v) => {
                configure(v);
                close();
              }}
            />
          ) : panel === "导入对话" ? (
            <Importer
              done={(items) =>
                open([...space.trees, ...items], space.trees.length)
              }
            />
          ) : panel === "个人设置" ? (
            <>
              <button onClick={() => show("模型设置")}>模型设置</button>
              <p>{config ? config.model : "当前为离线模式"}</p>
              <label>
                昵称
                <input
                  value={lib.name}
                  onChange={(e) => update({ ...lib, name: e.target.value })}
                />
              </label>
              <label>
                主题
                <select
                  value={lib.dark ? "dark" : "light"}
                  onChange={(e) =>
                    update({ ...lib, dark: e.target.value === "dark" })
                  }
                >
                  <option value="light">浅色</option>
                  <option value="dark">深色</option>
                </select>
              </label>
              <button onClick={() => show("工作区")}>管理本地对话树</button>{" "}
              <button onClick={() => show("导入对话")}>导入对话</button>
            </>
          ) : (
            <>
              <label>
                切换工作区
                <select
                  value={active}
                  onChange={(e) => {
                    update({ ...lib, active: Number(e.target.value) });
                    bump((n) => n + 1);
                  }}
                >
                  {spaces.map((s, i) => (
                    <option key={i} value={i}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="actions">
                <button
                  onClick={() => {
                    const name = prompt("工作区名称")?.trim();
                    if (name)
                      update({
                        ...lib,
                        active: spaces.length,
                        spaces: [...spaces, fresh(name, emptyTree("新对话"))],
                      });
                  }}
                >
                  新建工作区
                </button>
                <button
                  onClick={() => {
                    const name = prompt("工作区名称", space.name)?.trim();
                    if (name) patch({ name });
                  }}
                >
                  重命名
                </button>
              </div>
              <h3>对话树</h3>
              {space.trees.map((t, i) => (
                <div className="library-item" key={i}>
                  <button onClick={() => open(space.trees, i)}>
                    {i === space.index ? "✓ " : ""}
                    {main(t).title}
                  </button>
                  <button onClick={() => remove(i)}>删除</button>
                </div>
              ))}
              <button
                className="primary"
                onClick={() => {
                  const title = prompt("对话树名称")?.trim();
                  if (title)
                    open(
                      [...space.trees, emptyTree(title)],
                      space.trees.length,
                    );
                }}
              >
                ＋ 新建对话树
              </button>
            </>
          )}
        </Modal>
      )}
    </>
  );
}
function Importer({ done }: { done: (items: Conversation[]) => void }) {
  const [list, change] = useState<Awaited<ReturnType<typeof choices>>>([]),
    [error, warn] = useState(""),
    [busy, setBusy] = useState(false);
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    warn("");
    try {
      await fn();
    } catch (e) {
      warn(String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const element = e.currentTarget;
        const form = new FormData(element);
        void run(async () => {
          const result: Conversation[] = [];
          for (const i of form.getAll("pick"))
            result.push(await list[Number(i)].read());
          if (!result.length) throw Error("请勾选需要导入的对话");
          if (element.isConnected) done(result);
        });
      }}
    >
      <label>
        ChatGPT 导出 ZIP、conversations.json 或 ChatTree 备份
        <input
          type="file"
          accept=".zip,.json"
          disabled={busy}
          onChange={(e) => {
            const f = e.target.files?.[0];
            change([]);
            if (f) void run(async () => change(await choices(f)));
          }}
        />
      </label>
      <p>仅在本机读取。导入为新树，图片需包含在 ZIP 内。</p>
      {list.length ? (
        <div className="pick">
          {list.map((item, i) => (
            <label key={i}>
              <input
                type="checkbox"
                name="pick"
                value={i}
                defaultChecked={!i}
              />
              {item.title}
            </label>
          ))}
        </div>
      ) : (
        <label>
          粘贴聊天内容（每轮以「用户：」「助手：」开头）
          <textarea name="text" />
        </label>
      )}
      {error && <p role="alert">{error}</p>}
      <button
        className="primary"
        disabled={busy}
        type={list.length ? "submit" : "button"}
        onClick={(e) => {
          const form = e.currentTarget.form!;
          if (!list.length)
            void run(async () =>
              done([paste(String(new FormData(form).get("text")))]),
            );
        }}
      >
        {busy ? "正在读取…" : list.length ? "导入所选" : "导入文本"}
      </button>
    </form>
  );
}
