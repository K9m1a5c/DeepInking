import { bubbleBoundary as boundary, normalizeBubbleLines, pendingBubbleBoundary } from './letterText.ts'

const fenceStart = /^ {0,3}(`{3,}|~{3,})/

const decorativeMath = /\\(?:colorbox|fcolorbox|rotatebox|scalebox|raisebox)\b/

// KaTeX's raisebox takes a text box. Enter math mode inside it so nested arrays
// still render, and let KaTeX include the shift in the formula's height and depth.
export const ovalMathClass = 'dspp-math-ovalbox'
export const decorationMathMacros = {
  '\\dsppMathRaise': '\\raisebox{#1}{$#2$}',
  '\\ovalbox': '\\htmlClass{' + ovalMathClass + '}{\\fbox{#1}}',
}

const adjustDecorations = (source: string) =>
  source
    .replace(
      /(\\(?:f?colorbox)\{[^{}]+\}(?:\{#[a-f\d]{3,8}\})?\{\s*(?:\\textcolor\{[^{}]+\}\{\s*)?)(\\begin\{array\}[\s\S]*?\\end\{array\})/gi,
      (_, box: string, array: string) => box + '$' + array + '$'
    )
    .replace(
      /\\begin\{array\}\{((?:[clr| ]|@\{\\hspace\{\s*\d+(?:\.\d+)?(?:cm|mm|em|pt)\s*\}\})+)\}/g,
      (_, columns: string) =>
        '\\begin{array}{' + columns.replace(/@\{\\hspace\{[^{}]+\}\}/g, '') + '}'
    )
    .replace(/\\raisebox(?=\{-?\d{1,3}(?:\.\d{1,3})?(?:cm|mm|em|pt)\}\s*\{)/g, '\\dsppMathRaise')
    .replace(
      /\\rotatebox\{(-?\d{1,3}(?:\.\d{1,2})?)\}(?=\s*\{)/g,
      '\\htmlStyle{display:inline-block;transform:rotate($1deg)}'
    )
    .replace(
      /\\scalebox\{(\d(?:\.\d{1,2})?)\}(?:\[(\d(?:\.\d{1,2})?)\])?(?=\s*\{)/g,
      (_, x: string, y?: string) =>
        '\\htmlStyle{display:inline-block;transform:scale(' + x + ',' + (y ?? x) + ')}'
    )

export const trustedDecorationStyle =
  /^(?:display:inline-block;transform:)(?:rotate\(-?\d{1,3}(?:\.\d{1,2})?deg\)|scale\(\d(?:\.\d{1,2})?,\d(?:\.\d{1,2})?\))$/

const formatDecorativeMath = (paragraph: string) => {
  if (!decorativeMath.test(paragraph)) {
    return paragraph
  }
  const trimmed = paragraph.trim()
  const inline = /^\\\(([\s\S]+)\\\)$/.exec(trimmed)
  if (inline && inline[1].includes('\n')) {
    return '\n$$\n' + adjustDecorations(inline[1].trim()) + '\n$$\n'
  }
  if (/^\\(?:begin\{array\}|colorbox\{|fcolorbox\{|rotatebox\{|scalebox\{)/.test(trimmed)) {
    return '\n$$\n' + adjustDecorations(trimmed) + '\n$$\n'
  }
  return adjustDecorations(paragraph)
}

// Keep a standalone panel together even when a model inserts blank lines, or
// places it directly after another inline formula. Fenced examples stay verbatim.
const panelOpening = /^(\\\(|\\\[|\$\$)\s*\\f?colorbox\s*\{/

// Only split plain chat. Committed tool bubbles are always single-line.
export function chatParagraphs(text: string) {
  const lines = text.split(/\r?\n(?:[ \t]*\r?\n)*/)
  // Single newlines are weaker evidence than paragraphs. Keep wrapped prose together.
  const limit = /\r?\n[ \t]*\r?\n/.test(text) ? 36 : 16
  if (lines.length < 2 || lines.length > 64 || lines.some(line =>
    !line.trim() || line.length > limit || /[\n`$\\|<>#*_~\[\]]|^\s*(?:[-+•]|\d+[.)、]|[「“])|^(?: {4}|\t)/.test(line)
  )) return [text]
  return lines.map(line => line.trim())
}

// A model can mix explicit boundaries and unmarked lines. Preserve all tool offsets.
export function chatChunks(parts: string[], after = 0) {
  return parts.flatMap((part, index) => index < after ? [part] : chatParagraphs(part))
}

export function splitReplyBubbles(source: string, pendingPanel?: string) {
  const replies: string[] = []
  let chunk: string[] = []
  let prose: string[] = []
  let fence = ''
  const flush = () => {
    if (prose.length) {
      const text = prose.join('\n')
      // Decoration syntax belongs to the reply, independent of the selected background.
      chunk.push(formatDecorativeMath(text))
      prose = []
    }
  }
  const lines = normalizeBubbleLines(source).split(/\r?\n/)
  for (let index = 0; index < lines.length; index++) {
    let line = lines[index]
    if (pendingPanel && !fence && index === lines.length - 1) {
      const bracket = line.lastIndexOf('[')
      const start = line[bracket - 1] === '[' ? bracket - 1 : bracket
      if (start > 0 && pendingBubbleBoundary(line.slice(start))) line = line.slice(0, start)
    }
    const opening = line.trim()
    const panel = !fence && panelOpening.exec(opening)
    if (panel) {
      const close = panel[1] === '\\(' ? '\\)' : panel[1] === '\\[' ? '\\]' : '$$'
      let end = index
      while (end < lines.length) {
        const item = lines[end].trim()
        if (end > index && (item === boundary || fenceStart.test(item) || panelOpening.test(item))) break
        if (item.slice(end === index ? panel[1].length : 0).includes(close)) break
        end++
      }
      if (end === lines.length && pendingPanel) {
        flush()
        chunk.push(pendingPanel)
        break
      }
      if (lines[end]?.trim().endsWith(close)) {
        const raw = lines.slice(index, end + 1).join('\n').trim().slice(panel[1].length, -close.length)
        if (raw.includes('\\begin{array}') && raw.includes('\\textcolor') && !raw.includes(close)) {
          flush()
          chunk.push('\n$$\n' + raw.trim() + '\n$$\n')
          index = end
          continue
        }
      }
    }
    if (!fence && (opening === '\\[' || opening === '\\(')) {
      const closing = opening === '\\[' ? '\\]' : '\\)'
      let end = index + 1
      while (
        end < lines.length &&
        lines[end].trim() !== closing &&
        lines[end].trim() !== boundary &&
        !fenceStart.test(lines[end]) &&
        !/^\\[[(]$/.test(lines[end].trim())
      ) {
        end++
      }
      if (lines[end]?.trim() === closing) {
        flush()
        const contents = lines
          .slice(index + 1, end)
          .filter((part) => part.trim())
          .join('\n')
        if (contents) {
          // A standalone multiline block belongs together even if its source has blank lines.
          chunk.push('\n$$\n' + adjustDecorations(contents) + '\n$$\n')
        }
        index = end
        continue
      }
    }
    const marker = fenceStart.exec(line)?.[1]
    const singleLineMath = /^\$\$(.+)\$\$$/.exec(opening)?.[1]
    if (fence) {
      chunk.push(line)
      if (
        marker &&
        marker[0] === fence[0] &&
        marker.length >= fence.length &&
        line.trim() === marker
      ) {
        fence = ''
      }
    } else if (marker) {
      flush()
      chunk.push(line)
      fence = marker
    } else if (singleLineMath && !singleLineMath.includes('$$') && /\\ovalbox\b/.test(singleLineMath)) {
      flush()
      chunk.push('\n$$\n' + adjustDecorations(singleLineMath.trim()) + '\n$$\n')
    } else if (pendingPanel && index === lines.length - 1 && pendingBubbleBoundary(opening)) {
      // A separator may span several stream chunks. Never flash it in the preceding bubble.
      break
    } else if (line.trim() === boundary) {
      flush()
      replies.push(chunk.join('\n').trim())
      chunk = []
    } else if (!line.trim()) {
      flush()
      chunk.push('')
    } else {
      prose.push(line)
    }
  }
  flush()
  replies.push(chunk.join('\n').trim())
  return replies.filter(Boolean)
}
