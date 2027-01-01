# ADR 0016: Bounded adaptive gap resolution

**Status:** Accepted

**Date:** 2027-01-01

Persist questions and gaps with their importance, expected information gain, estimated cost and explicit resolution states. Prioritize by value of information, reserve remaining research iterations and document quota before follow-up retrieval, and return unused document reservations after real retrieval. Follow-ups search only the permitted current corpus, excluding previously investigated versions of the same documents. A local lease and checkpoints prevent duplicate execution. Evidence must pass the same exact-attribution and scope gates as initial extraction. Metadata cannot resolve empirical applicability or genuinely conflicting claims. Insufficient evidence, exhausted budgets and bounded investigation leave gaps visible; no false completeness or independent factual verification is asserted. Preserve follow-up evidence for curation.
