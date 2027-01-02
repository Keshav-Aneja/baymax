import { z } from "zod";
import {
  PairVerification,
  VerificationReport,
} from "@baymax/contracts/research-curation";
export const verificationRow = z.object({ definition: VerificationReport });
export const verifiedPairRow = z.object({ definition: PairVerification });
