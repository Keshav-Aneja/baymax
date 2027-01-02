import {
  GithubDocumentRequest,
  GithubRawDocumentRequest,
  SessionResearchApproval,
  SessionResearchRequest,
} from "@baymax/contracts/knowledge-opportunities/session-research";

export const validateSessionResearchRequest = (value: unknown) =>
  SessionResearchRequest.parse(value);
export const validateSessionResearchApproval = (value: unknown) =>
  SessionResearchApproval.parse(value);

export const validateGithubDocumentRequest = (value: unknown) =>
  GithubDocumentRequest.parse(value);

export const validateGithubRawDocumentRequest = (value: unknown) =>
  GithubRawDocumentRequest.parse(value);
