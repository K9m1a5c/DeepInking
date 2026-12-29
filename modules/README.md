# DeepInking 聊天工具模块

从 DeepInking 1.8.17 的客户端提取，供独立运行和测试。只处理文本与字节，不访问网络，不调用模型，不包含完整客户端。

[长文档定位](document-reader/) 和[世界书规则引擎](worldbook/) 各有独立的示例和测试。以下聊天工具使用 Node.js 24，无需安装依赖。在本目录运行：

```sh
node examples/chat.mjs
node --test tests/modules.test.mjs
```

## 接口

| 文件 | 用途 |
| --- | --- |
| [drawingIntent.ts](src/drawingIntent.ts) | 根据文字与上一条消息区分绘图请求、能力询问、进度询问和其他输入。只做规则匹配，不执行绘图。 |
| [letterText.ts](src/letterText.ts) | 规范化显式分隔符，保护代码围栏。`letterParts` 将超过八段的尾部合并进第八段。 |
| [replyBubbles.ts](src/replyBubbles.ts) | `splitReplyBubbles` 按显式标记切分回复，`chatParagraphs` 单独处理短句换行。支持流式分隔符和部分公式格式。 |
| [chatMathBubble.ts](src/chatMathBubble.ts) | 从两种固定的 LaTeX 气泡模板中提取文字和颜色，不匹配时返回 `null`。 |
| [imageMimeType.ts](src/imageMimeType.ts) | 从字节头识别 PNG、JPEG、WebP 等常见图像格式。 |
| [audioMimeType.ts](src/audioMimeType.ts) | 判断数据是否包含常见 MP3 头部特征。 |

“画好了吗？”返回 `status`，而“刚才那任务进度如何？”返回 `none`，两者都不触发新请求。不要把文本分类当作计费授权，也不要把文件头识别当作完整文件校验。

提取时将应用类型缩减为接口所需字段，改用本地 TypeScript 导入，移除了与手机状态、来信存储相关的应用逻辑。独立版还修正了双行公式气泡在换行命令后没有空格时的解析。公式处理仅转换字符串，不负责渲染或 HTML 安全过滤。

本目录采用 [MIT 许可](LICENSE)。上游项目 deepseek-ai/chat-demo 的 MIT 声明保留在 [LICENSE.upstream](LICENSE.upstream)。
