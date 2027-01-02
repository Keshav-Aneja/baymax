import { getDocument, VerbosityLevel } from "pdfjs-dist/legacy/build/pdf.mjs";
import type {
  ParsedDocument,
  SourceBlock,
} from "@baymax/contracts/knowledge-opportunities";
import { appendBlock, parsed } from "./parser.mappers.ts";
export async function parsePdf(bytes: Uint8Array): Promise<ParsedDocument> {
  if (new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-")
    throw Error("Not a PDF");
  const task = getDocument({
    data: new Uint8Array(bytes),
    disableFontFace: true,
    useSystemFonts: false,
    useWorkerFetch: false,
    stopAtErrors: true,
    verbosity: VerbosityLevel.ERRORS,
  });
  try {
    const pdf = await task.promise;
    const blocks: SourceBlock[] = [];
    const limitations: ParsedDocument["limitations"] = [
      "tables-unverified",
      "figures-unverified",
    ];
    let truncated = pdf.numPages > 30;
    if (truncated) limitations.push("page-limit");
    for (let page = 1; page <= Math.min(30, pdf.numPages); page++) {
      const value = await pdf.getPage(page);
      try {
        const content = await value.getTextContent();
        const lines: string[] = [];
        let line = "";
        for (const item of content.items) {
          if (!("str" in item)) continue;
          line += (line ? " " : "") + item.str;
          if (item.hasEOL) {
            lines.push(line);
            line = "";
          }
        }
        if (line) lines.push(line);
        const paragraphs: string[] = [];
        for (const text of lines) {
          if (/^(?:figure|table|fig\.)\s*[0-9]/i.test(text))
            truncated = appendBlock(blocks, "caption", text, page) || truncated;
          else paragraphs.push(text);
        }
        truncated =
          appendBlock(blocks, "paragraph", paragraphs.join(" "), page) ||
          truncated;
      } finally {
        value.cleanup();
      }
    }
    if (!blocks.length) limitations.push("ocr-unavailable");
    if (truncated && !limitations.includes("page-limit"))
      limitations.push("text-limit");
    return parsed("pdfjs", blocks, limitations, truncated);
  } finally {
    await task.destroy();
  }
}
