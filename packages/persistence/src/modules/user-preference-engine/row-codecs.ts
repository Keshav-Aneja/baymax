import { z } from "zod";
import {
  profileRowValidator,
  topicRowValidator,
  questionRowValidator,
  evidenceRowValidator,
  fingerprintRowValidator,
  versionRowValidator,
  historyRowValidator,
} from "./row.validators.ts";
import {
  toProfile,
  toTopic,
  toQuestion,
  toEvidence,
  toFingerprint,
  toHistory,
} from "./row.mappers.ts";

// Compose boundary validation and pure mapping once, then reuse the codecs.
export const profileRow = profileRowValidator.transform(toProfile);
export const topicRow = topicRowValidator.transform(toTopic);
export const questionRow = questionRowValidator.transform(toQuestion);
export const evidenceRow = evidenceRowValidator.transform(toEvidence);
export const fingerprintRow = fingerprintRowValidator.transform(toFingerprint);
export const versionRow = versionRowValidator;
export const historyRow = historyRowValidator.transform(toHistory);
export const topicRows = z.array(topicRow);
export const questionRows = z.array(questionRow);
export const evidenceRows = z.array(evidenceRow);
export const versionRows = z.array(versionRow);
export const historyRows = z.array(historyRow);
