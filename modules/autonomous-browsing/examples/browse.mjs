import { browse } from "../src/browse.ts";
const tide = { id: "tide", title: "潮汐表" };
const seeds = [
  { id: "pier", title: "码头公告" },
  { id: "map", title: "散步地图" },
];
const pages = new Map([
  ["pier", { body: "栈桥在涨潮时关闭，时间见当天的潮汐表。", links: [tide] }],
  ["map", { body: "沿岸步道通往旧灯塔。" }],
  ["tide", { body: "今天下午四点起涨潮。" }],
]);
for (const share of [true, false]) {
  const result = await browse({
    seeds,
    read: async (id) => pages.get(id),
    decide: async ({ articles, menu }) => {
      if (!articles.length) return { open: 1 };
      const link = menu.findIndex((item) => item.via === "link:1");
      if (link >= 0) return { open: link + 1 };
      if (!share) return { stop: true };
      return { action: "draft", text: `${articles[1].parts[0]}想早点去海边走走。`, source: 2 };
    },
  });
  console.log(result);
}
