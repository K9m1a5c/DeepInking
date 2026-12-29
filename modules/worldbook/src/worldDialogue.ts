import { entryEnabled, type World } from './world.ts'

// An unregistered speaker must be explicit. Otherwise a Markdown heading like
// 【只听阿遥说】 would acquire an avatar. Keep the original text for copy/retry.
export function worldSpeaker(world: World, chunk: string) {
  const match = /^【([^】\n]{1,48})】[ \t]*([\s\S]*)/u.exec(chunk)
  if (!match || !match[2].trim()) return
  const label = match[1].trim()
  const explicit = /^角色[：:]\s*(.+)$/u.exec(label)
  const name = (explicit?.[1] ?? label).trim()
  if (!name) return
  const narrator = name === '旁白'
  const actor = narrator ? undefined : world.entries.find(e => e.character && entryEnabled(world, e) &&
    (e.name === name || e.keys.includes(name)))
  // Older worlds sometimes store a speaker as ordinary lore. Only accept an exact
  // entry name followed by inline speech, never a heading above a paragraph/list.
  if (!narrator && !actor && !explicit && !/^[“「『"]/u.test(match[2])) {
    if (/^[\r\n]/u.test(match[2]) || !world.entries.some(e => !e.character && e.name === name && entryEnabled(world, e))) return
  }
  return { name, actor, narrator, text: match[2].trimStart() }
}
