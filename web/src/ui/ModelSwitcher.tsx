import type { Connections } from "./useConnections";

export function ModelSwitcher({
  connections,
  disabled,
  settings,
}: {
  connections: Connections;
  disabled: boolean;
  settings: () => void;
}) {
  const { current, items, choose } = connections;
  if (!items.length)
    return (
      <button disabled={disabled} onClick={settings}>
        离线 · 模型设置
      </button>
    );
  return (
    <div className="model-switcher">
      <select
        aria-label="切换模型"
        disabled={disabled}
        title={
          current
            ? current.name +
              " · " +
              current.model +
              " (" +
              new URL(current.address).host +
              ")"
            : "离线"
        }
        value={current ? JSON.stringify([current.id, current.model]) : ""}
        onChange={(e) => {
          if (!e.target.value) {
            choose("", "");
            return;
          }
          const [id, model] = JSON.parse(e.target.value);
          choose(id, model);
        }}
      >
        <option value="">离线录入</option>
        {items.map((c) => (
          <optgroup key={c.id} label={c.name + " · " + new URL(c.address).host}>
            {c.models.map((m) => (
              <option key={m} value={JSON.stringify([c.id, m])}>
                {c.name} · {m}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      <button type="button" disabled={disabled} onClick={settings}>
        模型设置
      </button>
    </div>
  );
}
