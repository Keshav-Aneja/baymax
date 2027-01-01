import { z } from "zod";
import { Id } from "@baymax/contracts/user-preference-engine";
import {
  SourceInput,
  DiscoveryQuery,
  ImportInput,
} from "@baymax/contracts/knowledge-opportunities";

const idParams = z.object({ id: Id });
const documentQuery = z.object({
  limit: z.coerce.number().int().min(1).max(500).default(100),
});
export const validateSource = (value: unknown) => SourceInput.parse(value);
export const validateImport = (value: unknown) => ImportInput.parse(value);
export const validateIdParams = (value: unknown) => idParams.parse(value);
export const validateDocumentQuery = (value: unknown) =>
  documentQuery.parse(value);

export const validateDiscoveryQuery = (value: unknown) =>
  DiscoveryQuery.parse(value);
