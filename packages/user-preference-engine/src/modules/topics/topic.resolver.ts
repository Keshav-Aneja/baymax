import { validateInterpretation } from "../preferences/preferences.validators.ts";
import { type Interpretation as Parsed } from "@baymax/contracts/user-preference-engine";
import type { TopicRegistry } from "../../ports/repository.ts";
export class TopicResolver {
  constructor(private store: Pick<TopicRegistry, "resolve">) {}
  resolve(parsed: Parsed): Parsed {
    const warnings = [...parsed.warnings];
    const changes = parsed.changes.map((c) => {
      if (!("topic" in c)) return c;
      const topic = this.store.resolve(c.topic);
      if (topic) return { ...c, topic: topic.id };
      if (c.kind === "interest-status")
        warnings.push(
          'No existing topic for "' +
            c.topic +
            '". Confirm the name before applying.',
        );
      return c;
    });
    return validateInterpretation({ changes, warnings: warnings.slice(0, 30) });
  }
}
