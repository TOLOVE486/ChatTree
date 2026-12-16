import { createRequire } from "node:module";
const chat = createRequire(import.meta.url)("../chat.cjs");
function install(server) {
  server.middlewares.use(chat);
}
export default {
  plugins: [
    {
      name: "chattree-local-api",
      configureServer: install,
      configurePreviewServer: install,
    },
  ],
};
