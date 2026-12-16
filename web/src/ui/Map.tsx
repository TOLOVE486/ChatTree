import { useEffect, useMemo } from "react";
import {
  ReactFlow,
  ReactFlowProvider,
  Handle,
  Position,
  Background,
  useReactFlow,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  GitBranch,
  Layers2,
  Minus,
  Plus,
  Maximize,
  ChevronDown,
  ChevronRight,
  MessageSquareText,
  Network,
} from "lucide-react";
import { layout, type Card } from "../core/layout";
import type { Conversation } from "../core/model";
type Data = Card &
  Record<string, unknown> & {
    selectedCard: boolean;
    folded: boolean;
    toggle: (id: string) => void;
    choose: (c: Card) => void;
  };
type FlowCard = Node<Data, "card">;
function TreeCard({ data: d }: NodeProps<FlowCard>) {
  const Icon = d.segmentId ? MessageSquareText : d.depth ? GitBranch : Network;
  return (
    <div
      className={[
        "tree-card",
        "d" + d.depth,
        d.segmentId ? "segment" : "",
        d.selectedCard ? "chosen" : "",
      ].join(" ")}
    >
      {[Position.Left, Position.Right, Position.Top, Position.Bottom].map(
        (pos) => (
          <span key={pos}>
            <Handle type="source" id={"out-" + pos} position={pos} />
            <Handle type="target" id={"in-" + pos} position={pos} />
          </span>
        ),
      )}
      <button className="card-body" onClick={() => d.choose(d)}>
        <span className="node-type">
          <Icon size={13} />
          {d.segmentId
            ? "讨论主题"
            : d.depth
              ? "LEVEL 0" + d.depth
              : "MAIN THREAD"}
        </span>
        <strong>{d.title}</strong>
        <small>{d.detail}</small>
      </button>
      {d.collapsible && (
        <button
          className="fold nodrag nopan"
          aria-label={(d.folded ? "展开" : "折叠") + d.title}
          onClick={() => d.toggle(d.id)}
        >
          {d.folded ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
        </button>
      )}
    </div>
  );
}
const nodeTypes = { card: TreeCard };
interface Props {
  add: () => void;
  menu: (c: Card) => void;
  tree: Conversation;
  focus: string;
  locate: number;
  folded: Set<string>;
  toggle: (id: string) => void;
  choose: (c: Card) => void;
}
function Canvas({
  tree,
  focus,
  locate,
  folded,
  toggle,
  choose,
  add,
  menu,
}: Props) {
  const { fitView, zoomIn, zoomOut, setCenter, getZoom } = useReactFlow();
  const cards = useMemo(() => layout(tree, folded), [tree, folded]);
  const nodes: FlowCard[] = cards.map((c) => ({
    id: c.id,
    position: { x: c.x, y: c.y },
    type: "card",
    data: {
      ...c,
      selectedCard: c.id === focus,
      folded: folded.has(c.id),
      toggle,
      choose,
    },
  }));
  const edges = cards
    .filter((c) => c.parent)
    .map((c) => ({
      id: "edge-" + c.id,
      source: c.parent!,
      target: c.id,
      sourceHandle:
        "out-" +
        (c.connector === "down" ? "bottom" : c.side === -1 ? "left" : "right"),
      targetHandle:
        "in-" +
        (c.connector === "down" ? "top" : c.side === -1 ? "right" : "left"),
      type: "smoothstep",
      style: {
        stroke: ["#548b78", "#77a592", "#749bc2", "#a18cc3"][c.depth],
        strokeWidth: 1.8,
      },
    }));
  const shape = JSON.stringify(cards.map((c) => [c.id, c.x, c.y]));
  useEffect(() => {
    const frame = requestAnimationFrame(
      () => void fitView({ padding: 0.13, maxZoom: 1.15 }),
    );
    return () => cancelAnimationFrame(frame);
  }, [shape, fitView]);
  useEffect(() => {
    if (!locate) return;
    const c = cards.find((n) => n.id === focus);
    if (c) {
      const frame = requestAnimationFrame(
        () =>
          void setCenter(c.x + 85, c.y + 40, {
            zoom: Math.max(0.88, getZoom()),
            duration: 180,
          }),
      );
      return () => cancelAnimationFrame(frame);
    }
    // Recenter on an explicit navigation request only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locate]);
  return (
    <div className="canvas">
      <ReactFlow
        onNodeContextMenu={(e, n) => {
          e.preventDefault();
          const c = cards.find((c) => c.id === n.id);
          if (c) menu(c);
        }}
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        deleteKeyCode={null}
        minZoom={0.005}
        maxZoom={2}
        fitView
        fitViewOptions={{ padding: 0.13, maxZoom: 1.15 }}
      >
        <Background gap={18} size={1.2} color="#ced6cf" />
      </ReactFlow>
      <button className="add-main" onClick={add}>
        ＋ 新增主线节点
      </button>
      <div className="map-tools">
        <button aria-label="放大" onClick={() => zoomIn()}>
          <Plus />
        </button>
        <button aria-label="缩小" onClick={() => zoomOut()}>
          <Minus />
        </button>
        <i />
        <button
          aria-label="适应画布"
          onClick={() =>
            fitView({ padding: 0.13, maxZoom: 1.15, duration: 220 })
          }
        >
          <Maximize />
        </button>
      </div>
    </div>
  );
}
export function TreeMap(props: Props) {
  return (
    <section className="map panel">
      <div className="panel-title">
        <span>
          <Network />
          对话树
        </span>
        <small>
          <Layers2 size={14} />
          {props.tree.branches.length} 条对话流
        </small>
      </div>
      <ReactFlowProvider>
        <Canvas {...props} />
      </ReactFlowProvider>
      <div className="legend">
        {["主线", "一级支线", "二级支线", "三级支线"].map((x, i) => (
          <span key={x}>
            <i className={"dot dot" + i} />
            {x}
          </span>
        ))}
      </div>
    </section>
  );
}
