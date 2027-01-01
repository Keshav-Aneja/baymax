import { DiscoveryMatch } from "@baymax/contracts/knowledge-opportunities";
export const validateDiscoveryMatches = (value: unknown) =>
  DiscoveryMatch.array().parse(value);
