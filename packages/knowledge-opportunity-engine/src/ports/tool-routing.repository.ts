import type {
  RoutingPlan,
  RoutedRun,
} from "@baymax/contracts/knowledge-opportunities";
export interface RoutingRepository {
  saveRoutingPlan(plan: RoutingPlan): Promise<void>;
  routingPlan(userId: string, id: string): Promise<RoutingPlan | undefined>;
  routingRun(userId: string, id: string): Promise<RoutedRun | undefined>;
  storeRoutingRun(run: RoutedRun): Promise<RoutedRun>;
  updateRoutingRun(run: RoutedRun): Promise<void>;
  routingHistory(
    userId: string,
    limit: number,
  ): Promise<Array<{ plan: RoutingPlan; run: RoutedRun }>>;
}
