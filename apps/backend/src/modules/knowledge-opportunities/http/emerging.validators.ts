import { EmergingRequest } from "@baymax/contracts/knowledge-opportunities";
import { z } from "zod";
export const validateEmergingRequest = (value: unknown) =>
  EmergingRequest.parse(value);
export const validateEmergingHistory = (value: unknown) =>
  z
    .object({ limit: z.coerce.number().int().min(1).max(100).default(20) })
    .strict()
    .parse(value);
