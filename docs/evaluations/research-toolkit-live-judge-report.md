# Independent Research Toolkit semantic evaluation

- **Date:** 2027-01-02
- **Evaluated commit:** `cc7a9c18c5160924a3d81ed66890efea2ccb2368` on main
- **Workflow:** [Semantic research evaluation #5](https://github.com/Keshav-Aneja/baymax/actions/runs/53259817438) (scope toolkit, completed successfully)
- **Judge:** OpenCode Go, `jev-1.16`; 11 live model requests; 12,736 input and 2,408 output tokens; zero additional billed charges (billing source Go). Measured subscription allowance: 3,215 micros.

## Blinded held-out routing comparison

The independent judge compared the original fixed GitHub + OpenAlex route and the tuned route at the same maximum two-call budget, with randomized candidate order and no expected capability labels. A choice below 0.65 probability was recorded as uncertain. It judged the suitability of plans, not live retrieved content.

| Objective class | Tuned preferred | Fixed preferred | Tie | Uncertain |
| --- | ---: | ---: | ---: | ---: |
| Engineering | 4 | 0 | 0 | 2 |
| Academic | 5 | 0 | 0 | 0 |
| Emerging | 0 | 1 | 0 | 2 |
| Verification | 0 | 0 | 2 | 1 |
| Foundational | 2 | 0 | 0 | 1 |
| Cross-domain | 0 | 0 | 2 | 0 |
| Total | 11 | 1 | 4 | 6 |

Tuned routing was preferred in 11/22 total tasks and 11/12 decisive preferences (91.7%). Four ties and six abstentions must not be counted as wins. Emerging objectives are the clearest area for improvement: two uncertain and one fixed preference.

## Paired module judgments

The actual backend generated modules from synthetic source fixtures. Metadata-only arms produced no delivered claims; coverage was missed for all three. With authorized full text:

| Topic | Essential coverage | Citation entailment | Relevance | Clarity |
| --- | --- | --- | --- | --- |
| Closing the AI verification loop | Partial | Supported | Relevant | Thin |
| Inference engineering | Satisfied | Supported | Relevant | Uncertain |
| Quarks | Satisfied | Supported | Relevant | Thin |

All three full-text modules were supported and relevant. Two had complete coverage, one partial. None was judged clearly explained; improving instructional synthesis, conceptual relationships, illustrative examples and progressive depth is the highest-leverage next investigation. The comparison is metadata versus full text, **not** an independent measurement of a Phase 6-to-7 module quality gain. The unchanged frozen default benchmark is still 61.07% macro coverage.

This is real independent LLM judgment of synthetic fixtures, not a live internet or human learning-retention experiment. The route judgments do not prove search outcome quality on unseen real-world topics. The judge provides a useful hypothesis for future benchmarking, not a definitive correctness verdict.

[Machine-readable live judge output](research-toolkit-live-judge-results.json) · [Consolidated deterministic report](research-toolkit-final-report.md)
