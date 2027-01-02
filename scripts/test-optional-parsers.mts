import assert from "node:assert/strict";
import { Effect } from "effect";
import { parseAlternate } from "../apps/backend/src/modules/knowledge-opportunities/providers/acquisition/alternate-parser.service.ts";
import { parseDocument } from "../apps/backend/src/modules/knowledge-opportunities/providers/acquisition/parser.service.ts";
import { projectExtraction } from "../packages/knowledge-opportunity-engine/src/modules/acquisition/extraction.policy.ts";
import {
  bodySentences,
  htmlDocument,
  pdfDocument,
} from "../tests/support/acquisition/document.fixture.ts";
const python = process.env.BAYMAX_TEST_PARSER_PYTHON;
const browser = process.env.BAYMAX_TEST_RENDER_BROWSER;
const artifacts = process.env.BAYMAX_TEST_DOCLING_ARTIFACTS;
if (!python && !browser)
  throw Error(
    "Provide an explicitly provisioned offline parser or sandboxed browser",
  );
if (python) {
  const result = projectExtraction(
    await Effect.runPromise(
      parseAlternate("trafilatura", htmlDocument(bodySentences), {
        pythonExecutable: python,
      }),
    ),
  );
  assert.ok(
    result.quality.accepted && result.description.includes(bodySentences[0]),
  );
  console.log("Trafilatura: authorized synthetic prose passed");
  if (artifacts) {
    const doc = projectExtraction(
      await Effect.runPromise(
        parseAlternate("docling", pdfDocument([bodySentences]), {
          pythonExecutable: python,
          doclingArtifacts: artifacts,
        }),
      ),
    );
    assert.ok(doc.quality.accepted && doc.spans.every((s) => s.page === 1));
    console.log("Docling: synthetic PDF with original page locators passed");
  }
}
if (browser) {
  const bytes = Buffer.from(
    "<article><p id=body></p></article><script>document.getElementById('body').textContent=" +
      JSON.stringify(bodySentences.join(" ")) +
      ";</script>",
  );
  const result = projectExtraction(
    await Effect.runPromise(
      parseDocument(
        "rendered-html",
        bytes,
        "https://fixture.invalid/inline",
        browser,
      ),
    ),
  );
  assert.ok(
    result.quality.accepted && result.description.includes(bodySentences[0]),
  );
  console.log("Playwright: sandboxed offline JavaScript rendering passed");
}
