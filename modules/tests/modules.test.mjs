import { parseChatMathBubble, parseOvalChatMath } from '../src/chatMathBubble.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { drawingIntent, directDrawingPrompt } from '../src/drawingIntent.ts'
import { chatParagraphs, splitReplyBubbles, chatChunks } from '../src/replyBubbles.ts'
import { letterParts, bubbleBoundary as sep } from '../src/letterText.ts'
import { detectImageMimeType } from '../src/imageMimeType.ts'
import { isMp3 } from '../src/audioMimeType.ts'
for (const [text, expected] of [
  ['帮我画只猫','request'], ['刚才那任务进度如何？','none'], ['画好了吗？','status'],
  ['不用画了，取消','none'], ['你会画画吗？','capability'], ['“帮我画只猫”','none'],
  ['Please draw a lighthouse','request'], ['再来一张','none']
]) test(text, () => assert.equal(drawingIntent(text), expected))
test('短句改图只看紧邻消息', () => {
  const image = {role:'assistant',media:{kind:'image'}}
  assert.equal(drawingIntent('再来一张',[image]),'request')
  assert.equal(drawingIntent('再来一张',[image,{role:'assistant'}]),'none')
  assert.equal(drawingIntent('重试',[{role:'assistant',imageJob:{status:'pending'}}]),'none')
})
test('世界模式不解析绘图命令', () => {
  assert.equal(directDrawingPrompt('/draw moon'),'moon')
  assert.equal(directDrawingPrompt('/draw moon','world'),undefined)
})
test('围栏中的空行与标记保留', () => {
  const code = '看：\n```\ndef f():\n\n    pass\n'+sep+'\n```\n完'
  assert.deepEqual(splitReplyBubbles(code+'\n'+sep+'\n下一条'),[code,'下一条'])
  assert.deepEqual(chatParagraphs(code),[code])
})
test('连续空行', () => assert.deepEqual(chatParagraphs('a\n\n\n \n\nb'),['a','b']))
test('流式前缀不闪现', () => {
  for(let i=1;i<sep.length;i++) assert.deepEqual(splitReplyBubbles('好'+sep.slice(0,i),'…'),['好'])
  assert.deepEqual(splitReplyBubbles('好'+sep+'再见'),['好','再见'])
})
test('保留列表与已提交部分', () => assert.deepEqual(chatChunks(['a\nb','1. A\n2. B','好\n再见'],1),['a\nb','1. A\n2. B','好','再见']))
test('多行公式不拆开', () => assert.deepEqual(splitReplyBubbles('\\[\na+b\n\n=c\n\\]'),['$$\na+b\n=c\n$$']))
test('第八段合并剩余内容', () => assert.deepEqual(letterParts('123456789'.split('').join(sep)),['1','2','3','4','5','6','7','8\n\n9']))
test('图像头和截断数据', () => {
  const png = Uint8Array.of(137,80,78,71,13,10,26,10)
  assert.equal(detectImageMimeType(png),'image/png')
  assert.equal(detectImageMimeType(png.slice(0,7)),'')
  assert.equal(detectImageMimeType(new TextEncoder().encode('RIFF0000WEBP')),'image/webp')
})
test('MP3 标记和空数据', () => {
  assert.equal(isMp3(Uint8Array.of(73,68,51)),true)
  assert.equal(isMp3(new Uint8Array()),false)
})


test('椭圆气泡保留颜色并还原转义字符', () => {
  const input = String.raw`\colorbox{#fff}{\textcolor{#456}{\ovalbox{\textcolor{#112233}{A\&B}}}}`
  assert.deepEqual(parseOvalChatMath(input), {
    backgroundColor:'#fff', borderColor:'#456', color:'#112233', text:'A&B'
  })
})

test('双行消息模板解析出发送者和正文', () => {
  const input = String.raw`\begin{array}{cc}
    \begin{array}{c}\textcolor{#111}{\scriptsize\bullet A}\\
    \textcolor{#222}{\scalebox{1}{\bullet}}\end{array}
    &\hspace{1em}\raisebox{0pt}{\begin{array}{l}
    \raisebox{1pt}{\textcolor{#333}{\blacktriangleleft}}\hspace{0pt}
    \colorbox{#444}{\textcolor{#555}{\begin{array}{l}\textsf{早安}\\ \textsf{下雨了}\end{array}}}
    \raisebox{0pt}{\textcolor{#666}{\textsf{\scriptsize 已读}}}
    \end{array}}\end{array}`
  const compact = input.replace(String.raw`\\ \textsf`, String.raw`\\\textsf`)
  assert.notEqual(compact,input)
  const bubble = parseChatMathBubble(input)
  assert.deepEqual(parseChatMathBubble(compact),bubble)
  assert.equal(bubble?.name,'A')
  assert.deepEqual(bubble?.lines,['早安','下雨了'])
  assert.equal(bubble?.receiptColor,'#666')
})

test('普通公式、残缺模板和过长输入交还调用方', () => {
  for (const parse of [parseChatMathBubble, parseOvalChatMath]) {
    for (const input of ['x^2',String.raw`\colorbox{#fff}{\ovalbox{`, 'x'.repeat(8193)]) {
      assert.equal(parse(input),null)
    }
  }
})
