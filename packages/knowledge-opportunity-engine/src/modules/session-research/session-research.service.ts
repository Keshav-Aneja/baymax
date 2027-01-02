import { Effect } from "effect";
import { isDeepStrictEqual } from "node:util";
import type { LearnerContext } from "@baymax/contracts/user-preference-engine";
import {
  SessionResearchPacket,
  type CriterionResearchPacket,
  type SessionResearchApproval,
  type SessionResearchRequest,
  type SessionCriterion,
  type SessionResource,
} from "@baymax/contracts/knowledge-opportunities/session-research";
import type {
  RoutingPlan,
  RoutedRun,
  CapabilityDescriptor,
} from "@baymax/contracts/knowledge-opportunities";
import { LearnerReader } from "../../ports/learner-context.ts";
import { Discovery } from "../discovery/discovery.service.ts";
import { Sources } from "../sources/sources.service.ts";
import { RoutingResearch } from "../tool-intelligence/routing.service.ts";
import { OpportunityError } from "../../shared/errors.ts";
import { classifyResource, routingInput } from "./session-research.policy.ts";
import {
  candidateFit,
  focusedLocalQuery,
  metadataLeadFit,
} from "./session-research-relevance.policy.ts";

const invalid = (message: string) =>
  new OpportunityError({ kind: "InvalidInput", message });
const changed = () =>
  new OpportunityError({
    kind: "Conflict",
    message: "Learner context changed; prepare a new plan before execution",
  });

function collectResources(
  owner: string,
  context: LearnerContext,
  criterion: SessionCriterion,
  run?: RoutedRun,
) {
  return Effect.gen(function* () {
    const discovery = yield* Discovery;
    const sources = yield* Sources;

    // Evidence-bearing local versions get seats before discovery-only titles.
    const candidates = yield* discovery.searchEvidence(
      owner,
      context,
      { query: criterion.question, limit: 6 },
      true,
    );
    const focused = criterion.searchFocus
      ? yield* discovery.searchEvidence(
          owner,
          context,
          { query: focusedLocalQuery(criterion.searchFocus), limit: 8 },
          true,
        )
      : [];
    // A bounded extra private corpus lookup for the owner-selected workload.
    // This is intentionally separate from public query planning and dispatch.
    const selected = criterion.searchFocus?.selectedWorkloadTerms?.length
      ? yield* discovery.searchEvidence(
          owner,
          context,
          {
            query: criterion.searchFocus.selectedWorkloadTerms
              .join(" ")
              .slice(0, 300),
            limit: 8,
          },
          true,
        )
      : [];
    const local = yield* discovery.searchAllowed(owner, context, {
      query: criterion.searchFocus
        ? focusedLocalQuery(criterion.searchFocus)
        : criterion.question,
      limit: 8,
    });
    const resources: SessionResource[] = [];
    const seen = new Set<string>();
    const assessment = {
      examined: 0,
      matched: 0,
      filtered: 0,
      subjectOnly: 0,
      basis: "title-url-only" as const,
    };
    function add(resource: SessionResource) {
      if (resource.kind === "lead" && resource.reason === "rights") return;
      if (criterion.resourceNeed === "x-discussion") {
        const hostname = new URL(resource.url).hostname.toLowerCase();
        if (
          hostname !== "x.com" &&
          !hostname.endsWith(".x.com") &&
          hostname !== "twitter.com" &&
          !hostname.endsWith(".twitter.com")
        )
          return;
      }
      if (seen.has(resource.documentId) || seen.has(resource.url)) return;
      seen.add(resource.documentId);
      seen.add(resource.url);
      if (resource.kind === "lead" && criterion.searchFocus) {
        assessment.examined++;
        const fit = metadataLeadFit(resource, criterion.searchFocus);
        if (!fit.matched) {
          assessment.filtered++;
          return;
        }
        if (fit.subjectOnly) assessment.subjectOnly++;
        else assessment.matched++;
      }
      resources.push(resource);
    }
    for (const hit of [...candidates, ...focused, ...selected, ...local])
    // Recheck exact current version and access before any text is projected.
    {
      const latest = yield* discovery.knownDocument(
        owner,
        context,
        hit.document.id,
        hit.document.version,
      );
      if (latest)
        add(
          classifyResource(
            owner,
            latest.document,
            latest.sourceIds,
            criterion.question,
            criterion.searchFocus,
          ),
        );
    }

    // Include the actual provider discoveries even if local ranking did not
    // return their titles. Every version is resolved through the owner scope.
    for (const id of run?.uniqueDocumentIds.slice(0, 20) ?? []) {
      const version = (yield* sources.versions(owner, id)).at(-1);
      if (!version) continue;
      const admitted = yield* discovery.knownDocument(
        owner,
        context,
        id,
        version.version,
      );
      if (admitted)
        add(
          classifyResource(
            owner,
            admitted.document,
            admitted.sourceIds,
            criterion.question,
            criterion.searchFocus,
          ),
        );
    }
    const eligible = resources
      .filter((item) => item.kind === "candidate")
      .sort(
        (a, b) =>
          candidateFit(b, criterion.searchFocus) -
          candidateFit(a, criterion.searchFocus),
      );
    const leads = resources
      .filter((item) => item.kind === "lead")
      .sort(
        (a, b) =>
          metadataLeadFit(b, criterion.searchFocus).weight -
          metadataLeadFit(a, criterion.searchFocus).weight,
      );
    return {
      resources: [...eligible, ...leads].slice(0, 12),
      ...(criterion.searchFocus ? { leadAssessment: assessment } : {}),
    };
  });
}

function makePacket(
  criterion: SessionCriterion,
  collected: {
    resources: SessionResource[];
    leadAssessment?: CriterionResearchPacket["leadAssessment"];
  },
  plan?: RoutingPlan,
  run?: RoutedRun,
  unavailable = false,
  pending = false,
): CriterionResearchPacket {
  const { resources, leadAssessment } = collected;
  const hasCandidate = resources.some((r) => r.kind === "candidate");
  const limitations = [
    ...(plan?.limitations ?? []),
    "Candidate passages require separate criterion-level support review; no research result establishes learning.",
  ];
  if (criterion.resourceNeed === "x-discussion")
    limitations.push(
      "There is no native X search adapter. An approved configured site:x.com web query can discover public indexed links only; it is not comprehensive social search.",
    );
  if (!plan && !run && !hasCandidate && !unavailable && !pending)
    limitations.push(
      "No eligible external route was requested. Supply a public query and choose available providers to prepare an approval.",
    );
  if (unavailable || (plan && !plan.steps.length))
    limitations.push("No configured permitted provider supports this route.");
  if (pending)
    limitations.push(
      "An available criterion route requires its own separately approved plan.",
    );
  if (run && (run.status === "blocked" || run.status === "partial"))
    limitations.push(
      "Some approved work did not finish; inspect individual run step reasons before making a separate request.",
    );
  if (leadAssessment?.subjectOnly)
    limitations.push(
      leadAssessment.subjectOnly +
        " subject-specific documentation link(s) were retained for navigation; their titles/URLs do not confirm the requested intent.",
    );
  if (leadAssessment?.filtered)
    limitations.push(
      leadAssessment.filtered +
        " metadata lead(s) fell outside the criterion's subject, intent or lead focus; title/URL filtering is not an evidence judgment.",
    );
  return {
    criterionId: criterion.id,
    question: criterion.question,
    resourceNeed: criterion.resourceNeed,
    status: hasCandidate ? "candidate-unverified" : "missing",
    reason: hasCandidate
      ? "requires-criterion-review"
      : run && (run.status === "blocked" || run.status === "partial")
        ? "provider-failed"
        : (plan?.steps.length && !run) || pending
          ? "approval-required"
          : unavailable || (plan && !plan.steps.length)
            ? "provider-unavailable"
            : resources.some(
                  (r) => r.kind === "lead" && r.reason === "no-verifiable-span",
                )
              ? "no-verifiable-span"
              : resources.length
                ? "discovery-only"
                : leadAssessment?.filtered
                  ? "no-matching-lead"
                  : "no-eligible-resource",
    resources,
    ...(leadAssessment ? { leadAssessment } : {}),
    ...(plan ? { plan } : {}),
    ...(run ? { run } : {}),
    limitations: limitations.slice(0, 20),
  };
}

function packet(
  request: SessionResearchRequest,
  profileVersion: number,
  criteria: CriterionResearchPacket[],
) {
  return SessionResearchPacket.parse({
    curriculumId: request.curriculumId,
    curriculumRevision: request.curriculumRevision,
    objectiveId: request.objectiveId,
    objectiveRevision: request.objectiveRevision,
    learnerLevel: request.learnerLevel,
    profileVersion,
    criteria,
  });
}

/**
 * Candidate preparation does not perform remote I/O. The durable routing
 * plans expose exact queries, capabilities, maximum calls and approval IDs.
 */
export function prepareSessionResearch(
  owner: string,
  request: SessionResearchRequest,
) {
  return Effect.gen(function* () {
    const learner = yield* LearnerReader;
    const context = yield* learner.read(owner);
    const routing = yield* RoutingResearch;
    const criteria = yield* Effect.forEach(request.criteria, (criterion) =>
      Effect.gen(function* () {
        const resources = yield* collectResources(owner, context, criterion);
        const input = routingInput(
          owner,
          context.profile.version,
          request,
          criterion,
        );
        const plan = input ? yield* routing.plan(owner, input) : undefined;
        return makePacket(criterion, resources, plan);
      }),
    );
    if (
      (yield* learner.read(owner)).profile.version !== context.profile.version
    )
      return yield* Effect.fail(changed());
    return packet(request, context.profile.version, criteria);
  });
}

function availability(
  owner: string,
  request: SessionResearchRequest,
  context: LearnerContext,
  criterion: SessionCriterion,
  descriptors: readonly CapabilityDescriptor[],
) {
  const input = routingInput(
    owner,
    context.profile.version,
    request,
    criterion,
  );
  const requested = Boolean(
    criterion.publicQuery || criterion.authorizedDocuments.length,
  );
  const enabled = Boolean(
    input &&
    descriptors.some(
      (d) =>
        d.enabled &&
        d.dailyLimit > 0 &&
        d.monthlyLimit > 0 &&
        input.permittedProviders.includes(d.provider),
    ),
  );
  return { unavailable: requested && !enabled, pending: requested && enabled };
}

/** Check every submitted binding before a remote call. Existing routing
 * execution owns reservation, quota, authority, settlement and retries. */
export function executeSessionResearch(
  owner: string,
  approval: SessionResearchApproval,
) {
  return Effect.gen(function* () {
    const { request, profileVersion } = approval;
    const learner = yield* LearnerReader;
    const context = yield* learner.read(owner);
    if (context.profile.version !== profileVersion)
      return yield* Effect.fail(changed());
    const routing = yield* RoutingResearch;
    const approvedPlans = new Map<string, RoutingPlan>();
    for (const item of approval.plans) {
      const criterion = request.criteria.find((c) => c.id === item.criterionId);
      if (!criterion)
        return yield* Effect.fail(invalid("Unknown approved criterion"));
      const plan = yield* routing.getPlan(owner, item.planId);
      const expected = routingInput(owner, profileVersion, request, criterion);
      if (
        !expected ||
        plan.version !== item.planVersion ||
        !isDeepStrictEqual(plan.input, expected) ||
        !plan.steps.length
      )
        return yield* Effect.fail(
          invalid("Plan is not bound to this exact session request"),
        );
      approvedPlans.set(criterion.id, plan);
    }
    const criteria: CriterionResearchPacket[] = [];
    const capabilities = yield* routing.capabilities();
    for (const criterion of request.criteria) {
      // Do not dispatch the remainder under a changed learner profile.
      if ((yield* learner.read(owner)).profile.version !== profileVersion)
        return yield* Effect.fail(changed());
      const plan = approvedPlans.get(criterion.id);
      const run = plan
        ? yield* routing.execute(owner, plan.id, {
            consent: true,
            planVersion: plan.version,
          })
        : undefined;
      const current = yield* learner.read(owner);
      if (current.profile.version !== profileVersion)
        return yield* Effect.fail(changed());
      const resources = yield* collectResources(owner, current, criterion, run);
      const route = availability(
        owner,
        request,
        current,
        criterion,
        capabilities,
      );
      criteria.push(
        makePacket(
          criterion,
          resources,
          plan,
          run,
          !plan && route.unavailable,
          !plan && route.pending,
        ),
      );
    }
    return packet(request, profileVersion, criteria);
  });
}
