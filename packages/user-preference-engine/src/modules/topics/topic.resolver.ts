import { validateInterpretation } from "../preferences/preferences.validators.ts";
import { type Interpretation as Parsed } from "@baymax/contracts/user-preference-engine";
import type { TopicRegistry } from "../../ports/repository.ts";
export class TopicResolver {
  constructor(private store: Pick<TopicRegistry, "resolve">) {}
  async resolve(parsed: Parsed): Promise<Parsed> {
    const warnings = [...parsed.warnings];
    const changes: Parsed["changes"] = [];
    for (const change of parsed.changes) {
      if (!("topic" in change)) {
        changes.push(change);
        continue;
      }
      const topic = await this.store.resolve(change.topic);
      if (topic) {
        changes.push({ ...change, topic: topic.id });
        continue;
      }
      if (change.kind === "interest-status")
        warnings.push(
          'No existing topic for "' +
            change.topic +
            '". Confirm the name before applying.',
        );
      changes.push(change);
    }
    return validateInterpretation({ changes, warnings: warnings.slice(0, 30) });
  }
}
