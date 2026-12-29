# 世界书规则引擎

世界书把背景资料拆成条目。玩家提到“灯塔”，需要带上灯塔的设定，但不一定需要附近所有地点的介绍。这个模块决定本轮选中哪些条目，并返回可检查的结果。没有模型调用，也不需要 API Key。

## 运行雾港示例

在此目录使用 Node.js 24。`npm ci` 按锁文件安装唯一的运行依赖 `re2js` 2.11.0（MIT），之后可以离线运行。

```sh
npm ci --ignore-scripts
npm run demo
npm test
```

[示例](examples/harbour.mjs) 先导入三条设定，导出为原生 JSON 并读回，再用同一句“去灯塔的路怎么走？”运行两次。

| 递归 | 选中条目 | 条目开销 |
| --- | --- | ---: |
| 关闭 | 旧灯塔 | 15 |
| 开启 | 旧灯塔、潮汐表 | 32 |

“旧灯塔”的正文提到“潮汐表”，所以第二轮能找到退潮后的路线。“船坞”没有命中。示例用 JavaScript 字符串长度计费，不代表模型 token 数。

## 接入

```js
import { parseBook } from './src/worldFiles.ts'
import { matchWorld } from './src/world.ts'

const world = parseBook({ entries: [
  { comment: '旧灯塔', key: ['灯塔'], content: '塔门旁挂着潮汐表。' }
] })
const result = matchWorld(world, ['灯塔在哪里？'], 'turn-1', text => text.length)
console.log(result.text, result.trace)
```

### [条目匹配与预算](src/world.ts)

`matchWorld(world, history, seed, cost, count, previous)` 的历史按从旧到新排列。默认先处理常驻条目，再按优先级降序匹配。启用递归时，每轮新增的正文参与下一轮匹配，同一条目不会重复选中，总共最多四轮。互斥组中只有首个入选条目生效。概率由种子和条目名决定。

- `cost` 应返回非负有限数。预算计算包括条目名和展开后的文字，不含总标题、用户输入和其他提示内容。超出预算的条目会跳过，继续尝试后续条目。
- `parts` 保留条目与展开文字；`text` 是拼接结果，不执行角色分配或消息插入。`trace` 记录开销、命中数、超预算数、无效表达式数与计时状态，名称最多展示 40 条。
- 使用持续与冷却时，保留同一个世界对象或稳定的 `timerId`，显式传入递增轮次 `count` 和上一轮的 `trace`。历史被截短时，不要把窗口长度当成总轮次。

### [JSON 导入导出](src/worldFiles.ts)

`parseBook` 接收已解析的 JSON 对象。`exportBook` 支持 `native`、`st`、`kelivo`、`2`、`3`，后两种为角色卡。跨格式转换仅覆盖部分字段，不保证与第三方客户端完全等价。包含动作触发条件的条目只能导出到原生格式，以免条件丢失。没有打包 PNG、CHARX 或文件选择器。

原生导出会排除顶层玩家资料和切换历史，但不是脱敏工具：条目正文、头像、原始扩展和卡片仍可能包含个人信息。分享前自行检查。导入内容按数据处理，不作为执行指令。

### [多人对白识别](src/worldDialogue.ts)

`worldSpeaker` 识别已登记角色及别名、`【角色：渡船人】` 和 `【旁白】`。返回角色、名称与正文，不负责生成对白。未识别时返回 `undefined`，调用方可保留原始段落。

## 来源与边界

提取自 DeepInking 1.8.17。独立版使用平台 UUID、直接导入 TypeScript，增加导出格式校验；不含客户端系统提示、玩家切换提示、历史存储和请求发送。测试全部使用虚构材料。见 [测试用例](tests/world.test.mjs)、[MIT 许可](../LICENSE) 和 [上游声明](../LICENSE.upstream)。
