const color = String.raw`(#[\da-fA-F]{3}(?:[\da-fA-F]{3})?)`
const offset = String.raw`\{[-+]?\d+(?:\.\d+)?(?:cm|mm|em|pt)\}`
const raise = String.raw`\\(?:dsppMathRaise|raisebox)` + offset
const rowBreak = String.raw`\\\\`
const startArray = (columns: string) => String.raw`\\begin\{array\}\{` + columns + String.raw`\}`
const endArray = String.raw`\\end\{array\}`
const plain = String.raw`((?:\\[{}%#&_$ ]|[^{}\\])*)`
const textRow = String.raw`\\textsf\s*\{\s*` + plain + String.raw`\s*\}`

// Match the whole avatar/name + message template before replacing its absolute offsets.
// Other LaTeX drawings and formulas continue through KaTeX.
const template = new RegExp(
  [
    '^',
    String.raw`(?:\\small)?`,
    startArray('cc'),
    startArray('c'),
    String.raw`\\textcolor\{` +
      color +
      String.raw`\}\{\s*\\scriptsize\s*\\bullet\s*(?:\\ )?\s*` +
      plain +
      String.raw`\}`,
    rowBreak,
    String.raw`\\textcolor\{` +
      color +
      String.raw`\}\{\s*\\(?:scalebox\{\d+(?:\.\d+)?\}|htmlStyle\{display:inline-block;transform:scale\(\d+(?:\.\d+)?,\d+(?:\.\d+)?\)\})\s*\{\s*\\bullet\s*\}\s*\}`,
    endArray,
    '&',
    String.raw`\\hspace` + offset,
    raise + String.raw`\{`,
    startArray('l'),
    raise +
      String.raw`\{\s*\\textcolor\{` +
      color +
      String.raw`\}\{\s*\\blacktriangleleft\s*\}\s*\}`,
    String.raw`\\hspace` + offset,
    String.raw`\\colorbox\{` + color + String.raw`\}\{\s*\\textcolor\{` + color + String.raw`\}\{`,
    String.raw`([\s\S]*?)`,
    String.raw`\}\s*\}`,
    raise +
      String.raw`\{\s*\\textcolor\{` +
      color +
      String.raw`\}\{\s*\\textsf\{\s*\\scriptsize\s+已读\s*\}\s*\}\s*\}`,
    endArray,
    String.raw`\}`,
    endArray,
    '$',
  ].join(String.raw`\s*`)
)

const textArray = new RegExp('^' + startArray('l') + String.raw`\s*([\s\S]+?)\s*` + endArray + '$')
const textContent = new RegExp('^' + textRow + '$')
const unescapeText = (value: string) => value.replace(/\\([{}%#&_$ ])/g, '$1').trim()

const ovalTemplate = new RegExp(
  String.raw`^\\colorbox\{${color}\}\{\s*\\textcolor\{${color}\}\{\s*\\ovalbox\{\s*\\textcolor\{${color}\}\{${plain}\}\s*\}\s*\}\s*\}$`
)

export function parseOvalChatMath(value: string) {
  if (value.length > 8192 || !value.includes('\\ovalbox')) {
    return null
  }
  const match = ovalTemplate.exec(value.trim())
  if (!match) {
    return null
  }
  const [, backgroundColor, borderColor, color, body] = match
  return { backgroundColor, borderColor, color, text: unescapeText(body) }
}

export function parseChatMathBubble(value: string) {
  if (value.length > 8192 || !value.includes('\\colorbox')) {
    return null
  }
  const match = template.exec(value)
  if (!match) {
    return null
  }
  const [, nameColor, name, avatarColor, tailColor, bubbleColor, textColor, body, receiptColor] =
    match
  const content = body.trim().replace(/^\$\s*([\s\S]*?)\s*\$$/, '$1')
  const rows = textArray.exec(content)?.[1]
  const lines = (rows ? rows.split(/\\\\(?=\s*\\textsf\s*\{)/) : [content]).map((row) =>
    unescapeText(textContent.exec(row.trim())?.[1] ?? '')
  )
  const sender = unescapeText(name)
  if (lines.some((line) => !line) || !sender) {
    return null
  }
  return {
    name: sender,
    lines,
    nameColor,
    avatarColor,
    tailColor,
    bubbleColor,
    textColor,
    receiptColor,
  }
}
