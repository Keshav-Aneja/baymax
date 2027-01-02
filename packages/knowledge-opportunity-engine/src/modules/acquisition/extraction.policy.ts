import {
  evidenceSegments,
  suspicious,
} from "@baymax/contracts/knowledge-opportunities/evidence-text";
import type {
  ExtractionQuality,
  ExtractionSpan,
  ParsedDocument,
  SourceBlock,
} from "@baymax/contracts/knowledge-opportunities";
const maxProjection = 8000;
const explicitAccessBarrier =
  /(?:subscribe|sign in|log in|login|register|purchase)\s+(?:now\s+)?to\s+(?:continue reading|read (?:the|this) (?:full )?article|access (?:the|this) (?:full )?(?:article|paper|content))|verify (?:that )?you(?: are|['’]re) human|access to (?:this|the) (?:article|document) (?:is|has been) (?:restricted|denied)|captcha challenge/i;
const boilerplate =
  /^(?:cookie policy|privacy policy|accept (?:all )?cookies|subscribe(?: now)?|sign in|sign up|all rights reserved|read more|share this|advertisement|loading|click here)[.! ]*$/i;
export interface ExtractionProjection {
  description: string;
  quality: ExtractionQuality;
  spans: ExtractionSpan[];
  nonEvidenceBlocks: SourceBlock[];
  retainedBlocks: SourceBlock[];
  truncated: boolean;
}
/** Only exact, non-suspicious human-readable prose flows into the existing evidence corpus. */
export function projectExtraction(
  parsed: ParsedDocument,
): ExtractionProjection {
  const accessBarrier = parsed.blocks.some((b) =>
    explicitAccessBarrier.test(b.text),
  );
  let description = "",
    quarantinedBlocks = 0,
    sentenceCount = 0,
    truncated = parsed.truncated;
  const spans: ExtractionSpan[] = [],
    nonEvidenceBlocks: SourceBlock[] = [],
    retainedBlocks: SourceBlock[] = [];
  let retainedTextCharacters = 0;
  for (const block of parsed.blocks) {
    if (suspicious(block.text)) {
      quarantinedBlocks++;
      continue;
    }
    if (
      block.kind === "table" ||
      block.kind === "figure" ||
      block.kind === "caption" ||
      block.kind === "heading"
    ) {
      if (nonEvidenceBlocks.length < 100)
        nonEvidenceBlocks.push({ ...block, text: block.text.slice(0, 1000) });
      else truncated = true;
      continue;
    }
    const raw = block.text.trim();
    if (boilerplate.test(raw)) continue;
    const remaining = 60000 - retainedTextCharacters;
    if (remaining <= 0) {
      truncated = true;
      continue;
    }
    const text = raw.slice(0, remaining);
    if (raw.length > text.length) truncated = true;
    retainedBlocks.push({ ...block, text });
    retainedTextCharacters += text.length;
    if (spans.length >= 500) {
      truncated = true;
      continue;
    }
    const sentences = evidenceSegments(text).filter(
      (p) =>
        p.text.length >= 20 && /\p{L}/u.test(p.text) && !suspicious(p.text),
    );
    if (!sentences.length) continue;
    for (const sentence of sentences) {
      const prefix = description ? "\n" : "";
      if (
        description.length + prefix.length + sentence.text.length >
        maxProjection
      ) {
        truncated = true;
        break;
      }
      const start = description.length + prefix.length;
      description += prefix + sentence.text;
      spans.push({
        ordinal: block.ordinal,
        kind: block.kind,
        start,
        end: description.length,
        blockStart: sentence.start,
        blockEnd: sentence.end,
        ...(block.page === undefined ? {} : { page: block.page }),
        ...(block.label ? { label: block.label } : {}),
      });
      sentenceCount++;
      if (spans.length >= 500) {
        truncated = true;
        break;
      }
    }
    // Retain additional safe blocks for later targeted extraction even if the evidence projection is full.
  }
  const letters = (description.match(/\p{L}/gu) ?? []).length;
  const textCharacters = description.length;
  const density = letters / Math.max(1, textCharacters);
  const score =
    Math.min(1, textCharacters / 800) * 0.5 +
    Math.min(1, sentenceCount / 6) * 0.3 +
    Math.min(1, density / 0.55) * 0.2;
  const accepted =
    !accessBarrier &&
    textCharacters >= 180 &&
    sentenceCount >= 2 &&
    density >= 0.45 &&
    score >= 0.4;
  return {
    description,
    quality: {
      score: Math.round(score * 1000) / 1000,
      textCharacters,
      sentenceCount,
      quarantinedBlocks,
      retainedTextCharacters,
      accessBarrier,
      accepted,
    },
    spans,
    nonEvidenceBlocks,
    retainedBlocks,
    truncated,
  };
}
