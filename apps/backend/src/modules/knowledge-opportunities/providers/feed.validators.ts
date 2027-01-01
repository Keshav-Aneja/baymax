import { z } from "zod";
import { XMLParser } from "fast-xml-parser";

const text = z
  .union([z.string(), z.object({ "#text": z.string() })])
  .transform((value) => (typeof value === "string" ? value : value["#text"]));
const list = <A extends z.ZodTypeAny>(schema: A) =>
  z.preprocess(
    (value) =>
      value === undefined
        ? []
        : Array.isArray(value)
          ? value.map((item: unknown) => item)
          : [value],
    z.array(schema).max(500),
  );
const rssItem = z.object({
  title: text.optional(),
  link: text.optional(),
  guid: text.optional(),
  description: text.optional(),
  pubDate: text.optional(),
  "dc:creator": text.optional(),
  author: text.optional(),
});
const atomLink = z.object({
  "@_href": z.string(),
  "@_rel": z.string().optional(),
});
const atomEntry = z.object({
  id: text.optional(),
  title: text.optional(),
  link: list(atomLink),
  summary: text.optional(),
  published: text.optional(),
  updated: text.optional(),
  author: list(z.object({ name: text })),
});
const rss = z.object({
  rss: z.object({ channel: z.object({ item: list(rssItem) }) }),
});
const atom = z.object({ feed: z.object({ entry: list(atomEntry) }) });
export type RssItem = z.infer<typeof rssItem>;
export type AtomEntry = z.infer<typeof atomEntry>;
export type ParsedFeed =
  { kind: "rss"; items: RssItem[] } | { kind: "atom"; items: AtomEntry[] };

export function validateFeed(xml: string): ParsedFeed {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml))
    throw new Error("Unsafe XML declaration");
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@_",
    parseTagValue: false,
    processEntities: false,
  });
  const value: unknown = parser.parse(xml);
  const parsedRss = rss.safeParse(value);
  if (parsedRss.success)
    return { kind: "rss", items: parsedRss.data.rss.channel.item };
  return { kind: "atom", items: atom.parse(value).feed.entry };
}
