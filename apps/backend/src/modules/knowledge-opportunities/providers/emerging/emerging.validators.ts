import { z } from "zod";
const optionalText = z.string().nullish();
function bounded<T extends z.ZodTypeAny>(item: T, limit: number) {
  return z.preprocess(
    (value) => (Array.isArray(value) && value.length <= limit ? value : null),
    z.array(item),
  );
}
const count = z.number().int().nonnegative().max(1e9).optional();
export const githubRepository = z.object({
  id: z.number().int().positive(),
  full_name: z.string(),
  html_url: z.string(),
  private: z.boolean(),
  owner: z.object({ login: z.string() }),
  description: optionalText,
  created_at: optionalText,
  updated_at: optionalText,
  stargazers_count: count,
});
export const githubResponse = z.object({
  items: bounded(githubRepository, 30),
});
export const githubRelease = z.object({
  id: z.number().int().positive(),
  html_url: z.string(),
  tag_name: z.string(),
  name: optionalText,
  draft: z.boolean(),
  prerelease: z.boolean(),
  published_at: optionalText,
  created_at: optionalText,
  author: z.object({ login: z.string() }).optional(),
});
export const hnFeedResponse = bounded(z.number().int().positive().safe(), 500);
export const hnItemResponse = z
  .object({
    id: z.number().int().positive().safe(),
    type: z.string(),
    title: optionalText,
    url: optionalText,
    by: optionalText,
    time: z.number().int().nonnegative().optional(),
    score: count,
    dead: z.boolean().optional(),
    deleted: z.boolean().optional(),
  })
  .nullable();
const external = z.object({ uri: z.string() });
const linkFacet = z.object({
  features: bounded(z.object({ $type: z.string(), uri: optionalText }), 20),
});
export const blueskyResponse = z.object({
  posts: bounded(
    z.object({
      uri: z.string(),
      author: z.object({ did: z.string(), handle: z.string() }),
      record: z.object({
        createdAt: optionalText,
        facets: bounded(linkFacet, 100).optional(),
        embed: z.object({ external: external.optional() }).optional(),
      }),
      embed: z.object({ external: external.optional() }).optional(),
      indexedAt: optionalText,
      likeCount: count,
    }),
    100,
  ),
});
export const context7Response = z.object({
  codeSnippets: bounded(
    z.object({
      sourceFile: optionalText,
      pageTitle: optionalText,
      codeTitle: optionalText,
      libraryId: optionalText,
      rank: z.number().int().positive().optional(),
    }),
    100,
  ).default([]),
  infoSnippets: bounded(
    z.object({
      pageId: optionalText,
      breadcrumb: optionalText,
      libraryId: optionalText,
      rank: z.number().int().positive().optional(),
    }),
    100,
  ).default([]),
  libraryId: optionalText,
  version: z
    .object({
      requested: optionalText,
      served: optionalText,
      status: optionalText,
      libraryId: optionalText,
    })
    .nullish(),
});
