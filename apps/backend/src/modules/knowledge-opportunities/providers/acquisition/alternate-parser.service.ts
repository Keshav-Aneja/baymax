import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { isAbsolute } from "node:path";
import { Effect } from "effect";
import { ParsedDocument } from "@baymax/contracts/knowledge-opportunities";
import { AcquisitionError } from "@baymax/knowledge-opportunity-engine/acquisition";
export interface LocalParserConfiguration {
  readonly pythonExecutable: string;
  readonly doclingArtifacts?: string | undefined;
}
/** Fixed worker, no shell or inherited service credentials. The operator provides an offline sandbox. */
export function parseAlternate(
  parser: "trafilatura" | "docling",
  bytes: Uint8Array,
  config: LocalParserConfiguration,
) {
  return Effect.tryPromise({
    try: (signal) =>
      new Promise<ParsedDocument>((resolve, reject) => {
        if (
          !isAbsolute(config.pythonExecutable) ||
          (parser === "docling" &&
            (!config.doclingArtifacts || !isAbsolute(config.doclingArtifacts)))
        ) {
          reject(Error("Offline parser configuration missing"));
          return;
        }
        const script = fileURLToPath(
          new URL("./document-parse-worker.py", import.meta.url),
        );
        const child = spawn(config.pythonExecutable, ["-I", script], {
          stdio: ["pipe", "pipe", "ignore"],
          shell: false,
          env: {
            PATH: "/usr/bin:/bin",
            LANG: "C.UTF-8",
            PYTHONNOUSERSITE: "1",
            HF_HUB_OFFLINE: "1",
            TRANSFORMERS_OFFLINE: "1",
            OMP_NUM_THREADS: "1",
            TOKENIZERS_PARALLELISM: "false",
          },
        });
        const chunks: Buffer[] = [];
        let size = 0,
          settled = false;
        const finish = (value?: ParsedDocument) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          signal.removeEventListener("abort", abort);
          if (child.exitCode === null) child.kill("SIGKILL");
          if (value) resolve(value);
          else reject(Error("Offline extraction failed"));
        };
        const abort = () => finish();
        const timer = setTimeout(abort, parser === "docling" ? 30000 : 10000);
        signal.addEventListener("abort", abort, { once: true });
        child.stdout.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > 2_000_000) {
            finish();
            return;
          }
          chunks.push(chunk);
        });
        child.once("error", () => finish());
        child.stdin.once("error", () => finish());
        child.once("close", (code) => {
          if (code !== 0) {
            finish();
            return;
          }
          try {
            const parsed = ParsedDocument.parse(
              JSON.parse(Buffer.concat(chunks).toString("utf8")),
            );
            finish(parsed.parser === parser ? parsed : undefined);
          } catch {
            finish();
          }
        });
        if (signal.aborted) {
          finish();
          return;
        }
        child.stdin.end(
          JSON.stringify({
            parser,
            bytes: Buffer.from(bytes).toString("base64"),
            artifacts: config.doclingArtifacts,
          }),
        );
      }),
    catch: () => new AcquisitionError({ kind: "extraction" }),
  });
}
