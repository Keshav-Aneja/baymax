# Baymax — Full-app product requirements and system design

**Source:** [Design a Daily Learning App — original shared conversation](https://chatgpt.com/share/6b374ab5-84ec-83ec-a7f9-b6a93cbc1af5).

**Purpose:** Preserve the original product proposition, PRD, application-wide requirements, engineering design, roadmap, and 26-engine system architecture. This is a source transcript, not a rewritten specification or a description of the current implementation. The original chat used the working name Axiom; the repository is now Baymax.

**Reading note:** The original wording of the selected assistant responses and excerpts is preserved. Early technology and roadmap proposals are retained for historical fidelity; the later PWA decision supersedes the early native-app proposal, and accepted ADRs govern implementation. Initial MVP refinements are included only as historical context, not as a limit on the full app. The detailed individual Layer 1–3 designs and implementation discussion are intentionally excluded.

**Visual fidelity:** The conversation export returns text, including code blocks, tables and textual flow sequences, but flags omitted content. Original rendered illustrations, diagram widgets and citation destinations cannot be recovered from this export. Unavailable image carousels are labeled at their original locations; entity tags are converted to their visible names and unresolved citation tokens retained in HTML comments. The appendix contains explicitly labeled Mermaid transcriptions of the available textual descriptions, not reproductions of the unavailable original visual assets.

---

# Part I — Original product proposition, requirements and technical design

# Building an AI-powered daily learning app

I think there is a genuinely interesting product opportunity here. However, I would approach it differently from simply building an app that generates and delivers AI-written blogs every morning.

**I would build a personal learning engine that researches, curates, teaches, remembers what you have learned, and continuously adapts to your curiosity.**

Imagine combining the content discovery of Deepstash, the visual storytelling of Imprint, the memory system of Readwise, and an autonomous AI research agent.

The goal isn't to consume more information. It's to become meaningfully more knowledgeable every day.

---

# 1\. Competitor research

> [Original image carousel unavailable in the exported conversation: Deepstash mobile app bite sized idea cards app screenshots.]

**Deepstash**

Bite-sized ideas presented through visually appealing cards. Excellent for replacing mindless scrolling with intellectual discovery.

**Borrow\:** Content cards, low-friction discovery, saving interesting ideas. <!-- Original citation reference unavailable in export: turn923251649search3 -->

---

> [Original image carousel unavailable in the exported conversation: Imprint learn visually mobile app interactive lesson screenshots.]

**Imprint**

Explains complex concepts through visual storytelling, illustrations and interactive lessons.

**Borrow\:** How information is explained, not just summarized. <!-- Original citation reference unavailable in export: turn923251649search4 -->

---

> [Original image carousel unavailable in the exported conversation: Kinnu general knowledge mobile app knowledge map learning screenshots.]

**Kinnu**

Structured learning pathways across science, technology, psychology and other fields, with memory exercises and knowledge tracking.

**Borrow\:** Progressive learning journeys and visible knowledge development. <!-- Original citation reference unavailable in export: turn654916988search5 -->

---

> [Original image carousel unavailable in the exported conversation: Readwise mobile app daily review highlight flashcard screenshots.]

**Readwise**

Resurfaces previously consumed information using spaced repetition.

**Borrow\:** Long-term retention and revisiting forgotten knowledge. <!-- Original citation reference unavailable in export: turn654916988search4 -->

---

> [Original image carousel unavailable in the exported conversation: Headway daily micro learning app book summaries mobile screenshots.]

**Headway**

Short book summaries, personalized learning goals, audio and flashcards.

**Borrow\:** Daily learning rituals and flexible content formats. <!-- Original citation reference unavailable in export: turn923251649search2 -->

---

> [Original image carousel unavailable in the exported conversation: NexusDigest AI news research daily digest mobile app screenshot.]

**NexusDigest**

Daily summaries of AI news, research papers and open-source projects, targeted towards engineers and researchers.

**Borrow\:** High-signal technical curation and fresh content discovery. <!-- Original citation reference unavailable in export: turn654916988search6 -->

There are also products such as BriefIn, Paperzilla and MorningRead that already automate research and personalized daily briefings. <!-- Original citation reference unavailable in export: turn654916988search7, turn654916988search1, turn654916988search8 -->

### Where I see the opportunity

Each of these products addresses a different part of the problem\:

| Capability | Inspiration |
|--------|--------|
| Discover interesting ideas | Deepstash |
| Understand complex concepts | Imprint |
| Build structured knowledge | Kinnu |
| Remember information | Readwise |
| Build a daily habit | Headway |
| Discover fresh research | Paperzilla, BriefIn |

I would bring these capabilities together around **arbitrary user-defined learning interests**\. The differentiation would be the complete learning loop, rather than AI summaries alone.

## The most direct competitor: ChatGPT Pulse

There is one particularly relevant product. OpenAI introduced Pulse as an experience that performs research overnight based on user interests, memory and feedback, then delivers personalized visual summaries the next morning. <!-- Original citation reference unavailable in export: turn574959295search1 -->

This is very close to your initial idea.

Therefore, I wouldn't compete purely on **how well the app researches and summarizes information**\. I would compete on how well it develops a person's knowledge over months and years.

---

# 2\. Is reading daily summaries the best way to learn?

Not necessarily.

Reading summaries is excellent for discovering information, but consuming information and retaining knowledge are different things.

A 2021 meta-analysis covering 242 studies found that distributed practice and practice testing were among the most effective learning techniques assessed, while summarization and underlining were among the least effective. <!-- Original citation reference unavailable in export: turn923251649search5 -->

Research on retrieval practice also demonstrates that repeatedly recalling information can improve long-term retention compared with repeatedly studying it. <!-- Original citation reference unavailable in export: turn574959295search0 -->

## Learning principles the app should incorporate

| Technique | Implementation in the app |
|--------|--------|
| Microlearning | Short, focused lessons that fit into daily life |
| Active recall | Retrieve what you learned without looking at the answer |
| Spaced repetition | Revisit concepts at increasing intervals |
| Self-explanation | Explain an idea in your own words |
| Interleaving | Alternate between related concepts and problem types |
| Application | Solve small real-world problems using acquired knowledge |
| Progressive learning | Build advanced concepts on top of foundational knowledge |

Microlearning is the **delivery mechanism**\. It shouldn't be the entire learning methodology.

## Core learning loop

Every completed session informs what the app should teach you next.

# 3\. Product vision

For now, let's use **Axiom** as the working name.

> A personal learning companion that turns your curiosity into lasting knowledge, a few minutes every day.

The product has three responsibilities\:

- **Personal researcher\:** Continuously finds high-quality information on your interests.
- **Personal teacher\:** Explains concepts at your current level of understanding.
- **Personal memory\:** Tracks what you have learned, understood and forgotten.

Unlike a traditional course, there is no fixed curriculum that everyone has to follow.

Unlike a news aggregator, information doesn't become irrelevant just because it was published yesterday.

Unlike a chatbot, you don't have to initiate every interaction.

# 4\. The ideal user experience

## 4.1 Onboarding — build a curiosity profile

Instead of selecting generic categories such as Technology, Science or Business, allow users to describe exactly what they want to learn in natural language.

# What are you curious about?

Tell us what you'd like to understand better.

I want to understand distributed systems at a much deeper level, particularly how databases handle consistency, replication and large-scale workloads.

(Distributed Systems) (Database Internals) (System Design)

---

Current understanding

I'm exploring the basics

I know the fundamentals

I want advanced knowledge

Daily learning commitment

5 min

15 min

30 min

The AI converts your interests into structured learning topics internally.

For example, *Distributed Systems* might become\:

- Distributed consensus
- Data replication
- Distributed transactions
- Failure detection
- Storage engines
- Consistency models
- Partitioning
- Observability

The user shouldn't need to manually design this curriculum.

## 4.2 Three different types of interests

This is an important product decision. Not every topic should be treated as a course or a news feed.

**Learn**

Progressively understand a subject.

Astrophysics, Rust, economics, database internals.

---

**Stay updated**

Follow important developments in a fast-moving field.

AI agents, new research papers, engineering tools.

---

**Explore**

Discover unexpected but relevant knowledge without a fixed curriculum.

History, psychology, philosophy, design.

Users can combine these modes.

For instance, you might want to systematically **learn** astrophysics but primarily **stay updated** on agentic software development.

The distinction prevents the app from serving you random astrophysics news when what you actually need is to understand fundamental physics.

---

## 4.3 The daily edition

I would make this the central experience of the application.

Not an infinite feed. Not a collection of 50 articles. A finite, carefully prepared learning session.

Here's an illustrative example personalized to your interests.

Friday, January 1

# Good morning, Keshav.

Your daily edition is ready.

(15 min) (4 discoveries) (2 reviews)

> [Original image carousel unavailable in the exported conversation: abstract 3d visualization interconnected distributed computing servers glowing blue networks minimalist editorial technology illustration.]

DEEP DIVE · DISTRIBUTED SYSTEMS · 5 MIN

## Why exactly-once delivery is an illusion

Understand the guarantees that messaging systems actually provide, and how idempotency changes the problem.

> [Original image carousel unavailable in the exported conversation: scientific visualization gravitational lensing black hole curved space accretion disk.]

ASTROPHYSICS · 3 MIN

**Why time slows down near a black hole**

Continue your journey through general relativity.

---

> [Original image carousel unavailable in the exported conversation: abstract artificial intelligence agents interconnected nodes verification computer code concept editorial artwork.]

AI ENGINEERING · 3 MIN

**How to verify an autonomous coding agent**

Explore verification beyond conventional test suites.

---

> [Original image carousel unavailable in the exported conversation: abstract minimal editorial illustration human brain connected puzzle pieces psychology cognition.]

DISCOVERY · 2 MIN

**The illusion of explanatory depth**

Why we think we understand things better than we actually do.

**Quick memory check**

2 concepts from previous editions · 2 min

Every morning feels like receiving a personalized magazine created specifically for you.

I would deliberately limit the amount of content. Users should get the satisfaction of completing their daily edition rather than feeling that they still have hundreds of unread articles.

## 4.4 Adaptive article formats

Not everything should be delivered as a conventional blog.

> [Original image carousel unavailable in the exported conversation: minimal educational infographic database distributed systems explained diagram visual learning.]

**Visual explainer**

Diagrams and illustrations for complex concepts.

> [Original image carousel unavailable in the exported conversation: minimal editorial science magazine article black typography clean white paper design.]

**Deep dive**

Original, researched 5–10-minute articles.

> [Original image carousel unavailable in the exported conversation: abstract computer simulation interactive educational physics particles visualization.]

**Interactive lesson**

Simulations and experiments that let you explore an idea.

> [Original image carousel unavailable in the exported conversation: research papers scientific journal laptop desk abstract technology blue.]

**Research breakdown**

What researchers found, how they found it, and its limitations.

> [Original image carousel unavailable in the exported conversation: minimal editorial dark illustration headphones audio sound waveform podcast.]

**Audio edition**

Listen while commuting, walking or taking a break.

> [Original image carousel unavailable in the exported conversation: editorial illustration bookmark collection curated interesting reading articles books.]

**Curated reading**

Discover exceptional original articles worth reading in full.

The AI should choose the format based on the concept being taught.

A B-tree benefits from an interactive visualization. A philosophical argument might benefit from storytelling. A new research paper needs a structured breakdown of its methods and results.

## 4.5 Layered reading experience

Every piece of content should have multiple levels of depth that the user can explore without leaving the article.

DISTRIBUTED SYSTEMS

# Why eventual consistency exists

- 30 sec
- 3 min
- Deep dive
Current selection unavailable.

---

[Explain differently] [Explore deeper]

Someone with only 30 seconds still gets value. Someone deeply curious about the subject can spend 20 minutes exploring it.

This is more useful than assuming every user wants an equally condensed summary.

---

# 5\. The intelligent learning system

This is where I would invest most of the engineering effort.

## 5.1 A living knowledge profile

The application should maintain more than a history of articles you have read.

For each concept, it should know\:

- Have you encountered it before?
- Have you demonstrated understanding?
- Can you explain it independently?
- Can you apply it to a practical scenario?
- When did you last retrieve it?
- What misunderstandings have you demonstrated?
- What prerequisite concepts are missing?

For example, your knowledge graph for databases might look like this\:

## Database internals — knowledge map

(Understood) (Learning) (Not yet explored)

Illustrative states based on demonstrated understanding, not simply reading history.

With this approach, the app can identify gaps.

If you understand B-trees but haven't understood LSM trees, it can teach LSM trees next and explain them through a comparison with something you already understand.

That is substantially more powerful than recommending another random database article.

## 5.2 Progressive learning paths

Suppose you enter *I want to understand black holes*\.

Without progressive learning, you would get a collection of disconnected facts about black holes.

Instead, the app could gradually build this learning journey\:

1. Gravity and spacetime
2. Special relativity and time dilation
3. General relativity
4. Gravitational collapse
5. Event horizons
6. Rotating black holes
7. Hawking radiation and open questions

These paths should be dynamic. The AI can skip concepts you already understand, branch into interesting related concepts and slow down when necessary.

## 5.3 Active recall without making it feel like an exam

The experience should be conversational and enjoyable, not like attending school.

(Quick review)

Learned 3 days ago

## Imagine a notification worker sends an email successfully but crashes before acknowledging its queue message. What happens when the message is retried?

The queue guarantees the email cannot be sent again.

The email may be sent again unless the system handles duplicates.

The notification provider automatically rolls back the email.

The app should also support\:

- Open-ended questions.
- Explain a concept in your own words.
- Predict what happens in a scenario.
- Compare two approaches.
- Identify a flawed argument.
- Solve a small practical problem.

For engineering topics specifically, this is much more useful than questions that only test memorized definitions.

## 5.4 Intelligent revision

The app should periodically revisit previously encountered concepts.

An initial scheduling strategy could be\:

Example intervals. Actual review timing should adapt to recall performance.

If you struggle with a concept, it returns sooner. If you can repeatedly explain and apply it, the app increases the interval.

There should also be a cap on daily reviews so that users don't become overwhelmed by accumulating flashcards.

---

# 6\. How the overnight research engine works

I would not implement this as a single large prompt that says *generate today's learning content*\.

I would build a multi-stage content pipeline.

1. **Learning planner**
   
   Inspects interests, knowledge gaps, previous lessons and available time.
2. **Research planner**
   
   Determines what questions need research and which sources are appropriate.
3. **Research and discovery**
   
   Searches engineering blogs, documentation, journals, research repositories and user-selected sources.
4. **Content ranking**
   
   Filters redundant, outdated, low-quality or irrelevant material.
5. **Content generation**
   
   Produces original explanations, summaries, examples and learning activities.
6. **Verification**
   
   Checks important claims against source evidence and validates learning questions.
7. **Edition assembly**
   
   Selects the best combination of new knowledge, discoveries and reviews according to the time budget.
8. **Delivery**
   
   Publishes the edition, caches it for offline reading and sends a notification.

### Source discovery

The research engine should prioritize sources according to subject matter.

| Subject | Example sources |
|--------|--------|
| Software engineering | Engineering blogs, official documentation, technical papers |
| AI | arXiv, research labs, conference papers, GitHub repositories |
| Astrophysics | NASA, university publications, astronomical journals |
| History | Academic publications, museums, archival material |
| Psychology | Peer-reviewed research, academic reviews |
| Product design | Case studies, research publications, experienced practitioners |

The source discovery system should improve over time as it learns which sources consistently provide high-quality material for users.

### Three types of generated content

- **Source summary\:** A faithful, attributed explanation of an existing article or paper.
- **Research synthesis\:** Combines independently sourced material into a coherent explanation.
- **Original lesson\:** Teaches a concept through examples, diagrams and exercises grounded in verified information.

These should be clearly distinguishable in the interface.

### Content verification requirements

- Important factual claims must be supported by accessible sources.
- Source links must be verified.
- Research limitations must be preserved.
- Opinions must be distinguished from established facts.
- Paywalled material must not be bypassed.
- Duplicate content must be detected semantically.
- Generated citations must never reference nonexistent sources.
- If reliable research cannot be found, omit the content rather than fabricate it.

For me, source quality would be a major selling point of this app.

---

# 7\. Personalization engine

The application shouldn't treat personalization as simply showing more content from your preferred categories.

It should personalize across multiple dimensions.

| Dimension | Example |
|--------|--------|
| Interests | Distributed systems, astrophysics |
| Expertise | Advanced engineering, beginner astrophysics |
| Curiosity | Interested in how things work internally |
| Content preference | Visual explanations over generic summaries |
| Time availability | 15 minutes on weekdays |
| Learning progress | Already understands basic consensus |
| Practical relevance | Relate concepts to projects the user works on |
| Feedback | Too easy, too advanced, already knew this |
| Retention | Which concepts require revision |

For example, if you are learning about distributed locks, the application could explain their failure modes using the leader-election and queue-processing systems you already work with.

### Content allocation

## Proposed daily learning balance

- 5 min
- 15 min
- 30 min
Current selection unavailable.

Suggested starting allocation for users with mixed interests. Review load and learning goals can change this balance.

I would reserve some space for unexpected discoveries. Otherwise, personalization can eventually become an intellectual filter bubble.

Also, if a user has 20 interests, there is no need to cover all 20 every day. The planner should rotate between them based on priority, novelty, learning continuity and available time.

---

# 8\. Mobile application structure

I would keep the bottom navigation to just four sections.

**Today**

Your daily edition, learning session and quick reviews.

**Explore**

Discover interests, request new lessons and search content.

**Knowledge**

Learning paths, concept progress and revision.

**Library**

Saved articles, highlights, notes and past editions.

---

### Additional interactions

While reading any piece of content, users should be able to\:

- Ask a follow-up question.
- Request a simpler or more technical explanation.
- Highlight a particular insight.
- Add a related concept to their interests.
- Mark something as already known.
- Request more material on the same subject tomorrow.
- Open the original sources.
- Report inaccurate information.

Each interaction generates useful signals for future editions.

---

# 9\. Product Requirements Document (PRD)

## Product definition

| Parameter | Requirement |
|--------|--------|
| Working name | Axiom |
| Platform | iOS and Android |
| Primary audience | Curious adults, engineers, knowledge workers and lifelong learners |
| Core value proposition | Personalized daily learning that compounds over time |
| Primary interaction | One curated daily learning edition |
| Default session | 15 minutes |
| Content model | Source-grounded, AI-assisted, multimodal learning |
| Personalization | Interests, expertise, feedback and demonstrated knowledge |

## Primary jobs to be done

1. Help me learn without manually searching for what to read.
2. Help me keep up with important developments in my field.
3. Help me understand difficult topics at my own pace.
4. Help me remember the valuable things I have learned.
5. Help me discover useful things I didn't know to search for.

## Functional requirements

(P0 — MVP)

| ID | Feature | Acceptance criteria |
|--------|--------|--------|
| FR-01 | Interest management | Users can add arbitrary interests in natural language, edit them and set priorities. |
| FR-02 | Learning preferences | Users can select expertise, learning mode, daily duration and delivery time. |
| FR-03 | Automated research | Background jobs discover and filter relevant source material. |
| FR-04 | Daily edition | A unique, finite edition is generated for each user according to their preferences. |
| FR-05 | Article reader | Supports rich text, images, diagrams, code and source citations. |
| FR-06 | Layered explanation | Users can switch between concise and detailed explanations. |
| FR-07 | Follow-up questions | Users can ask context-aware questions about a lesson. |
| FR-08 | Feedback | Users can report duplication, difficulty, relevance and incorrect content. |
| FR-09 | Memory review | The system generates recall questions and schedules future reviews based on performance. |
| FR-10 | Knowledge history | The system records concepts encountered and review outcomes. |
| FR-11 | Library | Users can save articles and access previous editions. |
| FR-12 | Notifications | Users receive their edition once it is ready, according to their local schedule. |

(P1 — Product differentiation)

| Feature | Description |
|--------|--------|
| Dynamic learning paths | Automatically sequence concepts according to prerequisites |
| Knowledge graph | Visualize relationships and gaps in understanding |
| Explain-back assessment | Evaluate the user's explanation using a defined rubric |
| Interactive visualizations | Support diagrams and small subject-specific simulations |
| Weekly synthesis | Connect interesting concepts learned across the week |
| Audio lessons | Narrated or conversational versions of daily content |
| Offline reading | Download prepared editions |
| Custom source configuration | Follow particular blogs, researchers or publications |

(P2 — Advanced capabilities)

- Personal knowledge assistant that can converse across all your learned material.
- Cross-domain insight discovery.
- Browser sharing extension for importing articles.
- Integrations with Readwise, Obsidian and other note-taking applications.
- Practical projects and learning challenges.
- Collaborative learning collections.

## Non-functional requirements

| Area | Requirement |
|--------|--------|
| Performance | Previously generated editions should open quickly without waiting for AI responses. |
| Reliability | Research and generation should retry safely without duplicate editions. |
| Explainability | Users can see why a lesson was recommended. |
| Privacy | Learning history is private, exportable and deletable. |
| Accuracy | Content passes grounding, citation and consistency checks. |
| Accessibility | Adjustable text size, screen-reader compatibility and sufficient contrast. |
| Cost efficiency | Source research and reusable explanations are cached across users where appropriate. |
| Resilience | Deliver a smaller verified edition if research jobs partially fail. |

## Explicit product non-goals

For the initial product, I wouldn't build\:

- An infinite social feed.
- A public follower system.
- A full course marketplace.
- Competitive leaderboards.
- A general-purpose ChatGPT clone.
- Excessive badges and gamification.
- Automatic long-form blog generation as the only content format.

These would dilute the core experience.

---

# 10\. Recommended technical architecture

Considering your experience building COMET, distributed systems, queue-based processing and agentic tools, I think you could build the backend for this quite naturally.

### Recommended stack

| Layer | Technology |
|--------|--------|
| Mobile | React Native + Expo |
| Backend | TypeScript + Fastify |
| Database | PostgreSQL |
| Semantic search | pgvector |
| Job orchestration | BullMQ + Redis, or a managed durable queue |
| AI layer | Model abstraction with structured outputs |
| Content storage | S3-compatible object storage |
| Notifications | Expo push notifications |
| Product analytics | PostHog |
| Observability | OpenTelemetry |

I would start with a modular monolith and independent background workers rather than a large microservices architecture.

### Core domain entities

```text
User
LearningProfile
Interest
Concept
ConceptRelationship
UserConceptState
LearningPath
Source
SourceDocument
Article
ArticleCitation
DailyEdition
EditionItem
ReviewQuestion
ReviewAttempt
UserFeedback
ResearchJob
```

For example, `UserConceptState` could contain\:

```typescript
interface UserConceptState {
  userId: string;
  conceptId: string;

  exposures: number;
  retrievalAttempts: number;

  estimatedMastery: number;
  recallConfidence: number;

  lastReviewedAt: Date | null;
  nextReviewAt: Date | null;

  misconceptions: string[];
}
```

The important distinction here is that **mastery is an estimate informed by evidence**, not an arbitrary score incremented whenever someone reads an article.

### Overnight job execution

For every user's preferred delivery time\:

1. Identify a generation window ahead of delivery.
2. Create a durable, idempotent edition-generation job.
3. Retrieve relevant learning context.
4. Reuse recent research where applicable.
5. Generate and validate missing content.
6. Assemble and persist the edition.
7. Deliver the notification only after publication.

A unique constraint on the user and edition date can prevent duplicate daily editions.

You probably don't even need to research separately for every user. Research on overlapping topics can be shared, while lesson sequencing, difficulty, explanations and edition assembly remain personalized. That should significantly improve scalability.

---

# 11\. What I would build first

The temptation would be to implement knowledge graphs, interactive simulations, multi-agent research and adaptive curricula immediately.

I would resist that.

## Phase 1 — Validate the daily learning experience

- Natural-language interests.
- Automated daily research.
- A finite daily edition.
- Beautiful mobile reading experience.
- Trusted citations.
- Difficulty and relevance feedback.
- Two or three active recall questions.

The key question: **Do people look forward to opening the next edition?**

## Phase 2 — Make learning compound

- Progressive learning paths.
- Intelligent concept selection.
- Adaptive review scheduling.
- Knowledge-gap detection.
- Weekly recaps.
- Context-aware explanations.

The key question: **Are people actually remembering and understanding more?**

## Phase 3 — Develop a differentiated learning engine

- Interactive content formats.
- Rich knowledge graph.
- Cross-domain connections.
- Personalized research agents.
- A searchable personal knowledge assistant.

The key question: **Does the application become more valuable the longer someone uses it?**

---

# 12\. Success metrics

I would measure this product differently from a social media application.

| Metric | What it measures |
|--------|--------|
| Daily edition completion | Whether the daily workload is appropriate |
| D7 and D30 retention | Whether users develop a lasting habit |
| Delayed recall accuracy | Whether users retain information |
| Concept application accuracy | Whether users can use their knowledge |
| Recommendation relevance | Whether content matches actual interests |
| Duplicate content rate | Whether users repeatedly receive redundant material |
| Citation accuracy | Whether generated claims are trustworthy |
| Learning cost per user | Whether personalization is economically scalable |

### North-star metric

**Concepts demonstrably retained per active user per week.**

Not\:

- Time spent scrolling.
- Number of articles viewed.
- Number of AI-generated words consumed.

This metric is harder to measure, but it is much better aligned with the purpose of the product. It should be based on delayed recall and application exercises, rather than an opaque AI-generated intelligence score.

I would also experimentally compare a summary-only version with a version that includes short retrieval exercises, measuring both continued usage and knowledge retention after one and four weeks.

---

# 13\. My strongest recommendations

If I were building this for myself, these would be my non-negotiable product principles.

1. **Finite daily editions rather than infinite scrolling.** Make learning feel achievable.
2. **Knowledge continuity.** Today's content should build on what I learned yesterday.
3. **Source-first research.** The AI should discover great ideas, not generate filler.
4. **Progressive disclosure.** Allow me to go from a 30-second insight to an extensive technical explanation.
5. **Active learning.** Make me occasionally think, predict, recall and explain.
6. **Serendipity.** Introduce me to things outside my existing interests.
7. **Personal intellectual memory.** Never let my learning history disappear into an unread archive.
8. **No guilt-based engagement.** Missing a day shouldn't create a massive backlog or penalize the user.

## What makes this product special?

Think about what happens after one year of using it.

A conventional microlearning application might tell you that you have read 1,000 articles.

Your application should be able to tell you\:

- Which domains you have developed knowledge in.
- Which concepts you understand well.
- Where you still have knowledge gaps.
- Which ideas you have forgotten.
- How concepts from different domains relate to one another.
- What you are ready to learn next.

The value shifts from daily content delivery to **a continuously developing model of your knowledge**\.

That is the product I would build.

The competitor research here is based on published product descriptions and research literature, rather than hands-on usability testing. The proposed name, session lengths, content allocation and architecture are my recommendations, not validated user requirements. I'd test those choices through a small MVP before committing to the full vision.

---

# Part II — Source integrations and discovery design (original source-integration response, sections 2–6)

# 2\. Integrating your X feed, Substack and other sources

I actually think this significantly improves the original product idea.

You're already discovering interesting technical ideas on X, engineering blogs, research papers and newsletters. The problem is that you have to manually process all of that information.

Our application could become an **intelligent knowledge filter across your entire information ecosystem.**

**Personal research engine**

Discover · Filter · Rank · Connect · Verify

**Your daily learning edition**

Only the knowledge worth your attention.

## 2.1 X integration

X provides official API endpoints for accessing your authenticated account's reverse-chronological timeline, bookmarks, followed accounts and other data.

| Data | Accessible through API? |
|--------|--------|
| Posts from your following timeline | Yes |
| Bookmarked posts | Yes |
| Liked posts | Yes |
| Accounts you follow | Yes |
| Public keyword search | Yes |
| Your exact algorithmic For You feed | No equivalent public endpoint documented |

The important distinction is that we can reconstruct a feed based on your interests and followed accounts, but we cannot retrieve the exact algorithmically ranked For You experience through the documented timeline API. <!-- Original citation reference unavailable in export: turn969084019search1, turn969084019search4, turn969084019search2 -->

### How we would implement it

You connect your X account through OAuth. Our backend periodically retrieves permitted content through endpoints such as\:

```http
GET /2/users/{id}/timelines/reverse_chronological
GET /2/users/{id}/bookmarks
GET /2/users/{id}/liked_tweets
GET /2/users/{id}/following
GET /2/tweets/search/recent
```

We use incremental synchronization rather than repeatedly retrieving the entire timeline.

### X API cost

Unfortunately, this is probably going to be our most expensive external content integration.

X currently lists standard post reads at \$0.005 per resource. <!-- Original citation reference unavailable in export: turn726319251view0 -->

## Estimated X API cost

For one user, assuming standard post-read pricing.

Posts fetched per day

> **Slider**
>
> Current value unavailable.
>
> **Range:** 50 to 1000
>
> **Step:** 50

---

Daily cost

# \$

Monthly cost

# \$

Excludes other API resources, AI processing and infrastructure. Some eligible app-owner reads have lower pricing.

Therefore, I would not blindly fetch thousands of posts every night.

Instead, I would\:

- Monitor selected high-value accounts.
- Prioritize bookmarks and explicitly saved posts.
- Use targeted keyword searches.
- Set daily API budgets.
- Deduplicate posts across users, where permitted.
- Follow external articles referenced by interesting posts.

**Another important constraint\:** X restricts unauthorized scraping, redistribution of its content and using its data to train or fine-tune foundation models. We would need to confirm permitted AI inference and processing arrangements before sending X content to third-party models. <!-- Original citation reference unavailable in export: turn167694933view2, turn167694933view3, turn424806748search39 -->

I'd use X primarily as a **discovery layer** for independently accessible original articles, research papers and projects.

---

## 2.2 Substack integration

Substack is considerably simpler.

Every standard Substack publication has an RSS feed at\:

```text
https://publication.substack.com/feed
```

This is officially supported by Substack. <!-- Original citation reference unavailable in export: turn969084019search0 -->

The backend can periodically monitor these feeds for new articles.

### Two ways to integrate Substack

| Method | What we can access |
|--------|--------|
| RSS feeds | Public articles and available previews |
| Newsletter email forwarding | Content delivered to your own inbox that you're authorized to access |

For subscriptions that deliver articles via email, we could give you a personal ingestion address\:

```text
keshav@inbox.ourapp.com
```

You configure your newsletter emails to be forwarded there. Our system can then process permitted content into your private edition.

This also solves the problem of newsletters outside Substack.

We could later introduce an optional email integration with narrowly scoped access, but I would start with forwarding because it avoids requiring access to your entire personal inbox.

For paid articles, we should respect the publisher's access restrictions and content rights, keeping authorized personal material private rather than sharing it across users.

---

## 2.3 Share anything from your iPhone

This would be another essential feature.

Imagine you're scrolling through X and encounter an interesting thread, or you're reading a Substack article but don't have time to finish it.

You tap **Share → Axiom**\.

## Share to Axiom

ARTICLE · SUBSTACK

**Building reliable autonomous coding agents**

Saved to your learning inbox

- Include in tomorrow's edition
- Explain the underlying concepts
- Find related research
- Save for later

This can be implemented through an iOS Share Extension. Expo has incoming sharing support, although its documented iOS implementation has limitations, so I'd evaluate a proper native extension for production. <!-- Original citation reference unavailable in export: turn726319251search0 -->

This feature alone could make the app remarkably useful for your day-to-day workflow.

---

# 3\. Don't just summarize the feed — research the ideas

Let me give you a practical example based on how you currently consume information.

Suppose you encounter a post on X about architectural regression testing for AI coding agents.

A conventional AI digest would summarize that post.

Our application should do something more substantial.

1. **Discover**
   
   Find the relevant X post.
2. **Investigate**
   
   Follow its links, examine the original repository, and discover related articles and research.
3. **Understand**
   
   Identify the engineering principle underlying the discussion.
4. **Personalize**
   
   Relate the technique to your existing experience with agent verification and distributed systems.
5. **Teach**
   
   Generate a concise lesson containing a practical example, potential limitations and original sources.
6. **Retain**
   
   Introduce a follow-up question in a future learning session.

This is the distinction between a social media summarizer and a personal learning engine.

X might be where an idea originates, but the resulting lesson should go beyond the original post.

---

# 4\. A new feature: Personal radar

I would introduce a **Radar** section within the daily edition that exclusively focuses on interesting discoveries from your information sources.

# Your radar

Illustrative edition — not fetched from your actual accounts.

> [Original image carousel unavailable in the exported conversation: abstract software engineering code architecture interconnected modules editorial illustration.]

(Discovered on X)

**Using architectural invariants to verify coding agents**

Why conventional passing tests might not be sufficient.

---

> [Original image carousel unavailable in the exported conversation: editorial illustration personal productivity autonomous AI agent workflow interconnected tasks.]

(From your Substack subscriptions)

**Designing long-running autonomous workflows**

How persistent state changes agent reliability.

---

> [Original image carousel unavailable in the exported conversation: abstract minimalist advanced database storage engine blocks and tree data structures illustration.]

(Engineering blog discovery)

**Understanding write amplification in storage engines**

Connects to your ongoing database internals learning path.

The actual application could show why each item was recommended, where it originated and links to its sources.

---

# 5\. Backend implementation

I would add a dedicated **Content Ingestion Engine** to the earlier architecture.

Build it around a connector interface, so adding a new content source doesn't require changing the research engine.

```typescript
interface SourceConnector {
  type: string;

  sync(
    connection: SourceConnection,
    cursor?: string
  ): Promise<SyncResult>;
}

interface ContentItem {
  externalId: string;
  sourceType: string;

  title?: string;
  content?: string;
  author?: string;
  url: string;

  publishedAt: Date;
  discoveredAt: Date;

  metadata: Record<string, unknown>;
}
```

Possible implementations\:

```text
connectors/
├── x.connector.ts
├── rss.connector.ts
├── newsletter.connector.ts
├── github.connector.ts
├── arxiv.connector.ts
├── hackernews.connector.ts
└── shared-link.connector.ts
```

Each connector should handle its own authentication, incremental sync, rate limits, retries, access permissions and content-specific retention rules.

### Content ranking engine

After ingestion, the system should rank candidates based on\:

- Relevance to your interests.
- Novelty compared with your existing knowledge.
- Credibility of the source.
- Educational value.
- Practical applicability.
- Freshness.
- Intellectual depth.

Popularity should be a weak signal, not the primary ranking mechanism. A brilliant technical article with 10 likes may be substantially more valuable than a viral post with 50,000 likes.

---

# 6\. What I would include in the MVP

| Integration | Priority | Complexity |
|--------|--------|--------|
| Public web research | P0 | Medium |
| RSS and Substack | P0 | Low |
| Manual URL imports | P0 | Low |
| X bookmarks | P0 | Medium |
| X following timeline | P1 | Medium |
| Email newsletter forwarding | P1 | Medium |
| Native iOS sharing extension | P1 | Medium |
| GitHub and arXiv discovery | P1 | Low–Medium |
| Full email integration | P2 | High |

I would design the connectors to support all these integrations from the beginning but implement them incrementally.

**My recommendation\:** Build the application around two complementary engines.

- **Learning Engine\:** Decides what you should learn next based on your interests and knowledge.
- **Discovery Engine\:** Finds interesting developments across X, Substack, blogs, newsletters and the wider internet.

Every night, they collaborate to prepare your next learning edition.

This way, you're not limited to what you already know you want to learn. The application also helps you discover what you *didn't know was worth learning*\.

---

# Part III — No-paid-X-API discovery decisions

Yes. Technically, we can use computer-use agents, browser automation, or a browser extension instead of the X API. However, they have different trade-offs.

## 1\. Computer use and browser automation

A computer-use agent could theoretically open X in a logged-in browser, scroll through your feed and identify interesting posts.

| Approach | Reliability | X API cost |
|--------|--------|--------|
| Computer-use agent | Medium | ₹0 |
| Playwright browser automation | Medium | ₹0 |
| User-initiated browser extension | High | ₹0 |
| Import X account archive | High, but not live | ₹0 |
| Public web search | Partial coverage | Depends on provider |
| iPhone share extension | High | ₹0 |

However, X explicitly prohibits non-API website automation, which can put your account at risk of suspension. <!-- Original citation reference unavailable in export: turn196578207search1 -->

Computer use doesn't inherently bypass that restriction simply because it interacts with a browser like a human.

I wouldn't make unattended X browser automation a foundational dependency of our product.

## 2\. My preferred approach: A hybrid discovery engine

Instead of being dependent on the X feed itself, we can capture your interests from X and autonomously research them elsewhere.

### A. Import your X account archive

X allows you to download a machine-readable archive containing your followed accounts, interests, lists and other account information. <!-- Original citation reference unavailable in export: turn196578207search0 -->

We could use selected parts of this archive to bootstrap your learning profile.

For example, if you follow 500 engineers, researchers and founders, the engine could identify their independently published\:

- Personal blogs
- Substack publications
- GitHub repositories
- RSS feeds
- Research papers
- Newsletters

These sources can then be monitored automatically, often without paying for an API.

We wouldn't need to import unrelated private data, such as your direct messages.

### B. Build a browser extension and iPhone share extension

When you encounter an interesting post, you can send it to our app with one click.

**Interesting X post**

Exploring how autonomous coding agents can verify architectural constraints instead of just passing tests.

---

Save

Send to Axiom

**Overnight research**

- Investigate the underlying concept.
- Find related articles and repositories.
- Generate a practical explanation.
- Include it in tomorrow's edition.

The extension would capture an explicitly selected link or text, rather than silently collecting your entire browsing session.

### C. Public web search

The research agent can search for publicly indexed X posts using queries such as\:

```text
site:x.com "agent verification"
site:x.com "architectural regression"
site:x.com/poteto "coding agents"
```

This doesn't provide complete coverage or access to your personalized feed, but it can supplement our discovery process without directly scraping X.

Automated search might still involve provider costs or usage limits.

## 3\. The broader zero-cost source ecosystem

We can get a significant amount of high-quality material without relying on X at all.

| Source | Integration method |
|--------|--------|
| Substack | RSS |
| Engineering blogs | RSS, permitted public pages |
| Hacker News | Official API |
| arXiv | Public API and feeds |
| GitHub | Free API allowance |
| YouTube | Channel RSS feeds |
| Newsletters | Email forwarding |
| X | User-shared content, account archive and public search |

## 4\. What I would actually build

**Manual discovery**

X, shared links, saved posts

**Autonomous discovery**

RSS, research papers, GitHub

**Personal knowledge inbox**

All discovered information in one place

**Overnight research agent**

Research, connect, verify and teach

We can achieve this without spending anything on the X API. AI inference and hosting are separate costs, which we could also minimize using local models.

The one compromise is that we won't have reliable, fully automated access to your exact For You feed.

**For the MVP, I would combine an X archive import, a one-click sharing mechanism, RSS subscriptions and autonomous web research.** This gives us a much more sustainable architecture without making the entire product dependent on X's pricing or platform restrictions.

---

# Part IV — Revised platform decision: mobile-first PWA

**Yes. For this particular application, I would choose a PWA over a native iOS app.**

Considering that we're initially building it for your personal use, native iOS development introduces unnecessary complexity without providing many meaningful advantages for our use case.

## 1\. Can a PWA support everything we need?

| Feature | Native iOS | PWA on iPhone |
|--------|--------|--------|
| Home screen icon |  |  |
| Full-screen experience |  |  |
| Push notifications |  |  |
| Offline article reading |  |  |
| Interactive visualizations |  |  |
| Smooth animations |  |  |
| Audio lessons |  |  |
| Receive shared links natively |  | (Limited) |
| Background research | Server-side | Server-side |
| Automatic app updates | Requires distribution workflow |  |
| Apple Developer membership | \$99/year for EAS distribution | Free |

iOS supports push notifications for installed home-screen web applications starting with iOS 16.4. <!-- Original citation reference unavailable in export: turn998272684search3 -->

This means you can receive a morning notification saying your daily learning edition is ready, even when the application is closed.

## 2\. It can still look like a native app

> [Original image carousel unavailable in the exported conversation: iPhone Safari share menu add to home screen web app installation iOS.]

**One-time installation**

Open in Safari and select Add to Home Screen.

> [Original image carousel unavailable in the exported conversation: iPhone full screen installed progressive web app premium editorial magazine reading interface mobile.]

**Daily experience**

Launch directly from your home screen without browser navigation bars.

Apple officially supports this installation workflow and standalone web app experience. <!-- Original citation reference unavailable in export: turn441613396search0 -->

We can design the application specifically for mobile, with bottom navigation, swipe gestures, safe-area handling, smooth transitions and a custom splash screen.

## 3\. We can even solve the sharing limitation

PWAs on iOS do not currently support being registered as native receiving targets through the Web Share Target API. <!-- Original citation reference unavailable in export: turn441613396search3 -->

However, we can use **Apple Shortcuts** instead.

## Save to Axiom

1. Find an interesting article or post in X or Substack.
2. Tap the Share button.
3. Select our custom "Save to Axiom" shortcut.
4. The shortcut sends the shared URL to our authenticated backend API.
5. Our research engine processes it for your next edition.

Apple Shortcuts supports receiving URLs and other inputs directly from an application's share sheet. <!-- Original citation reference unavailable in export: turn998272684search2 -->

No custom native application is required.

## 4\. Revised technical architecture

**React + Vite PWA**

iPhone · Desktop · Android

**TypeScript Backend API**

Learning profiles, articles, feedback, authentication

**Discovery engine**

Find valuable information

**Learning engine**

Teach and reinforce knowledge

**PostgreSQL + Job Queue**

Knowledge state, scheduled generation and content

### Technology stack

| Component | Technology |
|--------|--------|
| Frontend | React + Vite + TypeScript |
| Styling | Tailwind CSS + customized components |
| Animation | Motion |
| PWA integration | vite-plugin-pwa |
| Offline storage | IndexedDB |
| API state | TanStack Query |
| Notifications | Web Push + VAPID |
| Backend | Fastify |
| Database | PostgreSQL + pgvector |
| Background processing | BullMQ |
| Deployment | Vercel frontend + backend hosting |

You already have considerable experience with almost this exact frontend and backend stack. We wouldn't need to introduce React Native or learn an entirely new mobile development ecosystem.

## 5\. The biggest advantage

Our entire deployment workflow becomes\:

```text
Push code → CI/CD → Deploy → PWA receives update
```

No native compilation, no certificates, no TestFlight, no device provisioning and no weekly re-signing.

We also get a fully functional desktop application to use while working, from the same codebase.

If we ever decide to release a native application, we can explore wrapping the existing web application with Capacitor, retaining most of our frontend code.

**My recommendation: Let's finalize a mobile-first PWA as the platform.** We can spend our engineering effort on the actual differentiator — the research engine, content quality, personalization and learning experience — instead of fighting iOS distribution restrictions.

---

# Part V — Whole-product roadmap (original MVP planning response, high-level roadmap only)

Absolutely. We've discussed a fairly ambitious product, but building everything together would make it difficult to validate whether the core experience is actually useful.

I think we should build this in **five phases**, with each phase delivering an independently usable product.

# 1\. High-level product roadmap

1. **MVP — Personal daily learning**
   
   (Current focus)
   
   Personalized daily editions, source discovery, concise lessons and basic knowledge recall.
2. **Intelligent learning**
   
   Progressive learning paths, adaptive difficulty, spaced repetition and knowledge tracking.
3. **Personal research engine**
   
   Advanced source integrations, automated discovery, interest profiling and stronger research capabilities.
4. **Immersive learning**
   
   Interactive visualizations, audio lessons, practical exercises and AI tutoring.
5. **Personal knowledge system**
   
   Knowledge graphs, cross-domain connections and an AI assistant that understands everything you have learned.

---

# Part VI — Initial content/source requirements and hybrid learning (historical MVP refinement)

Agreed. Let's narrow the MVP to a **personalized daily learning and discovery application**, rather than trying to build an entire knowledge management system.

# 1\. MVP scope

We will focus on four information sources.

**X**

Interesting threads, engineering insights, discussions and linked articles.

**Substack**

Long-form writing, newsletters and expert perspectives.

**Research papers**

Scientific discoveries, technical research and emerging ideas.

**Blogs and articles**

Engineering blogs, educational content and in-depth explanations.

For X, we retain our no-paid-API constraint: user-shared posts, account archive imports and publicly indexed discoveries, rather than automated access to the exact For You feed.

# 2\. User preferences

I would make preferences primarily **natural-language driven**, rather than making users fill out a lengthy configuration form.

# What would you like to learn?

I want to stay updated with the latest developments in AI agents and software engineering.

I also want to progressively understand astrophysics, database internals and psychology.

Avoid generic productivity advice. I prefer technical explanations, original research and practical examples.

The application interprets your preferences into learning interests.

---

**AI engineering**

(Stay updated)

**Database internals**

(Learn)

**Astrophysics**

(Learn)

**Psychology**

(Explore)

Users can additionally specify\:

| Preference | Example |
|--------|--------|
| Topics | Distributed systems, AI, history |
| Expertise | Beginner, intermediate, advanced |
| Learning objective | Understand database internals deeply |
| Preferred authors | Specific Substack writers or researchers |
| Preferred sources | Engineering blogs, research papers |
| Exclusions | No generic motivational content |
| Reading duration | 10, 15 or 30 minutes daily |
| Delivery schedule | Every morning at 8 AM |

All these preferences should be editable whenever the user wants.

# 3\. Hybrid learning experience

I would divide content into three categories.

| Category | Purpose | Example |
|--------|--------|--------|
| **Learn** | Develop fundamental understanding | How MVCC works in PostgreSQL |
| **Discover** | Stay updated with developments | A new approach to AI agent verification |
| **Explore** | Discover unexpected knowledge | Why humans experience cognitive biases |

The distinction matters because not every piece of useful knowledge is recent.

An exceptional article written in 2015 might be more valuable for learning databases than ten articles published yesterday.

Our engine needs to balance **relevance, educational value and freshness**, rather than always prioritizing new content.

# 4\. The daily edition

Here is what I envision as the actual core application experience.

YOUR DAILY EDITION

# Stay curious.

4 reads · 15 minutes

> [Original image carousel unavailable in the exported conversation: editorial illustration database storage internals interconnected data blocks elegant blue 3d artwork.]

LEARN · ENGINEERING BLOG · 5 MIN

## Why modern databases use write-ahead logging

Understand how databases recover after unexpected crashes without losing committed transactions.

Source-grounded concept explainer

> [Original image carousel unavailable in the exported conversation: abstract AI autonomous coding agents editorial computer science visualization.]

DISCOVER · X · 3 MIN

**Beyond unit tests: Verifying autonomous coding agents**

---

> [Original image carousel unavailable in the exported conversation: astronomical visualization rotating black hole gravitational curved spacetime.]

LEARN · RESEARCH · 4 MIN

**How rotating black holes distort spacetime**

---

> [Original image carousel unavailable in the exported conversation: editorial illustration human psychology curiosity abstract brain warm cream minimalist artwork.]

EXPLORE · SUBSTACK · 3 MIN

**Why curiosity changes how we learn**

Illustrative content, not an actual researched edition.

The engine determines the number and depth of articles based on the user's time budget.

We shouldn't enforce an equal number of articles from each source. If there is nothing valuable on X today, we shouldn't include an X post merely to fill a quota.

# 5\. What happens when the user opens an article?

I think every article should follow a consistent structure\:

1. **The core idea** — What is this about?
2. **The explanation** — Understand it without unnecessary jargon.
3. **Examples** — How does it work in practice?
4. **Why it matters** — Why should I know this?
5. **Key takeaways** — What should I remember?
6. **Original sources** — Where can I learn more?

The structure can adapt depending on whether we're explaining a fundamental concept, summarizing a research paper or presenting an opinion piece.

Importantly, we don't simply summarize the original source. We can research its underlying concepts and provide additional context when needed.

# 6\. Core research pipeline

For the MVP, I would implement the following\:

1. **Read user preferences**
   
   Understand interests, recent feedback, expertise and previously consumed content.
2. **Discover candidate content**
   
   Gather relevant material from our four supported content sources.
3. **Rank candidates**
   
   Evaluate relevance, credibility, novelty and educational value.
4. **Select learning material**
   
   Choose an appropriate mix of progressive learning and fresh discoveries.
5. **Research and synthesize**
   
   Generate meaningful explanations supported by original sources.
6. **Verify**
   
   Check claims, citations and repetition against previously delivered content.
7. **Publish daily edition**
   
   Store the generated content and notify the user.

# 7\. Final proposed MVP requirements

(In scope)

- Mobile-first installable PWA.
- Basic authentication.
- Natural-language user preferences.
- Topic and source management.
- Four supported content sources.
- Scheduled nightly research.
- Personalized daily editions.
- Rich article reading experience.
- Source citations and attribution.
- Saved articles and edition history.
- Share links through an iPhone Shortcut.
- Relevance and difficulty feedback.
- Basic recall questions.
- Daily push notifications.

(Out of scope)

- Advanced knowledge graphs.
- Fully adaptive curricula.
- Sophisticated spaced-repetition algorithms.
- AI-generated podcasts.
- Interactive simulations.
- Full conversational AI tutor.
- Social features and gamification.
- Paid subscriptions.
- Full automated X feed access.

---

# 8\. The next decision we should make

I think the most important remaining question is **how much control the user should have over the content delivered every day**\.

**Fully autonomous**

Users specify their interests once, and the engine independently discovers and selects everything they should learn.

**User-curated**

Users specify particular topics, publications, articles or authors to follow. The engine operates primarily within these boundaries.

**Hybrid — Recommended**

Users control their interests and preferred sources, but the engine is free to discover valuable content outside them.

I would favor the hybrid approach. If you follow a particular engineering author, the application should monitor their available writing, but it should also be able to discover a brilliant article written by someone you've never heard of.

**We want the AI to be your personal editor, not merely an obedient RSS reader.**

---

# Part VII — Complete seven-layer whole-app architectural blueprint

Let's forget about implementation phases for now and design the **complete product as an ecosystem of interconnected engines, agents and application services**\.

The way I see it, we're building a **Personal Knowledge Intelligence System**, where the mobile application is only the interface to a much larger intelligent backend.

Every engine has a different responsibility: deciding what to learn, discovering information, researching it, teaching it, and making sure the knowledge is retained.

# 1\. Complete system architecture

Conceptual architecture. These are logical boundaries, not necessarily independently deployed microservices.

# Layer 1: User intelligence

This layer understands the person using the application.

## 1\. User Preference Engine

**Responsibility\:** Understand what the user wants to learn and how they want to learn it.

It maintains\:

- Explicit interests.
- Learning goals.
- Subject-specific expertise.
- Preferred authors and sources.
- Likes, dislikes and exclusions.
- Preferred content formats.
- Available learning time.
- Delivery schedule.
- Breadth versus depth preferences.

### Agents

| Agent | Responsibility |
|--------|--------|
| Preference Interpreter | Converts natural-language preferences into structured information |
| Interest Expansion Agent | Discovers related interests from the user's stated preferences |
| Preference Reconciliation Agent | Resolves changing or conflicting preferences |

For example, if you say you want to learn more about AI verification, it identifies adjacent topics such as property-based testing, architectural invariants, agent observability and evaluation frameworks.

## 2\. Behaviour Intelligence Engine

**Responsibility\:** Understand what the user actually finds valuable, as opposed to what they explicitly say they like.

Signals include\:

- Articles completed or skipped.
- Topics revisited.
- Follow-up questions.
- Saved content.
- Reading depth.
- Feedback.
- Assessment performance.

It should distinguish between genuine interest and incidental engagement. Spending a long time on an article doesn't necessarily mean you found it useful.

### Agents

- Behaviour Analysis Agent.
- Interest Inference Agent.
- Engagement Pattern Agent.

## 3\. User Knowledge Profile

**Responsibility\:** Maintain a personalized model of what the user knows.

For every concept, it tracks\:

- Prior exposure.
- Estimated understanding.
- Demonstrated recall.
- Practical application ability.
- Misconceptions.
- Prerequisite gaps.
- Last interaction.

This is fundamentally different from the preference engine.

**Preference engine\:** What do you want to know?

**Knowledge profile\:** What do you already know?

# Layer 2: Discovery and planning

This layer determines where to look and what is worth investigating.

## 4\. Source Ingestion Engine

**Responsibility\:** Collect relevant information from external sources.

### Subsystems

- Source connectors.
- Scheduled and incremental synchronization.
- Document parsing.
- Metadata extraction.
- Content normalization.
- Duplicate detection.
- Source access and permission management.
- Document storage.

This is predominantly an engineering service, not an AI agent. Agents may help with parsing or classification, but fetching and synchronization should remain deterministic.

## 5\. Source Intelligence Engine

**Responsibility\:** Determine which sources are worth monitoring.

Instead of maintaining an entirely static list of blogs and publications, the system develops source-specific knowledge.

For each source, it tracks\:

- Primary areas of expertise.
- Historical content quality.
- Credibility.
- Originality.
- Relevance to different users.
- Publishing frequency.
- Relationship to other sources.

### Agents

| Agent | Responsibility |
|--------|--------|
| Source Discovery Agent | Finds new authors, publications and repositories |
| Source Evaluation Agent | Assesses credibility and historical usefulness |
| Source Relationship Agent | Identifies connected writers, researchers and communities |

For instance, while reading an article by a distributed systems engineer, it might discover their personal blog, research papers and other authors they frequently reference.

## 6\. Exploration Engine

**Responsibility\:** Find valuable knowledge outside the user's explicit interests.

This is the curiosity and serendipity component of the application.

It explores\:

- Adjacent subjects.
- Emerging topics.
- Surprising intellectual connections.
- Historically significant ideas.
- Unfamiliar authors and disciplines.
- Alternative perspectives.

### Agents

- Curiosity Agent.
- Adjacent Topic Discovery Agent.
- Emerging Trends Agent.
- Cross-Domain Discovery Agent.

Example: Your interest in database consistency might lead to an exploration of fault tolerance in spacecraft, biological systems or distributed decision-making.

## 7\. Learning Planning Engine

**Responsibility\:** Decide what the user should learn next.

Unlike the exploration engine, the learning planner is deliberate and goal-oriented.

It manages\:

- Learning objectives.
- Concept sequencing.
- Prerequisite relationships.
- Knowledge gaps.
- Difficulty progression.
- Learning continuity.
- Daily learning budgets.

### Agents

- Curriculum Planner.
- Knowledge Gap Analysis Agent.
- Prerequisite Analysis Agent.
- Daily Learning Planner.

## Example learning progression

1. Write-ahead logging
2. Crash recovery
3. Transaction isolation
4. MVCC
5. Distributed transactions

The planner can determine what should come next based on demonstrated understanding, rather than a fixed schedule.

# Layer 3: Research and curation

This layer turns potentially interesting information into valuable learning material.

## 8\. Ranking Engine

**Responsibility\:** Score and prioritize candidate content.

An overnight ingestion cycle might discover hundreds or thousands of potentially interesting items. We need to identify the few worth the user's time.

The ranker considers\:

| Signal | Purpose |
|--------|--------|
| Relevance | Alignment with interests |
| Novelty | Whether the user already knows it |
| Educational value | Potential improvement in understanding |
| Credibility | Quality of source and evidence |
| Freshness | Timeliness of information |
| Difficulty | Alignment with expertise |
| Practical applicability | Usefulness in real-world situations |
| Learning continuity | Connection with previous lessons |
| Diversity | Avoiding overly repetitive recommendations |

I would internally separate this into three rankers\:

- **Source ranker\:** Which sources are valuable?
- **Candidate ranker\:** Which individual pieces of content warrant investment in research?
- **Personalized lesson ranker\:** Which completed lessons are most useful for this particular user?

Ranking could combine embeddings, deterministic heuristics, reranking models and LLM-based judgment. It does not need to be entirely agentic.

## 9\. Research Engine

**Responsibility\:** Investigate concepts and claims in depth.

This is one of the most important agentic systems.

Suppose the discovery engine finds an interesting X post about a new software architecture.

The research engine should\:

1. Extract the underlying subject.
2. Locate the original references.
3. Find related research and supporting articles.
4. Investigate conflicting evidence.
5. Understand the technical details.
6. Identify limitations.
7. Produce a structured research brief.

### Agents

| Agent | Responsibility |
|--------|--------|
| Research Planner | Decomposes a topic into research questions |
| Web Research Agent | Discovers relevant web material |
| Academic Research Agent | Investigates research papers |
| Technical Research Agent | Examines documentation, repositories and engineering blogs |
| Comparative Research Agent | Compares differing approaches and perspectives |
| Research Synthesis Agent | Combines findings into a coherent research brief |

The research engine produces knowledge and evidence, not necessarily polished user-facing articles.

## 10\. Curator Engine

**Responsibility\:** Decide what is worth presenting and how it should be presented.

The ranker tells us what scored highly. The curator makes editorial decisions.

For example, five articles about the same new AI framework might all score highly, but the curator decides to combine them into one comprehensive lesson.

### Agents

- Content Selection Agent.
- Duplicate and Overlap Analysis Agent.
- Narrative Planning Agent.
- Learning Value Agent.
- Content Format Selection Agent.

### Responsibilities

- Promote exceptional original articles.
- Combine complementary sources.
- Remove repetitive information.
- Choose between a summary, original lesson or recommended reading.
- Maintain topic diversity.
- Balance foundational knowledge and recent developments.

## 11\. Knowledge Extraction Engine

**Responsibility\:** Extract structured knowledge from unstructured content.

Every researched document can contain\:

- Concepts.
- Definitions.
- Claims.
- Arguments.
- Evidence.
- Examples.
- Relationships.
- Open questions.
- Contradictions.

For example\:

Source article

**Understanding database replication**

---

Extracted concepts

(Replication lag) (Leader election) (Quorum) (Failover) (Consistency)

Extracted relationship

Synchronous replication can reduce certain data-loss risks, but may introduce additional write latency.

Related prerequisite

Understanding distributed network failures.

The extracted information becomes reusable knowledge for future lessons, reviews and connections.

### Agents

- Concept Extraction Agent.
- Claim Extraction Agent.
- Relationship Extraction Agent.
- Knowledge Entity Resolution Agent.

# Layer 4: Content intelligence

This layer converts researched knowledge into an enjoyable and effective learning experience.

## 12\. Content Generation Engine

**Responsibility\:** Produce the actual material consumed by users.

I would create specialized content generation agents rather than one universal article generator.

| Agent | Output |
|--------|--------|
| Concept Explainer | Educational explanations |
| Research Paper Explainer | Methods, findings and limitations |
| Article Summarizer | Source-grounded summaries |
| Technical Writer | Deep technical articles |
| Comparative Writer | Comparisons between different approaches |
| Case Study Agent | Real-world examples |
| Storytelling Agent | Narrative-based explanations |
| Analogy Agent | Accessible mental models |
| Audio Script Agent | Listening-friendly lessons |

The content generation engine should receive the research brief, user expertise, learning objective and selected content format.

## 13\. Visualization and Interactive Learning Engine

**Responsibility\:** Make knowledge visual and interactive where it genuinely improves understanding.

> [Original image carousel unavailable in the exported conversation: educational interactive visualization database B tree nodes branching algorithm.]

**Interactive simulations**

Explore how complex mechanisms behave.

> [Original image carousel unavailable in the exported conversation: scientific educational visualization gravitational curvature spacetime grid.]

**Visual explanations**

Understand spatial or abstract concepts.

> [Original image carousel unavailable in the exported conversation: diagram visual explanation distributed systems message flows sequence processes.]

**Technical diagrams**

Understand architectures and processes.

> [Original image carousel unavailable in the exported conversation: minimal editorial scientific data comparison visualization charts infographic.]

**Data visualization**

Interpret evidence and comparisons.

### Agents

- Diagram Generation Agent.
- Interactive Simulation Agent.
- Illustration Agent.
- Data Visualization Agent.
- Visual Accuracy Verification Agent.

## 14\. Content Verification Engine

**Responsibility\:** Ensure the generated content is trustworthy.

This is the equivalent of a verification system for our entire research and teaching pipeline.

### Agents

- Fact-Checking Agent.
- Citation Verification Agent.
- Contradiction Detection Agent.
- Technical Accuracy Agent.
- Research Interpretation Agent.
- Originality and Attribution Agent.

### Verification dimensions

- Does the cited source exist?
- Does the cited source support the claim?
- Are examples technically correct?
- Have limitations been removed?
- Are opinions presented as facts?
- Is the content unnecessarily repetitive?
- Is the selected content appropriate for the user's level?
- Are there unsupported AI-generated statements?

The final verifier should be sufficiently independent from the generator. Where possible, use deterministic checks and external evidence alongside AI evaluations.

## 15\. Editorial Engine

**Responsibility\:** Ensure the entire reading experience feels coherent, intentional and polished.

This engine handles\:

- Tone.
- Readability.
- Article structure.
- Content length.
- Terminology consistency.
- Removal of filler.
- Learning flow.
- Formatting.
- Accessibility.

The verification engine checks whether the material is **correct**\.

The editorial engine checks whether the material is **worth reading**\.

# Layer 5: Learning and retention

This layer ensures the application is more than an information delivery system.

## 16\. Assessment Engine

**Responsibility\:** Determine whether the user understands the material.

### Agents

- Question Generation Agent.
- Practical Scenario Agent.
- Answer Evaluation Agent.
- Misconception Detection Agent.
- Difficulty Calibration Agent.

It supports multiple assessment types\:

- Quick recall.
- Multiple choice.
- Open-ended explanations.
- Practical scenarios.
- Predict-the-outcome exercises.
- Compare-and-contrast questions.
- Interactive problem-solving.

For software engineering, practical application questions should be given more weight than trivia.

## 17\. Memory and Retention Engine

**Responsibility\:** Help the user retain learned information.

It manages\:

- Spaced repetition.
- Review scheduling.
- Estimated recall strength.
- Forgetting patterns.
- Review prioritization.
- Revision budgets.

I would avoid depending on an LLM for scheduling every review. A deterministic scheduling algorithm informed by assessment outcomes should handle most of this.

## 18\. Knowledge Graph Engine

**Responsibility\:** Maintain relationships between everything the user has learned.

Conceptual relationships spanning multiple interests.

### Agents

- Concept Linking Agent.
- Cross-Domain Connection Agent.
- Knowledge Gap Discovery Agent.
- Knowledge Consolidation Agent.

There are actually two graphs worth maintaining\:

- **Global knowledge graph\:** Relationships between concepts, regardless of user.
- **Personal knowledge graph\:** The subset the user has encountered, understood or explored.

## 19\. AI Tutor Engine

**Responsibility\:** Provide personalized, on-demand learning assistance.

Users should be able to ask\:

- Explain this differently.
- Give me a more technical example.
- How does this relate to what I learned last week?
- Challenge my understanding.
- Teach me the prerequisites.
- What are the disadvantages of this approach?

Unlike a generic chatbot, the tutor has access to the user's learning history, previous mistakes, relevant sources and knowledge profile.

### Agents

- Conversational Tutor.
- Socratic Tutor.
- Adaptive Explanation Agent.
- Practical Exercise Agent.

# Layer 6: Delivery and experience

## 20\. Daily Edition Composer

**Responsibility\:** Assemble the final daily learning experience.

The composer receives curated and verified learning material from all upstream engines.

It balances\:

- Learning objectives.
- Discovery opportunities.
- Current research.
- Review requirements.
- Topic diversity.
- Available reading time.
- Content difficulty.
- Previous editions.

This is essentially the editor-in-chief of the user's daily personalized magazine.

It is distinct from both the ranker and curator because it optimizes the **complete learning session**, rather than an individual piece of content.

## 21\. Delivery Engine

**Responsibility\:** Make the content available to the user at the appropriate time and through the appropriate channel.

Supports\:

- PWA daily editions.
- Push notifications.
- Email digests.
- Audio editions.
- Weekly recaps.
- Offline reading.
- Scheduled delivery.

The delivery engine is primarily a deterministic application service.

## 22\. Feedback Engine

**Responsibility\:** Convert every meaningful user interaction into useful signals for the rest of the application.

Feedback affects multiple engines simultaneously.

For example, marking an article as **Too basic** influences the knowledge profile, difficulty calibration, future content ranking and generation prompts.

---

# Layer 7: System control and infrastructure

These are not user-facing features, but they keep the intelligent systems functioning reliably.

## 23\. Orchestration Engine

**Responsibility\:** Coordinate all engines and agents.

- Workflow execution.
- Agent scheduling.
- Parallel research tasks.
- Job dependencies.
- Retries and checkpoints.
- Human approval where necessary.
- Timeouts.
- Idempotency.
- Partial failure handling.

Think of this as the control plane of the entire system.

## 24\. AI Gateway and Resource Management

**Responsibility\:** Manage how the system uses AI models and computational resources.

- Model selection and routing.
- Local versus hosted models.
- Token budgets.
- Research budgets.
- Prompt versioning.
- Structured outputs.
- Caching.
- Rate limits.
- Cost tracking.
- Model fallback.

Not every task requires a capable reasoning model. Classification, metadata extraction and simple ranking can use cheaper models or conventional algorithms.

## 25\. Evaluation and Observability Engine

**Responsibility\:** Continuously measure whether our systems are actually performing well.

| Engine | Evaluation metrics |
|--------|--------|
| Discovery | Relevant content discovery rate |
| Source intelligence | Source quality and useful discovery yield |
| Research | Evidence coverage and research accuracy |
| Ranker | Recommendation relevance |
| Curator | Redundancy and topic diversity |
| Generation | Content clarity and educational usefulness |
| Verification | Unsupported claim and citation error rates |
| Learning | Delayed recall and application performance |
| Delivery | Successful and timely edition generation |
| System | Cost, latency, failure rates and throughput |

Given your interest in agent verification, I'd treat this as a first-class architectural component rather than something added later.

## 26\. Data, Privacy and Security

The system also needs foundational services for\:

- Authentication and authorization.
- User data isolation.
- Source credentials and access permissions.
- Document provenance.
- Data retention and deletion.
- Content licensing and attribution.
- Protection against prompt injection in external articles.
- Secure storage.
- Knowledge and document versioning.

---

# 2\. How everything works together

An example of a complete overnight execution\:

1. **Understand the learner**
   
   Preference Engine + Knowledge Profile
2. **Identify learning opportunities**
   
   Learning Planner + Exploration Engine
3. **Discover candidate material**
   
   Source Ingestion + Source Intelligence
4. **Filter and prioritize**
   
   Candidate Ranking Engine
5. **Investigate selected subjects**
   
   Research Engine
6. **Extract knowledge and select formats**
   
   Knowledge Extraction + Curator
7. **Create educational material**
   
   Content Generation + Visualization
8. **Validate and polish**
   
   Verification + Editorial
9. **Prepare learning and revision session**
   
   Assessment + Memory Engine
10. **Assemble and deliver**
    
    Edition Composer + Delivery Engine
11. **Observe and improve**
    
    Feedback + Knowledge Profile

In practice, these steps can execute concurrently, with conditional branches and verification-driven retries rather than as a strictly sequential pipeline.

# 3\. Main user-facing application sections

All of those backend engines eventually power a relatively simple frontend.

| Application section | Purpose |
|--------|--------|
| **Today** | Daily personalized learning edition |
| **Discover** | Find interesting knowledge and recent discoveries |
| **Learn** | Progressive learning journeys |
| **My Interests** | Manage goals, preferences and expertise |
| **Sources** | Manage publications, authors and content integrations |
| **Inbox** | Imported links and saved items awaiting processing |
| **Review** | Active recall and memory reinforcement |
| **Knowledge Map** | Visualize understanding and knowledge gaps |
| **Library** | Saved articles, highlights and previous editions |
| **AI Tutor** | Ask questions and explore knowledge interactively |
| **Insights** | Learning progress and retention analytics |
| **Settings** | Delivery preferences, privacy and integrations |

These need not all become separate navigation tabs. Several can be grouped into larger application sections.

# 4\. One important architectural distinction

I would **not** implement all 26 components as AI agents or microservices.

There are three different categories of components\:

| Type | Examples |
|--------|--------|
| **Deterministic services** | Ingestion, storage, scheduling, notifications, review scheduling |
| **Intelligence engines** | Ranking, personalization, knowledge graphs, recommendations |
| **Autonomous agents** | Research, exploration, tutoring, synthesis, content verification |

Agents are most useful when the exact path to completing a task cannot be predicted beforehand.

For example, researching a new subject requires iterative decisions about what to investigate next. Sending a notification does not.

My recommendation is to design clear logical boundaries between these components, then initially implement them as modules within a smaller number of deployable services.

Ultimately, the entire product revolves around six core capabilities\:

This would be the architectural blueprint for our full product. We can subsequently take **each engine independently**, define its responsibilities, inputs, outputs, internal workflows, agents, data models and evaluation criteria, and then decide the appropriate implementation order.

---

# Appendix — Diagram transcriptions from the source prose

These diagrams are newly transcribed from the explicit numbered sequences and architecture descriptions above. They are **not** the original rendered diagrams.

## Overnight research and delivery pipeline (Part I, section 6)

```mermaid
flowchart TD
    A["Learning planner"] --> B["Research planner"]
    B --> C["Research and discovery"]
    C --> D["Content ranking"]
    D --> E["Content generation"]
    E --> F["Verification"]
    F --> G["Edition assembly"]
    G --> H["Delivery"]
```

## Revised technical architecture (Part IV, section 4)

```mermaid
flowchart TD
    A["React + Vite PWA<br/>iPhone · Desktop · Android"] --> B["TypeScript Backend API"]
    B --> C["Discovery engine"]
    B --> D["Learning engine"]
    B --> E["PostgreSQL + Job Queue"]
    C --> E
    D --> E
```

## Complete seven-layer architecture (Part VII, section 1)

```mermaid
flowchart TD
    L1["Layer 1: User intelligence<br/>1. User Preference Engine<br/>2. Behaviour Intelligence Engine<br/>3. User Knowledge Profile"]
    L2["Layer 2: Discovery and planning<br/>4. Source Ingestion Engine<br/>5. Source Intelligence Engine<br/>6. Exploration Engine<br/>7. Learning Planning Engine"]
    L3["Layer 3: Research and curation<br/>8. Ranking Engine<br/>9. Research Engine<br/>10. Curator Engine<br/>11. Knowledge Extraction Engine"]
    L4["Layer 4: Content intelligence<br/>12. Content Generation Engine<br/>13. Visualization and Interactive Learning Engine<br/>14. Content Verification Engine<br/>15. Editorial Engine"]
    L5["Layer 5: Learning and retention<br/>16. Assessment Engine<br/>17. Memory and Retention Engine<br/>18. Knowledge Graph Engine<br/>19. AI Tutor Engine"]
    L6["Layer 6: Delivery and experience<br/>20. Daily Edition Composer<br/>21. Delivery Engine<br/>22. Feedback Engine"]
    L7["Layer 7: System control and infrastructure<br/>23. Orchestration Engine<br/>24. AI Gateway and Resource Management<br/>25. Evaluation and Observability Engine<br/>26. Data, Privacy and Security"]
    L1 --> L2 --> L3 --> L4 --> L5 --> L6
    L6 -. feedback .-> L1
    L7 -. supports .-> L1
    L7 -. supports .-> L2
    L7 -. supports .-> L3
    L7 -. supports .-> L4
    L7 -. supports .-> L5
    L7 -. supports .-> L6
```
