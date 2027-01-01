import { z } from "zod";
export const contractVersion = 7 as const;
export const Id = z
  .string()
  .min(1)
  .max(120)
  .regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/);
export const CanonicalId = z
  .string()
  .min(1)
  .max(100)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const IsoTime = z.string().datetime({ offset: true });
