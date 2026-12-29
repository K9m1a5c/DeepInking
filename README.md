# DeepInking

DeepInking 是一款第三方 AI 聊天客户端，提供 Android 版和网页版。用户可以配置 DeepSeek 等模型服务的 API，选择模型进行对话。

## 对话模式

- **普通对话**：用于日常问答、写作和文档阅读，支持上传文档并针对内容连续提问。
- **陪伴对话**：可以自定义角色设定，管理长期记忆。配置个人 API 并开启自主活动后，角色可以主动发消息、写日记和发布动态。
- **世界对话**：通过世界书设置故事背景、人物和关系，支持多角色互动。也可以从已有聊天中整理出独立的世界，保留原对话。

## 使用说明

使用个人 API 时，额度和费用由所选服务商决定。DeepInking 不是 DeepSeek 官方应用，不会改变官方应用的使用限额。Android 版和网页版的功能可能有所不同。

## 开源模块

以下模块可分别在 Node.js 24 下运行，不需要 API Key。

| 模块 | 功能 | 示例 |
| --- | --- | --- |
| [自主浏览](modules/autonomous-browsing/) | 选页、沿链接阅读、书签续读和来源引用 | [从码头公告找到潮汐表](modules/autonomous-browsing/examples/browse.mjs) |
| [长文档定位](modules/document-reader/) | 中英文章节目录、跨空白搜索、原文高亮坐标 | [在不同章节查找同一航标](modules/document-reader/examples/reader.mjs) |
| [世界书引擎](modules/worldbook/) | 递归匹配、上下文预算、持续与冷却、角色卡 JSON 转换、多人对白识别 | [对比开关递归时选中的设定](modules/worldbook/examples/harbour.mjs) |
| [聊天工具](modules/) | 聊天气泡拆分、公式气泡解析、绘图请求识别、媒体格式检测 | [拆分回复与识别绘图请求](modules/examples/chat.mjs) |

```sh
cd modules
npm run demo
npm test

cd autonomous-browsing
npm run demo
npm test

cd ../document-reader
npm run demo
npm test

cd ../worldbook
npm ci --ignore-scripts
npm run demo
npm test
```

[MIT 许可](modules/LICENSE) 适用于 `modules/` 下的代码、示例、测试和说明，不包括完整客户端、服务端或品牌资源。上游声明见 [LICENSE.upstream](modules/LICENSE.upstream)。

[版本记录](HISTORY.md) 从 2026 年 11 月 25 日的 Android 调试版开始，包含测试和正式构建。
