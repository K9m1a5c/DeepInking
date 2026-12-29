import test from "node:test";
import assert from "node:assert/strict";
import { chapters } from "../src/outline.ts";
import { compileSearch } from "../src/search.ts";

const slices = (text, query, ...range) =>
  Array.from(compileSearch(query)(text, ...range), ({ start, end }) => text.slice(start, end));

test("原文顺序优先于后方的字面命中", () => {
  const text = "第十二章 先到，第12章 后到";
  assert.deepEqual(
    [...compileSearch("第12章")(text)],
    [
      { start: 0, end: 4 },
      { start: 8, end: 12 },
    ],
  );
});
test("章节数字、全角与空格", () => {
  assert.deepEqual(slices("第 二百零三 回、第２０３回、第0203回", "第203回"), [
    "第 二百零三 回",
    "第２０３回",
    "第0203回",
  ]);
  assert.deepEqual(slices("第〇二章", "第2章"), ["第〇二章"]);
  assert.deepEqual(slices("第十二章", "章"), ["章"]);
});
test("全角字符和中文按原位置切片", () => {
  assert.deepEqual([...compileSearch("中文")("ＡＢＣ中文Ｄ")], [{ start: 3, end: 5 }]);
  assert.deepEqual(slices("ＡＢＣ中文Ｄ", "abc中文d"), ["ＡＢＣ中文Ｄ"]);
});
test("匹配跨越 CRLF、零宽空格及多种换行", () => {
  assert.deepEqual(slices("第一行\r\n第二行\n尾", "行第二行"), ["行\r\n第二行"]);
  assert.deepEqual(slices("x\u200b\r y\nz", "xyz"), ["x\u200b\r y\nz"]);
});
test("折叠后仍能完整取回连字和表情", () => {
  assert.deepEqual(slices("oﬃce", "office"), ["oﬃce"]);
  assert.deepEqual([...compileSearch("😀b🇨🇳")("a😀b🇨🇳c")], [{ start: 1, end: 8 }]);
});
test("不接受空查询、逆向区间及拆开代理对的偏移", () => {
  assert.throws(() => compileSearch(" \u200b"), RangeError);
  for (const range of [
    [-1, 2],
    [0, 3],
    [2, 0],
    [1, 2],
    [0, 1],
    [0.2, 2],
  ]) {
    assert.throws(() => slices("😀", "a", ...range), RangeError);
  }
});
test("区间不能借用下一节字符", () => {
  assert.deepEqual(slices("第十二章", "第12章", 0, 3), []);
  assert.deepEqual(slices("第十二章", "十二", 1, 3), ["十二"]);
  assert.deepEqual(slices("abcdef", "cde", 0, 4), []);
});
test("首尾长重复和超过旧窗口的查询", () => {
  const needle = "a".repeat(9000) + "b";
  const text = "a".repeat(100000) + "Ｂ";
  assert.deepEqual([...compileSearch(needle)(text)], [{ start: 91000, end: 100001 }]);
});
test("标题、下划线标题、罗马数字、混合换行", () => {
  const text = "前置\r\n# 港口 ##\r正文\n塔\n===\nChapter IV\n第１２章";
  const items = [...chapters(text, true)];
  assert.deepEqual(
    items.map((c) => [c.title, c.line]),
    [
      ["港口", 2],
      ["塔", 4],
      ["Chapter IV", 6],
      ["第１２章", 7],
    ],
  );
  assert.equal(items.map((c) => text.slice(c.start, c.end)).join(""), text.slice(4));
});
test("围栏里的标题不入目录，但正文仍能检索", () => {
  const text = "# A\n````js\nlet x=1;\n```\n第九章\n````\n# B\n~~~\n# C";
  const items = [...chapters(text, true)];
  assert.deepEqual(
    items.map((c) => c.title),
    ["A", "B"],
  );
  assert.deepEqual(slices(text, "letx=1;", items[0].start, items[0].end), ["let x=1;"]);
  assert.deepEqual(slices(text, "# B", items[0].start, items[0].end), []);
});
test("纯文本与 Markdown 不共享缓存，章节标题不重复", () => {
  const text = "# A\n第一章\n---\n正文";
  assert.deepEqual(
    [...chapters(text)].map((c) => c.title),
    ["第一章"],
  );
  assert.deepEqual(
    [...chapters(text, true)].map((c) => c.title),
    ["A", "第一章"],
  );
});
test("固定种子对照：以朴素折叠后的 indexOf 校验 1000 组原文区间", () => {
  let seed = 73;
  const next = (n) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed % n;
  };
  const alphabet = "aＡbＢcＣ \r\n";
  for (let i = 0; i < 1000; i++) {
    const text = Array.from({ length: 80 }, () => alphabet[next(alphabet.length)]).join("");
    const q = Array.from({ length: 1 + next(6) }, () => "abc"[next(3)]).join("");
    const pos = Array.from(text.matchAll(/\S/g), (m) => m.index);
    const normalized = text.normalize("NFKC").toLowerCase().replace(/\s/g, "");
    const expected = [];
    for (let j = normalized.indexOf(q); j >= 0; j = normalized.indexOf(q, j + q.length)) {
      expected.push({ start: pos[j], end: pos[j + q.length - 1] + 1 });
    }
    assert.deepEqual([...compileSearch(q)(text)], expected);
  }
});

test("百万字后仍返回原文坐标", () => {
  const text = "风".repeat(1_000_000) + "第十二章";
  assert.deepEqual([...compileSearch("第12章")(text)], [{ start: 1_000_000, end: 1_000_004 }]);
});
