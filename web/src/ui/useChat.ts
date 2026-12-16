import { useLayoutEffect, useRef, useState } from "react";
import { complete, contextFor, type Config } from "../core/chat";
import { branch, type Conversation } from "../core/model";
import { append } from "../core/nodes";

export function useChat(
  tree: Conversation,
  focus: string,
  config: Config | null,
  commit: (next: Conversation, id: string) => void,
) {
  const latestCommit = useRef(commit);
  useLayoutEffect(() => {
    latestCommit.current = commit;
  }, [commit]);
  const [stream, setStream] = useState<string | null>(null);
  const [error, report] = useState("");
  const active = useRef<{
    controller: AbortController;
    source: Conversation;
  } | null>(null);
  function stop() {
    active.current?.controller.abort();
    active.current = null;
    setStream(null);
  }
  useLayoutEffect(() => {
    if (active.current && active.current.source !== tree) stop();
  }, [tree]);
  useLayoutEffect(() => {
    report("");
    return () => {
      active.current?.controller.abort();
      active.current = null;
    };
  }, [focus, config]);
  useLayoutEffect(() => {
    if (!active.current) setStream(null);
  }, [focus, config]);
  async function ask(source: Conversation, question: string, replace?: string) {
    if (!config || active.current) return;
    const controller = new AbortController();
    active.current = { controller, source };
    setStream("");
    report("");
    try {
      const id = source.activeBranchId;
      const answer = await complete(
        config,
        contextFor(source, id, question),
        controller.signal,
        setStream,
      );
      if (controller.signal.aborted) return;
      if (replace) {
        const branches = source.branches.map((b) =>
          b.id !== id
            ? b
            : {
                ...b,
                updatedAt: new Date().toISOString(),
                messages: b.messages.map((m) =>
                  m.id === replace
                    ? {
                        ...m,
                        content: answer,
                        createdAt: new Date().toISOString(),
                      }
                    : m,
                ),
              },
        );
        latestCommit.current({ ...source, branches }, replace);
      } else {
        const next = append(source, id, answer, "assistant", focus);
        const last =
          next.segments.find((s) => s.id === focus)?.lastMessageId ??
          branch(next, id).messages.at(-1)!.id;
        latestCommit.current(next, last);
      }
    } catch (e) {
      if (!controller.signal.aborted)
        report(e instanceof Error ? e.message : "生成失败");
    } finally {
      if (active.current?.controller === controller) stop();
    }
  }
  return { stream, error, ask, stop };
}
