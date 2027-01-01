import { z } from "zod";
import {
  CanonicalSynthesis,
  SynthesisFinding,
  KnowledgeRelationship,
  RankingDecision,
} from "@baymax/contracts/research-curation";
export const synthesisRow = z.object({
  definition: CanonicalSynthesis.omit({
    findings: true,
    relationships: true,
    postRanking: true,
  }),
});
export const findingRow = z.object({ definition: SynthesisFinding });
export const relationshipRow = z.object({ definition: KnowledgeRelationship });
export const postRankingRow = z.object({ definition: RankingDecision });
