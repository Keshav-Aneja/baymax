import { AcquisitionInput } from "@baymax/contracts/knowledge-opportunities";
import { Id } from "@baymax/contracts/user-preference-engine";
import { z } from "zod";
export const validateAcquisition = (value: unknown) =>
  AcquisitionInput.parse(value);
export const validateExtractionParams = (value: unknown) =>
  z
    .object({ id: Id, version: z.coerce.number().int().positive() })
    .strict()
    .parse(value);
