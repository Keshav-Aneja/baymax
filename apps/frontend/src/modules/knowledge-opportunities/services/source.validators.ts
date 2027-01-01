import { Document, Source } from "@baymax/contracts/knowledge-opportunities";
export const validateSource = (value: unknown) => Source.parse(value);
export const validateSources = (value: unknown) => Source.array().parse(value);
export const validateDocuments = (value: unknown) =>
  Document.array().parse(value);
