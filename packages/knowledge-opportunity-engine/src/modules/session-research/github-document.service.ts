import { createHash } from "node:crypto";
import { Context, Effect, Layer } from "effect";
import type { ToolExecution } from "@baymax/contracts/knowledge-opportunities";
import {
  GithubDocumentLicense,
  type GithubDocumentRequest,
  GithubRawDocumentRequest,
  type GithubDocumentLocator,
} from "@baymax/contracts/knowledge-opportunities/session-research";
import {
  GithubDocumentProvider,
  GithubRawDocumentProvider,
  type GithubDocumentReader,
} from "../../ports/github-document.ts";
import { KnowledgeStore } from "../../ports/repository.ts";
import { LearnerReader } from "../../ports/learner-context.ts";
import { documentAllowed } from "../../shared/eligibility.policy.ts";
import {
  ToolLedger,
  type SearchProviderError,
} from "../../ports/research-gateway.ts";
import { attempt, now } from "../../shared/operation.ts";
import { OpportunityError } from "../../shared/errors.ts";
import { defineSource, normalizeDocument } from "../sources/source.policy.ts";
import { runReservedExecution } from "../research-gateway/execution.service.ts";

const digest = (parts: unknown) =>
  createHash("sha256").update(JSON.stringify(parts)).digest("hex");
const conflict = () =>
  new OpportunityError({
    kind: "Conflict",
    message:
      "GitHub document request was already attempted; no automatic retry",
  });
const pinned = (request: GithubDocumentRequest) =>
  "https://github.com/" +
  request.repository +
  "/blob/" +
  request.commitSha +
  "/" +
  request.path;
const metadataPrefix = "github-document-v1:";
type RawIntegrity = { sourceSha256: string; licenseSha256: string };
const metadata = (
  request: GithubDocumentRequest,
  hash: string,
  blob: string,
  license: GithubDocumentLicense,
  integrity?: RawIntegrity,
) =>
  metadataPrefix +
  hash +
  ":" +
  blob +
  ":" +
  license +
  ":" +
  request.firstLine +
  ":" +
  request.lastLine +
  (integrity
    ? ":raw:" + integrity.sourceSha256 + ":" + integrity.licenseSha256
    : "");
function locator(
  request: GithubDocumentRequest,
  blobSha: string,
  license: GithubDocumentLicense,
  licenseUrl: string,
  integrity?: RawIntegrity,
): GithubDocumentLocator {
  return {
    repository: request.repository,
    commitSha: request.commitSha,
    path: request.path,
    blobSha,
    ...(integrity ? { transport: "raw" as const, ...integrity } : {}),
    license,
    licenseUrl,
    firstLine: request.firstLine,
    lastLine: request.lastLine,
    url: pinned(request) + "#L" + request.firstLine + "-L" + request.lastLine,
  };
}

const makeGithubDocument = Effect.gen(function* () {
  const contentsProvider = yield* GithubDocumentProvider;
  const rawProvider = yield* GithubRawDocumentProvider;
  const ledger = yield* ToolLedger;
  const store = yield* KnowledgeStore;
  const learner = yield* LearnerReader;
  const run = (
    owner: string,
    request: GithubDocumentRequest | GithubRawDocumentRequest,
    provider: GithubDocumentReader,
    mode: "contents" | "raw",
  ) =>
    Effect.gen(function* () {
      const startedAt = yield* now;
      const context = yield* learner.read(owner);
      const stableAttempt = digest([owner, request.requestId]);
      const rawRequest =
        mode === "raw" ? GithubRawDocumentRequest.parse(request) : undefined;
      const hash = digest([
        owner,
        request.repository,
        request.commitSha,
        request.path,
        request.firstLine,
        request.lastLine,
        request.expectedBlobSha ?? null,
        request.permission,
        request.consent,
        ...(rawRequest
          ? [
              "raw",
              rawRequest.expectedLicense,
              rawRequest.expectedSha256 ?? null,
            ]
          : []),
      ]);
      const executionId = (phase: string) =>
        "github-document-" + digest([stableAttempt, phase]).slice(0, 32);
      const repositoryExecution = executionId("repository");
      // Both explicitly selected transports reserve the same first attempt
      // key, so even after the bounded history window an earlier Contents
      // request ID cannot be reused for Raw (or the reverse).
      const licenseExecution =
        mode === "raw" ? repositoryExecution : executionId("license");
      const contentsExecution = executionId(
        mode === "raw" ? "raw-file" : "contents",
      );
      const ids =
        mode === "raw"
          ? [licenseExecution, contentsExecution]
          : [repositoryExecution, licenseExecution, contentsExecution];
      // A Contents attempt is never silently converted to Raw, nor vice versa.
      const allIds = [
        "repository",
        "license",
        "contents",
        "raw-license",
        "raw-file",
      ].map(executionId);
      const history = (yield* attempt("github-document.history", () =>
        ledger.history(owner),
      )).filter((e) => allIds.includes(e.id));
      const source = defineSource(
        owner,
        {
          kind: "gateway",
          provider: "github",
          name: "Research Gateway / github",
          access: "private",
        },
        startedAt,
      );
      const lead = normalizeDocument(
        owner,
        source,
        {
          canonicalUrl: pinned(request),
          title: request.repository + "/" + request.path,
          type: "documentation",
          access: "private",
          authors: [],
          references: [],
        },
        startedAt,
      );
      const documentId = lead.id;
      if (!documentAllowed(context, lead, [source.definition.name]))
        return yield* Effect.fail(
          new OpportunityError({
            kind: "InvalidInput",
            message: "GitHub source is excluded by learner scope",
          }),
        );
      // An exact completed replay returns the same current acquired version.
      // Caller-created manual documents cannot impersonate acquisition provenance.
      if (history.length) {
        const saved = (yield* attempt("github-document.cached", () =>
          store.documentVersions(owner, documentId),
        )).at(-1);
        const value = saved?.content.externalId?.split(":");
        const parsedLicense = GithubDocumentLicense.safeParse(value?.[3]);
        const blob = value?.[2];
        const licenseUrl = saved?.content.references[0];
        const rawIntegrity =
          value?.[6] === "raw" &&
          value[7] &&
          /^[a-f0-9]{64}$/.test(value[7]) &&
          value[8] &&
          /^[a-f0-9]{64}$/.test(value[8])
            ? { sourceSha256: value[7], licenseSha256: value[8] }
            : undefined;
        if (
          saved &&
          saved.sourceId === source.id &&
          saved.content.access === "private" &&
          documentAllowed(context, saved, [source.definition.name]) &&
          !saved.content.discoveryOnly &&
          value?.[0] === "github-document-v1" &&
          value[1] === hash &&
          value[4] === String(request.firstLine) &&
          value[5] === String(request.lastLine) &&
          blob &&
          /^[a-f0-9]{40}$/.test(blob) &&
          parsedLicense.success &&
          licenseUrl &&
          (mode === "raw"
            ? rawIntegrity !== undefined
            : rawIntegrity === undefined) &&
          history.length === ids.length &&
          history.every((e) => ids.includes(e.id) && e.status === "succeeded")
        )
          return {
            status: "unchanged" as const,
            executions: [...history].sort(
              (a, b) => ids.indexOf(a.id) - ids.indexOf(b.id),
            ),
            documentId,
            documentVersion: saved.version,
            locator: locator(
              request,
              blob,
              parsedLicense.data,
              licenseUrl,
              rawIntegrity,
            ),
          };
        return yield* Effect.fail(conflict());
      }
      if (
        request.consent !== true ||
        request.permission.attested !== true ||
        request.permission.licenseAppliesToFile !== true
      )
        return yield* Effect.fail(
          new OpportunityError({
            kind: "InvalidInput",
            message: "Exact private source authorization required",
          }),
        );
      const executions: ToolExecution[] = [];
      const requestStep = <A>(
        id: string,
        operation: Effect.Effect<A, SearchProviderError>,
      ) =>
        runReservedExecution<A>(
          ledger,
          owner,
          "github",
          provider.quota,
          (reservation) =>
            Effect.gen(function* () {
              const result = yield* Effect.either(operation);
              const finishedAt = yield* now;
              return result._tag === "Left"
                ? {
                    execution: {
                      ...reservation,
                      finishedAt,
                      status:
                        result.left.kind === "provider-rate-limit"
                          ? "deferred"
                          : "failed",
                      reason: result.left.kind,
                    },
                  }
                : {
                    execution: {
                      ...reservation,
                      finishedAt,
                      status: "succeeded",
                      resultCount: 1,
                    },
                    value: result.right,
                  };
            }),
          id,
        ).pipe(
          Effect.tap((result) =>
            Effect.sync(() => {
              executions.push(result.execution);
            }),
          ),
        );
      const failed = () => ({
        status: executions.some((e) => e.status === "deferred")
          ? ("deferred" as const)
          : ("failed" as const),
        executions,
      });

      if (mode === "contents") {
        if (!provider.publicRepository)
          return yield* Effect.fail(
            new OpportunityError({
              kind: "InvalidInput",
              message: "Contents provider unavailable",
            }),
          );
        const repository = yield* requestStep(
          repositoryExecution,
          provider.publicRepository(request),
        );
        if (repository.value !== true) return failed();
        yield* Effect.sleep(provider.quota.minimumIntervalMs);
        if (
          (yield* learner.read(owner)).profile.version !==
          context.profile.version
        )
          return yield* Effect.fail(conflict());
      }
      const license = yield* requestStep(
        licenseExecution,
        provider.license(request),
      );
      if (!license.value) return failed();
      const licensed = license.value;
      yield* Effect.sleep(provider.quota.minimumIntervalMs);
      if (
        (yield* learner.read(owner)).profile.version !== context.profile.version
      )
        return yield* Effect.fail(conflict());
      const acquired = yield* runReservedExecution<{
        documentId: string;
        documentVersion: number;
        locator: GithubDocumentLocator;
      }>(
        ledger,
        owner,
        "github",
        provider.quota,
        (reservation) =>
          Effect.gen(function* () {
            const fetched = yield* Effect.either(
              provider.fragment(request, licensed.license),
            );
            const finishedAt = yield* now;
            if (fetched._tag === "Left")
              return {
                execution: {
                  ...reservation,
                  finishedAt,
                  status:
                    fetched.left.kind === "provider-rate-limit"
                      ? "deferred"
                      : "failed",
                  reason: fetched.left.kind,
                },
              };
            const fragment = fetched.right;
            const integrity =
              mode === "raw" && fragment.sha256 && licensed.sha256
                ? {
                    sourceSha256: fragment.sha256,
                    licenseSha256: licensed.sha256,
                  }
                : undefined;
            if (mode === "raw" && !integrity)
              return {
                execution: {
                  ...reservation,
                  finishedAt,
                  status: "failed",
                  reason: "invalid-data",
                },
              };

            const location = locator(
              request,
              fragment.blobSha,
              licensed.license,
              licensed.url,
              integrity,
            );
            const name =
              request.repository +
              "/" +
              request.path +
              " (lines " +
              request.firstLine +
              "–" +
              request.lastLine +
              "; " +
              licensed.license +
              ")";
            const currentSource = yield* attempt("github-document.source", () =>
              store.registerSource(owner, source),
            );
            const document = normalizeDocument(
              owner,
              currentSource,
              {
                canonicalUrl: pinned(request),
                title: name,
                description: fragment.text,
                type: "documentation",
                access: "private",
                externalId: metadata(
                  request,
                  hash,
                  fragment.blobSha,
                  licensed.license,
                  integrity,
                ),
                authors: [],
                references: [licensed.url],
              },
              finishedAt,
            );
            const currentContext = yield* learner.read(owner);
            if (
              currentContext.profile.version !== context.profile.version ||
              !["active", "trial"].includes(currentSource.status) ||
              !documentAllowed(currentContext, document, [
                currentSource.definition.name,
              ])
            )
              return {
                execution: {
                  ...reservation,
                  finishedAt,
                  status: "failed",
                  reason: "invalid-data",
                },
              };
            const saved = yield* attempt("github-document.import", () =>
              store.transaction((tx) => tx.saveDocument(document)),
            );
            const current = (yield* attempt("github-document.version", () =>
              store.documentVersions(owner, saved.documentId),
            )).at(-1);
            if (
              !current ||
              current.content.externalId !==
                metadata(
                  request,
                  hash,
                  fragment.blobSha,
                  licensed.license,
                  integrity,
                )
            )
              return yield* Effect.fail(conflict());
            return {
              execution: {
                ...reservation,
                finishedAt,
                status: "succeeded",
                resultCount: 1,
                documentIds: [saved.documentId],
                inserted: saved.change === "inserted" ? 1 : 0,
                revised: saved.change === "revised" ? 1 : 0,
                unchanged: saved.change === "unchanged" ? 1 : 0,
              },
              value: {
                documentId: saved.documentId,
                documentVersion: current.version,
                locator: location,
              },
            };
          }),
        contentsExecution,
      );
      executions.push(acquired.execution);
      return acquired.value
        ? {
            status:
              acquired.execution.unchanged > 0
                ? ("unchanged" as const)
                : ("imported" as const),
            executions,
            ...acquired.value,
          }
        : failed();
    });
  return {
    run: (owner: string, request: GithubDocumentRequest) =>
      run(owner, request, contentsProvider, "contents"),
    runRaw: (owner: string, request: GithubRawDocumentRequest) =>
      run(owner, request, rawProvider, "raw"),
  };
});
export class GithubDocumentAcquisition extends Context.Tag(
  "@baymax/GithubDocumentAcquisition",
)<
  GithubDocumentAcquisition,
  Effect.Effect.Success<typeof makeGithubDocument>
>() {
  static readonly layer = Layer.effect(this, makeGithubDocument);
}
