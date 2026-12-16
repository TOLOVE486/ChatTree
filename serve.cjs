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
http
  .createServer((req, res) => {
    if (req.url === "/api/chat") return chat(req, res);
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
    console.error(
      err.code === "EADDRINUSE"
        ? "Port already in use. Close the previous ChatTree server and retry."
        : err.message,
    );
    process.exitCode = 1;
  })
  .listen(port, "127.0.0.1", () => {
    const url = "http://127.0.0.1:" + port + "/";
    console.log("ChatTree v0.3.0 - " + url + " - Keep this window open.");
    if (process.platform === "win32")
      require("node:child_process").execFile(
        "cmd.exe",
        ["/d", "/c", "start", "", url],
        (err) => {
          if (err) console.log("Open " + url + " manually.");
        },
      );
  });
