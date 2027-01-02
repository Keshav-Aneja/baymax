import { z } from "zod";
import { Id } from "@baymax/contracts/user-preference-engine";
import {
  CurriculumConfirmation,
  CurriculumBindDay,
  CurriculumBindEnvironment,
  CurriculumRequest,
} from "@baymax/contracts/knowledge-opportunities/curriculum";

export const validateCurriculumRequest = (value: unknown) =>
  CurriculumRequest.parse(value);
export const validateCurriculumConfirmation = (value: unknown) =>
  CurriculumConfirmation.parse(value);
export const validateCurriculumId = (value: unknown) =>
  z.object({ id: Id }).strict().parse(value);
export const validateCurriculumRevision = (value: unknown) =>
  z
    .object({ id: Id, revision: z.coerce.number().int().positive() })
    .strict()
    .parse(value);

export const validateCurriculumBindDay = (value: unknown) =>
  CurriculumBindDay.parse(value);

export const validateCurriculumBindEnvironment = (value: unknown) =>
  CurriculumBindEnvironment.parse(value);
