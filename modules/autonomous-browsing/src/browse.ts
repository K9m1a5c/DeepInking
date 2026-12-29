export type Source = { id: string; title: string };
export type Page = { body: string; links?: Source[] };
export type Bookmark = { id: string; offset: number; digest: string };
type Evidence = Source & { via: string; parts: string[] };
type Tab = { evidence: Evidence; chars: string[]; offset: number; links: Source[] };
type Option = { source: Source; via: string; tab?: Tab };
export type View = {
  menu: { title: string; via: string }[];
  articles: Evidence[];
  failures: number;
};
export type Result =
  | { status: "failed" | "stale" | "cancelled" | "skipped" }
  | { status: "note" | "draft"; source: Source; text: string; bookmark?: Bookmark };

const chunk = 2400;
async function digest(chars: string[], offset: number) {
  const prefix = chars.slice(0, offset).join("");
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(prefix));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

// Only the host resolves IDs. A decision cannot inject a new fetch target.
export async function browse({
  seeds,
  read,
  decide,
  resume,
  signal,
}: {
  seeds: Source[];
  read: (id: string, signal?: AbortSignal) => Promise<Page | undefined>;
  decide: (view: View, signal?: AbortSignal) => Promise<unknown>;
  resume?: Bookmark;
  signal?: AbortSignal;
}): Promise<Result> {
  const tabs: Tab[] = [],
    seen = new Set<string>();
  let failures = 0;
  const cancelled = { status: "cancelled" } as const;
  try {
    for (let step = 0; step <= 4; step++) {
      if (signal?.aborted) return cancelled;
      const options: Option[] = [];
      const listed = new Set(seen);
      function offer(source: Source, via: string) {
        if (options.length >= 12 || !source.id || listed.has(source.id)) return;
        listed.add(source.id);
        options.push({ source: { id: source.id, title: source.title }, via });
      }
      if (step < 4) {
        if (resume && !tabs.length) {
          const first = seeds.find((s) => s.id === resume.id);
          if (!first) return { status: "stale" };
          offer(first, "bookmark");
        } else {
          tabs.forEach((tab, i) => {
            if (tab.offset < tab.chars.length)
              options.push({ source: tab.evidence, via: `continue:${i + 1}`, tab });
          });
          for (const seed of seeds.slice(0, 5)) offer(seed, "search");
          tabs.forEach((tab, i) => {
            for (const link of tab.links) offer(link, `link:${i + 1}`);
          });
        }
      }
      if (!options.length && !tabs.length) return { status: "failed" };
      const raw = await decide(
        {
          menu: options.map(({ source, via }) => ({ title: source.title, via })),
          articles: structuredClone(tabs.map((t) => t.evidence)),
          failures,
        },
        signal,
      );
      if (signal?.aborted) return cancelled;
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw Error("Invalid decision");
      const choice = raw as Record<string, unknown>;
      const keys = Object.keys(choice).sort().join(",");
      if (keys === "stop" && choice.stop === true) return { status: "skipped" };
      if (
        keys === "action,source,text" &&
        (choice.action === "note" || choice.action === "draft") &&
        typeof choice.text === "string" &&
        choice.text.trim() &&
        typeof choice.source === "number" &&
        Number.isInteger(choice.source)
      ) {
        const tab = tabs[choice.source - 1];
        if (!tab) throw Error("Unread source");
        const { id, title } = tab.evidence;
        const result: Result = {
          status: choice.action,
          source: { id, title },
          text: choice.text.trim(),
        };
        if (choice.action === "note" && tab.offset < tab.chars.length) {
          result.bookmark = { id, offset: tab.offset, digest: await digest(tab.chars, tab.offset) };
          if (signal?.aborted) return cancelled;
        }
        return result;
      }
      if (keys !== "open" || typeof choice.open !== "number" || !Number.isInteger(choice.open))
        throw Error("Invalid decision");
      const option = options[choice.open - 1];
      if (!option) throw Error("Invalid selection");
      let tab = option.tab;
      if (!tab) {
        const { source, via } = option;
        seen.add(source.id);
        const page = await read(source.id, signal);
        if (signal?.aborted) return cancelled;
        if (!page?.body || page.body.length > 65536 || !page.body.trim()) {
          failures++;
          continue;
        }
        const chars = Array.from(page.body.trim());
        let offset = 0;
        if (resume && !tabs.length) {
          offset = resume.offset;
          if (
            !Number.isSafeInteger(offset) ||
            offset <= 0 ||
            offset >= chars.length ||
            (await digest(chars, offset)) !== resume.digest
          )
            return signal?.aborted ? cancelled : { status: "stale" };
          if (signal?.aborted) return cancelled;
        }
        tab = {
          evidence: { ...source, via, parts: [] },
          chars,
          offset,
          links: page.links?.slice(0, 12) ?? [],
        };
        tabs.push(tab);
      }
      const end = Math.min(tab.offset + chunk, tab.chars.length);
      tab.evidence.parts.push(tab.chars.slice(tab.offset, end).join(""));
      tab.offset = end;
    }
    throw Error("Reading budget exhausted");
  } catch (error) {
    if (signal?.aborted) return cancelled;
    throw error;
  }
}
