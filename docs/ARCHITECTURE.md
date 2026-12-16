# 架构与协议

React + TypeScript + Vite 单页应用。React Flow 绘制节点和边，浏览器在本地处理对话内容、检索与导入导出。构建产物可由静态文件服务托管。

- `web/src/core/model.ts` 定义 Conversation、Branch、Message、Segment，提供无 UI 依赖的操作。branches 与每个 Branch.messages 的数组顺序即插入顺序。Segment 的首尾范围含端点。activeBranchId 指向活动分支。ContextProvider 是将来按引用读取祖先上下文的可选接口。
- `storage.ts` 定义 v1 快照边界。导入先解析临时快照，逐项检查角色、时间戳、全局实体 ID 唯一性、唯一主线、活动节点和消息范围，再替换当前数据。每条父边深度严格递减且父级必须存在，因此每条链都能到达主线。创建支线仅追加一个 Branch，不改写原始消息。
- `layout.ts` 将领域对象映射为独立卡片。主线主题纵向排列，一级子树交替向左、向右分配空间。每侧记录已占用的最低行，嵌套子树逐层缩进并向下铺开。分支挂在包含来源消息的主题上，无匹配时挂在父分支卡片上。折叠只影响视图。支持画布拖动，禁用创建连接、删除节点和手动重组。
- `ui/` 管理画布与详情。搜索命中携带实体 ID，可以展开祖先并聚焦卡片，同时在完整消息流中标出来源。元数据与消息归属分支，Segment 是该流的一段索引。
- `protocol.ts` 是可独立调用的 Skill v1 参考执行器。`execute(tree, command)` 返回响应和新快照，宿主负责校验外部快照、串行化写操作及持久化。命令表与输入输出约定见 [Skill](../skills/chattree/SKILL.md)。未来 MCP 服务可包装同一核心。本版没有注册远程工具。

## 存储与恢复

Library 在 IndexedDB 的 chattree.library.v2 键保存工作区列表、各树、选择和偏好。首次启动读取旧版 localStorage 的 chattree.conversation.v1，保留原键。导出仍是单树 v1 JSON，Message.files 可选，内含名称和可选的本地 data URL。Branch.originSegmentId 可选，用于消除主题范围重叠时的歧义，要求来源消息位于父分支对应主题中。示例见 examples/java-practice-exam.json。

nodes.ts 处理主题和删除。删除支线后若保留后代，直接子支线继承原分叉点，整组后代深度减一。删除主题仅移除标记和指定的子树。结果重新通过快照校验。import.ts 从选中路径末端追溯父链，逆序还原可见消息，按需读取 ZIP 附件。

存储每次写入整个工作区集合。大归档受内存和配额限制，不支持多标签页并发编辑。自动化测试使用模拟归档，未验证所有官方导出版本。

## v0.3 自定义模型

chat.cjs 由 serve.cjs 和 Vite 共用，只在本机接受同源 JSON POST。配置保存在 Library 组件的独立内存状态中，每次请求通过本机转发 Bearer 鉴权，禁止重定向。请求体上限 16 MiB，超时 180 秒。core/chat.ts 按消息 ID 截断祖先链，解析 Chat Completions 的流式 SSE 或普通 JSON。useChat 暂存流式内容，成功后才写入源分支。tests/chat.mjs 使用本机模拟服务。

## 模型选择

本机 POST /api/models 只需地址和密钥，服务端向对应的 /models 发起 GET，返回去重的模型 ID。与 /api/chat 共享地址校验、请求来源限制和 Bearer 鉴权。列表只保存在设置弹窗内，修改地址或密钥会清空列表。服务商错误只映射已知错误码，不向页面传递服务商的错误原文。
