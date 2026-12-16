import { useEffect, useRef, useState } from "react";
import { complete, listModels, formats, type Protocol } from "../core/chat";
import type { Connection, Connections } from "./useConnections";

type Preset = {
  name: string;
  address: string;
  protocol: Protocol;
  keys?: string;
  hint?: string;
  examples?: string[];
};
const providers: Preset[] = [
  {
    name: "DeepSeek",
    address: "https://api.deepseek.com",
    protocol: "chat",
    keys: "https://platform.deepseek.com/api_keys",
  },
  {
    name: "OpenAI",
    address: "https://api.openai.com/v1",
    protocol: "chat",
    keys: "https://platform.openai.com/api-keys",
    hint: "ChatGPT 订阅不含 API 额度，API 单独计费。",
    examples: ["gpt-4.1-mini", "gpt-5-mini"],
  },
  {
    name: "Anthropic",
    address: "https://api.anthropic.com/v1",
    protocol: "anthropic",
    keys: "https://console.anthropic.com/settings/keys",
  },
  {
    name: "Gemini",
    address: "https://generativelanguage.googleapis.com/v1beta",
    protocol: "gemini",
    keys: "https://aistudio.google.com/apikey",
  },
  {
    name: "Ollama",
    address: "http://127.0.0.1:11434",
    protocol: "ollama",
    hint: "需先运行本机 Ollama 服务并安装模型。",
  },
];
function identify(value: string) {
  const url = parseAddress(value);
  return providers.find((p) => new URL(p.address).origin === url?.origin);
}
type Action = "list" | "test" | "save";
type Notice = { text: string; error?: boolean };

function parseAddress(address: string) {
  try {
    const url = new URL(address);
    const local = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
    if (url.username || url.password || url.search || url.hash) return;
    if (url.protocol === "https:" || (local && url.protocol === "http:"))
      return url;
  } catch {
    return;
  }
}

export function ModelSettings({
  connections,
  close,
}: {
  connections: Connections;
  close: () => void;
}) {
  const { items, current, remove } = connections;
  const [editing, edit] = useState(current?.id ?? items[0]?.id ?? "");
  const selected = items.find((c) => c.id === editing);
  return (
    <>
      {items.length > 0 && (
        <div className="connection-tools actions">
          <select
            aria-label="管理连接"
            value={editing}
            onChange={(e) => edit(e.target.value)}
          >
            <option value="">新建连接</option>
            {items.map((c) => (
              <option key={c.id} value={c.id}>
                {c.id === current?.id ? "✓ " : ""}
                {c.name} · {c.models.length} 个模型
              </option>
            ))}
          </select>
          <button onClick={() => edit("")} disabled={!selected}>
            新增连接
          </button>
          {selected && (
            <button
              onClick={() => {
                if (
                  !confirm(
                    "删除连接「" +
                      selected.name +
                      "」和对应的密钥？聊天记录会保留。",
                  )
                )
                  return;
                remove(selected.id);
                edit(items.find((c) => c.id !== selected.id)?.id ?? "");
              }}
            >
              删除
            </button>
          )}
        </div>
      )}
      <ConnectionForm
        key={editing}
        config={selected}
        connections={connections}
        close={close}
      />
    </>
  );
}

function ConnectionForm({
  config,
  connections,
  close,
}: {
  config?: Connection;
  connections: Connections;
  close: () => void;
}) {
  const [name, setName] = useState(config?.name ?? "");
  const [address, setAddress] = useState(
    config?.address ?? providers[0].address,
  );
  const [protocol, setProtocol] = useState<Protocol>(
    config?.protocol ?? providers[0].protocol,
  );
  const [model, setModel] = useState(config?.model ?? "");
  const [key, setKey] = useState(config?.key ?? "");
  const [models, setModels] = useState<string[]>(config?.models ?? []);
  const [manualIds, setManualIds] = useState<string[]>(config?.manualIds ?? []);
  const [manual, setManual] = useState(false);
  const [busy, wait] = useState<Action | null>(null);
  const [notice, report] = useState<Notice | null>(null);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  const url = parseAddress(address.trim());
  const provider = identify(address.trim());
  const options = models.length ? models : (provider?.examples ?? []);
  const canChoose = !!provider || options.length > 0;
  const showList = canChoose && !manual;

  function changeAddress(value: string) {
    setAddress(value);
    setProtocol(identify(value)?.protocol ?? (value ? protocol : "chat"));
    setModel("");
    setManual(false);
    changeAccess("");
  }

  function changeAccess(nextKey: string) {
    setKey(nextKey);
    setModels([]);
    setManualIds([]);
    report(null);
  }
  async function submit(action: Action) {
    if (busy) return;
    const settings = {
      protocol,
      address: address.trim(),
      key: key.trim(),
      model: model.trim(),
    };
    if (!url)
      return report({
        error: true,
        text: "请填写 HTTPS 地址，本机服务可用 HTTP。地址不能包含密钥、查询参数或片段。",
      });
    if (provider?.keys && !settings.key)
      return report({
        error: true,
        text: "使用 " + provider.name + " 官方 API 需要先填写 API Key。",
      });
    if (settings.key && /\s/.test(settings.key))
      return report({
        error: true,
        text: "请只粘贴密钥本身，不含空格或 Bearer 前缀。",
      });
    if (action !== "list" && !settings.model)
      return report({ error: true, text: "请先选择模型或手动填写模型 ID。" });
    if (action === "save") {
      const taken = (label: string) =>
        connections.items.some((c) => c.id !== config?.id && c.name === label);
      const baseName = provider?.name ?? url.host;
      let label = name.trim() || baseName;
      if (!name.trim()) {
        let n = 2;
        while (taken(label)) label = baseName + " " + n++;
      } else if (taken(label)) {
        report({ error: true, text: "连接名称已使用，请换一个名称。" });
        return;
      }
      connections.save({
        ...settings,
        id: config?.id ?? crypto.randomUUID(),
        name: label,
        models: [...new Set([...models, settings.model])],
        manualIds: models.includes(settings.model)
          ? manualIds
          : [...manualIds, settings.model],
      });
      close();
      return;
    }
    const controller = new AbortController();
    pending.current = controller;
    wait(action);
    report(null);
    try {
      if (action === "list") {
        const ids = await listModels(settings, controller.signal);
        const choices = [...new Set([...ids, ...manualIds])];
        setModels(choices);
        setManual(false);
        setModel(choices.includes(settings.model) ? settings.model : "");
        report({
          text: "获取了 " + ids.length + " 个模型。请选择支持文本对话的模型。",
        });
        return;
      }
      await complete(
        settings,
        [{ role: "user", content: "Reply with OK only." }],
        controller.signal,
        () => {},
      );
      report({ text: "连接成功，模型已返回文本" });
    } catch (e) {
      if (controller.signal.aborted) return;
      const reason = e instanceof Error ? e.message : "连接失败";
      report({
        error: true,
        text:
          reason + (action === "list" ? " 也可手动输入模型 ID 后测试。" : ""),
      });
    } finally {
      pending.current = null;
      wait(null);
    }
  }
  return (
    <form
      className="model-settings"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void submit("test");
      }}
    >
      <div className="connection-fields">
        <label>
          连接名称
          <input
            disabled={!!busy}
            placeholder={provider?.name ?? url?.host ?? "选填，用于区分账号"}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              report(null);
            }}
          />
        </label>
        <label>
          服务商
          <select
            value={provider?.address ?? ""}
            disabled={!!busy}
            onChange={(e) => changeAddress(e.target.value)}
          >
            {providers.map((p) => (
              <option key={p.name} value={p.address}>
                {p.name} {p.keys ? "官方" : "本机"}
              </option>
            ))}
            <option value="">自定义兼容接口</option>
          </select>
        </label>
      </div>
      <label>
        接口格式
        <select
          disabled={!!busy}
          value={protocol}
          onChange={(e) => {
            setProtocol(e.target.value as Protocol);
            setModels([]);
            setManualIds([]);
            setManual(false);
            setModel("");
            report(null);
          }}
        >
          {Object.entries(formats).map(([id, title]) => (
            <option key={id} value={id}>
              {title}
            </option>
          ))}
        </select>
      </label>
      <label>
        API 地址
        <input
          type="url"
          required
          disabled={!!busy}
          value={address}
          onChange={(e) => changeAddress(e.target.value)}
          placeholder="https://example.com/v1"
        />
      </label>
      <div className="setting-field">
        <div className="setting-head">
          <label htmlFor="api-key">API Key</label>
          {provider?.keys && (
            <a href={provider.keys} target="_blank" rel="noreferrer">
              获取 {provider.name} API Key ↗
            </a>
          )}
        </div>
        <input
          id="api-key"
          disabled={!!busy}
          type="password"
          autoComplete="off"
          value={key}
          onChange={(e) => changeAccess(e.target.value)}
          placeholder={
            provider?.keys
              ? "粘贴 " + provider.name + " 开放平台的密钥"
              : "无需鉴权时可留空"
          }
        />
        {provider?.hint && <small>{provider.hint}</small>}
      </div>
      <div className="setting-field">
        <div className="setting-head">
          <label htmlFor="model-name">模型名称</label>
          {canChoose && (
            <button
              type="button"
              disabled={!!busy}
              onClick={() => {
                setManual(!manual);
                report(null);
              }}
            >
              {showList ? "手动输入 ID" : "从列表选择"}
            </button>
          )}
        </div>
        <div className="model-picker actions">
          {showList ? (
            <select
              id="model-name"
              value={model}
              disabled={!!busy || (!model && !options.length)}
              onChange={(e) => {
                setModel(e.target.value);
                report(null);
              }}
            >
              <option value="">
                {models.length
                  ? "请选择聊天模型"
                  : options.length
                    ? "选择示例或获取模型"
                    : "请先获取模型"}
              </option>
              {model && !options.includes(model) && (
                <option value={model}>{model}（已填写）</option>
              )}
              {options.length > 0 && (
                <optgroup
                  label={
                    models.length ? "当前连接的模型" : "示例 · 未验证账号权限"
                  }
                >
                  {options.map((id) => (
                    <option key={id} value={id}>
                      {id}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          ) : (
            <input
              id="model-name"
              disabled={!!busy}
              value={model}
              onChange={(e) => {
                setModel(e.target.value);
                report(null);
              }}
              placeholder="填写服务商提供的模型 ID"
            />
          )}
          <button
            disabled={!!busy}
            type="button"
            onClick={() => submit("list")}
          >
            {busy === "list"
              ? "获取中…"
              : models.length
                ? "刷新模型"
                : "获取模型"}
          </button>
        </div>
        {showList && !models.length && (
          <small>
            {options.length > 0 ? "示例不代表账号权限。" : ""}
            {provider?.keys ? "填写密钥后" : ""}
            点「获取模型」读取列表，或手动添加模型 ID。
          </small>
        )}
      </div>
      {showList && manualIds.includes(model) && (
        <div className="manual-models setting-field">
          <button
            type="button"
            disabled={!!busy}
            onClick={() => {
              setManualIds((old) => old.filter((id) => id !== model));
              setModels((old) => old.filter((id) => id !== model));
              setModel("");
              report(null);
            }}
          >
            移除手动添加的模型
          </button>
        </div>
      )}
      {!showList && (
        <div className="manual-models setting-field">
          <button
            type="button"
            disabled={!!busy || !model.trim() || models.includes(model.trim())}
            onClick={() => {
              setModels((old) => [...old, model.trim()]);
              setManualIds((old) => [...old, model.trim()]);
              setManual(true);
              report({
                text: "已加入列表。可继续输入其他 ID，保存时将启用当前模型。",
              });
            }}
          >
            加入模型列表
          </button>
          {models.length > 0 && (
            <small>当前连接已选 {models.length} 个模型</small>
          )}
        </div>
      )}
      {notice && (
        <p className="model-notice" role={notice.error ? "alert" : "status"}>
          {notice.text}
        </p>
      )}
      <p>配置和密钥仅在本页有效。测试会发送一条可能计费的短消息。</p>
      <p>
        保存后可在输入框上方切换模型。仅向选中的服务发送当前分支及祖先截至分叉点的文本，不上传附件。
      </p>
      <div className="actions">
        {connections.current && (
          <button
            type="button"
            onClick={() => {
              connections.choose("", "");
              close();
            }}
          >
            切回离线
          </button>
        )}
        <button disabled={!!busy} type="submit">
          {busy === "test" ? "测试中…" : "测试连接"}
        </button>
        <button
          className="primary"
          type="button"
          disabled={!!busy}
          onClick={() => submit("save")}
        >
          保存并启用
        </button>
      </div>
    </form>
  );
}
