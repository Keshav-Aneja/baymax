import {
  Interpretation,
  SourceKind,
  Depth,
  Format,
  Style,
  type Change,
  type Interpretation as Parsed,
} from "@baymax/contracts/user-preference-engine";

const clean = (v: string) =>
  v
    .trim()
    .replace(/^[“"']|[”"']$/g, "")
    .replace(/[.!?]+$/, "")
    .trim();
const items = (v: string) =>
  v
    .split(/\s*,\s*|\s+and\s+/i)
    .map(clean)
    .filter(Boolean);
const matching = (input: string, patterns: Record<string, RegExp>) =>
  Object.entries(patterns)
    .filter(([, rx]) => rx.test(input))
    .map(([key]) => key);
const depthPatterns = {
  introductory: /\b(beginner|introductory|foundational)\b/i,
  intermediate: /\bintermediate\b/i,
  technical: /\btechnical\b/i,
  advanced: /\badvanced\b/i,
};
const formatPatterns = {
  article: /\b(articles?|blogs?)\b/i,
  "research-paper": /\b(research papers?|papers?|arxiv)\b/i,
  newsletter: /\bnewsletters?\b/i,
  thread: /\b(threads?|tweets?)\b/i,
  video: /\bvideos?\b/i,
  podcast: /\bpodcasts?\b/i,
  interactive: /\binteractive\b/i,
};
const stylePatterns = {
  concise: /\b(concise|brief|short)\b/i,
  "first-principles": /\bfirst[- ]principles\b/i,
  practical: /\bpractical\b/i,
  visual: /\b(visual|diagrams?)\b/i,
  "implementation-oriented": /\b(implementation[- ]oriented|hands[- ]on)\b/i,
};
const modeFor = (verb: string) =>
  /master/i.test(verb)
    ? "mastery"
    : /stay (?:up to date|updated)|keep up/i.test(verb)
      ? "awareness"
      : /explore/i.test(verb)
        ? "exploration"
        : /build|implement|practice/i.test(verb)
          ? "practical"
          : "learn";

export interface PreferenceInterpreter {
  interpret(input: string, signal?: AbortSignal): Promise<Parsed>;
}
export class RuleInterpreter implements PreferenceInterpreter {
  async interpret(input: string): Promise<Parsed> {
    const changes: Change[] = [],
      warnings: string[] = [];
    let inheritedTopic = "";
    const clauses = input
      .replace(
        /\b(?:but|however)\s+(?=(?:avoid|exclude|don't|do not|no |prefer|I |keep|focus))/gi,
        "; ",
      )
      .split(/\r?\n|;|[.!?](?=\s|$)/)
      .map(clean)
      .filter(Boolean);
    for (const raw of clauses) {
      const clause = raw
        .replace(/[‘’]/g, "'")
        .replace(/^,\s*/, "")
        .replace(/^I['’]m\s+/i, "am ")
        .replace(/^(?:and\s+)?(?:I\s+)?/i, "");
      const status = clause.match(
        /^(pause|resume|remove|forget)\s+(?:my interest in\s+)?(.+)$/i,
      );
      if (status?.[1] && status[2]) {
        for (const topic of items(status[2]))
          changes.push({
            kind: "interest-status",
            topic,
            status: /pause/i.test(status[1])
              ? "paused"
              : /resume/i.test(status[1])
                ? "active"
                : "removed",
          });
        continue;
      }
      const src = clause.match(
        /^(prefer|follow|avoid|exclude|stop following|don't follow|do not follow)\s+(authors?|publications?|platforms?)\s*:?\s+(.+)$/i,
      );
      if (src?.[1] && src[2] && src[3]) {
        for (const source of items(src[3]))
          changes.push({
            kind: "source",
            source,
            sourceKind: SourceKind.parse(
              src[2].toLowerCase().replace(/s$/, ""),
            ),
            value: /avoid|exclude|stop|don't|do not/i.test(src[1])
              ? "exclude"
              : "prefer",
          });
        continue;
      }
      const content = clause.match(
        /^(?:prefer|like|want|show me|give me|use)\s+(?:more\s+)?(.+)$/i,
      );
      if (content?.[1]) {
        const v = content[1];
        const d = matching(v, depthPatterns),
          f = matching(v, formatPatterns),
          s = matching(v, stylePatterns);
        if ((d.length || f.length || s.length) && !/^to\b|\babout\b/i.test(v)) {
          if (/\b(?:no|not|never|without|except|avoid|exclude)\b/i.test(v)) {
            warnings.push(
              'Review the negated content preference manually: "' +
                raw.slice(0, 300) +
                '".',
            );
            continue;
          }
          if (d.length === 1)
            changes.push({ kind: "depth", value: Depth.parse(d[0]) });
          else if (d.length > 1)
            warnings.push(
              'Multiple depth levels in "' + raw + '"; choose one.',
            );
          if (f.length && changes.length < 30)
            changes.push({
              kind: "formats",
              value: f.map((value) => Format.parse(value)),
            });
          if (s.length && changes.length < 30)
            changes.push({
              kind: "styles",
              value: s.map((value) => Style.parse(value)),
            });
          continue;
        }
      }
      const goal = clause.match(
        /^(?:my\s+)?goal\s*(?:is\s+)?(?:to\s+)?(master|learn|understand|explore|build|implement|stay updated on|stay up to date on|keep up with)\s+(.+)$/i,
      );
      if (goal?.[1] && goal[2]) {
        const mode = modeFor(goal[1]);
        const topic = clean(goal[2]);
        changes.push({
          kind: "goal",
          topic,
          mode,
          objective: clean(goal[1] + " " + goal[2]),
          status: "active",
        });
        continue;
      }
      const negative = clause.match(
        /^(?:avoid|exclude|don't want|do not want|don't show me|do not show me|no more|not interested in)\s+(.+)$/i,
      );
      if (negative?.[1]) {
        for (const topic of items(negative[1]))
          changes.push({
            kind: "interest",
            topic,
            value: "excluded",
            priority: "normal",
            mode: "learn",
          });
        continue;
      }
      const positive = clause.match(
        /^(?:am interested in|m interested in|'m interested in|interested in|want to learn(?: more)? about|want to understand|want to master|want to explore|learn(?: more)? about|learn|understand|master|explore|focus on|keep up with|want to keep up with|stay updated on|prioritize|like)\s+(.+)$/i,
      );
      if (positive?.[1]) {
        const verb = positive[0]
          .slice(0, positive[0].length - positive[1].length)
          .trim();
        if (/\b(?:not|without|except|don't|do not)\b/i.test(positive[1])) {
          warnings.push(
            'Clarify the scope of this interest before saving: "' +
              raw.slice(0, 300) +
              '".',
          );
          continue;
        }
        const focus = positive[1].split(
          /,?\s+(?:particularly|especially|specifically)\s+/i,
        );
        const primary = items(focus[0] ?? "");
        const priority = /focus|prioritize|master/.test(verb.toLowerCase())
          ? "high"
          : "normal";
        const mode = modeFor(verb);
        for (const topic of primary)
          changes.push({
            kind: "interest",
            topic,
            value: "interested",
            priority,
            mode,
          });
        inheritedTopic = primary.at(-1) || "";
        if (focus[1]) {
          for (let topic of items(focus[1])) {
            if (
              /^ai agents?$/i.test(inheritedTopic) &&
              /^(verification|reliability|security|orchestration|failure recovery)$/i.test(
                topic,
              )
            )
              topic = "Agent " + topic.toLowerCase();
            else if (
              !topic.toLowerCase().includes(inheritedTopic.toLowerCase()) &&
              topic.split(" ").length === 1
            )
              warnings.push(
                'Check whether "' +
                  topic +
                  '" should be qualified by "' +
                  inheritedTopic +
                  '".',
              );
            changes.push({
              kind: "interest",
              topic,
              value: "interested",
              priority: "high",
              mode,
            });
          }
        }
        if (mode !== "learn")
          for (const topic of primary)
            changes.push({
              kind: "goal",
              topic,
              mode,
              objective: verb + " " + topic,
              status: "active",
            });
        continue;
      }
      warnings.push(
        'Not interpreted: "' +
          raw.slice(0, 300) +
          '". Clarify or add a manual change.',
      );
    }
    if (changes.length > 30)
      throw new Error("Please split the instruction into smaller requests");
    return Interpretation.parse({ changes, warnings: warnings.slice(0, 30) });
  }
}
