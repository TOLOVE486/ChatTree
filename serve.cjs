const chat = require("./chat.cjs");
const http = require("node:http"),
  fs = require("node:fs"),
  path = require("node:path");
const dist = path.join(__dirname, "web", "dist");
const files = new Set(
  fs.readdirSync(path.join(dist, "assets")).map((n) => "/assets/" + n),
);
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
};
const port = Number(process.argv[2] || 5272);
const url = "http://127.0.0.1:" + port + "/";
function openPage() {
  console.log("请在浏览器打开 " + url + " 并保持服务窗口打开。");
  if (process.platform === "win32") {
    require("node:child_process").execFile(
      "rundll32.exe",
      ["url.dll,FileProtocolHandler", url],
      (err) => {
        if (err) console.log("未能自动打开浏览器，请手动访问 " + url);
      },
    );
  }
}
http
  .createServer((req, res) => {
    if (req.url === "/api/chat" || req.url === "/api/models")
      return chat(req, res);
    const url = req.url.split("?")[0];
    if (url !== "/" && !files.has(url)) {
      res.writeHead(404);
      res.end();
      return;
    }
    const file = url === "/" ? "index.html" : url;
    res.setHeader(
      "Content-Type",
      types[path.extname(file)] || "application/octet-stream",
    );
    fs.createReadStream(path.join(dist, file)).pipe(res);
  })
  .on("error", (err) => {
    if (err.code !== "EADDRINUSE") {
      console.error(err.message);
      process.exitCode = 1;
      return;
    }
    console.log("端口 " + port + " 已被占用，正在检查 ChatTree 是否已启动…");
    fetch(url, { redirect: "error", signal: AbortSignal.timeout(2500) })
      .then(async (response) => {
        const page = await response.text();
        if (
          response.ok &&
          page.includes("<title>ChatTree v0.3.2 · 对话工作台</title>")
        ) {
          console.log("当前版本已在运行，正在重新打开页面。");
          openPage();
        } else throw Error();
      })
      .catch(() => {
        console.error(
          "请关闭旧版 ChatTree 的终端窗口后重试。如果其他程序占用了该端口，请先确认程序再处理。",
        );
        process.exitCode = 1;
      });
  })
  .listen(port, "127.0.0.1", () => {
    console.log("ChatTree v0.3.2 已启动。");
    openPage();
  });
