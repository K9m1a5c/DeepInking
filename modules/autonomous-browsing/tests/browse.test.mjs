import test from "node:test";
import assert from "node:assert/strict";
import { browse } from "../src/browse.ts";
const a = { id: "a", title: "公告" },
  b = { id: "b", title: "潮汐表" };
const prefix = "海".repeat(2399) + "𠮷";
const read = async () => ({ body: prefix + "后文", links: [a, b, b] });
const open = { open: 1 },
  note = { action: "note", source: 1, text: "记录" },
  stop = { stop: true };
function run(actions, options = {}) {
  return browse({
    seeds: [a],
    read,
    decide: async (view) => {
      const action = actions.shift();
      return typeof action === "function" ? action(view) : action;
    },
    ...options,
  });
}
test("只给已打开的文章分配来源号", async () => {
  await assert.rejects(run([note]), /Unread/);
  await assert.rejects(run([open, { ...note, source: 2 }]), /Unread/);
});
test("链接去重、区分文章号与菜单号", async () => {
  const result = await run([
    open,
    ({ menu }) => {
      assert.deepEqual(
        menu.map((m) => m.via),
        ["continue:1", "link:1"],
      );
      return { open: 2 };
    },
    ({ articles }) => {
      assert.equal(articles[1].via, "link:1");
      return { ...note, action: "draft", source: 2 };
    },
  ]);
  assert.deepEqual(result, { status: "draft", source: b, text: "记录" });
});
test("续读不重复请求，码点边界完整", async () => {
  let calls = 0;
  const result = await run(
    [
      open,
      open,
      ({ articles }) => {
        assert.deepEqual(articles[0].parts, [prefix, "后文"]);
        return note;
      },
    ],
    {
      read: async () => {
        calls++;
        return read();
      },
    },
  );
  assert.equal(calls, 1);
  assert.equal(result.bookmark, undefined);
});
test("书签只验证已读前缀，未读部分允许变化", async () => {
  const { bookmark } = await run([open, note]);
  assert.equal(bookmark.offset, 2400);
  await run(
    [
      open,
      ({ articles }) => {
        assert.deepEqual(articles[0].parts, ["新后文"]);
        return stop;
      },
    ],
    { resume: bookmark, read: async () => ({ body: prefix + "新后文" }) },
  );
  for (const body of ["另" + prefix, prefix, "短文"])
    assert.equal(
      (await run([open], { resume: bookmark, read: async () => ({ body }) })).status,
      "stale",
    );
  assert.equal((await run([], { resume: bookmark, seeds: [b] })).status, "stale");
});
test("失败不算证据，可换一篇", async () => {
  const result = await run(
    [
      open,
      ({ failures, articles, menu }) => {
        assert.equal(failures, 1);
        assert.equal(articles.length, 0);
        assert.equal(menu.length, 1);
        return open;
      },
      note,
    ],
    { seeds: [a, b], read: async (id) => (id === "a" ? undefined : read()) },
  );
  assert.equal(result.source.id, "b");
  assert.equal((await run([open], { read: async () => ({ body: " " }) })).status, "failed");
});
test("允许安静离开", async () => {
  assert.equal((await run([open, stop])).status, "skipped");
});
test("不接受自由目标、混合动作或失效编号", async () => {
  for (const value of [
    null,
    [],
    { open: 0 },
    { open: 1.2 },
    { open: "a" },
    { open: 1, stop: true },
    { url: "x" },
  ])
    await assert.rejects(run([value]), /Invalid/);
});
test("预算用尽后仅允许结束", async () => {
  const opts = { read: async () => ({ body: "风".repeat(12000) }) };
  await run(
    [
      open,
      open,
      open,
      open,
      ({ menu, articles }) => {
        assert.equal(menu.length, 0);
        assert.equal(articles[0].parts.length, 4);
        return stop;
      },
    ],
    opts,
  );
  await assert.rejects(run(Array(5).fill(open), opts), /Invalid selection/);
});
test("取消后不再请求或返回草稿", async () => {
  for (const phase of ["before", "read", "decide"]) {
    const c = new AbortController();
    if (phase === "before") c.abort();
    const result = await run(
      [
        open,
        () => {
          c.abort();
          return { ...note, action: "draft" };
        },
      ],
      {
        signal: c.signal,
        read: async () => {
          if (phase === "read") c.abort();
          return read();
        },
      },
    );
    assert.equal(result.status, "cancelled");
  }
});
test("回调不能篡改已读来源，非取消异常向上传递", async () => {
  const result = await run([
    open,
    ({ articles }) => {
      articles[0].id = "other";
      return note;
    },
  ]);
  assert.equal(result.source.id, "a");
  await assert.rejects(
    run([open], {
      read: async () => {
        throw Error("offline");
      },
    }),
    /offline/,
  );
});
test("拒绝过大正文，不把空白前缀当作正文", async () => {
  assert.equal(
    (await run([open], { read: async () => ({ body: "x".repeat(65537) }) })).status,
    "failed",
  );
  await run(
    [
      open,
      ({ articles }) => {
        assert.deepEqual(articles[0].parts, ["海"]);
        return stop;
      },
    ],
    { read: async () => ({ body: " ".repeat(2500) + "海" }) },
  );
});
