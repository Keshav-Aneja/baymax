import type {
  CapabilityDescriptor,
  ResearchCapability,
  ToolProvider,
  GatewayCapability,
} from "@baymax/contracts/knowledge-opportunities";
type Quota = Pick<
  CapabilityDescriptor,
  "enabled" | "dailyLimit" | "monthlyLimit" | "minimumIntervalMs"
>;
const emerging: Partial<Record<ToolProvider, ResearchCapability[]>> = {
  github: ["engineering.repository", "engineering.release"],
  context7: ["engineering.documentation"],
  bluesky: ["social.discussion"],
  hackernews: ["social.discussion"],
  "rss-discovery": ["feed.discovery"],
};
const scholarly: Partial<Record<ToolProvider, ResearchCapability[]>> = {
  crossref: ["academic.status"],
  opencitations: ["academic.citations"],
  unpaywall: ["academic.access"],
};
export function mapCapabilities(
  gateway: readonly GatewayCapability[],
  papers: readonly (Quota & { provider: ToolProvider })[],
  signals: readonly (Quota & { provider: ToolProvider })[],
  acquisition: Quota,
): CapabilityDescriptor[] {
  const descriptors = new Map<ToolProvider, CapabilityDescriptor>();
  function add(
    provider: ToolProvider,
    quota: Quota,
    capabilities: ResearchCapability[],
    evidence: CapabilityDescriptor["evidence"],
    executionMode: CapabilityDescriptor["executionMode"] = "http",
  ) {
    if (!capabilities.length) return;
    const prior = descriptors.get(provider);
    if (prior?.enabled && !quota.enabled) return;
    const next: CapabilityDescriptor = {
      provider,
      enabled: quota.enabled,
      dailyLimit: quota.dailyLimit,
      monthlyLimit: quota.monthlyLimit,
      minimumIntervalMs: quota.minimumIntervalMs,
      capabilities,
      evidence,
      executionMode,
    };
    if (prior?.enabled && quota.enabled) {
      next.capabilities = [
        ...new Set([...prior.capabilities, ...capabilities]),
      ];
      next.dailyLimit = Math.min(prior.dailyLimit, next.dailyLimit);
      next.monthlyLimit = Math.min(prior.monthlyLimit, next.monthlyLimit);
      next.minimumIntervalMs = Math.max(
        prior.minimumIntervalMs,
        next.minimumIntervalMs,
      );
      next.evidence =
        prior.evidence === "source-abstract" ? prior.evidence : next.evidence;
    }
    descriptors.set(provider, next);
  }
  for (const q of gateway)
    add(
      q.provider,
      q,
      [
        q.capability === "scholarly-metadata"
          ? "academic.search"
          : "web.search",
      ],
      q.evidence,
    );
  for (const q of papers)
    add(q.provider, q, scholarly[q.provider] ?? [], "discovery-only");
  for (const q of signals)
    add(q.provider, q, emerging[q.provider] ?? [], "discovery-only");
  add(
    "document-http",
    acquisition,
    ["document.extract"],
    "authorized-text",
    "local-parser",
  );
  return [...descriptors.values()];
}
