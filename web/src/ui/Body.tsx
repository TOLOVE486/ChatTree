import Markdown from "react-markdown";
import gfm from "remark-gfm";
import math from "remark-math";
import katex from "rehype-katex";
import highlight from "rehype-highlight";
import "katex/dist/katex.min.css";
import "highlight.js/styles/github.css";
import type { Message } from "../core/model";
import { memo, useState } from "react";
export default memo(function Body({ message }: { message: Message }) {
  const [image, view] = useState(""),
    [raw, setRaw] = useState(false);
  return (
    <div className="rich">
      {raw ? (
        <pre className="raw">{message.content}</pre>
      ) : (
        <Markdown
          remarkPlugins={[gfm, math]}
          rehypePlugins={[katex, highlight]}

          components={{
            img: ({ alt }) => <span>[外部图片未加载 {alt}]</span>,
            a: ({ href, children }) => (
              <a href={href} target="_blank" rel="noreferrer">
                {children}
              </a>
            ),
          }}
        >
          {message.content
            .replace(/\\\[([\s\S]*?)\\\]/g, (_, s) => "$$\n" + s + "\n$$")
            .replace(/\\\((.*?)\\\)/g, (_, s) => "$" + s + "$")}
        </Markdown>
      )}
      <button className="raw-toggle" onClick={() => setRaw(!raw)}>
        {raw ? "查看排版" : "查看原文"}
      </button>
      {message.files?.map(({ name, data }, i) => (
        <div key={i}>
          {data ? (
            <>
              {data.startsWith("data:image/") && (
                <button onClick={() => view(data)}>
                  <img loading="lazy" src={data} alt={name} />
                </button>
              )}
              <a href={data} download={name}>
                下载 {name}
              </a>
            </>
          ) : (
            name + "（导出包中缺少文件）"
          )}
        </div>
      ))}
      {image && (
        <dialog
          className="photo"
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={() => view("")}
        >
          <button onClick={() => view("")}>关闭原图</button>
          <img src={image} alt="原图" />
        </dialog>
      )}
    </div>
  );
});
