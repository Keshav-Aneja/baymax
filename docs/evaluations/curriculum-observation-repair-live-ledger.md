# WO05 live ordinary-repair ledger probe

**Outcome: keep the bounded candidate disabled.** Real local zero-gain
observations exist, but no equal-budget second action was available in these runs.
This is specifically a runtime ledger check, not a learner mastery or model
quality evaluation. The probe did not make any new model calls or invent results.

Inputs: actual independently reviewed DeepSeek-generated v3 six-day curriculum,
16 previously acquired licensed fragments (official Transformers/Tokenizers,
PyTorch, Ollama and vLLM docs), disposable PostgreSQL + pgvector; ordinary
phase04 research APIs with paid and external acquisition disabled. Requested
budget 12 documents / 10 iterations, zero tokens and cost; ranking legally
allocated the standard budget of 6 documents / 3 iterations.

| Actual workflow | Observed outcome |
| --- | --- |
| Confirm real v3 curriculum, import all 16 sources, build/rank from its bound plan | 0 queries, 0 opportunities, 0 runs: the empty-topic curriculum private scope intentionally cannot enter ordinary topic discovery. |
| Independent ordinary tokenizer interest, derived from the actual plan | 1 run, objective needs clarification; no criterion-action entries. |
| Explicit scoped actual-topic goal: Define Tokenizer; Explain how Tokenizer uses normalization to encode text | Assessable. Initial investigation used 4/6 documents, 2/3 iterations. Actual settled primary criterion action: uncertain → uncertain; 60 retrieved passages; 0 gain. Final usage 5/6 documents, 3/3 iterations. |
| Single-unit goal, Define Tokenizer | Assessable. Initial investigation used 4/6 documents, 2/3 iterations. Actual settled primary criterion action: uncertain → uncertain; 93 retrieved passages; 0 gain. Final usage 5/6 documents, 3/3 iterations. |

Both assessable runs stopped **research-budget-exhausted**. The first fixed repair
used the remaining iteration; its result cannot authorize a second. Neither
session-provider failures nor the source-relevance mismatch are ordinary local
repair observations. The actual ordinary local observations do not show gain,
and there is no currently eligible same-budget replacement. Do not manufacture
the extra allowance, learner knowledge gaps, or an altered input corpus to
produce an apparently positive comparison.

Reproduce using the actual saved curriculum and licensed fragment packet:

```sh
BAYMAX_TEST_DATABASE_URL=postgresql://... \
BAYMAX_REAL_CURRICULUM_PATH=/authorized/actual-confirmed-v3.json \
BAYMAX_REAL_SOURCE_FRAGMENTS_PATH=/authorized/licensed-fragments.json \
node --import tsx scripts/probe-observation-repair.mts
```

Only aggregate metadata and ledger states are logged; no raw source passages,
learner answers, credentials, or private curriculum contents are exported.
The default runtime remains read-only observation preview. A future actual
deep-budget run with a remaining ordinary fixed step after a settled eligible
observation is needed before running a matched experiment. Separately, review
whether the standard-budget investigation's fixed two initial iterations leave
enough room to learn from repair, without silently spending more or comparing
different initial allowances.
