import { Context, type Effect } from "effect";
import type { LearnerContext } from "@baymax/contracts/user-preference-engine";
import type {
  Document,
  KnowledgeOpportunity,
  ObjectivePlan,
  SearchGroup,
} from "@baymax/contracts/knowledge-opportunities";
import type {
  InvestigatedVersion,
  RetrievedDocument,
} from "@baymax/contracts/research-curation";
import type { ResearchError } from "../shared/errors.ts";
export type GroupSearchContext = {
  group: SearchGroup;
  plan: ObjectivePlan;
  priorVersions?: readonly InvestigatedVersion[];
};
export class ResearchRetrieval extends Context.Tag("@baymax/ResearchRetrieval")<
  ResearchRetrieval,
  {
    latestVersion(
      userId: string,
      documentId: string,
    ): Effect.Effect<Document | undefined, ResearchError>;
    current(
      userId: string,
      context: LearnerContext,
      documentId: string,
      documentVersion: number,
    ): Effect.Effect<Document | undefined, ResearchError>;
    /** Exact current owner-authorized document and current provenance. */
    currentKnown?(
      userId: string,
      context: LearnerContext,
      documentId: string,
      documentVersion: number,
    ): Effect.Effect<RetrievedDocument | undefined, ResearchError>;
    retrieve(
      userId: string,
      context: LearnerContext,
      opportunity: KnowledgeOpportunity,
      query: string,
      limit: number,
      excludeDocumentIds?: readonly string[],
      options?: {
        returnPool?: boolean;
        groupContext?: GroupSearchContext;
        localOnly?: boolean;
      },
    ): Effect.Effect<RetrievedDocument[], ResearchError>;
  }
>() {}
