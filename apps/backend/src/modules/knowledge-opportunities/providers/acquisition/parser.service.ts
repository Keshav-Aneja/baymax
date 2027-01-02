import { Worker } from "node:worker_threads";
import { Effect } from "effect";
import { z } from "zod";
import { ParsedDocument } from "@baymax/contracts/knowledge-opportunities";
import { AcquisitionError } from "@baymax/knowledge-opportunity-engine/acquisition";
const Response = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), document: ParsedDocument }).strict(),
  z.object({ ok: z.literal(false) }).strict(),
]);
export function parseDocument(
  parser: "readability" | "pdfjs" | "rendered-html",
  bytes: Uint8Array,
  url: string,
  browserExecutable?: string,
) {
  return Effect.tryPromise({
    try: (signal) =>
      new Promise<ParsedDocument>((resolve, reject) => {
        const compiled = import.meta.url.endsWith(".js");
        const worker = new Worker(
          new URL(
            compiled ? "./acquisition-worker.js" : "./acquisition.worker.ts",
            import.meta.url,
          ),
          {
            stdout: true,
            stderr: true,
            resourceLimits: {
              maxOldGenerationSizeMb: 256,
              maxYoungGenerationSizeMb: 48,
            },
            execArgv: compiled ? [] : ["--import", "tsx"],
          },
        );
        worker.stdout?.resume();
        worker.stderr?.resume();
        let settled = false;
        const finish = (document?: ParsedDocument) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          signal.removeEventListener("abort", abort);
          void worker.terminate().catch(() => undefined);
          if (document) resolve(document);
          else reject(new Error("Extraction failed"));
        };
        const abort = () => finish();
        const timer = setTimeout(
          abort,
          parser === "rendered-html" ? 20000 : 15000,
        );
        signal.addEventListener("abort", abort, { once: true });
        if (signal.aborted) {
          finish();
          return;
        }
        worker.once("message", (message: unknown) => {
          const parsed = Response.safeParse(message);
          finish(
            parsed.success && parsed.data.ok ? parsed.data.document : undefined,
          );
        });
        worker.once("error", () => finish());
        worker.once("exit", () => finish());
        worker.postMessage({ parser, bytes, url, browserExecutable });
      }),
    catch: () => new AcquisitionError({ kind: "extraction" }),
  });
}
