import { useState } from "react";
import type { Config } from "../core/chat";

export type Connection = Config & {
  id: string;
  name: string;
  models: string[];
  manualIds: string[];
};

// Separate from the conversation library. Secrets never enter storage or exports.
export function useConnections() {
  const [items, update] = useState<Connection[]>([]);
  const [activeId, activate] = useState("");
  const current = items.find((item) => item.id === activeId) ?? null;

  function save(item: Connection) {
    update((old) =>
      old.some((c) => c.id === item.id)
        ? old.map((c) => (c.id === item.id ? item : c))
        : [...old, item],
    );
    activate(item.id);
  }

  function remove(id: string) {
    update((old) => old.filter((c) => c.id !== id));
    if (activeId === id) activate("");
  }

  function choose(id: string, model: string) {
    if (!id) {
      activate("");
      return;
    }
    const found = items.find((c) => c.id === id);
    if (found?.models.includes(model)) save({ ...found, model });
  }
  return { items, current, save, remove, choose };
}
export type Connections = ReturnType<typeof useConnections>;
