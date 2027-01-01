export const normalize = (text: string) =>
  text
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/[.!?]+$/, "")
    .replace(/\s+/g, " ");
export const same = (a: string, b: string) => normalize(a) === normalize(b);
export const sorted = (values: Iterable<string>) => [...new Set(values)].sort();
export const countRatio = (numerator: number, denominator: number) => ({
  numerator,
  denominator,
  rate: denominator ? Number((numerator / denominator).toFixed(4)) : null,
});
