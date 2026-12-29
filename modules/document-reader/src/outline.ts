const numbered =
  /^(?:第\s*[零〇一二两三四五六七八九十百千万壹贰叁肆伍陆柒捌玖拾\d ]{1,20}[章回节卷部篇幕话]|(?:chapter|part|book)\s+(?:\d+|[ivxlcdm]+)\b|(?:序章|序言|楔子|前言|尾声|后记|终章|番外)(?:$|[\s:：·\d]))/i;

export type Chapter = Readonly<{ title: string; line: number; start: number; end: number }>;

/** Offsets refer to the unmodified source. A section ends at the next heading. */
export function* chapters(text: string, markdown = false): Generator<Chapter> {
  const breaks = /\r\n?|\n/g;
  type Heading = Omit<Chapter, "end">;
  let current: Heading | undefined, previous: Heading | undefined;
  let fence = "",
    start = 0,
    line = 1;
  while (start < text.length) {
    const newline = breaks.exec(text);
    const end = newline?.index ?? text.length;
    const title = end - start <= 200 ? text.slice(start, end).trim() : "";
    const prefix = markdown ? text.slice(start, Math.min(start + 200, end)).trimStart() : "";
    const mark = /^(`{3,}|~{3,})/.exec(prefix)?.[1];
    let found: Heading | undefined;
    if (mark || fence) {
      if (!fence && mark) fence = mark;
      else if (mark?.startsWith(fence) && title === mark) fence = "";
      previous = undefined;
    } else if (markdown && previous && /^(?:=+|-+)$/.test(title)) {
      if (current !== previous) found = previous;
      previous = undefined;
    } else {
      const md = markdown && /^#{1,6}\s+(.+)$/.exec(title);
      previous = title
        ? { title: md ? md[1].replace(/\s+#+$/, "") : title, start, line }
        : undefined;
      if (previous && (md || numbered.test(title.normalize("NFKC")))) found = previous;
    }
    if (found) {
      if (current) yield { ...current, end: found.start };
      current = found;
    }
    if (!newline) break;
    start = breaks.lastIndex;
    line++;
  }
  if (current) yield { ...current, end: text.length };
}
