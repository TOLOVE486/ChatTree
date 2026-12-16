import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

const key = "chattree.mapRatio";
const gutter = 16;

export function SplitView({ children }: { children: [ReactNode, ReactNode] }) {
  const ref = useRef<HTMLDivElement>(null);
  const start = useRef({ x: 0, left: 0 });
  const [width, measure] = useState(0);
  const [ratio, resize] = useState<number | null>(() => {
    try {
      const saved = Number(localStorage.getItem(key));
      if (saved > 0 && saved < 1) return saved;
    } catch {
      /* Storage is optional. */
    }
    return null;
  });
  useLayoutEffect(() => {
    const el = ref.current!;
    const sync = () => measure(el.clientWidth - gutter);
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const small = width < 752;
  const min = 280,
    max = Math.max(min, width - (small ? 275 : 320));
  const clamp = (value: number) => Math.max(min, Math.min(max, value));
  const left = clamp(width * (ratio ?? (small ? 1.2 / 2.2 : 1.8 / 2.8)));
  function change(px: number | null) {
    const next = px === null ? null : clamp(px) / width;
    resize(next);
    try {
      if (next === null) localStorage.removeItem(key);
      else localStorage.setItem(key, String(next));
    } catch {
      /* Resizing still works without persistence. */
    }
  }
  return (
    <div
      className="workspace"
      ref={ref}
      style={{
        gridTemplateColumns: left + "px " + gutter + "px minmax(0,1fr)",
      }}
    >
      {children[0]}
      <div
        className="splitter"
        role="separator"
        tabIndex={0}
        aria-orientation="vertical"
        aria-label="调整对话树和节点详情宽度"
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={Math.round(left)}
        aria-valuetext={"对话树宽度 " + Math.round(left) + " 像素"}
        title="左右拖动调整宽度，双击恢复默认"
        onPointerDown={(e) => {
          if (e.button !== 0 || !e.isPrimary) return;
          start.current = { x: e.clientX, left };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId))
            change(start.current.left + e.clientX - start.current.x);
        }}
        onDoubleClick={() => change(null)}
        onKeyDown={(e) => {
          switch (e.key) {
            case "ArrowLeft":
              change(left - 24);
              break;
            case "ArrowRight":
              change(left + 24);
              break;
            case "Home":
              change(min);
              break;
            case "End":
              change(max);
              break;
            case "Enter":
              change(null);
              break;
            default:
              return;
          }
          e.preventDefault();
        }}
      />
      {children[1]}
    </div>
  );
}
