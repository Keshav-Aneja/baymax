/** Original synthetic material; no external source content is included. */
export const bodySentences = [
  "Quarks are fundamental particles that make up protons and neutrons.",
  "The strong interaction binds quarks into composite particles called hadrons.",
  "Experiments infer quark properties from observed scattering patterns rather than isolated quarks.",
] as const;
export function htmlDocument(sentences: readonly string[], extra = "") {
  return Buffer.from(
    "<!doctype html><html><head><title>Authorized fixture</title></head><body><nav>Navigation only</nav><article><h1>Foundations</h1><p>" +
      sentences.join(" ") +
      "</p>" +
      extra +
      "</article><footer>All rights reserved</footer></body></html>",
  );
}
function pdfEscape(value: string) {
  return value.replace(/[\\()]/g, (match) => "\\" + match);
}
export function pdfDocument(pages: readonly (readonly string[])[]) {
  const objects: string[] = [];
  const pageIds = pages.map((_, i) => 4 + i * 2);
  objects.push(
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count " +
      pages.length +
      " /Kids [" +
      pageIds.map((id) => id + " 0 R").join(" ") +
      "] >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  );
  for (const [i, lines] of pages.entries()) {
    const id = pageIds[i];
    if (id === undefined) throw Error("Missing page");
    const stream =
      "BT /F1 10 Tf 40 740 Td 16 TL " +
      lines
        .map(
          (line, index) =>
            (index ? "T* " : "") + "(" + pdfEscape(line) + ") Tj",
        )
        .join("\n") +
      " ET";
    objects.push(
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents " +
        (id + 1) +
        " 0 R >>",
      "<< /Length " +
        Buffer.byteLength(stream) +
        " >>\nstream\n" +
        stream +
        "\nendstream",
    );
  }
  let value = "%PDF-1.4\n";
  const offsets = [0];
  for (const [i, obj] of objects.entries()) {
    offsets.push(Buffer.byteLength(value));
    value += i + 1 + " 0 obj\n" + obj + "\nendobj\n";
  }
  const xref = Buffer.byteLength(value);
  value +=
    "xref\n0 " +
    offsets.length +
    "\n0000000000 65535 f \n" +
    offsets
      .slice(1)
      .map((o) => String(o).padStart(10, "0") + " 00000 n \n")
      .join("") +
    "trailer\n<< /Size " +
    offsets.length +
    " /Root 1 0 R >>\nstartxref\n" +
    xref +
    "\n%%EOF\n";
  return Buffer.from(value);
}
