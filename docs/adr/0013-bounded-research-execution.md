# ADR 0013: Checkpointed and bounded research execution

**Status:** Accepted

**Date:** 2027-01-01

A research run progresses through planning and retrieval to analyzing. Execution uses consumer-owned ports to the existing Layer 2 discovery and versioned corpus, including scope and exclusion checks. A research lease expires after two minutes; every persisted checkpoint must verify its lease and current status. A crash can repeat a bounded local lookup but never reissue a potentially billed planner call after its reservation. Pending, failed, and unanswered questions remain visible. Reserve budgets before calls and use an explicit dependency DAG. Independent questions run with concurrency two. No external provider call occurs inside a database transaction.

Research planning uses the generic shared AgentClient only on explicit opt-in with configured token tariffs and cap support. The token/cost reservation is a conservative local estimate, not a guarantee of provider billing. Zero or insufficient allocation and invalid plans fall back to the deterministic brief. External source text is untrusted data; no agent may trigger arbitrary tool calls.

The initial execution only retrieves permitted existing corpus metadata/abstract passages. It does not assert that a question has been answered or a claim has been verified. Subsequent evidence and extraction phases consume those exact versions. Model credentials and paid provider benchmarking remain external configuration.
