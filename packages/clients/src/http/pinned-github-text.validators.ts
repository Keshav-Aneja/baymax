import { z } from "zod";
export const PinnedGithubTextRequest = z
  .object({
    repository: z
      .string()
      .regex(
        /^[a-zA-Z0-9][a-zA-Z0-9-]{0,38}\/[a-zA-Z0-9][a-zA-Z0-9_.-]{0,99}$/,
      ),
    commitSha: z.string().regex(/^[a-f0-9]{40}$/),
    path: z
      .string()
      .max(280)
      .regex(/^(?:[A-Za-z0-9][A-Za-z0-9_.-]*\/)*[A-Za-z0-9][A-Za-z0-9_.-]*$/),
  })
  .strict();
export type PinnedGithubTextRequest = z.infer<typeof PinnedGithubTextRequest>;
