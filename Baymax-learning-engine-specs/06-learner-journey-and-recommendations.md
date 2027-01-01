# 06 | Deliver one learning journey and recommend what comes next

[Implementation guide](README.md) · [Previous](05-lesson-selection-and-handoff.md) · [Next](07-authorized-source-experiments.md)

**Assignment** — Ship a thin owner-only learning experience from an assessed promise through a short lesson, answer, feedback and next recommendation. Requires 05. Use reviewed material and existing grading. Read ADRs 0001, 0006–0009 and 0017–0019. Review the product design §§4–5 and 12, U `knowledge/knowledge.policy.ts`, `assessment-events.handler.ts`, `assessments.service.ts`, and F `user-preference-engine/components/KnowledgeLab.tsx`. Record the new content boundary and session ownership in an ADR.

## 1. Wire a real reviewed-material path

Build a small separate feature in a new `packages/learning-session-engine` workspace with `src/modules/materials/` and `src/modules/sessions/`, `src/ports/` and explicit service exports. Mirror the research engine's package, tsconfig and composition conventions. Update workspace lockfile, TS references, boundary, format, lint, Turbo and build coverage as applicable. Keep contracts at C `learning-sessions/`, P `learning-sessions/`, A `learning-sessions/` and F `learning-sessions/`. Do not add teaching responsibilities to user preferences. Use a material read service independent of session orchestration so 05's port adapter cannot introduce a cycle.

Add a versioned, owner-scoped reviewed content import for the initial slice. Use an authenticated owner operation with validation and an explicit attestation of review. Initial material can be original local content. No provider calls or generative writer. Reject unknown references, missing review or rights, HTML, scripts and question mismatches. Review does not make an empirical assertion independently true.

```text
Material = {id, revision, conceptId, outcome, criterionIds:Id[1..32],
            planVersion, level:Depth, requiredConceptIds:Id[0..20],
            blocks:Block[1..12], checkId, answerSupport:SupportRef[1..16],
            review:{version:Id, reviewedAt:IsoTime, approved:true}}
Block = {kind:explanation|example|limitation, text:text[1..1200],
         support:SupportRef[1..16]}
SupportRef = {documentId, documentVersion:int>0, field:description,
              start:int>=0, end:int>start, exactText:text[1..1200], criterionId}
```

Bind the reusable material to a plan revision during validation. Avoid tying authoring to a transient claim ID. Resolve each support reference to an allowed current version with exact offsets, then match it to selected claims in 05. The same material may bind to a new revision only after revalidation against current criteria, evidence and review. The author cannot mark a criterion satisfied by attaching an arbitrary span. Require 03's relationship test or a separate auditable reviewed mapping, existing exact attribution, no opposing evidence, and scoped text. Keep explanations and examples separate from the canonical atom. Treat a change to a reviewed block, answer key or its sources as a new revision.

Register a canonical concept before adding a question. Reuse owner-only POST `/api/v1/assessments/questions` with `id, conceptId, prompt, options, correctIndex, explanation, misconceptions`. Options have 2–6 distinct entries. Misconceptions are empty or one label per option. Verify answer and explanation against approved evidence during review. At delivery use only `PublicAssessmentQuestion` fields `id,conceptId,prompt,options`. Never expose correctIndex, misconceptions or the assessment explanation until graded. Missing reviewed question produces `no-check`. A broad topic that has no registered concept cannot be graded as a made-up concept.

**Authoring order for the first working slice** — generate an objective plan, import approved sources, inspect private criteria and document versions as owner, register the question, then save reviewed material and run a new research cycle. Expose an owner-only plan summary by learningPlanId and intentId via K if needed. An already curated run cannot be retrofitted. Provide one original working example through a documented import recipe and test fixtures, never through a hardcoded topic branch.

## 2. Persistence and authority

Create P `learning-sessions/session.migration.ts`, scoped validators, mappers and repository operations. Use the next migration. The following key definitions are required. All IDs are text. Store timestamps as timestamptz or canonical IsoTime matching the local adapter. All keys and definitions are nonnull.

```text
learning_materials(user_id,id,revision,question_id,definition jsonb)
  PK(user_id,id,revision), FK(user_id,question_id) -> assessment_questions(user_id,id)
learning_sessions(user_id,id,run_id,material_id,material_revision,profile_version,
                  question_id,created_at,definition jsonb)
  PK(user_id,id), FK(user_id,run_id) -> research_runs(user_id,id)
  FK(user_id,material_id,material_revision) -> learning_materials(user_id,id,revision)
  FK(user_id,profile_version) -> profile_versions(user_id,version)
learning_session_events(user_id,id,session_id,kind,recorded_at,definition jsonb)
  PK(user_id,id), FK(user_id,session_id) -> learning_sessions(user_id,id)
```

Index latest events by owner, session, recorded time and ID. A session represents one approved teaching unit and check. Use a stable request ID and immutable session snapshot. Validate the whole research decision before returning even one unit. Progress through other units with new validated sessions. A profile change during a multi-unit lesson triggers replanning of the remainder. Do not count partial progress as completing all facets.

Owner identity comes only from the route context. Apply `auth.owner` to each new operation. Use a session-owned port to the 05 handoff validator, a read-only authoring/evidence port and a Layer 1 assessment adapter. Keep store transactions separate from engine calls. Before serving, revalidate current permissions, version, prerequisite edges, material and source review expiry. Query only the current owner's IDs. Never use a client-supplied score or response marked correct.

## 3. HTTP and retry behavior

Use relative paths below with the existing `/api/v1` prefix. Validate request and response shapes at both app boundaries. Routes delegate to Effect services. Reject unknown request keys.

| Operation | Input and expected result |
|---|---|
| POST `/learning/materials` | Strict Material. Create once, same revision and same contents replay safely, changed contents under same identity conflict. Return ID and revision only. |
| POST `/learning/next` | `{maxMinutes:1..180, preference?:bridge|challenge|alternate}`. Read-only selection. Return `{kind:offer,runId,unitId,outcome,why,minutes,scope:ready|partial,remaining[]}` or `{kind:unavailable,reason,nextAction}`. Never dispatch research or a model implicitly. |
| POST `/learning/sessions` | `{id,runId,unitId}`. Validate the offer again. Return session ID, promise, why, scope and omissions, minutes, reviewed blocks with public citation projections and the public question. Never return unsupported blocks. |
| POST `/learning/sessions/:id/events` | Tagged `{id,kind:opened|completed}` or `{id,kind:feedback,value:too_basic|too_advanced|too_long|unclear_evidence|not_relevant|useful}`. Owner-scoped deduplication, server time. Completion is exposure only. |
| POST `/assessments/answer` | Existing strict `{id,occurredAt,questionId,choiceIndex}`. First 201, duplicate 200. Parse `AssessmentAnswerResponse`. Do not add session fields to this body. |
| POST `/learning/sessions/:id/result` | `{eventId}`. Verify authoritative owner evidence has type assessment.answered, correct bound question, and a recordedAt no earlier than the session. Associate once and return a replan action. Do not regrade or mutate the profile. |

Enforce a unique owner-and-assessment-event link for result events using a partial unique index. Make result-link IDs stable from owner and event ID. Check replay on identical content before considering changed profile state. Use a narrow authoritative evidence lookup for the event. If the assessment committed and association failed, replay the same assessment body then retry linking. If the user changed profiles or lost access, withhold old lesson content. Association with an already committed answer is allowed only against its immutable original binding. A retry with changed content is conflict. Refresh the current context after grading. A successful answer increments the profile version, so do not keep serving the previous handoff. If no fresh unit exists, show a concrete next action and offer a new local plan.

## 4. Choose the next worthwhile lesson

Implement `sessions/recommendation.policy.ts`. Return both selection and reason codes. Preserve all hard exclusions and existing time, exploration, due review and confirmed prerequisite rules. Never show an unsourced high-priority goal as a lesson. Keep its blocker in the research backlog and look for another useful current offer.

1. Filter to validated units that fit time and selected session scope. Suppress equivalent recently completed outcomes unless due, explicitly requested, previously misunderstood or materially updated. Deduplicate by semantic outcome, not source title.
2. First serve an explicitly requested bridge or challenge when eligible. Otherwise prioritize an active misconception or overdue prerequisite blocking an active goal, then a coherent continuation of the highest priority active goal, other active goals, then eligible exploration. Within a tier prefer new or due criteria per minute, better preparation fit, longer time waiting, then stable outcome key. Preserve edition limits. Track persistent starvation and test two goals competing across days.
3. Wrong answer selects a different explanation for the identified misconception. A correct response offers the next unmastered facet. A missing explanation returns a bridge request. Honor “too advanced” or “too basic” for this objective and next selection only. “Unclear evidence” opens citations. “Too long” offers a shorter whole unit. Other feedback is a session preference or review signal. Do not change mastery, preference weights or inferred prerequisites. Avoid also sending the same feedback through the existing global time reduction.
4. Layer 1 requires at least three distinct questions, score at least 0.85 and a correct delayed repeat for mastery. Current review intervals are 1, 3 and 7 days for developing, familiar and mastered. Reuse the persisted nextReviewAt. Repeating a question after at least a day is recall. Track first attempt on a fresh equivalent problem as transfer separately. Do not replace the existing policy.

## 5. Frontend and a complete worked case

Mount F `learning-sessions/LearningSessionView.tsx` from the existing authenticated shell near F `user-preference-engine/PreferenceEnginePage.tsx`. Reuse the request helper and refresh callback. Add scoped response validators. Keep the research inspection panel intact. Handle loading, unavailable, stale, offered, reading, submitting, graded, linking and retry states explicitly. Use outcome, reason, estimated duration and a prominent partial label. Provide a revealable example, evidence text with version and source, a keyboard-accessible radio group and a single submit button. Preserve one pending attempt ID and timestamp across retries. Disable double submit. Clear prior-owner content on account change and ignore late responses. Keep the learner's answer and recoverable errors visible. Do not place secrets or answers in URLs or analytics.

Synthetic worked case — goal “Explain why this queue delivers the same message again.” Source “In this queue, an expired acknowledgement deadline triggers another delivery of the same message.” Teach that single relationship and show an approved worked instance. Check “A worker processes a message but misses the acknowledgement deadline. What can happen?” Options “The same message is delivered again” and “Processing alone permanently removes it”. First answer is correct. For the second, label the misconception “Processing equals acknowledgement”. Next offer a different bridge explaining the acknowledgement step if supported. A second independent goal with a fresh ready unit is a fallback when the bridge lacks sources. A user with demonstrated mastery skips the introduction unless review is due.

## Verification and handoff

```powershell
node --import tsx --test tests/unit/learning-sessions/recommendation.test.ts tests/integration/learning-sessions/session.test.ts
npm run test:e2e
```

Add both suites and `tests/e2e/learning-sessions/journey.spec.ts` with desktop and phone cases. Cover the worked example end to end, partial label, insufficient time, stale version before open, grading retry after lost response, missing association recovery, cross-owner question, no leaked answer, exposure without mastery, wrong answer bridge, due recall via Effect TestClock and transfer via a fresh ID. Run common gates. Report next-choice relevance, repetition and fallback rates separately from learning. For the later study predeclare matched time and baseline knowledge, randomize by learner, compare recommendation first with presentation fixed, then exercise vs no exercise on identical material. Report day 7 and 28 transfer, attrition and retained concepts per active and assigned learner. No learning-gain claims from automation alone. Rollback hides the session surface and retains existing assessments.
