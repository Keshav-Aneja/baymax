import { randomUUID } from "node:crypto";
import { Context, Effect, Layer } from "effect";
import type {
  AcquisitionInput,
  AcquisitionResult,
  ExtractionArtifact,
  ToolExecution,
  Document,
} from "@baymax/contracts/knowledge-opportunities";
import { AcquisitionProvider } from "../../ports/acquisition.ts";
import {
  KnowledgeStore,
  type KnowledgeRepository,
} from "../../ports/repository.ts";
import { ToolLedger } from "../../ports/research-gateway.ts";
import { attempt, now } from "../../shared/operation.ts";
import { OpportunityError } from "../../shared/errors.ts";
import { defineSource, normalizeDocument } from "../sources/source.policy.ts";
import {
  ownedCurrent,
  sourceUrlPermitted,
  workIdentity,
} from "./acquisition.policy.ts";
import { projectExtraction } from "./extraction.policy.ts";
const invalid = (message: string) =>
  new OpportunityError({ kind: "InvalidInput", message });
const conflict = (message: string) =>
  new OpportunityError({ kind: "Conflict", message });
async function validateLead(
  store: KnowledgeRepository,
  userId: string,
  input: AcquisitionInput,
) {
  const document = (await store.documentVersions(userId, input.documentId)).at(
    -1,
  );
  if (!ownedCurrent(document, userId, input))
    throw conflict("Acquisition requires an owned current private document");
  const identity = workIdentity(document);
  if (
    (identity.doi || identity.openAlexId) &&
    (await store.publicationWarnings(identity)).length
  )
    throw conflict("Publication is quarantined");
  const source = await store.findSource(userId, document.sourceId);
  if (
    !source ||
    source.status === "rejected" ||
    source.status === "paused" ||
    source.status === "candidate"
  )
    throw conflict("Source is not eligible");
  const prior = await store.extraction(userId, document.id, document.version);
  if (!document.content.discoveryOnly && !prior)
    throw conflict("Do not overwrite independently supplied evidence");
  if (
    !sourceUrlPermitted(
      document,
      input,
      await store.scholarlyObservations(userId, 100),
    )
  )
    throw invalid(
      "URL does not match the document or an observed open-access location",
    );
  return { document, prior };
}
function sameVersion(a: Document, b: Document) {
  return (
    a.id === b.id && a.version === b.version && a.contentHash === b.contentHash
  );
}
const makeAcquisition = Effect.gen(function* () {
  const store = yield* KnowledgeStore,
    provider = yield* AcquisitionProvider,
    ledger = yield* ToolLedger;
  return {
    capabilities: () =>
      Effect.succeed({ quota: provider.quota, parsers: provider.parsers }),
    artifact: (userId: string, documentId: string, version: number) =>
      attempt("acquisition.artifact", () =>
        store.extraction(userId, documentId, version),
      ),
    run: (
      userId: string,
      input: AcquisitionInput,
    ): Effect.Effect<AcquisitionResult, OpportunityError> =>
      Effect.gen(function* () {
        if (input.consent !== true || input.permission.attested !== true)
          return yield* Effect.fail(
            invalid("Explicit private-use acquisition rights required"),
          );
        const { document } = yield* attempt("acquisition.validate", () =>
          validateLead(store, userId, input),
        );
        const startedAt = yield* now;
        const initial: ToolExecution = {
          id: randomUUID(),
          userId,
          provider: "document-http",
          status: "reserved",
          startedAt,
          reserved: true,
          resultCount: 0,
          documentIds: [],
          inserted: 0,
          revised: 0,
          unchanged: 0,
        };
        const reservation = yield* attempt("acquisition.reserve", () =>
          ledger.reserve(initial, provider.quota),
        );
        if (!reservation.reserved)
          return {
            execution: reservation,
            outcome: "deferred",
            reason: reservation.reason,
          };
        const work = Effect.gen(function* () {
          const result = yield* Effect.either(provider.read(input));
          const finishedAt = yield* now;
          if (result._tag === "Left")
            return {
              execution: {
                ...reservation,
                status:
                  result.left.kind === "provider-rate-limit"
                    ? "deferred"
                    : "failed",
                reason:
                  result.left.kind === "provider-rate-limit"
                    ? "provider-rate-limit"
                    : result.left.kind === "transport"
                      ? "transport"
                      : "invalid-data",
                finishedAt,
              },
              outcome:
                result.left.kind === "provider-rate-limit"
                  ? "deferred"
                  : "failed",
              reason: result.left.kind,
            } satisfies AcquisitionResult;
          const projection = projectExtraction(result.right.document);
          if (!projection.quality.accepted)
            return {
              execution: {
                ...reservation,
                status: "failed",
                reason: "invalid-data",
                finishedAt,
              },
              outcome: "failed",
              reason: projection.quality.accessBarrier
                ? "rights"
                : "insufficient-text",
              quality: projection.quality,
            } satisfies AcquisitionResult;
          const source = yield* attempt("acquisition.source", () =>
            store.registerSource(
              userId,
              defineSource(
                userId,
                {
                  kind: "manual",
                  name: "Research Gateway / authorized text acquisition",
                  access: "private",
                },
                finishedAt,
              ),
            ),
          );
          return yield* attempt("acquisition.ingest", () =>
            store.transaction(async (tx) => {
              const fresh = await validateLead(tx, userId, input);
              if (!sameVersion(fresh.document, document))
                throw conflict("Source changed during acquisition");
              const content = {
                ...document.content,
                description: projection.description,
                extraction: {
                  sourceUrl: input.url,
                  parser: result.right.document.parser,
                  bodyDigest: result.right.bodyDigest,
                  spans: projection.spans,
                },
              };
              delete content.discoveryOnly;
              const updated = normalizeDocument(
                userId,
                source,
                content,
                finishedAt,
              );
              const saved = await tx.saveDocument(updated);
              const latest = (
                await tx.documentVersions(userId, saved.documentId)
              ).at(-1);
              if (
                !latest ||
                latest.contentHash !== updated.contentHash ||
                latest.content.description !== projection.description ||
                latest.id !== document.id
              )
                throw conflict(
                  "Acquired content did not bind to the selected document",
                );
              const artifact: ExtractionArtifact = {
                id: randomUUID(),
                executionId: reservation.id,
                documentId: latest.id,
                documentVersion: latest.version,
                sourceDocumentVersion: document.version,
                sourceUrl: input.url,
                format: input.format,
                parser: result.right.document.parser,
                bodyDigest: result.right.bodyDigest,
                contentHash: latest.contentHash,
                observedAt: finishedAt,
                permission: input.permission,
                quality: projection.quality,
                spans: projection.spans,
                nonEvidenceBlocks: projection.nonEvidenceBlocks,
                retainedBlocks: projection.retainedBlocks,
                limitations: result.right.document.limitations,
                truncated: projection.truncated,
              };
              await tx.saveExtraction(userId, artifact);
              const execution: ToolExecution = {
                ...reservation,
                status: "succeeded",
                finishedAt,
                resultCount: 1,
                documentIds: [latest.id],
              };
              execution[saved.change]++;
              return {
                execution,
                outcome:
                  saved.change === "unchanged" ? "unchanged" : "acquired",
                artifact,
                quality: projection.quality,
              } satisfies AcquisitionResult;
            }),
          );
        }).pipe(
          Effect.catchAll((error) =>
            Effect.map(
              now,
              (finishedAt) =>
                ({
                  execution: {
                    ...reservation,
                    status: "failed",
                    reason: "storage",
                    finishedAt,
                  },
                  outcome: "failed",
                  reason: error.kind === "Conflict" ? "stale" : "storage",
                }) satisfies AcquisitionResult,
            ),
          ),
          Effect.onInterrupt(() =>
            Effect.flatMap(now, (finishedAt) =>
              attempt("acquisition.interrupted", () =>
                ledger.finish({
                  ...reservation,
                  status: "failed",
                  reason: "interrupted",
                  finishedAt,
                }),
              ),
            ).pipe(Effect.ignore),
          ),
        );
        const outcome = yield* work;
        yield* attempt("acquisition.finish", () =>
          ledger.finish(outcome.execution),
        );
        return outcome;
      }),
  };
});
export class FullTextAcquisition extends Context.Tag(
  "@baymax/FullTextAcquisition",
)<FullTextAcquisition, Effect.Effect.Success<typeof makeAcquisition>>() {
  static readonly layer = Layer.effect(this, makeAcquisition);
}
