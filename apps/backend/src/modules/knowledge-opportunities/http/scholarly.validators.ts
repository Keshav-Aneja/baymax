import { ScholarlyRequest } from "@baymax/contracts/knowledge-opportunities";
import { z } from "zod";
export const validateScholarlyRequest = (value: unknown) =>
  ScholarlyRequest.parse(value);
export const validateScholarlyHistory = (value: unknown) =>
  z
    .object({ limit: z.coerce.number().int().min(1).max(100).default(20) })
    .strict()
    .parse(value);
