import {
  AcquisitionUrl,
  type EmergingSignal,
  type EmergingCluster,
  type DocumentInput,
} from "@baymax/contracts/knowledge-opportunities";
import { canonicalUrl } from "../sources/source.policy.ts";
const reservedGithub = new Set([
  "orgs",
  "users",
  "topics",
  "search",
  "marketplace",
  "collections",
  "settings",
  "login",
  "join",
  "features",
  "sponsors",
  "explore",
  "notifications",
  "new",
  "apps",
  "about",
  "customer-stories",
  "enterprise",
]);
export function projectKey(url: string): string | undefined {
  const checked = AcquisitionUrl.safeParse(url);
  if (!checked.success) return undefined;
  const parsed = new URL(checked.data);
  if (parsed.hostname.toLowerCase() !== "github.com") return undefined;
  const [owner, repo] = parsed.pathname.split("/").filter(Boolean);
  if (
    !owner ||
    !repo ||
    reservedGithub.has(owner.toLowerCase()) ||
    !/^[-a-z0-9_.]+$/i.test(owner) ||
    !/^[-a-z0-9_.]+$/i.test(repo) ||
    owner === "." ||
    owner === ".." ||
    repo === "." ||
    repo === ".."
  )
    return undefined;
  return (
    "github:" +
    owner.toLowerCase() +
    "/" +
    repo.replace(/\.git$/i, "").toLowerCase()
  );
}
export function resourceUrl(raw: string): string | undefined {
  const checked = AcquisitionUrl.safeParse(raw);
  if (!checked.success) return undefined;
  const url = new URL(canonicalUrl(checked.data));
  const project = projectKey(url.href);
  if (project) {
    const parts = url.pathname.split("/").filter(Boolean);
    if (parts.length === 2) {
      url.pathname = "/" + project.slice(7);
      url.search = "";
    } else {
      const prefix = project.slice(7);
      url.pathname = "/" + prefix + "/" + parts.slice(2).join("/");
    }
  }
  return url.href;
}
export function signalDocument(signal: EmergingSignal): DocumentInput {
  return {
    canonicalUrl: signal.targetUrl,
    title: signal.title,
    type:
      signal.provider === "github" || signal.provider === "context7"
        ? "documentation"
        : "article",
    access: "private",
    discoveryOnly: true,
    authors: signal.author ? [signal.author] : [],
    references: [],
  };
}
export interface SignalRecord {
  signal: EmergingSignal;
  firstSeenAt: string;
  lastSeenAt: string;
}
export function clusterSignals(
  records: readonly SignalRecord[],
  at: string,
): EmergingCluster[] {
  const groups = new Map<string, SignalRecord[]>();
  for (const row of records) {
    const key = row.signal.projectKey ?? "resource:" + row.signal.targetUrl;
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  const now = Date.parse(at),
    day = 86400000;
  return [...groups.entries()]
    .map(([key, rows]): EmergingCluster => {
      const byResource = new Map<string, string>();
      for (const row of rows) {
        const old = byResource.get(row.signal.targetUrl);
        if (!old || row.firstSeenAt < old)
          byResource.set(row.signal.targetUrl, row.firstSeenAt);
      }
      const firstSeenAt = rows.map((r) => r.firstSeenAt).sort()[0] ?? at;
      const lastSeenAt =
        rows
          .map((r) => r.lastSeenAt)
          .sort()
          .at(-1) ?? at;
      const dates = [...byResource.values()].map(Date.parse);
      const newResources7d = dates.filter(
        (date) => date <= now && date > now - 7 * day,
      ).length;
      const priorResources7d = dates.filter(
        (date) => date <= now - 7 * day && date > now - 14 * day,
      ).length;
      const trend =
        records.length >= 500 || now - Date.parse(firstSeenAt) < 14 * day
          ? "insufficient-history"
          : newResources7d > priorResources7d
            ? "emerging"
            : newResources7d < priorResources7d
              ? "declining"
              : "steady";
      return {
        key,
        projectKey: rows[0]?.signal.projectKey,
        resources: [...byResource.keys()].sort().slice(0, 50),
        providers: [...new Set(rows.map((r) => r.signal.provider))].sort(),
        authors: [
          ...new Set(
            rows.flatMap((r) => (r.signal.author ? [r.signal.author] : [])),
          ),
        ]
          .sort()
          .slice(0, 50),
        signalCount: rows.length,
        firstSeenAt,
        lastSeenAt,
        newResources7d,
        priorResources7d,
        trend,
        evidence: "discovery-only",
      };
    })
    .sort(
      (a, b) =>
        b.lastSeenAt.localeCompare(a.lastSeenAt) || a.key.localeCompare(b.key),
    )
    .slice(0, 50);
}
