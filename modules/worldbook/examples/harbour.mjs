import { parseBook, exportBook } from '../src/worldFiles.ts'
import { matchWorld } from '../src/world.ts'
import { worldSpeaker } from '../src/worldDialogue.ts'

// A fictional book: the tide table is only relevant through the lighthouse.
const world = parseBook({
  name: '雾港', recursive_scanning: true,
  entries: [
    { comment: '旧灯塔', key: ['灯塔'], content: '塔门旁挂着潮汐表。' },
    { comment: '潮汐表', key: ['潮汐表'], content: '退潮后才能步行到北岸。' },
    { comment: '船坞', key: ['修船'], content: '船坞周日休息。' },
  ]
})
const question = '去灯塔的路怎么走？'
const restored = parseBook(JSON.parse(JSON.stringify(exportBook(world, 'native'))))
for (const recursive of [false, true]) {
  const result = matchWorld({ ...restored, recursive }, [question], 'turn-1', s => s.length)
  console.log(recursive ? '开启递归' : '关闭递归', result.trace.names, '正文开销', result.trace.tokens)
}
const line = worldSpeaker(restored, '【角色：渡船人】等潮水退了再走。')
console.log(line.name, line.text)
