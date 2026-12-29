import { emptyWorld, newEntry, restoreWorld, entryEnabled, positions, type World } from './world.ts'
const createId = () => globalThis.crypto.randomUUID()

const string = (v: unknown) => (typeof v === 'string' ? v : '')
const record = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' ? (v as Record<string, unknown>) : {}
export function parseBook(input: unknown, avatar?: string): World {
  if (!input || typeof input !== 'object') {
    throw Error('无法识别世界书')
  }
  const root = input as Record<string, unknown>
  if (root.format === 'deepseak-world-1') {
    return restoreWorld(root.world)
  }
  if (root.data != null && typeof root.data !== 'object') {
    throw Error('世界书内容无效')
  }
  const data = record(root.data ?? root)
  const card = !!(
    !root.entries &&
    !data.entries &&
    data.name &&
    ('description' in data || 'first_mes' in data || root.spec)
  )
  const book = card ? record(data.character_book) : data.entries ? data : root
  const kelivo =
    !card &&
    Array.isArray(book.entries) &&
    (root.type === 'lorebook' ||
      book.entries.some(
        (e: unknown) =>
          e &&
          typeof e === 'object' &&
          ('keywords' in e || 'constantActive' in e || 'injectDepth' in e || 'useRegex' in e)
      ) ||
      (typeof book.id === 'string' &&
        !book.entries.some((e: unknown) => record(e).key != null || record(e).keys != null)))
  if (book?.entries != null && typeof book.entries !== 'object') {
    throw Error('无法识别条目列表')
  }
  if (!card && (!book.entries || typeof book.entries !== 'object')) {
    throw Error('未发现角色卡或世界书条目')
  }
  const w = emptyWorld()
  w.name = string(data.name) || '导入的世界'
  if (!card) {
    w.enabled = book.enabled !== false
    w.description = string(book.description)
  }
  if (kelivo && book.enabled != null && typeof book.enabled !== 'boolean') {
    throw Error('Kelivo 世界书开关无效')
  }
  w.priorityOnly = kelivo
  w.recursive = !!book?.recursive_scanning
  w.depth = typeof book.scan_depth === 'number' ? book.scan_depth : 6
  w.budget = typeof book.token_budget === 'number' ? book.token_budget : 3000
  if (card) {
    w.card = {
      ...root,
      data: { ...data, character_book: data.character_book ? { ...book, entries: [] } : undefined },
    }
    w.opening = string(data.first_mes)
    w.rules = string(data.scenario)
    w.entries.push({
      ...newEntry(true),
      name: w.name,
      keys: [w.name],
      avatar: avatar ?? string(record(data.extensions).deepseakAvatar),
      text: [data.description, data.personality, data.mes_example]
        .filter((x) => typeof x === 'string' && x.length > 0)
        .join('\n'),
    })
  }
  const entries: unknown[] = [...w.entries]
  for (const value of Object.values(record(book.entries))) {
    const e = record(value)
    if (!e || typeof e.content !== 'string') {
      throw Error('世界书条目缺少 content')
    }
    const x = record(e.extensions)
    const keys = e.key ?? e.keys ?? e.keywords
    if (
      kelivo &&
      ((keys != null &&
        (!Array.isArray(keys) || keys.some((k: unknown) => typeof k !== 'string'))) ||
        ['enabled', 'constantActive', 'caseSensitive', 'useRegex'].some(
          (k) => e[k] != null && typeof e[k] !== 'boolean'
        ) ||
        ['priority', 'scanDepth', 'injectDepth', 'sticky', 'cooldown', 'delay'].some(
          (k) => e[k] != null && !Number.isInteger(e[k])
        ))
    ) {
      throw Error('Kelivo 条目字段无效，请检查关键词和规则')
    }
    const pos = e.position ?? x.position
    const depthRole = e.role ?? x.role
    const role = kelivo
      ? string(e.role).trim().toUpperCase() || 'USER'
      : depthRole === 2
        ? 'ASSISTANT'
        : 'USER'
    const position = kelivo
      ? string(e.position).trim().toUpperCase() || 'AFTER_SYSTEM_PROMPT'
      : (x.deepseakPosition ??
        (pos === 4 && (depthRole === 1 || depthRole === 2) ? 'AT_DEPTH' : 'reference'))
    if (
      kelivo &&
      (!Object.hasOwn(positions, string(position)) || !['USER', 'ASSISTANT'].includes(role))
    ) {
      throw Error('无法识别 Kelivo 注入位置或角色')
    }
    entries.push({
      raw: e,
      name: e.comment || e.name || (Array.isArray(keys) ? keys[0] : null) || '未命名',
      keys: kelivo && Array.isArray(keys) ? keys.map((k: string) => k.trim()) : keys,
      position,
      role: role === 'ASSISTANT' ? 'ASSISTANT' : 'USER',
      scanDepth: kelivo ? Math.max(1, Number(e.scanDepth ?? 4)) : (e.scanDepth ?? x.scan_depth),
      injectDepth: e.injectDepth ?? e.depth ?? x.depth,
      caseSensitive: e.caseSensitive ?? x.case_sensitive,
      wholeWords: e.matchWholeWords ?? x.match_whole_words,
      regex: e.useRegex ?? x.deepseakRegex,
      sticky: e.sticky ?? x.sticky,
      cooldown: e.cooldown ?? x.cooldown,
      delay: e.delay ?? x.delay,
      text: e.content,
      enabled: !e.disable && e.enabled !== false,
      always: !!(e.constant ?? e.constantActive),
      secondary: e.selective === false ? [] : (e.keysecondary ?? e.secondary_keys),
      logic: e.selectiveLogic ?? x.selectiveLogic,
      order: e.order ?? e.insertion_order ?? e.priority ?? (kelivo ? 0 : 100),
      chance:
        (e.useProbability ?? x.useProbability) === false ? 100 : (e.probability ?? x.probability),
      group: e.group ?? x.group,
      character: x.deepseakCharacter,
      avatar: x.deepseakAvatar,
    })
  }
  return restoreWorld({ ...w, entries })
}

export function exportBook(w: World, format: 'native' | 'st' | 'kelivo' | '2' | '3') {
  if (!['native', 'st', 'kelivo', '2', '3'].includes(format)) throw Error('未知导出格式')
  if (format !== 'native' && w.entries.some(e => e.actionOnly)) {
    throw Error('目标格式不能保留动作触发条件，请使用 native')
  }
  if (format === 'native') {
    const world = { ...w }
    delete world.playerProfile
    delete world.playerSwitchAt
    delete world.playerTurns
    return { format: 'deepseak-world-1', world }
  }
  if (format === 'kelivo') {
    const entries = w.entries.map((e, i) => ({
      id: 'entry-' + i,
      name: e.name,
      content: e.text,
      keywords: e.keys,
      enabled: e.bookId ? entryEnabled(w, e) : e.enabled,
      priority: e.order ?? 100,
      constantActive: e.always,
      position: !e.position || e.position === 'reference' ? 'AFTER_SYSTEM_PROMPT' : e.position,
      injectDepth: e.injectDepth ?? 4,
      role: e.role ?? 'USER',
      caseSensitive: !!e.caseSensitive,
      useRegex: !!e.regex,
      scanDepth: e.scanDepth ?? w.depth,
      sticky: e.sticky ?? 0,
      cooldown: e.cooldown ?? 0,
      delay: e.delay ?? 0,
    }))
    if (w.rules) {
      entries.unshift({
        id: 'rules',
        name: '世界规则',
        content: w.rules,
        keywords: [],
        enabled: w.enabled !== false,
        priority: 1000,
        constantActive: true,
        position: 'AFTER_SYSTEM_PROMPT',
        injectDepth: 4,
        role: 'USER',
        caseSensitive: false,
        useRegex: false,
        scanDepth: w.depth,
        sticky: 0,
        cooldown: 0,
        delay: 0,
      })
    }
    if (w.enabled === false && w.sources?.length) {
      w.entries.forEach((e, i) => {
        if (!e.bookId) {
          entries[i + Number(!!w.rules)].enabled = false
        }
      })
    }
    return {
      id: createId(),
      name: w.name,
      description: w.description ?? '',
      enabled: w.enabled !== false || !!w.sources?.length,
      entries,
    }
  }
  const first = w.entries.find((e) => e.character && entryEnabled(w, e))
  const list = w.entries.filter((e) => format === 'st' || e !== first)
  if (format === 'st' && w.rules && w.enabled !== false) {
    list.unshift({ ...newEntry(), always: true, name: '世界规则', text: w.rules, order: 1000 })
  }
  const entries = list.map((e, i) => {
    const enabled = entryEnabled(w, e)
    const flags = {
      sticky: e.sticky ?? 0,
      cooldown: e.cooldown ?? 0,
      delay: e.delay ?? 0,
      depth: e.injectDepth ?? 4,
      role: e.role === 'ASSISTANT' ? 2 : 1,
    }
    const x = {
      ...(e.raw?.extensions as object),
      ...flags,
      deepseakRegex: !!e.regex,
      deepseakPosition: e.position,
      scan_depth: e.scanDepth ?? null,
      case_sensitive: !!e.caseSensitive,
      match_whole_words: !!e.wholeWords,
      deepseakCharacter: e.character,
      deepseakAvatar: e.avatar,
      selectiveLogic: e.logic ?? 0,
      group: e.group ?? '',
      probability: e.chance ?? 100,
      useProbability: true,
    }
    const common = {
      ...e.raw,
      ...flags,
      scanDepth: e.scanDepth ?? null,
      caseSensitive: !!e.caseSensitive,
      matchWholeWords: !!e.wholeWords,
      useRegex: !!e.regex,
      comment: e.name,
      content: e.text,
      constant: e.always,
      selective: !!e.secondary?.length,
      extensions: x,
    }
    return format === 'st'
      ? {
          ...common,
          enabled,
          keys: e.keys,
          secondary_keys: e.secondary ?? [],
          uid: i,
          key: e.keys,
          keysecondary: e.secondary ?? [],
          order: e.order ?? 100,
          disable: !enabled,
          selectiveLogic: x.selectiveLogic,
          group: x.group,
          probability: x.probability,
          useProbability: true,
          position: e.position === 'AT_DEPTH' ? 4 : e.position === 'AFTER_SYSTEM_PROMPT' ? 1 : 0,
        }
      : {
          ...common,
          key: e.keys,
          keysecondary: e.secondary ?? [],
          disable: !enabled,
          order: e.order ?? 100,
          probability: e.chance ?? 100,
          group: e.group ?? '',
          selectiveLogic: e.logic ?? 0,
          id: i,
          keys: e.keys,
          secondary_keys: e.secondary ?? [],
          enabled,
          insertion_order: e.order ?? 100,
          use_regex: false,
        }
  })
  if (format === 'st') {
    return { name: w.name, entries: Object.fromEntries(entries.map((e, i) => [i, e])) }
  }
  const old = record(w.card?.data)
  return {
    spec: 'chara_card_v' + format,
    spec_version: format + '.0',
    data: {
      creator_notes: '',
      system_prompt: '',
      post_history_instructions: '',
      alternate_greetings: [],
      tags: [],
      creator: '',
      character_version: '1',
      ...old,
      extensions: { ...record(old.extensions), deepseakAvatar: first?.avatar },
      name: first?.name || w.name,
      description: first?.text || (w.enabled === false ? '' : w.rules),
      personality: '',
      mes_example: '',
      scenario: w.enabled === false ? '' : w.rules,
      first_mes: w.opening,
      character_book: {
        ...record(old.character_book),
        name: w.name,
        scan_depth: w.depth,
        token_budget: w.budget,
        recursive_scanning: w.recursive,
        extensions: record(old.character_book).extensions ?? {},
        entries,
      },
    },
  }
}
