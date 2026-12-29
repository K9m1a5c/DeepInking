const fold = (value: string) =>
  value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s\u200b\ufeff]+/g, "");

const digits = "零一二三四五六七八九";
const chapterNumber = (input: string) => {
  const value = fold(input).replaceAll("〇", "零").replaceAll("两", "二");
  if (/^\d+$/.test(value)) {
    return value.replace(/^0+(?=\d)/, "");
  }
  if (/^[零一二三四五六七八九]+$/.test(value)) {
    return [...value]
      .map((ch) => digits.indexOf(ch))
      .join("")
      .replace(/^0+(?=\d)/, "");
  }
  let number = 0,
    digit = 0;
  for (const ch of value) {
    const unit = ["十", "百", "千"].indexOf(ch);
    if (unit >= 0) {
      number += (digit || 1) * 10 ** (unit + 1);
      digit = 0;
    } else {
      digit = digits.indexOf(ch);
      if (digit < 0) {
        return value;
      }
    }
  }
  return String(number + digit);
};

export type Span = Readonly<{ start: number; end: number }>;

// A folded chapter number is one source token. Never return half of a source
// character when NFKC expands it (e.g. ﬃ → ffi).
function* tokens(text: string, start: number, end: number) {
  const pattern =
    /第[ \t　]{0,16}([零〇一二两三四五六七八九十百千0-9０-９][零〇一二两三四五六七八九十百千0-9０-９ \t　]{0,22})[ \t　]{0,16}([章回节卷部篇幕话])|[^\s\u200b\ufeff]/gu;
  pattern.lastIndex = start;
  while (pattern.lastIndex < end) {
    const m = pattern.exec(text);
    if (!m || m.index >= end) break;
    if (pattern.lastIndex > end) {
      // A caller may end a search inside a chapter label.
      pattern.lastIndex = m.index + 1;
      yield { value: "第", start: m.index, end: pattern.lastIndex };
      continue;
    }
    if (m[1]) {
      const digitsStart = m.index + m[0].indexOf(m[1]);
      yield { value: "第", start: m.index, end: m.index + 1 };
      yield {
        value: chapterNumber(m[1]),
        start: digitsStart,
        end: digitsStart + m[1].trimEnd().length,
      };
      yield { value: m[2], start: pattern.lastIndex - 1, end: pattern.lastIndex };
      continue;
    }
    const value = fold(m[0]);
    if (value) yield { value, start: m.index, end: pattern.lastIndex };
  }
}

function checkBoundary(text: string, at: number) {
  if (
    !Number.isSafeInteger(at) ||
    at < 0 ||
    at > text.length ||
    (/[\uDC00-\uDFFF]/.test(text.charAt(at)) && /[\uD800-\uDBFF]/.test(text.charAt(at - 1)))
  ) {
    throw new RangeError("Expected a UTF-16 boundary in the document");
  }
}

/** Compile once, then scan any number of chapters. Matches do not overlap. */
export function compileSearch(query: string) {
  let needle = "";
  for (const token of tokens(query, 0, query.length)) needle += token.value;
  if (!needle) throw new RangeError("Empty search after normalization");
  const size = needle.length;
  const failure = new Uint32Array(size);
  for (let i = 1, n = 0; i < size; i++) {
    while (n && needle[n] !== needle[i]) n = failure[n - 1];
    if (needle[n] === needle[i]) n++;
    failure[i] = n;
  }

  return function* find(text: string, start = 0, end = text.length): Generator<Span> {
    checkBoundary(text, start);
    checkBoundary(text, end);
    if (end < start) throw new RangeError("Reversed search range");
    // KMP needs only the starts of the last `size` folded UTF-16 units.
    const origins = new Uint32Array(size);
    let cursor = 0,
      matched = 0;
    for (const token of tokens(text, start, end)) {
      for (let j = 0; j < token.value.length; j++) {
        const ch = token.value[j];
        origins[cursor] = token.start;
        cursor = (cursor + 1) % size;
        while (matched && needle[matched] !== ch) matched = failure[matched - 1];
        if (needle[matched] === ch) matched++;
        if (matched === size) {
          yield { start: origins[cursor], end: token.end };
          matched = 0;
          break;
        }
      }
    }
  };
}
