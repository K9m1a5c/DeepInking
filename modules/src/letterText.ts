export const bubbleBoundary = '[[DSPP_BUBBLE]]'

const singleBoundary = '[DSPP_BUBBLE]'
// A provider sometimes echoes this tool as a standalone line after the last reply.
const finishMarker = '[[finish_burst]]'
// A relay may drop one bracket pair, repeat the marker or attach the next
// sentence. Handle repeated prefixes before scanning inline separators.
function afterBoundaries(line: string) {
  let body = line.trimStart()
  let found = false
  while (body.startsWith(singleBoundary) || body.startsWith(bubbleBoundary)) {
    if (body.startsWith(bubbleBoundary)) {
      body = body.slice(bubbleBoundary.length)
    } else {
      const rest = body.slice(singleBoundary.length)
      if (rest.startsWith(']') || rest.startsWith('(') || rest.startsWith(':') ||
          (rest.startsWith('[') && !rest.startsWith(singleBoundary) && !rest.startsWith(bubbleBoundary))) { break }
      body = rest
    }
    body = body.trimStart()
    found = true
  }
  return found ? body : undefined
}

export function pendingBubbleBoundary(token: string) {
  return token.startsWith('[') && (bubbleBoundary.startsWith(token) || singleBoundary.startsWith(token) || finishMarker.startsWith(token))
}

export function normalizeBubbleLines(text: string) {
  if (!/(?:dspp_bubble|finish_burst)/i.test(text)) { return text }
  let fence = ''
  return text.split(/\r?\n/).map(line => {
    const token = line.trim()
    if (fence) {
      if (token.startsWith(fence) && !token.split(fence[0]).join('')) fence = ''
      return line
    }
    if (token === finishMarker) return ''
    const body = afterBoundaries(line)
    const opening = /^(\x60{3,}|~{3,})/.exec(body ?? token)
    fence = opening?.[0] ?? ''
    const content = body ?? line
    const prefix = body === undefined ? '' : body ? bubbleBoundary + '\n' : bubbleBoundary
    if (fence || content.includes('\x60') || content.includes('\\[') ||
        /(?:示例|标记|分隔符|语法|代码|literal|example)/i.test(content)) return prefix + content
    return prefix + content.replace(/\[\[\s*(?:DSPP_BUBBLE|finish_burst)\s*\]\](?!\()|(?<!\[)\[DSPP_BUBBLE\](?![\]\[(:])/gi,
      marker => /finish_burst/i.test(marker) ? '' : '\n' + bubbleBoundary + '\n')
  }).join('\n')
}

// Keep delivery IDs and styling slots independent from visual short sentences.
export function letterParts(text: string): string[] {
  if (!/(?:dspp_bubble|finish_burst)/i.test(text)) { return [text] }
  const parts: string[] = []
  let block: string[] = []
  let fence = ''
  const flush = () => {
    const part = block.join('\n').trim()
    if (part) parts.push(part)
    block = []
  }
  for (const line of normalizeBubbleLines(text).split(/\r?\n/)) {
    const token = line.trim()
    if (!fence && token === bubbleBoundary) {
      flush()
      continue
    }
    if (!fence) fence = /^(`{3,}|~{3,})/.exec(token)?.[0] ?? ''
    else if (token.startsWith(fence) && !token.split(fence[0]).join('')) fence = ''
    block.push(line)
  }
  flush()
  // Keep an oversized tail readable without an unbounded playback queue.
  return parts.length > 8 ? [...parts.slice(0, 7), parts.slice(7).join('\n\n')] : parts
}

export const letterText = (text: string) => letterParts(text).join('\n\n')
