# ChatTree

**把长对话整理成一棵可以继续追问的树。** 从任意一条消息创建支线，单独讨论一个细节，随时回到主线继续原来的话题。

ChatTree 在浏览器本地保存对话。无需 API Key 就能导入 ChatGPT 聊天记录、整理主题和搜索原文。也可以接入自己的模型，在选中的支线上继续对话。

[下载 Windows 预构建版](https://github.com/TOLOVE486/ChatTree/archive/refs/heads/windows-v0.4.0.zip) · [从源码运行](#从源码运行) · [导入对话](#导入真实对话) · [连接模型](#连接与切换模型) · [版本记录](https://github.com/TOLOVE486/ChatTree/releases)

## 使用示意图

[![ChatTree v0.4.0 工作台。左侧的「分支追问」主题分出「上下文范围」和「切换模型」两条支线，右侧显示消息原文和输入框。](docs/images/chattree-v0.4.0.png)](docs/images/chattree-v0.4.0.png)

图中是 ChatTree v0.4.0 的离线界面。示例对话为演示操作而编写，未调用外部模型。

### 试一试图中的对话树

1. 打开[示例文件](examples/getting-started.json)，点击 GitHub 的「Download raw file」下载 JSON。启动 ChatTree 后，点击「导入对话」，选择文件并点击「导入所选」。
2. 在左侧点「分支追问」，右侧会定位到相关消息。再点「上下文范围」或「切换模型」，查看同一条消息引出的两段独立讨论。
3. 想继续追问时，点击任意一条主线消息右上角的分支图标，填写标题后点击「创建支线」。点击「上一级」即可返回分叉点。

离线录入只保存消息。要获得 AI 回复，先在「模型设置」中启用连接，再从输入框上方选择模型。

## Windows 快速启动

1. 安装 [Node.js](https://nodejs.org/) 22.12 或更新的 LTS 版本。
2. [下载 ChatTree-windows-v0.4.0.zip](https://github.com/TOLOVE486/ChatTree/archive/refs/heads/windows-v0.4.0.zip)，全部解压到新文件夹。预构建版无需运行 `npm ci`。
3. 双击 `Start-ChatTree.cmd`，保持终端开启。若未自动打开，请访问 http://127.0.0.1:5272/ 并检查左上角的 v0.4.0 标识。

首次启动会读取旧版存档。没有存档时会显示 Java Practice Exam 示例，导入上面的示例文件即可另建图中的对话树。

若双击无反应，在解压后的文件夹地址栏输入 cmd 并回车，运行 `node serve.cjs` 查看启动结果。若旧版仍在运行，请先在旧窗口按 Ctrl+C。

main 分支的 Code → Download ZIP 和 Source code 只含源码，需按下文安装依赖并构建后才能使用启动脚本。不同地址或端口的浏览器存储彼此独立，迁移旧记录请先在旧页面导出 JSON。

## 连接与切换模型

默认离线。ChatTree 不限制连接数、每个连接的模型数或累计调用次数。每次只向当前选中的模型发送一次请求。模型使用权限、费用、速率和上下文长度由服务商决定。ChatGPT 订阅不含 OpenAI API 额度。

1. 点输入框上方「离线 · 模型设置」或头像 → 模型设置。首次默认选中 DeepSeek 官方。按需填写「连接名称」，例如「个人」或「工作」。
2. 选择服务商和接口格式，核对地址，再在本机填写 API Key。只使用可信的地址，远程必须使用 HTTPS，本机可用 HTTP。修改地址会清空表单中的密钥和模型。
3. 点「获取模型」，选择支持文本对话的模型。列表查询不发送聊天记录，但可能包括不支持聊天的模型。示例模型不代表账号权限。服务商不提供列表时可手动输入模型 ID，点「加入模型列表」可继续录入其他 ID。刷新列表会保留手动添加的模型。
4. 可点「测试连接」发送一条可能计费的短消息。点「保存并启用」后，在输入框上方的下拉菜单中切换该连接下的模型。模型选择适用于本页所有工作区。
5. 再点「模型设置」→「新增连接」添加其他服务商或同一服务商的其他账号。若在已有连接上修改并保存，会更新该连接。选择「离线录入」可暂停模型调用，连接仍可切回。删除连接不会删除聊天记录。

| 服务商 | 接口格式 | 基础地址 |
| --- | --- | --- |
| [DeepSeek](https://platform.deepseek.com/api_keys) | OpenAI Chat Completions | `https://api.deepseek.com` |
| [OpenAI](https://platform.openai.com/api-keys) | OpenAI Chat Completions 或 OpenAI Responses | `https://api.openai.com/v1` |
| [Anthropic](https://console.anthropic.com/settings/keys) | Anthropic Messages | `https://api.anthropic.com/v1` |
| [Gemini](https://aistudio.google.com/apikey) | Gemini generateContent | `https://generativelanguage.googleapis.com/v1beta` |
| Ollama 本机 | Ollama Chat | `http://127.0.0.1:11434` |

其他服务商选「自定义兼容接口」，按其文档选择上述五种格式之一，填写包含版本路径的基础地址。兼容 Chat Completions 的服务也可填完整的 `/chat/completions` 地址。本机 Ollama 需先运行服务并安装模型。暂不支持需要额外签名、特殊请求头或查询参数的接口。

**连接配置和密钥仅保留在本页内存中**，刷新或关闭后需重新填写，不写入聊天备份。只通过本机启动器或本机 Vite 服务使用，纯静态托管不提供模型接口。提示 401 时核对密钥，提示额度不足时检查服务商的账单与用量上限。不要在报错截图中包含密钥。

发送时会把当前分支截至问题的文本和各祖先截至分叉点的文本传给所选服务商，可能包括其他模型此前的回答，不上传附件、旁支或分叉后的父级消息。切换模型本身不会发出请求。切换节点或停止会取消未完成的回答，问题保留，可按「请求回答」重试。最近一轮没有附件且回答未作为分叉点时，可确认重新生成，成功后替换该回答。

本机服务单次请求体上限 16 MiB，获取列表超时 20 秒，生成回答超时 180 秒。Anthropic Messages 请求使用 `max_tokens=4096`。长对话仍可能超过模型上下文上限。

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
- 点「工作区」管理多棵树、新建或重命名工作区。点头像设置昵称和主题。数据保存在当前浏览器、地址和端口对应的 IndexedDB，请用单个标签页编辑并定期备份。离线使用无需账号或 API Key，不会自动同步官方历史。

## 从源码运行

在 Windows、macOS 或 Linux 上安装 Node.js 22.12 或更新的 LTS 版本，在仓库根目录打开终端。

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
npm run test:chat
```

也可设置 CHROME_PATH 指向 Chromium 可执行文件。浏览器测试使用独立的临时配置，验证折叠搜索定位、消息与刷新恢复、创建支线、资料修改、真实下载与文件导入。`test:chat` 使用本机模拟服务验证五种接口格式、同服务多账号切换与分支上下文，不需要真实 API Key。

## 项目结构

- [产品需求](docs/PRD.md) 与 [架构说明](docs/ARCHITECTURE.md) 记录交互约束和数据格式。
- [领域模型](web/src/core/model.ts)、[网页界面](web/src/ui/App.tsx)、[示例 JSON](examples/java-practice-exam.json) 和 [测试](tests/) 是主要开发入口。
- [ChatTree Skill](skills/chattree/SKILL.md) 定义七种用户指令；[v1 执行器](web/src/core/protocol.ts) 供未来宿主适配。

当前没有 ChatGPT 官方同步、云数据库或协作服务。

## 许可证

MIT，见 [LICENSE](LICENSE)。
