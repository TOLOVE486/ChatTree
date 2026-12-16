# ChatTree 0.2.2

在本地整理 ChatGPT 长对话。首次启动会读取旧版存档，没有存档时显示 Java Practice Exam 示例。

## Windows 快速启动

[下载 ChatTree-windows-v0.2.2.zip](https://github.com/TOLOVE486/ChatTree/archive/refs/heads/windows-v0.2.2.zip)。已安装 Node.js 的用户可以将压缩包全部解压到新目录，双击 Start-ChatTree.cmd，保持终端开启。若未自动打开，请访问 http://127.0.0.1:5272/ 并检查左上角 v0.2.2 标识。

main 分支的 Code → Download ZIP 和 Source code 只含源码，需按下文安装依赖并构建后才能使用启动脚本。不同地址或端口的浏览器存储彼此独立，迁移旧记录请先在旧页面导出 JSON。

## 导入真实对话

1. 在 ChatGPT 的设置中进入「数据控制」，选择「导出数据」，从邮件下载 ZIP。
2. 在 ChatTree 点「导入对话」，选择完整 ZIP 或 conversations.json。勾选要保留的聊天再点「导入所选」。同一聊天的其他回答路径单独列出，每条所选路径各建一棵树，保留原有树。
3. 也可选择 ChatTree 单树备份，或粘贴以「用户：」「助手：」分轮的文本。右上角「导出 JSON」备份当前树及内嵌文件，请妥善保管。

所有解析都在浏览器内完成。读取 mapping 中可见的用户和助手文本，支持 Markdown、表格、代码高亮、数学公式与原文切换。ZIP 中能按引用匹配到的 PNG、JPEG、GIF、WebP 可点击查看原图，附件可下载。仅有 JSON 引用时会提示缺失，不会请求远程图片。隐藏消息、工具日志和不支持的媒体格式不会还原为聊天内容。官方格式可能变化，大文件受设备内存与浏览器配额限制。

## 整理对话

- 聊天框按 Enter 发送，Shift + Enter 换行。空支线可直接点「创建子支线」，填写当前支线的首条用户消息作为起点。最多三级。
- 从已有消息创建主题时，列表只显示尚未划入主题的主线消息。结束位置不能跨过已用范围。删除主题后，未被其他主题引用的原文会重新可选。

- 拖动两栏间的竖线调整宽度，双击恢复默认。键盘聚焦分隔线后可用左右键调整，回车重置。浏览器会记住比例。

- 在画布底部或节点详情选择「新增主线节点」。填写标题和首条用户消息，或选择已有主线消息的首尾范围。可追加或插入任意主线主题之前。选中主题后输入消息会续写到该主题末尾。选中树根则在完整主线末尾追加。
- 右键节点或点详情下方的「•••」管理节点。删除主题保留原文，删除支线会移除其中的消息。可选择同时删除子树，或把子支线保留在上一级的分叉位置。删除根节点需确认删除整棵树。删除无法撤销，建议先导出。
- 搜索正文、标题、摘要或关键词可展开路径并定位。主线深度为 0，最多三级支线。主线节点、同级支线和消息均不设数量上限。
- 点「工作区」管理多棵树、新建或重命名工作区。点头像设置昵称和主题。数据保存在当前浏览器、地址和端口对应的 IndexedDB，请用单个标签页编辑并定期备份。无需账号或 API Key，不会自动同步官方历史。

## 本地运行（Windows / macOS / Linux）

安装 Node.js 22.12 或更新的 LTS 版本，在仓库根目录打开终端。

```sh
npm ci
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

当前没有 ChatGPT 官方同步、在线模型、云数据库或协作服务。

## 许可证

MIT，见 [LICENSE](LICENSE)。
