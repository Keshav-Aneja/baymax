import type { AssessmentQuestion } from "@baymax/contracts/user-preference-engine";
export const assessmentTime = "2027-01-01T00:00:00Z";
export const question = (id: string): AssessmentQuestion => ({
  id,
  conceptId: "indexing",
  prompt: "What is an index for?",
  options: ["Efficient lookup", "Encryption"],
  correctIndex: 0,
  explanation: "Indexes support lookup.",
  misconceptions: ["", "Index as encryption"],
});
