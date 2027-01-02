import type { EmbeddingVector } from "@baymax/contracts/knowledge-opportunities";
import type {
  PackageFreshness,
  ResearchMemoryEntry,
} from "@baymax/contracts/research-curation";
export interface MemoryRepository {
  memoryEntries(
    userId: string,
    query: string,
    limit: number,
    embedding?: EmbeddingVector,
  ): Promise<ResearchMemoryEntry[]>;
  saveMemoryEntry(entry: ResearchMemoryEntry): Promise<void>;
  updateMemoryEntry(
    entry: ResearchMemoryEntry,
    expected: ResearchMemoryEntry["status"],
  ): Promise<void>;
  savePackageFreshness(userId: string, value: PackageFreshness): Promise<void>;
  packageFreshness(
    userId: string,
    packageId: string,
  ): Promise<PackageFreshness | undefined>;
}
