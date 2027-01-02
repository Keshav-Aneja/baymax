import { suspicious } from "@baymax/contracts/knowledge-opportunities/evidence-text";
import type { z } from "zod";
import { createHash } from "node:crypto";
import {
  AcquisitionUrl,
  EmergingSignal,
  type DocumentInput,
} from "@baymax/contracts/knowledge-opportunities";
import {
  projectKey,
  resourceUrl,
} from "@baymax/knowledge-opportunity-engine/policies/emerging";
import type {
  githubResponse,
  githubRelease,
  hnItemResponse,
  blueskyResponse,
  context7Response,
} from "./emerging.validators.ts";
function safeUrl(value: string | null | undefined) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    url.hash = "";
    const validated = AcquisitionUrl.safeParse(url.href);
    return validated.success ? validated.data : undefined;
  } catch {
    return undefined;
  }
}
function date(value: string | null | undefined) {
  if (!value) return undefined;
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time).toISOString() : undefined;
}
function clean(value: string | null | undefined, max: number) {
  return value?.trim().slice(0, max) || undefined;
}
function candidate(
  input: Omit<EmergingSignal, "evidence" | "projectKey" | "targetUrl"> & {
    targetUrl: string;
  },
): EmergingSignal | undefined {
  if (suspicious(input.title)) return undefined;
  const canonical = resourceUrl(input.targetUrl);
  if (!canonical) return undefined;
  const parsed = EmergingSignal.safeParse({
    ...input,
    targetUrl: canonical,
    projectKey: projectKey(canonical),
    evidence: "discovery-only",
  });
  return parsed.success ? parsed.data : undefined;
}
const present = <T>(values: (T | undefined)[]) =>
  values.filter((v): v is T => v !== undefined);
export function mapGithub(raw: z.infer<typeof githubResponse>, limit: number) {
  return present(
    raw.items.slice(0, limit).map((item) => {
      const source = safeUrl(item.html_url),
        key = source ? projectKey(source) : undefined;
      if (
        item.private ||
        !source ||
        key !== "github:" + item.full_name.toLowerCase() ||
        resourceUrl(source) !==
          "https://github.com/" + item.full_name.toLowerCase()
      )
        return undefined;
      return candidate({
        provider: "github",
        sourceId: String(item.id),
        title: item.full_name,
        sourceUrl: source,
        targetUrl: source,
        author: item.owner.login,
        publishedAt: date(item.created_at),
        updatedAt: date(item.updated_at),
        engagement:
          item.stargazers_count === undefined
            ? undefined
            : { metric: "stars", count: item.stargazers_count },
      });
    }),
  );
}
export function mapGithubRelease(
  raw: z.infer<typeof githubRelease>,
  project: string,
) {
  const source = safeUrl(raw.html_url);
  if (
    !source ||
    raw.draft ||
    raw.prerelease ||
    projectKey(source) !== "github:" + project.toLowerCase() ||
    !new URL(source).pathname.includes("/releases/tag/")
  )
    return [];
  const signal = candidate({
    provider: "github",
    sourceId: "release:" + raw.id,
    title: project + " release " + (clean(raw.tag_name, 160) ?? "unknown"),
    sourceUrl: source,
    targetUrl: source,
    author: clean(raw.author?.login, 200),
    publishedAt: date(raw.published_at ?? raw.created_at),
    projectVersion: clean(raw.tag_name, 160),
  });
  return signal ? [signal] : [];
}
export function mapHnItem(
  raw: z.infer<typeof hnItemResponse>,
  id: number,
  filter?: string,
) {
  if (raw && raw.id !== id) throw Error("Unexpected Hacker News item identity");
  if (!raw || raw.dead || raw.deleted || raw.type !== "story" || !raw.title)
    return [];
  if (filter) {
    const terms = filter.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? [];
    if (
      terms.length &&
      !terms.some((term) => raw.title?.toLowerCase().includes(term))
    )
      return [];
  }
  const source = "https://news.ycombinator.com/item?id=" + id;
  const signal = candidate({
    provider: "hackernews",
    sourceId: String(id),
    title: clean(raw.title, 500) ?? "Hacker News story",
    sourceUrl: source,
    targetUrl: safeUrl(raw.url) ?? source,
    author: clean(raw.by, 200),
    publishedAt:
      raw.time !== undefined
        ? date(new Date(raw.time * 1000).toISOString())
        : undefined,
    engagement:
      raw.score === undefined
        ? undefined
        : { metric: "points", count: raw.score },
  });
  return signal ? [signal] : [];
}
export function mapBluesky(
  raw: z.infer<typeof blueskyResponse>,
  limit: number,
) {
  return present(
    raw.posts.slice(0, limit).map((post) => {
      const match =
        /^at:\/\/(did:[a-z0-9:._%-]+)\/app\.bsky\.feed\.post\/([a-zA-Z0-9._~:-]+)$/.exec(
          post.uri,
        );
      if (!match || match[1] !== post.author.did) return undefined;
      const links = present([
        safeUrl(post.embed?.external?.uri),
        safeUrl(post.record.embed?.external?.uri),
        ...(post.record.facets ?? []).flatMap((f) =>
          f.features
            .filter(
              (feature) => feature.$type === "app.bsky.richtext.facet#link",
            )
            .map((feature) => safeUrl(feature.uri)),
        ),
      ]);
      const target = links.find((v) => projectKey(v)) ?? links[0];
      if (!target) return undefined;
      const key = projectKey(target);
      const source =
        "https://bsky.app/profile/" +
        encodeURIComponent(post.author.did) +
        "/post/" +
        encodeURIComponent(match[2] ?? "");
      return candidate({
        provider: "bluesky",
        sourceId: post.uri,
        title:
          "Discussion linking to " +
          (key ? key.slice(7) : new URL(target).hostname),
        sourceUrl: source,
        targetUrl: target,
        author: clean(post.author.handle, 200),
        publishedAt: date(post.record.createdAt),
        updatedAt: date(post.indexedAt),
        engagement:
          post.likeCount === undefined
            ? undefined
            : { metric: "likes", count: post.likeCount },
      });
    }),
  );
}
export function mapContext7(
  raw: z.infer<typeof context7Response>,
  limit: number,
) {
  const version = raw.version
    ? {
        requested: clean(raw.version.requested, 80),
        served: clean(raw.version.served, 250),
        status:
          raw.version.status === "verified"
            ? ("verified" as const)
            : raw.version.status === "unverified"
              ? ("unverified" as const)
              : ("unknown" as const),
      }
    : undefined;
  const snippets = [
    ...raw.codeSnippets.map((s) => ({
      title: s.pageTitle ?? s.codeTitle,
      target: s.sourceFile,
      rank: s.rank ?? Number.MAX_SAFE_INTEGER,
    })),
    ...raw.infoSnippets.map((s) => ({
      title: s.breadcrumb,
      target: s.pageId,
      rank: s.rank ?? Number.MAX_SAFE_INTEGER,
    })),
  ].sort((a, b) => a.rank - b.rank);
  const map = new Map<string, EmergingSignal>();
  for (const item of snippets) {
    const target = safeUrl(item.target);
    if (!target) continue;
    const url = resourceUrl(target);
    if (!url || map.has(url)) continue;
    const signal = candidate({
      provider: "context7",
      sourceId: createHash("sha256").update(url).digest("hex"),
      title:
        clean(item.title, 500) ?? "Documentation / " + new URL(url).hostname,
      sourceUrl: target,
      targetUrl: target,
      documentationVersion: version,
    });
    if (signal) map.set(url, signal);
    if (map.size >= limit) break;
  }
  return [...map.values()];
}
export function mapRss(documents: readonly DocumentInput[], limit: number) {
  return present(
    documents.slice(0, limit).map((doc) => {
      const source = safeUrl(doc.canonicalUrl);
      if (!source) return undefined;
      return candidate({
        provider: "rss-discovery",
        sourceId: createHash("sha256").update(source).digest("hex"),
        title: doc.title,
        sourceUrl: source,
        targetUrl: source,
        author: clean(doc.authors[0], 200),
        publishedAt: doc.publishedAt,
        updatedAt: doc.updatedAt,
      });
    }),
  );
}
