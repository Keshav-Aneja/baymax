import { z } from "zod";
import { Id } from "@baymax/contracts/user-preference-engine";
import {
  Material,
  NextRequest,
  OpenSessionRequest,
  SessionEventInput,
  ResultRequest,
} from "@baymax/contracts/learning-sessions";
export const validateMaterial = (raw: unknown) => Material.parse(raw);
export const validateNext = (raw: unknown) => NextRequest.parse(raw);
export const validateOpen = (raw: unknown) => OpenSessionRequest.parse(raw);
export const validateEvent = (raw: unknown) => SessionEventInput.parse(raw);
export const validateResult = (raw: unknown) => ResultRequest.parse(raw);
export const validateSessionParams = (raw: unknown) =>
  z.object({ id: Id }).strict().parse(raw);
