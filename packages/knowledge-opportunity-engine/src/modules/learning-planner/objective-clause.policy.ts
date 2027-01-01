import type {
  Criterion,
  ObjectiveFacet,
} from "@baymax/contracts/knowledge-opportunities";

type ClauseInput = { text: string; command: string };
const action =
  /^(define|explain|understand|describe|compare|identify|review|what|why|how)\b/i;
const clean = (s: string) =>
  s
    .trim()
    .replace(/[?.!;]+$/u, "")
    .trim();
/** Restrict list expansion to clear comma enumerations; never split a comparison,
 * a bare "and" relation, or an unresolved compound phrase. Original fragments
 * stay in the plan; only the parsing command inherits unambiguous context. */
export function objectiveClauses(text: string): ClauseInput[] {
  const segmenter = new Intl.Segmenter("en", { granularity: "sentence" });
  return [...segmenter.segment(text)]
    .flatMap((segment) =>
      segment.segment.split(
        /;|\band\s+(?=(?:define|explain|understand|describe|compare|identify|review|what|why|how)\b)/i,
      ),
    )
    .map(clean)
    .filter(Boolean)
    .flatMap((part) => {
      if (/^compare\b/i.test(part) || !part.includes(","))
        return [{ text: part, command: part }];
      const verb = part.match(
        /^(define|explain|understand|describe|identify|review)\b\s*/i,
      )?.[0];
      if (!verb) return [{ text: part, command: part }];
      const body = part.slice(verb.length);
      const use = body.match(
        /^how\s+(.+?)\s+(uses?|use)\s+(.+?)\s+(to\s+[^,]+)$/i,
      );
      const antecedent = body.match(/^what\s+(.+?)\s+(?:is|are),/i)?.[1];
      // Explicit subordinate list opener marks a scope change. It is kept
      // in its original clause, and never assumed to be a new definition.
      const chunks = (use?.[3] ?? body).split(/,\s*(?:and\s+)?/);
      const list = chunks
        .flatMap((chunk) => {
          const parts =
            /\band\s+(?:the\s+)?(?:experimental\s+)?evidence\s+for\b/i.test(
              chunk,
            ) ||
            (!/\b(?:what|why|how|or|between|with|because|when|after|without|unless|if)\b/i.test(
              chunk,
            ) &&
              /\band\b/i.test(chunk))
              ? chunk.split(/\s+and\s+/i)
              : [chunk];
          return parts.map((item, index) => ({
            item: clean(item),
            inheritedPossessive: index > 0 && /^their\s+/i.test(parts[0] ?? ""),
          }));
        })
        .filter(({ item }) => Boolean(item));
      if (list.length < 2) return [{ text: part, command: part }];
      const sharedScope =
        !use && body.match(/\bin\s+([^,;]+),\s*including\b/i)?.[1];
      return list.map(({ item, inheritedPossessive }, i) => {
        const introduced = item.replace(/^including\s+/i, "");
        const expanded =
          antecedent && /^their\s+/i.test(introduced)
            ? introduced.replace(/^their\s+(.+)$/i, "$1 of " + antecedent)
            : antecedent && inheritedPossessive
              ? introduced + " of " + antecedent
              : introduced;
        // Without a clear inherited domain, a subordinate "including" list
        // is provisional rather than an assertion about any relation.
        const scoped =
          sharedScope && !/\bin\s+/i.test(expanded) && !action.test(expanded)
            ? expanded + " in " + sharedScope
            : expanded;
        const command = use
          ? verb +
            "how " +
            use[1] +
            " " +
            use[2] +
            " " +
            expanded +
            " " +
            use[4]
          : /^(?:define|explain|understand|describe|compare|identify|review)\b/i.test(
                scoped,
              )
            ? scoped
            : verb + scoped;
        const original =
          (i === 0
            ? verb + (use ? "how " + use[1] + " " + use[2] + " " : "")
            : "") +
          item +
          (use && i === list.length - 1 ? " " + use[4] : "");
        return { text: original, command };
      });
    });
}

type Spec = Omit<Criterion, "id">;
interface DraftFacet {
  role: ObjectiveFacet["role"];
  criteria: Spec[];
  provisional?: boolean;
}
const base = (
  requirement: string,
  subject: string,
  relation: Criterion["relation"],
  kind: Criterion["evidenceKind"] = "explanation",
  object?: string,
  conditions: string[] = [],
): Spec => ({
  requirement,
  subject,
  relation,
  evidenceKind: kind,
  conditions,
  ...(object ? { object } : {}),
});
export function parseFacet(
  text: string,
  fallbackTopic: string,
  openCausalScope = false,
): DraftFacet | undefined {
  const value = clean(text);
  if (/\b(?:their|its|such)\b/i.test(value)) return undefined;
  const definition =
    value.match(/^(?:define|identify|what\s+(?:is|are))\s+(.+)$/i) ??
    value.match(/^explain\s+what\s+(.+?)\s+(?:is|are)$/i);
  if (definition?.[1] && definition[1].length <= 160)
    return {
      role: "definition",
      criteria: [base(value, definition[1], "defines")],
    };
  const evidence = value.match(
    /^(?:(?:explain|describe)\s+)?(?:what\s+)?(?:the\s+)?(?:experimental\s+)?evidence\s+(?:for|supports|supporting)\s+(.+)$/i,
  );
  if (evidence?.[1] && evidence[1].length <= 160)
    return {
      role: "evidence",
      criteria: [
        base(value, evidence[1], "observes", "observation"),
        base(value, evidence[1], "supports-inference", "scoped-result"),
      ],
    };
  const comparison = value.match(
    /^compare\s+(.+?)\s+(?:with|to|and)\s+(.+?)(?:\s+(?:in terms of|on)\s+(.+))?$/i,
  );
  if (
    comparison?.[1] &&
    comparison[2] &&
    comparison[1].length <= 160 &&
    comparison[2].length <= 160
  )
    return {
      role: "comparison",
      criteria: [
        base(
          value,
          comparison[1],
          "distinguishes",
          "explanation",
          comparison[2],
          comparison[3] ? [comparison[3]] : [],
        ),
      ],
      provisional: !comparison[3],
    };
  // A temporal condition is an explicit causal question, but support must
  // state both the condition and the full effect (not merely mention either).
  const temporal = value.match(
    /^(?:(?:explain|describe)\s+)?why\s+(.+?)\s+after\s+(.+)$/i,
  );
  if (
    temporal?.[1] &&
    temporal[2] &&
    temporal[1].length <= 160 &&
    temporal[2].length <= 160
  )
    return {
      role: "mechanism",
      criteria: [
        base(value, temporal[2], "causes", "explanation", temporal[1]),
      ],
    };
  const usePurpose = value.match(
    /^(?:(?:explain|describe)\s+)?how\s+(.+?)\s+(?:uses?|use)\s+(.+?)\s+to\s+(.+)$/i,
  );
  if (
    usePurpose?.[1] &&
    usePurpose[2] &&
    usePurpose[3] &&
    usePurpose[1].length <= 160 &&
    usePurpose[2].length <= 160 &&
    !/\b(?:and|or)\b/i.test(usePurpose[2])
  )
    return {
      role: "mechanism",
      criteria: [
        base(value, usePurpose[1], "applies", "explanation", usePurpose[2], [
          usePurpose[3],
        ]),
      ],
    };
  if (usePurpose) return undefined;
  const relationship = value.match(
    /^(?:(?:explain|describe)\s+)?(?:why|how)\s+(?:does|do|can|could)?\s*(.+?)\s+(limits?|constrains?|causes?|affects?|prevents?|triggers?|uses?|use|supports?|improves?)\s+(.+)$/i,
  );
  if (
    relationship?.[1] &&
    relationship[2] &&
    relationship[3] &&
    relationship[1].length <= 160 &&
    relationship[3].length <= 160
  ) {
    const verb = relationship[2].toLowerCase();
    const relation = /(limit|constrain)/.test(verb)
      ? "constrains"
      : /(use|support)/.test(verb)
        ? "applies"
        : "causes";
    return {
      role: "mechanism",
      criteria: [
        base(value, relationship[1], relation, "explanation", relationship[3]),
      ],
    };
  }
  const negative = value.match(
    /^(?:(?:explain|describe)\s+)?why\s+(.+?)\s+(?:is|are)\s+not\s+(.+)$/i,
  );
  if (
    negative?.[1] &&
    negative[2] &&
    negative[1].length <= 160 &&
    negative[2].length <= 150
  )
    return {
      role: "mechanism",
      criteria: [
        base(value, negative[1], "causes", "explanation", "not " + negative[2]),
      ],
    };
  // When the learner names a concrete system and its observed effect,
  // preserve the causal question without inventing the unknown trigger.
  // An exact scoped explanation or reviewed relationship must provide it.
  const effect = openCausalScope
    ? value.match(
        /^(?:(?:explain|describe)\s+)?why\s+(?:(?:this|that|the|a|an)\s+)?(.+?)\s+([a-z]+s)\s+(.+)$/i,
      )
    : undefined;
  if (
    effect?.[1] &&
    effect[2] &&
    effect[3] &&
    effect[1].trim().toLowerCase() === fallbackTopic.trim().toLowerCase() &&
    (effect[2] + " " + effect[3]).length <= 160
  )
    return {
      role: "mechanism",
      criteria: [
        base(
          value,
          effect[1],
          "causes",
          "explanation",
          effect[2] + " " + effect[3],
        ),
      ],
    };
  const example = value.match(
    /^(?:give|show|provide|explain)\s+(?:an?\s+)?(?:worked\s+)?example\s+of\s+(.+)$/i,
  );
  if (example?.[1] && example[1].length <= 160)
    return {
      role: "example",
      criteria: [base(value, example[1], "illustrates", "worked-example")],
    };
  const broad = value.match(
    /^(?:understand|build understanding of|review|advance current focus:|establish prerequisite:)\s*(.+)$/i,
  );
  if (broad?.[1] && broad[1].length <= 160)
    return {
      role: "definition",
      criteria: [
        base(value, broad[1] || fallbackTopic, "defines"),
        base(value, broad[1] || fallbackTopic, "illustrates", "worked-example"),
      ],
      provisional: true,
    };
  // A broad noun phrase can propose an introductory definition, but it
  // remains provisional instead of silently redefining an explanation as a definition.
  const explanation = value.match(/^(?:explain|describe)\s+([^?;,]{1,160})$/i);
  if (
    explanation?.[1] &&
    !/^(?:how|why|what)\b/i.test(explanation[1]) &&
    !/\b(?:and|or|when|because|under)\b/i.test(explanation[1])
  )
    return {
      role: "definition",
      criteria: [
        base(value, explanation[1], "defines"),
        base(value, explanation[1], "illustrates", "worked-example"),
      ],
      provisional: true,
    };
  // Unknown verbs, unspecified objects, or relationship assertions that cannot be reliably parsed stay pending.
  return undefined;
}
