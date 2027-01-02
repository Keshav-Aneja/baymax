import { parentPort } from "node:worker_threads";
import { z } from "zod";
import { ParsedDocument } from "@baymax/contracts/knowledge-opportunities";
const Request = z
  .object({
    parser: z.enum(["readability", "pdfjs", "rendered-html"]),
    browserExecutable: z.string().optional(),
    bytes: z.instanceof(Uint8Array),
    url: z.string().url(),
  })
  .strict();
if (!parentPort) throw Error("Expected parser worker");
const port = parentPort;
port.once("message", (message: unknown) => {
  void (async () => {
    try {
      const input = Request.parse(message);
      const document =
        input.parser === "readability"
          ? (await import("./html.parser.ts")).parseHtml(input.bytes, input.url)
          : input.parser === "rendered-html" && input.browserExecutable
            ? await (
                await import("./rendered-html.parser.ts")
              ).parseRenderedHtml(
                input.bytes,
                input.url,
                input.browserExecutable,
              )
            : await (await import("./pdf.parser.ts")).parsePdf(input.bytes);
      port.postMessage({ ok: true, document: ParsedDocument.parse(document) });
    } catch {
      port.postMessage({ ok: false });
    }
  })();
});
