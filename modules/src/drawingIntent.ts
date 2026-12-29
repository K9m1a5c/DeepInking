export type ConversationMode = 'normal' | 'companion' | 'world'
export type Message = { role: string; media?: {kind: string}; imageJob?: {status: string} }

// Configuring a provider does not authorize spending on every turn. Only inspect the
// user's own text. The model still decides whether to submit an eligible request.
const quoted = /```[\s\S]*?(?:```|(?![\s\S]))|`[^`\n]*`|^[ \t]*>.*$|“[^”]*”|「[^」]*」|『[^』]*』|‘[^’]*’|"[^"\n]*"|'[^'\n]*'/gmu
const cancelled = /(?:不要|不用|不必|禁止|别|无需|停止|取消|不想|不需要|不许|不准)(?:再|给我|实际|真的|直接|继续|帮我|去|现在|自动|进行|重新|马上|为我|你){0,4}(?:生图|出图|作画|绘图|画|绘制|生成|发图|发照片|图片)|算了|取消|先别|先等|不用了|不画了|别发|纯文字|只(?:要|用|写|发)文字|\b(?:do not|don't|never|cancel|text only)\b/iu
const discussion = /提示词|画法|教程|怎么|如何|多少钱|多久|多少次|收费|价格|扣费|为什么|为啥|干嘛|干什么|功能|什么意思|失败了|哪里|有没有|要不要|翻译|举例|假如|如果|当我说|的时候|(?:他说|她说|我说)[，,:：]|\b(?:prompt|translate|how to|why|cost)\b/iu
const revision = /^(?:再来(?:一?张|一次)?|重来一张|再试一次|重试|换(?:一?张|个角度|个背景|种风格)|把(?:背景|颜色|发色|表情|衣服|构图|画风|姿势|角度)(?:换成|改成|改为).{1,32}|(?:换成|改成|改为)(?:.{1,12}(?:色|画风|风格|构图)|水彩|油画|素描|横版|竖版|黑白)|another one|try again)(?:吧|呀|啊)?[。！!~～\s]*$/iu
const english = /^(?:please\s+)?(?:(?:can|could|would) you\s+)?(?:please\s+)?(?:draw (?!a conclusion|the line|from\b)|paint |sketch |redraw |(?:generate|create|make|send) (?:me )?(?:an? |another )?(?:image|picture|photo|illustration|portrait|selfie|poster|wallpaper)\b)/iu

function asksForPicture(clause: string) {
  // Match a request at the start of a clause, not a verb somewhere in a story.
  const start = clause.trim()
  const action = start.replace(/^(?:请问|请|麻烦|能不能|能否|可以|能|我想让你|我想要|我要|你|帮我|给我|为我|替我|帮忙|也|再|重新|直接|现在|调用生图工具){0,7}\s*/u, '')
  if (/^(?:画[一张个幅只朵下出成条]|(?:绘制|重画|补画)(?!了|的|过)|(?:我)?想看看?你的?(?:照片|自拍照?)(?:吧|呀|啊)?$)/u.test(action)) { return true }
  if (/^(?:画图|画画|画|作画|生图|出图|改图|修图)(?:吧|呀|啊|给我看看|[：:\s].*)?$/u.test(action)) { return true }
  if (/^(?:请|麻烦|帮我|给我|为我|替我)/u.test(start) && /^画(?!面|质|风|法|家|图|画)/u.test(action)) { return true }
  if (/^(?:把|将).{1,40}画(?:出来|成|一下)|^(?:根据|按|照着|用).{1,40}(?:画[一张个幅只朵下出成图]|绘制|生图|出图)/u.test(action)) { return true }
  if (/^(?:把|将)(?:上|这|那)张(?:图(?:片)?|照片|画).{0,16}(?:改成|换成|改为|变成)|^(?:修改|调整|改一下|修一下)(?:上|这|那)张(?:图|照片|画)/u.test(action)) { return true }
  // Require a picture as the object, rather than a passing mention (e.g. a story about a photo).
  return /^(?:生成|制作|设计|做|出|来|发|拍|送)(?:给我)?(?:一?[张幅个份套].{0,24}|你的?)?(?:图片|图像|插图|插画|照片|自拍照?|头像|壁纸|海报|配图|表情包|封面|图)(?:吧|呀|啊|哦|给我看看|[：:\s].*)?$/u.test(action)
}

export function drawingIntent(text: string, history: readonly Message[] = []) {
  const input = text.replace(quoted, ' ').trim()
  if (!input || cancelled.test(input) || discussion.test(input)) { return 'none' }
  if (/^(?:你|现在|你现在)?(?:能|可以|会|支持|能不能)(?:画图|画画|生图|绘图|生成图片)(?:了|吗|嘛|么|呀|[？?\s])*$/u.test(input)) { return 'capability' }
  if (/^(?:图呢|图片呢|画好了吗|画完了吗|我?没(?:有)?看到图)[？?！!。\s]*$/u.test(input)) { return 'status' }
  if (english.test(input) || input.split(/[，,。！？!?；;\n]|\s(?=你?(?:请|帮我|给我|为我))/u).some(asksForPicture)) { return 'request' }
  if (revision.test(input)) {
    // Never use a model promise, an old drawing on another branch or a pending job as consent.
    const last = history.at(-1)
    return last?.role === 'assistant' && (last.media?.kind === 'image' ||
      (last.imageJob && last.imageJob.status !== 'pending' && /^(?:重试|再试一次|try again)/iu.test(input))) ? 'request' : 'none'
  }
  return 'none'
}

/** A slash command sends just its description to the image provider. */
export const directDrawingPrompt = (text: string, mode: ConversationMode = 'normal') =>
  mode === 'world' ? undefined : /^\/(?:draw|画图|生图)\s+([\s\S]+)$/iu.exec(text.trim())?.[1].trim() || undefined
