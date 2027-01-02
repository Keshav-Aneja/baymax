import { orderEquivalentProviders } from "./tool-memory.policy.ts";
import type {
  CapabilityDescriptor,
  ObjectiveClass,
  ResearchCapability,
  ResearchDepth,
  ResearchSkill,
  RoutedOperation,
  RoutingPlanInput,
  RoutingStep,
  ToolProvider,
  SearchProvider,
  RoutingTelemetry,
} from "@baymax/contracts/knowledge-opportunities";
export function classifyObjective(objective: string): ObjectiveClass {
  const text = objective.toLowerCase();
  // Intent cues are deliberately broad and ordered before incidental domain words.
  if (
    /\b(latest|emerging|trending|trend|news|this week|recent (?:developments|advances|innovations|releases|news)|new(?:ly)? (?:developments|projects|releases?|released|innovations|tools)|release(?:s)? (?:in|of))\b/.test(
      text,
    )
  )
    return "emerging";
  const verification =
    /\b(verification|verify|validat(?:e|ion)|counterevidence|reproduc(?:e|ible|ibility)|replicat(?:e|ion)|fact[- ]check|factual accuracy|contradict(?:ory|ion)|check (?:a |the )?claim|(?:investigate|check|assess|evaluate) whether|test (?:a |the )?claim|assess reproducibility|test(?:ing|s)?)\b/.test(
      text,
    );
  if (verification) return "verification";
  const academic =
    /\b(academic|peer[- ]reviewed|research (?:study|studies|paper|papers|literature|on)|published (?:evidence|research|measurements)|meta[- ]analys(?:is|es)|empirical|scientific|science research|study design|experiment(?:s|al)?|quantum|quarks?|physics|clinical|literature|gravitational lensing)\b/.test(
      text,
    );
  const engineering =
    /\b(inference|software|engineer(?:ing)?|programming|code|typescript|javascript|node\.js|react|rust|backend|frontend|api|cach(?:e|ing)|latency|database|framework|distributed|kubernetes|implement(?:ation|s|ing)?|debug(?:ging)?|build|design|runtime|parser|scheduler|queue|garbage collection|virtual dom|zero-copy|browser rendering|storage engine|hash map|tls handshake|postgres|write amplification|open-source implementations?|executable)\b/.test(
      text,
    );
  const bridge =
    /\b(apply|connect|translate|combine|bridge|relate|compare|use|design)\b.*\b(to|with|into|informed by|from|for)\b/.test(
      text,
    );
  const bridgeEvidence =
    academic ||
    /\b(research|theory|methodology|cognitive-science)\b/.test(text);
  if (bridgeEvidence && engineering && bridge) return "cross-domain";
  if (academic) return "academic";
  if (engineering) return "engineering";
  return "foundational";
}
const skills: Record<ObjectiveClass, ResearchSkill> = {
  engineering: "implementation-first",
  academic: "evidence-first",
  foundational: "foundations-first",
  emerging: "signals-to-primary",
  verification: "verification-loop",
  "cross-domain": "bridge-evidence-and-practice",
};
const web: SearchProvider[] = ["brave", "exa", "searxng", "purili"];
const academic: SearchProvider[] = ["openalex", "arxiv", "crossref"];
export function chooseDepth(input: RoutingPlanInput): ResearchDepth {
  return (
    input.depth ??
    (input.maxCalls <= 2 || input.maxMinutes <= 10
      ? "quick"
      : input.maxCalls >= 6 && input.maxMinutes >= 30
        ? "deep"
        : "standard")
  );
}
type Proposal = {
  provider: ToolProvider;
  capability: ResearchCapability;
  branch: RoutingStep["branch"];
  operation: RoutedOperation;
  maxCalls: number;
  reason: string;
};
export function buildStrategy(
  input: RoutingPlanInput,
  descriptors: readonly CapabilityDescriptor[],
  history: readonly RoutingTelemetry[] = [],
) {
  const classification = classifyObjective(input.objective),
    depth = chooseDepth(input),
    skill = skills[classification];
  const enabled = new Map(
    descriptors
      .filter(
        (d) =>
          d.enabled &&
          d.dailyLimit > 0 &&
          d.monthlyLimit > 0 &&
          input.permittedProviders.includes(d.provider),
      )
      .map((d) => [d.provider, d]),
  );
  const steps: RoutingStep[] = [];
  const limitations: string[] = [];
  const documentCap = enabled.get("document-http");
  const authorized = input.authorizedDocuments;
  const acquisitionSlots = documentCap
    ? Math.min(authorized.length, input.maxCalls)
    : 0;
  const discoveryBudget = input.maxCalls - acquisitionSlots;
  let capacity = 0;
  const used = new Set<string>();
  function supported(p: Proposal) {
    return (
      enabled.get(p.provider)?.capabilities.includes(p.capability) === true
    );
  }
  function add(p: Proposal, limit: number, fallbackOf?: string) {
    const key = JSON.stringify(p.operation);
    if (used.has(key) || !supported(p) || capacity + p.maxCalls > limit)
      return undefined;
    capacity += p.maxCalls;
    used.add(key);
    const step: RoutingStep = {
      ...p,
      id: "step-" + (steps.length + 1),
      ...(fallbackOf ? { fallbackOf } : {}),
    };
    steps.push(step);
    return step;
  }
  function search(
    provider: SearchProvider,
    capability: ResearchCapability,
    branch: RoutingStep["branch"],
    query = input.publicQuery,
  ): Proposal {
    return {
      provider,
      capability,
      branch,
      operation: {
        kind: "search",
        provider,
        query,
        limit: depth === "quick" ? 3 : 5,
      },
      maxCalls: 1,
      reason: "Use approved public search to locate sources for " + branch,
    };
  }
  function scholarlySearch(
    branch: RoutingStep["branch"],
    query = input.publicQuery,
  ) {
    return academic.map((provider) =>
      search(provider, "academic.search", branch, query),
    );
  }
  function webSearch(branch: RoutingStep["branch"], query = input.publicQuery) {
    return web.map((provider) => search(provider, "web.search", branch, query));
  }
  function github(
    branch: RoutingStep["branch"],
    query = input.publicQuery,
  ): Proposal {
    return {
      provider: "github",
      capability: "engineering.repository",
      branch,
      maxCalls: 1,
      reason: "Find original public implementations",
      operation: {
        kind: "emerging",
        request: { kind: "github", query, limit: 5, consent: true },
      },
    };
  }
  function context7(
    branch: RoutingStep["branch"],
    query = input.publicQuery,
  ): Proposal {
    return {
      provider: "context7",
      capability: "engineering.documentation",
      branch,
      maxCalls: 1,
      reason: "Find version-aware original technical documentation",
      operation: {
        kind: "emerging",
        request: { kind: "context7", query, limit: 5, consent: true },
      },
    };
  }
  function bluesky(): Proposal {
    return {
      provider: "bluesky",
      capability: "social.discussion",
      branch: "emerging",
      maxCalls: 1,
      reason: "Find linked original sources in public discussions",
      operation: {
        kind: "emerging",
        request: {
          kind: "bluesky",
          query: input.publicQuery,
          limit: 5,
          consent: true,
        },
      },
    };
  }
  function hn(): Proposal {
    return {
      provider: "hackernews",
      capability: "social.discussion",
      branch: "emerging",
      maxCalls: 2,
      reason: "Read one bounded new-project feed item and filter locally",
      operation: {
        kind: "emerging",
        request: {
          kind: "hackernews",
          feed: "show",
          filter: input.publicQuery,
          limit: 1,
          consent: true,
        },
      },
    };
  }
  function route(options: Proposal[], fallback: boolean = false) {
    const candidates = orderEquivalentProviders(
      options.filter(supported),
      classification,
      history,
    );
    for (const p of candidates) {
      const first = add(p, discoveryBudget);
      if (!first) continue;
      if (fallback && depth !== "quick") {
        const alternate = candidates.find(
          (c) =>
            c.provider !== p.provider &&
            supported(c) &&
            !used.has(JSON.stringify(c.operation)) &&
            capacity + c.maxCalls <= discoveryBudget,
        );
        if (alternate)
          add(
            {
              ...alternate,
              reason:
                "Fallback if the approved primary step produces no new source versions or is unavailable",
            },
            discoveryBudget,
            first.id,
          );
      }
      return first;
    }
    return undefined;
  }
  // Check known publication integrity before pursuing evidence; never assume absent warning means clearance.
  if (
    input.doi &&
    (classification === "academic" || classification === "verification")
  ) {
    add(
      {
        provider: "crossref",
        capability: "academic.status",
        branch: "evidence",
        maxCalls: 1,
        reason:
          "Check provider-reported corrections or retractions of the known DOI",
        operation: {
          kind: "scholarly",
          request: { kind: "status", doi: input.doi, consent: true },
        },
      },
      discoveryBudget,
    );
  }
  if (classification === "engineering") {
    if (input.project)
      add(
        {
          provider: "github",
          capability: "engineering.repository",
          branch: "implementation",
          maxCalls: 1,
          reason: "Resolve the explicitly supplied original project",
          operation: {
            kind: "emerging",
            request: {
              kind: "github-project",
              project: input.project,
              consent: true,
            },
          },
        },
        discoveryBudget,
      );
    route([github("implementation"), ...webSearch("implementation")], true);
    route([
      context7("foundation"),
      ...scholarlySearch("foundation"),
      ...webSearch("foundation"),
    ]);
  } else if (classification === "cross-domain") {
    route([...scholarlySearch("evidence"), ...webSearch("evidence")]);
    route([
      github("implementation"),
      context7("implementation"),
      ...webSearch("implementation"),
    ]);
  } else if (classification === "verification") {
    route(
      [
        ...scholarlySearch("evidence"),
        github("evidence"),
        ...webSearch("evidence"),
      ],
      true,
    );
    if (input.counterQuery)
      route([
        ...webSearch("counterevidence", input.counterQuery),
        ...scholarlySearch("counterevidence", input.counterQuery),
        github("counterevidence", input.counterQuery),
      ]);
    else
      limitations.push(
        "Counterevidence search needs an explicitly approved public query",
      );
    route([
      github("implementation"),
      context7("implementation"),
      ...webSearch("implementation"),
    ]);
  } else if (classification === "emerging") {
    if (input.project)
      add(
        {
          provider: "github",
          capability: "engineering.release",
          branch: "emerging",
          maxCalls: 1,
          reason: "Check the latest stable original project release",
          operation: {
            kind: "emerging",
            request: {
              kind: "github-release",
              project: input.project,
              consent: true,
            },
          },
        },
        discoveryBudget,
      );
    route(
      [bluesky(), hn(), github("emerging"), ...webSearch("emerging")],
      true,
    );
    if (input.rssUrl)
      add(
        {
          provider: "rss-discovery",
          capability: "feed.discovery",
          branch: "emerging",
          maxCalls: 1,
          reason: "Read the explicitly approved feed",
          operation: {
            kind: "emerging",
            request: {
              kind: "rss",
              url: input.rssUrl,
              limit: 5,
              consent: true,
            },
          },
        },
        discoveryBudget,
      );
    route([
      github("implementation"),
      context7("foundation"),
      ...webSearch("foundation"),
    ]);
  } else {
    route(
      [
        ...scholarlySearch("foundation"),
        ...webSearch("foundation"),
        context7("foundation"),
      ],
      true,
    );
    if (classification === "academic" || depth === "deep")
      route([...scholarlySearch("evidence"), ...webSearch("evidence")]);
  }
  if (input.doi && depth !== "quick") {
    const maxCalls = depth === "deep" ? 2 : 1;
    add(
      {
        provider: "opencitations",
        capability: "academic.citations",
        branch: "evidence",
        maxCalls,
        reason: "Explore bounded references without relying on keyword overlap",
        operation: {
          kind: "scholarly",
          request: {
            kind: "citations",
            doi: input.doi,
            direction: "references",
            maxDepth: depth === "deep" ? 2 : 1,
            maxNodes: 10,
            maxCalls,
            consent: true,
          },
        },
      },
      discoveryBudget,
    );
    add(
      {
        provider: "unpaywall",
        capability: "academic.access",
        branch: "evidence",
        maxCalls: 1,
        reason:
          "Identify candidate open-access locations without fetching them",
        operation: {
          kind: "scholarly",
          request: { kind: "access", doi: input.doi, consent: true },
        },
      },
      discoveryBudget,
    );
  }
  for (const request of authorized.slice(0, acquisitionSlots))
    add(
      {
        provider: "document-http",
        capability: "document.extract",
        branch: "acquisition",
        maxCalls: 1,
        reason:
          "Fetch only the explicitly approved private document version and URL",
        operation: { kind: "acquire", request },
      },
      input.maxCalls,
    );
  if (authorized.length > acquisitionSlots)
    limitations.push(
      "Some authorized documents exceed the provider or plan capacity",
    );
  if (!steps.length)
    limitations.push(
      "No permitted configured provider matched this objective and budget",
    );
  if (!authorized.length)
    limitations.push(
      "Discovery metadata is not evidence; explicit source acquisition permission is required",
    );
  if (!input.runLocalResearch)
    limitations.push("No local learning pipeline run was requested");
  return {
    class: classification,
    depth,
    skill,
    steps,
    plannedCalls: capacity,
    limitations,
  };
}
