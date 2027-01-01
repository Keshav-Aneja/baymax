import { Effect } from "effect";
import type { LearnerContext } from "@baymax/contracts/user-preference-engine";
import type { EvidenceBundle } from "@baymax/contracts/research-curation";
import { ResearchRetrieval } from "../../ports/research-retrieval.ts";
import { matchesOriginal } from "./passages.policy.ts";

export function evidenceCurrent(
  userId: string,
  context: LearnerContext,
  bundle: EvidenceBundle,
) {
  return Effect.gen(function* () {
    const retrieval = yield* ResearchRetrieval;
    const versions = [
      ...new Map(
        bundle.passages.map((p) => [p.documentId + ":" + p.documentVersion, p]),
      ).values(),
    ];
    const documents = yield* Effect.forEach(
      versions,
      (ref) =>
        retrieval.current(userId, context, ref.documentId, ref.documentVersion),
      { concurrency: 2 },
    );
    if (documents.some((doc) => !doc)) return false;
    return bundle.passages.every((passage) =>
      documents.some(
        (document) => document && matchesOriginal(passage, document),
      ),
    );
  });
}
