import { useEffect, useRef, useState } from "react";
import { complete, listModels, type Config } from "../core/chat";

const deepSeek = {
  name: "DeepSeek",
  address: "https://api.deepseek.com",
  keys: "https://platform.deepseek.com/api_keys",
  hint: "请使用 DeepSeek 开放平台密钥，调用 API 需有可用额度。",
  examples: [] as string[],
};
const providers = [
  deepSeek,
  {
    name: "OpenAI",
    address: "https://api.openai.com/v1",
    keys: "https://platform.openai.com/api-keys",
    hint: "ChatGPT 订阅不含 API 额度，API 单独计费。",
    examples: ["gpt-4.1-mini", "gpt-5-mini"],
  },
];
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
  config,
  save,
}: {
  config: Config | null;
  save: (config: Config | null) => void;
}) {
  const [address, setAddress] = useState(config?.address ?? deepSeek.address);
  const [model, setModel] = useState(config?.model ?? "");
  const [key, setKey] = useState(config?.key ?? "");
  const [models, setModels] = useState<string[]>([]);
  const [manual, setManual] = useState(false);
  const [busy, wait] = useState<Action | null>(null);
  const [notice, report] = useState<Notice | null>(null);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  const url = parseAddress(address.trim());
  const provider = providers.find(
    (p) => new URL(p.address).origin === url?.origin,
  );
  const options = models.length ? models : (provider?.examples ?? []);
  const canChoose = !!provider || options.length > 0;
  const showList = canChoose && !manual;

  function changeAddress(value: string) {
    setAddress(value);
    setModel("");
    setManual(false);
    changeAccess("");
  }

  function changeAccess(nextKey: string) {
    setKey(nextKey);
    setModels([]);
    report(null);
  }
  async function submit(action: Action) {
    if (busy) return;
    const settings = {
      address: address.trim(),
      key: key.trim(),
      model: model.trim(),
    };
    if (!url)
      return report({
        error: true,
        text: "请填写 HTTPS 地址，本机服务可用 HTTP。地址不能包含密钥、查询参数或片段。",
      });
    if (provider && !settings.key)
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
      save(settings);
      return;
    }
    const controller = new AbortController();
    pending.current = controller;
    wait(action);
    report(null);
    try {
      if (action === "list") {
        const ids = await listModels(settings, controller.signal);
        setModels(ids);
        setManual(false);
        setModel(ids.includes(settings.model) ? settings.model : "");
        report({
          text:
            "获取了 " +
            ids.length +
            " 个模型。请选择支持 Chat Completions 的文本模型。",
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
      <label>
        服务商
        <select
          value={provider?.address ?? ""}
          disabled={!!busy}
          onChange={(e) => changeAddress(e.target.value)}
        >
          {providers.map((p) => (
            <option key={p.name} value={p.address}>
              {p.name} 官方
            </option>
          ))}
          <option value="">自定义兼容接口</option>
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
          {provider && (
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
            provider
              ? "粘贴 " + provider.name + " 开放平台的密钥"
              : "无需鉴权时可留空"
          }
        />
        {provider && <small>{provider.hint}</small>}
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
                    models.length ? "服务商返回的模型" : "示例 · 未验证账号权限"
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
            填写密钥后点「获取模型」读取{provider?.name}账号列表。
          </small>
        )}
      </div>
      {notice && (
        <p className="model-notice" role={notice.error ? "alert" : "status"}>
          {notice.text}
        </p>
      )}
      <p>
        只使用可信地址。密钥仅在本页有效，修改地址会清空密钥。获取列表不发送聊天内容，测试会发一条可能计费的短消息。
      </p>
      <p>
        启用后，所有工作区发送的新问题会携带当前分支和祖先截至分叉点的文本，不上传附件。
      </p>
      <div className="actions">
        {config && (
          <button type="button" onClick={() => save(null)}>
            停用并清除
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
