import { z } from "zod";
import { CanonicalId } from "./identity";
const Text = z.string().trim().min(1).max(1000);
export const TopicInput = z
  .object({
    id: CanonicalId,
    kind: z.enum(["topic", "concept"]),
    label: Text,
    aliases: z.array(Text).max(30).default([]),
    parentId: CanonicalId.optional(),
  })
  .strict();
export type Topic = z.infer<typeof TopicInput>;
