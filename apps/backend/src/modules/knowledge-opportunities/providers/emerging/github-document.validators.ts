import { z } from "zod";
import { GithubDocumentLicense } from "@baymax/contracts/knowledge-opportunities/session-research";
export const publicRepository = z.object({
  full_name: z.string(),
  private: z.literal(false),
  visibility: z.literal("public"),
});
export const githubFile = z.object({
  type: z.literal("file"),
  encoding: z.literal("base64"),
  path: z.string().max(300),
  sha: z.string().regex(/^[a-f0-9]{40}$/),
  size: z.number().int().positive().max(120_000),
  content: z.string().min(1).max(200_000),
  html_url: z.string().url(),
  target: z.never().optional(),
  submodule_git_url: z.never().optional(),
});
export const githubLicense = githubFile.extend({
  license: z.object({ spdx_id: GithubDocumentLicense }),
});
