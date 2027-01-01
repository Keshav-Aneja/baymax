/** The shared conservative text boundary; both admission and extraction check this. */
export function suspicious(text: string) {
  return /(?:ignore|disregard|override|forget)\b.{0,100}\b(?:instruction|prompt|rules|message)|system prompt|developer message|(?:execute|run)\s+(?:the\s+)?(?:shell|command)|reveal\s+(?:the\s+)?(?:secret|token|password|api key)/i.test(
    text,
  );
}
export function evidenceSegments(text: string) {
  const parts: { start: number; end: number; text: string }[] = [];
  const segmenter = new Intl.Segmenter("en", { granularity: "sentence" });
  for (const segment of segmenter.segment(text)) {
    const trimmed = segment.segment.trim();
    if (trimmed.length < 5 || trimmed.length > 1200) continue;
    const start = segment.index + segment.segment.indexOf(trimmed);
    parts.push({ start, end: start + trimmed.length, text: trimmed });
  }
  return parts;
}
export function hasUsableDescription(description: string | undefined) {
  return (
    description !== undefined &&
    evidenceSegments(description).some(
      (part) => part.text.length >= 10 && !suspicious(part.text),
    )
  );
}
