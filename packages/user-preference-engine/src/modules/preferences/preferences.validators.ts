import {
  Interpretation,
  SourceKind,
  Depth,
  Format,
  Style,
} from "@baymax/contracts/user-preference-engine";
export const validateInterpretation = (value: unknown) =>
  Interpretation.parse(value);
export const validateSourceKind = (value: unknown) => SourceKind.parse(value);
export const validateDepth = (value: unknown) => Depth.parse(value);
export const validateFormat = (value: unknown) => Format.parse(value);
export const validateStyle = (value: unknown) => Style.parse(value);
