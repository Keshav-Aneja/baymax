import type {
  GapReport,
  ResearchGap,
} from "@baymax/contracts/research-curation";
export interface GapsRepository {
  gaps(userId: string, runId: string): Promise<ResearchGap[]>;
  saveGap(gap: ResearchGap): Promise<void>;
  gapReport(userId: string, runId: string): Promise<GapReport | undefined>;
  saveGapReport(report: GapReport): Promise<void>;
}
