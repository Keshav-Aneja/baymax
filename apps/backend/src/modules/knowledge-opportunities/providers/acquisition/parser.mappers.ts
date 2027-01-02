import type {
  SourceBlock,
  ParsedDocument,
} from "@baymax/contracts/knowledge-opportunities";
export function normalizedBlockText(value: string) {
  return value
    .replace(/\u0000/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
export function appendBlock(
  blocks: SourceBlock[],
  kind: SourceBlock["kind"],
  value: string,
  page?: number,
  label?: string,
) {
  const text = normalizedBlockText(value);
  if (!text) return false;
  if (blocks.length >= 500) return true;
  const clipped = text.slice(0, 12000);
  blocks.push({
    kind,
    text: clipped,
    ordinal: blocks.length,
    ...(page === undefined ? {} : { page }),
    ...(label ? { label: label.slice(0, 200) } : {}),
  });
  return clipped.length < text.length;
}
export function parsed(
  parser: ParsedDocument["parser"],
  blocks: SourceBlock[],
  limitations: ParsedDocument["limitations"],
  truncated: boolean,
): ParsedDocument {
  return { parser, blocks, limitations: [...new Set(limitations)], truncated };
}
