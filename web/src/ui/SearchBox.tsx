import { useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";
import { search, branch, type Hit, type Conversation } from "../core/model";
export function SearchBox({
  tree,
  go,
}: {
  tree: Conversation;
  go: (h: Hit) => void;
}) {
  const [q, setQ] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const hits = search(tree, q);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  return (
    <div
      className="search"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setQ("");
      }}
    >
      <Search size={16} />
      <input
        ref={input}
        value={q}
        aria-label="搜索对话"
        placeholder="搜索对话内容…"
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") setQ("");
          if (e.key === "Enter" && hits[0]) {
            go(hits[0]);
            setQ("");
          }
        }}
      />
      <kbd>Ctrl K</kbd>
      {q.trim() && (
        <div className="results">
          {hits.length ? (
            <small>{hits.length} 个结果</small>
          ) : (
            <p>未找到匹配内容</p>
          )}
          {hits.map((h) => (
            <button
              key={[h.branchId, h.segmentId, h.messageId].join("/")}
              onClick={() => {
                go(h);
                setQ("");
              }}
            >
              <b>
                {h.kind} · {branch(tree, h.branchId).title}
              </b>
              <span>{h.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
