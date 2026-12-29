import { chapters } from "../src/outline.ts";
import { compileSearch } from "../src/search.ts";

const text =
  "序章\r\n雾还没散。\r\n第十二章 灯塔\r\n航标 Ａ－７\r\n```\n# 示例而非章节\n```\n尾声\n航标 A-7";
const find = compileSearch("航标 A-7");
for (const chapter of chapters(text, true)) {
  for (const { start, end } of find(text, chapter.start, chapter.end)) {
    console.log(`${chapter.title} · [${start}, ${end}) · ${text.slice(start, end)}`);
  }
}
