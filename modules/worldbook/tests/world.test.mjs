import test from 'node:test'
import assert from 'node:assert/strict'
import { matchWorld, restoreWorld, attachBook } from '../src/world.ts'
import { parseBook, exportBook } from '../src/worldFiles.ts'
import { worldSpeaker } from '../src/worldDialogue.ts'

const entry = (name, key, text, opts = {}) => ({name, keys:[key], text, ...opts})
const book = (entries, opts = {}) => restoreWorld({entries, ...opts})
const run = (w, text, n=1, prev) => matchWorld(w, [text], 'fixed', s => s.length, n, prev)
const roundtrip = (w, fmt) => parseBook(JSON.parse(JSON.stringify(exportBook(w, fmt))))

test('循环引用只选一次，关闭递归不扫描条目正文', () => {
  const w = book([entry('A','深渊','潮声'),entry('B','潮声','深渊')])
  assert.deepEqual(run(w,'深渊').trace.names,['A'])
  assert.deepEqual(run({...w,recursive:true},'深渊').trace.names,['A','B'])
})
test('递归最多四轮', () => {
  const w = book([0,1,2,3,4].map(i=>entry('项'+i,'线索'+i,'线索'+(i+1))),{recursive:true})
  assert.equal(run(w,'线索0').trace.total,4)
})
test('优先级决定预算分配，超额项留下记录', () => {
  const w=book([entry('低','门','一',{order:1}),entry('高','门','二',{order:2})],{budget:100})
  const result=matchWorld(w,['门'],'demo',()=>60)
  assert.deepEqual(result.trace.names,['高'])
  assert.equal(result.skipped[0].name,'低')
  assert.equal(result.trace.tokens,60)
})
test('关闭条目、附加书和主书可分别控制', () => {
  const w=attachBook(book([entry('A','国王','a',{enabled:false})]),book([entry('B','国王','b')],{name:'城堡'}))
  assert.deepEqual(run({...w,enabled:false},'国王').trace.names,['城堡 · B'])
  w.sources[0].enabled=false
  assert.equal(run(w,'国王').trace.total,0)
})
test('次关键词全部满足', () => {
  const w=book([entry('A','龙','a',{logic:3,secondary:['火','山']})])
  assert.equal(run(w,'龙与火').trace.total,0)
  assert.equal(run(w,'龙与火山').trace.total,1)
})
test('无效表达式不影响其他条目', () => {
  const w=book([entry('A','[','bad',{regex:true}),entry('B','^port[0-9]+$','ok',{regex:true})])
  const {trace}=run(w,'Port42')
  assert.equal(trace.invalid,1)
  assert.deepEqual(trace.names,['B'])
})
test('互斥组、概率和占位符', () => {
  const w=book([entry('A','港','{{user}}',{group:'g'}),entry('B','港','b',{group:'g'}),entry('C','港','c',{chance:0})],{user:'旅人'})
  assert.deepEqual(run(w,'港').trace.names,['A'])
  assert.match(run(w,'港').text,/旅人/)
})
test('持续一轮、冷却一轮再重新命中', () => {
  const w=book([entry('A','钟','a',{sticky:1,cooldown:1})])
  let prev
  const counts=['钟','风','钟','钟'].map((text,i)=>{
    prev=run(w,text,i+1,prev).trace
    return prev.total
  })
  assert.deepEqual(counts,[1,1,0,1])
})
test('动作只匹配当前肯定输入，拒绝丢失条件的导出', () => {
  const w=book([entry('暗室','拉下扳手','门开了',{actionOnly:true})])
  assert.equal(run(w,'要不要拉下扳手？').trace.total,0)
  assert.equal(run(roundtrip(w,'native'),'我拉下扳手。').trace.total,1)
  for(const fmt of ['st','kelivo','2','3']) assert.throws(()=>exportBook(w,fmt),/动作/)
})
test('原生导出排除玩家资料和切换历史', () => {
  const w=book([],{playerProfile:'样例',playerTurns:[{at:1,key:'demo',slot:1}],playerSwitchAt:1})
  const out=exportBook(w,'native').world
  for(const key of ['playerProfile','playerTurns','playerSwitchAt']) assert.ok(!(key in out))
  assert.equal(w.playerProfile,'样例')
})
for(const fmt of ['st','kelivo','2','3']) test(fmt+' 的基本条目经 JSON 往返仍能触发',()=>{
  const w=book([entry('塔','灯塔','潮声')],{name:'岛'})
  const restored=roundtrip(w,fmt)
  assert.ok(run(restored,'灯塔').selected.some(e=>e.text==='潮声'))
})
test('角色别名、临时角色、旁白和普通标题',()=>{
  const w=book([entry('守塔人','阿灯','值夜',{character:true})])
  assert.equal(worldSpeaker(w,'【阿灯】点灯了').actor.name,'守塔人')
  assert.equal(worldSpeaker(w,'【角色：旅人】你好').name,'旅人')
  assert.equal(worldSpeaker(w,'【旁白】天黑了').narrator,true)
  assert.equal(worldSpeaker(w,'【标题】\n文字'),undefined)
})
test('非法条目与重复书号报错',()=>{
  assert.throws(()=>parseBook({entries:[{}]}),/content/)
  assert.throws(()=>book([],{sources:[{id:'a'},{id:'a'}]}),/重复/)
  assert.throws(()=>book(Array(3001).fill({})),/3000/)
  assert.throws(()=>exportBook(book([]),'other'),/格式/)
})
