import { z } from "zod";
import { Id } from "../user-preference-engine/identity";

export const InvestigatedVersion = z
  .object({
    documentId: Id,
    documentVersion: z.number().int().positive(),
  })
  .strict();
export type InvestigatedVersion = z.infer<typeof InvestigatedVersion>;
