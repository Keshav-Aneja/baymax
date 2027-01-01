# ADR 0017: Personalized and evidence-qualified knowledge packages

**Status:** Accepted

**Date:** 2027-01-01

## Context and decision

Research artifacts are not finished learning material. Curate only attributable factual knowledge atoms from current authorized evidence, checking contradictory passages across the entire session. Exclude duplicates, already-mastered knowledge (except revision or due recall), unmet prerequisites, and blocked research. Respect the learner's current effective time budget and preference depth. Select in a bounded round-robin of ranked opportunities, then sequence concept before mechanisms and applications. Preserve open questions, limitations, source references, evidence of learner misconceptions and the reasons behind every selection/exclusion.

## Alternatives and consequences

Do not ask an unconstrained writer agent to invent a teaching narrative or change the user's profile. The deterministic policy produces a versioned, qualified or blocked KnowledgePackage rather than finished teaching content. Store the package, run transitions and exact document-version dependencies in one transaction. Runs with nothing selected remain blocked or deferred; unselected opportunities remain in the Layer 2 bank for future ranking. The same run set cannot be curated twice. Future handoff must check current versions again; metadata-only support is never independent factual verification.
