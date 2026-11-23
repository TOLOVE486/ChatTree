# 架构与协议

React + TypeScript + Vite 单页应用。React Flow 绘制节点和边，浏览器在本地处理对话内容、检索与导入导出。构建产物可由静态文件服务托管。

- `web/src/core/model.ts` 定义 Conversation、Branch、Message、Segment，提供无 UI 依赖的操作。branches 与每个 Branch.messages 的数组顺序即插入顺序。Segment 的首尾范围含端点。activeBranchId 指向活动分支。ContextProvider 是将来按引用读取祖先上下文的可选接口。
- `storage.ts` 定义 v1 快照边界。导入先解析临时快照，逐项检查角色、时间戳、全局实体 ID 唯一性、唯一主线、活动节点和消息范围，再替换当前数据。每条父边深度严格递减且父级必须存在，因此每条链都能到达主线。创建支线仅追加一个 Branch，不改写原始消息。
- `layout.ts` 将领域对象映射为独立卡片。主线主题纵向排列，一级子树交替向左、向右分配空间。每侧记录已占用的最低行，嵌套子树逐层缩进并向下铺开。分支挂在包含来源消息的主题上，无匹配时挂在父分支卡片上。折叠只影响视图。支持画布拖动，禁用创建连接、删除节点和手动重组。
- `ui/` 管理画布与详情。搜索命中携带实体 ID，可以展开祖先并聚焦卡片，同时在完整消息流中标出来源。元数据与消息归属分支，Segment 是该流的一段索引。
- `protocol.ts` 是可独立调用的 Skill v1 参考执行器。`execute(tree, command)` 返回响应和新快照，宿主负责校验外部快照、串行化写操作及持久化。命令表与输入输出约定见 [Skill](../skills/chattree/SKILL.md)。未来 MCP 服务可包装同一核心。本版没有注册远程工具。

## 存储与恢复

键名为 chattree.conversation.v1，完整格式见 [Java 示例](../examples/java-practice-exam.json)。选中的分支随快照保存，搜索、折叠和视图缩放是临时状态。没有产品数量上限，实际容量受浏览器内存和 localStorage 配额限制。保存失败时页面提示导出。无法解析旧存档时，页面展示示例并暂停自动保存，直到用户导入有效文件。请使用单个标签页编辑，多个窗口间没有写入协调。
