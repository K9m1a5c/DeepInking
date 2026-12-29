import { drawingIntent } from '../src/drawingIntent.ts'
import { chatParagraphs, splitReplyBubbles } from '../src/replyBubbles.ts'
import { bubbleBoundary } from '../src/letterText.ts'
for (const text of ['帮我画只猫', '画好了吗？', '不用画了，取消']) {
  console.log(text, '→', drawingIntent(text))
}
const reply = `刚到家。\n下雨了。${bubbleBoundary}记得带伞。`
console.log(splitReplyBubbles(reply).flatMap(chatParagraphs))
