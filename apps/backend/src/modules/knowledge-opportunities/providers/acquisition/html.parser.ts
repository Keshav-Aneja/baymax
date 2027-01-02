import { Readability } from "@mozilla/readability";
import { JSDOM, VirtualConsole } from "jsdom";
import type {
  ParsedDocument,
  SourceBlock,
} from "@baymax/contracts/knowledge-opportunities";
import { appendBlock, parsed } from "./parser.mappers.ts";
/** Detached, non-executing DOM. Return plain text and provenance only, never HTML. */
export function parseHtml(bytes: Uint8Array, url: string): ParsedDocument {
  const html = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  const dom = new JSDOM(html, { url, virtualConsole: new VirtualConsole() });
  try {
    for (const node of dom.window.document.querySelectorAll(
      "script,style,noscript,iframe,object,embed,form,nav,footer,[hidden],[aria-hidden='true']",
    ))
      node.remove();
    // Preserve structures before Readability can flatten table cells into ordinary prose.
    const structures: SourceBlock[] = [];
    const structureLimitations: ParsedDocument["limitations"] = [];
    let structureTruncated = false;
    for (const node of dom.window.document.querySelectorAll(
      "table,figure,figcaption",
    )) {
      if (node.parentElement?.closest("table,figure")) continue;
      const kind =
        node.tagName.toLowerCase() === "table"
          ? "table"
          : node.tagName.toLowerCase() === "figure"
            ? "figure"
            : "caption";
      structureLimitations.push(
        kind === "table" ? "tables-unverified" : "figures-unverified",
      );
      const content =
        kind === "figure"
          ? (node.querySelector("figcaption")?.textContent ?? "")
          : (node.textContent ?? "");
      structureTruncated =
        appendBlock(structures, kind, content) || structureTruncated;
      node.remove();
    }
    const article = new Readability(dom.window.document, {
      disableJSONLD: true,
      charThreshold: 120,
      maxElemsToParse: 25000,
    }).parse();
    if (!article?.content) throw Error("Article extraction failed");
    const result = new JSDOM(article.content, {
      url,
      virtualConsole: new VirtualConsole(),
    });
    try {
      const blocks: SourceBlock[] = [];
      const limitations: ParsedDocument["limitations"] = [
        ...new Set(structureLimitations),
      ];
      let truncated = structureTruncated;
      const elements = result.window.document.querySelectorAll(
        "h1,h2,h3,h4,h5,h6,p,li,pre,blockquote,table,figure,figcaption",
      );
      for (const node of elements) {
        if (node.parentElement?.closest("table,figure,blockquote,pre,li"))
          continue;
        const tag = node.tagName.toLowerCase();
        const kind: SourceBlock["kind"] =
          tag === "table"
            ? "table"
            : tag === "figure"
              ? "figure"
              : tag === "figcaption"
                ? "caption"
                : tag === "li"
                  ? "list"
                  : /^h[1-6]$/.test(tag)
                    ? "heading"
                    : "paragraph";
        if (kind === "table") limitations.push("tables-unverified");
        if (kind === "figure" || kind === "caption")
          limitations.push("figures-unverified");
        const content =
          kind === "figure"
            ? (node.querySelector("figcaption")?.textContent ?? "")
            : (node.textContent ?? "");
        truncated = appendBlock(blocks, kind, content) || truncated;
        if (blocks.length >= 500) {
          truncated = true;
          break;
        }
      }
      for (const block of structures)
        truncated = appendBlock(blocks, block.kind, block.text) || truncated;
      if (truncated) limitations.push("block-limit");
      return parsed("readability", blocks, limitations, truncated);
    } finally {
      result.window.close();
    }
  } finally {
    dom.window.close();
  }
}
