# ChatTree
让 ChatGPT 长对话可以被组织成有主线、支线、摘要和搜索功能的可视化对话树。

ChatTree 是一个使用 React、TypeScript、Vite 与 React Flow 构建的本地对话工作台。首次启动会载入 Java Practice Exam 示例，从 Q2 可以探索「构造器 → super() → super() 与 this() 的区别」，以及同级的「继承与多态」。

## 功能

- 点击节点浏览完整聊天，从指定消息手动创建支线，随时返回主线或父级创建位置。主线深度为 0，最多三级支线。消息与并列支线没有人为数量上限。
- 在画布上拖动以平移，滚轮或按钮缩放，使用卡片右上角折叠子树。新增分支后自动布局。MVP 禁止删除、重组节点。
- 录入模拟用户或助手消息，编辑分支标题、摘要、关键词。示例内容预先编写，网页不调用 AI。
- 搜索全部消息、分支及主题元数据。点击结果展开路径、定位节点并查看原文。
- 浏览器自动保存，JSON 可导入、导出。无需账号、API Key 或后端服务。清除浏览器数据前请导出备份，使用同一浏览器、地址和端口恢复记录。

## 本地运行（Windows / macOS / Linux）

安装 Node.js 22.12 或更新的 LTS 版本，在仓库根目录打开终端。审阅 MVP 时请使用 feat/chattree-mvp 分支。

```sh
npm install
npm run dev
```

打开终端给出的本地地址（默认 http://localhost:5173）。Windows PowerShell 若限制脚本执行，可用 npm.cmd 代替 npm。首次打开可从 Q2 消息右侧的分支图标创建支线，再在详情面板中添加模拟消息。

## 测试与生产构建

```sh
npm test
npm run build
npm run preview
```

测试覆盖深度、消息隔离、并列布局、搜索、存储、导入完整性和 Skill 协议。build 先执行严格 TypeScript 检查，再生成 web/dist。preview 预览构建产物。自动化或复现锁定依赖时使用 npm ci。

浏览器交互测试需先保持开发服务运行在 5173 端口，并安装桌面 Chrome，在第二个终端的仓库根目录运行：

```sh
npm run test:browser
```

也可设置 CHROME_PATH 指向 Chromium 可执行文件。浏览器测试使用独立的临时配置，验证折叠搜索定位、消息与刷新恢复、创建支线、资料修改、真实下载与文件导入。

## 项目结构与路线图

- [产品需求](docs/PRD.md) 与 [架构说明](docs/ARCHITECTURE.md) 记录交互约束和数据格式。
- [领域模型](web/src/core/model.ts)、[网页界面](web/src/ui/App.tsx)、[示例 JSON](examples/java-practice-exam.json) 和 [测试](tests/) 是主要开发入口。
- [ChatTree Skill](skills/chattree/SKILL.md) 定义七种用户指令；[v1 执行器](web/src/core/protocol.ts) 供未来宿主适配。

下一阶段优先实现 MCP 工具适配与授权快照读写，再验证用户确认后的摘要写回、上下文继承和大规模树的渲染性能。当前没有 ChatGPT 官方同步、在线模型、云数据库或协作服务。

## 许可证

MIT，见 [LICENSE](LICENSE)。
