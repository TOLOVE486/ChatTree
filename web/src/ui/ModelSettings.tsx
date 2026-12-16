import { useEffect, useRef, useState } from "react";
import { complete, type Config } from "../core/chat";

export function ModelSettings({
  config,
  save,
}: {
  config: Config | null;
  save: (config: Config | null) => void;
}) {
  const [address, setAddress] = useState(
    config?.address ?? "https://api.openai.com/v1",
  );
  const [model, setModel] = useState(config?.model ?? "");
  const [key, setKey] = useState(config?.key ?? "");
  const [busy, wait] = useState(false),
    [status, report] = useState("");
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  async function submit(test: boolean) {
    const settings = {
      address: address.trim(),
      key: key.trim(),
      model: model.trim(),
    };
    try {
      const url = new URL(settings.address);
      if (
        url.username ||
        url.password ||
        url.search ||
        url.hash ||
        !(
          url.protocol === "https:" ||
          (url.protocol === "http:" &&
            ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname))
        )
      )
        throw Error();
    } catch {
      return report(
        "请填写 HTTPS 地址，本机服务可用 HTTP。地址不能包含密钥、查询参数或片段。",
      );
    }
    if (!settings.model) return report("请输入模型名称");
    if (!test) {
      save(settings);
      return;
    }
    const controller = new AbortController();
    pending.current = controller;
    wait(true);
    report("正在测试…");
    try {
      await complete(
        settings,
        [{ role: "user", content: "Reply with OK only." }],
        controller.signal,
        () => {},
      );
      report("连接成功，模型已返回文本");
    } catch (e) {
      report(e instanceof Error ? e.message : "连接失败");
    } finally {
      wait(false);
    }
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy) void submit(true);
      }}
      onChange={() => report("")}
    >
      <label>
        API 地址
        <input
          type="url"
          required
          disabled={busy}
          value={address}
          onChange={(e) => {
            setAddress(e.target.value);
            setKey("");
          }}
          placeholder="https://example.com/v1"
        />
      </label>
      <label>
        模型名称
        <input
          required
          disabled={busy}
          value={model}
          onChange={(e) => setModel(e.target.value)}
          placeholder="填写服务商提供的模型 ID"
        />
      </label>
      <label>
        API Key
        <input
          disabled={busy}
          type="password"
          autoComplete="off"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          placeholder="无需鉴权时可留空"
        />
      </label>
      <p>
        仅使用可信的 OpenAI
        兼容地址。密钥仅在本页有效，修改地址会清空密钥。测试会发送一条简短请求，可能计费。
      </p>
      <p>
        启用后，所有工作区发送的新问题会携带当前分支和祖先分叉点之前（含起点）的文本。不会上传附件。
      </p>
      <p role="status">{status}</p>
      <div className="actions">
        {config && (
          <button type="button" onClick={() => save(null)}>
            停用并清除
          </button>
        )}
        <button disabled={busy}>测试连接</button>
        <button
          className="primary"
          type="button"
          disabled={busy}
          onClick={() => submit(false)}
        >
          保存并启用
        </button>
      </div>
    </form>
  );
}
