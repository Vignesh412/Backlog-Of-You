# The Backlog of You

## Product documentation

**Product category:** Intention closure engine  
**Primary promise:** Stop managing your backlog. Start closing it.  
**Version documented:** Current GitHub MVP, August 2026
**Repository:** [Vignesh412/Backlog-Of-You](https://github.com/Vignesh412/Backlog-Of-You)

---

## 1. Product overview

People save articles, videos, papers, repositories, tutorials, and notes because they intend to do something with them later. Over time, the saved resources become a backlog and the original purpose becomes difficult to see.

The Backlog of You treats those resources as evidence of unfinished intentions.

Instead of asking users to organize or consume every saved item, the product answers:

1. What was I trying to accomplish?
2. Which saved resources belong to that intention?
3. What would make the intention feel complete?
4. What do I already have enough support for?
5. What still requires a decision, understanding, artifact, or action?
6. Which resources provide the shortest useful path forward?
7. Which saved resources can safely wait?
8. When might the user be ready to close the loop?

The primary object in the product is an **intention**, not a bookmark.

---

## 2. Product positioning

### Core proposition

> You did not save 47 links. You left a smaller number of intentions unfinished.

The Backlog of You identifies those intentions, defines what “done” could mean, and turns a large collection of resources into a small, actionable path.

### The product is not

- A bookmark manager
- A reading queue
- A task manager
- A generic AI summarizer
- A chat-with-PDF application
- A Zotero or Readwise replacement
- A separate YouTube, GitHub, or research application

Resource formats matter during ingestion and analysis, but they do not define the product navigation. A video, paper, article, and repository can all support the same intention.

### Product personality

The experience should feel calm, reflective, and non-judgmental.

The product does not punish unfinished work, manufacture urgency, or automatically declare a goal complete. It recommends a path and leaves closure under human control.

---

## 3. Target users

The current product is designed for people who repeatedly save material because they want to:

- Learn a subject
- Research a question
- Compare approaches
- Try a tool
- Build something
- Make a technical decision

Typical users include students, researchers, engineers, technical professionals, and self-directed learners.

---

## 4. Product model

### Intention

An intention represents what the user was trying to accomplish.

Each intention contains:

- A title
- An inferred purpose
- A confidence level
- A set of completion criteria
- Related saved resources
- A status: active, completed, or consciously released

### Completion criterion

A completion criterion describes one condition that would make the intention feel complete. Criteria use four consumer-facing action types:

| Type | Meaning | Completion interaction |
|---|---|---|
| Learn | Understand something | “I understand this” |
| Decide | Make and record a choice | “I made my choice” |
| Make | Create an artifact | “I created this” |
| Do | Perform or run something | “Mark run completed” |

A criterion can be missing, partially covered, covered, or uncertain.

### Resource

A resource is something the user saved that may help complete one or more criteria. Supported resource types include:

- Articles
- YouTube videos
- GitHub repositories
- Datasets
- Research papers and PDFs
- Pasted text or notes
- General URLs

Resources retain their original clickable links.

### Contribution

A contribution connects a resource to a completion criterion. It records:

- Which criterion the resource helps
- Whether support is strong, partial, or weak
- Confidence
- The evidence behind the relationship
- The smallest useful action the user can take
- Estimated time

### Closure path

The closure path is the smallest useful set of actions that addresses the criteria still open.

The current optimizer selects actions according to:

- Criteria the user has not completed
- Whether a resource can actually finish the relevant action type
- Contribution strength and confidence
- Estimated time
- The time budget selected by the user

The path is not simply a relevance ranking. A useful article cannot complete a “Do” criterion unless it provides an action the user can actually perform.

---

## 5. Primary navigation

### Today

Shows a small number of active intentions worth returning to now. Each card presents the next meaningful step rather than the entire resource backlog.

### Intentions

Shows all active intentions, their resources, coverage, remaining gaps, and shortest known path.

### Inbox

Contains resources that cannot yet be assigned to an intention confidently. The product abstains instead of forcing an unclear save into the wrong place.

### Closed

Contains intentions the user completed or consciously released.

Reopening an intention returns the user to Today. Previous recorded choices and completion details remain attached to the intention.

### Add

Supports ingestion of saved material. The ingestion method is secondary; after import, resources are organized around intentions rather than source type.

---

## 6. Core user journey

### Step 1: Add or import resources

The user adds URLs, GitHub repositories, YouTube links, PDFs, papers, bookmarks, or pasted text.

### Step 2: Infer the unfinished intention

The product groups related resources and proposes what the user may have been trying to accomplish. Low-confidence resources remain in Inbox.

### Step 3: Define what “done” means

The intention is expressed as a short purpose and a set of Learn, Decide, Make, and Do criteria.

The product presents these as a proposal. The user remains in control of coverage and closure.

### Step 4: Map resources to criteria

The system determines which resources support each criterion and preserves the supporting evidence. For ingested papers, this can include the relevant section, page, and passage.

### Step 5: Generate the shortest useful path

The user can choose a time budget such as 15, 30, or 60 minutes, or request the complete path. The plan changes according to the available time.

Every recommended card communicates:

- Where to go
- What to do
- What it finishes
- What else it helps explain
- How long it should take

### Step 6: Record meaningful completion

Completion reflects the action type:

- Learn records confirmed understanding.
- Decide asks what the user chose.
- Make asks what the user created.
- Do records that the action or run was completed.

Recorded decisions and artifacts appear directly beneath the related criterion.

### Step 7: Close the loop

When all proposed criteria have been covered, the product says **“You may be done.”**

Closure is not automatic. The user explicitly chooses **“Close this loop.”**

---

## 7. Personalized memory with Mem0

Mem0 stores durable user context that can remain useful beyond one browser session.

The product currently remembers:

- Decisions the user made
- Artifacts the user created
- Concepts the user confirmed they understand
- Actions or runs the user completed

Each memory can include the user, intention, criterion, and originating resource.

When an intention opens, the application recalls relevant memories. If a reopened intention contains work the user previously completed, the UI offers:

> **Keep previous progress**

The previous details are shown for review first. The user can keep them or record a different choice. This keeps personalization transparent; Mem0 does not silently declare criteria complete.

### Data ownership boundary

- **PostgreSQL** is the source of truth for papers, chunks, embeddings, claims, comparisons, and research evidence.
- **Local intention state** stores immediate intention progress and completion notes for the current MVP.
- **Mem0** stores durable personal context used to avoid unnecessary repetition.

Mem0 does not replace the application database and does not store the paper evidence corpus.

---

## 8. Research evidence and RAG

The research pipeline is designed to provide evidence, not unsupported summaries.

### Architecture

```mermaid
flowchart TD
    A["Inputs: YouTube, GitHub, PDFs, articles, URLs"] --> B["Ingestion"]
    B --> C["Parse, section, chunk, and embed"]
    C --> D["PostgreSQL evidence store"]
    D --> E["Retrieval and verification pipeline"]
    E --> F["Evidence-backed resource contributions"]
    F --> G["Intention and completion-criteria reasoning"]
    G --> H["Minimum-path optimizer"]
    H --> I["Backlog consumer experience"]
    I <--> J["Mem0 progress memory"]
```

LlamaParse participates in PDF parsing. Mem0 remains outside the research evidence store and supplies recalled personal progress to the consumer experience.

### PDF ingestion

1. A PDF is uploaded.
2. LlamaParse extracts page-preserved Markdown when configured.
3. A local parser is used as a fallback if cloud parsing is unavailable.
4. Pages are divided into sections using detected research headings.
5. Each section is split on sentence boundaries into chunks targeting approximately 260 words, with a maximum of 420 words.
6. The section heading is prepended to the chunk text before embedding.
7. Chunks, page references, section metadata, text, and embeddings are persisted.

### Embedding and vector storage

The API server embeds chunks with OpenAI `text-embedding-3-small`:

- Embedding size: 768 dimensions
- Batch size: up to 64 chunks per request
- Embedded input: section heading followed by the chunk text
- Query embedding: generated with the same model and dimensions

Embeddings are currently stored as numeric arrays in a PostgreSQL `JSONB` column. Retrieval loads the stored candidates, applies optional paper and section filters, calculates cosine similarity in application code, sorts the results, and returns the top matches.

This is real embedding-based retrieval, but it is not currently backed by a PostgreSQL `pgvector` column or approximate-nearest-neighbour index. Native vector storage and indexing are scaling improvements, not completed MVP capabilities.

### Retrieval and analysis

The current architecture supports:

- OpenAI `text-embedding-3-small` embeddings
- Persistent PostgreSQL `JSONB` embedding storage
- Application-level cosine similarity retrieval
- Paper and section metadata filters
- Query decomposition
- Structured claim extraction
- Claim-to-evidence matching
- Citation verification
- Supported, partially supported, unsupported, and contradicted states
- Suppression of unsupported claims
- Cross-paper overlap and condition-aware contradiction analysis
- Evidence-gated reading recommendations
- Abstention when verified evidence is insufficient

### Role of LlamaIndex and LlamaCloud

The current integration uses the `@llamaindex/llama-cloud` client to access LlamaParse for PDF extraction with page preservation. The application’s own research pipeline performs section detection, chunking, OpenAI embedding, cosine retrieval, claim analysis, verification, and persistence.

The current MVP should therefore not claim that LlamaIndex itself owns the retrieval or indexing layer. Its implemented role is LlamaCloud/LlamaParse document parsing.

### Consumer presentation

The consumer UI should not advertise “RAG evaluation,” “internal retrieval,” “compression,” or other implementation terminology as product features.

Instead, it should answer natural questions:

- What can help me understand this?
- What can help me choose?
- What can help me make this?
- What can I actually run?
- Why can this resource wait?
- What evidence supports this recommendation?

Developer-only APIs may expose technical evaluation details without placing them in the primary consumer flow.

---

## 9. Recommendation and trust principles

### Evidence before confidence

Coverage claims should be explainable. A user should be able to see which resource and passage support a criterion.

### Action-type correctness

Resources must match the kind of completion required. Reading can create understanding, but it does not prove that a dataset was created or an evaluation was run.

### Specific skip explanations

Resources that can wait should receive specific reasons. The product should explain what the resource contributes, which selected resource covers the same immediate need, and when the skipped resource might still become useful.

### Abstention

When assignment, evidence, or completion is unclear, the system should say so. Inbox, uncertain states, and evidence insufficiency are intentional trust features.

### Human-controlled closure

The product can say that the proposed path is complete. Only the user can decide that the intention itself is complete.

---

## 10. Important interface states

### No active intentions

Offer a calm starting point for adding resources or creating an intention. Avoid implying failure or inactivity.

### No relevant resource

Explain which completion criterion still lacks something useful. Invite the user to add a relevant source or clarify what done means.

### Processing

Uploaded papers should display visible processing states while parsing, chunking, embedding, claim extraction, and verification run.

### Service unavailable

Research or memory service failures must not break the rest of the intention experience. Show a plain-language message and preserve local functionality.

### Path complete

Do not show “0-minute path,” “0 resources needed,” or an empty recommendation screen. Replace it with the completion state and the option to close the loop.

### Reopened intention

Return to Today, show the intention as active, retain recorded choices and completion notes, and allow recalled Mem0 progress to be applied explicitly.

---

## 11. Current MVP capabilities

Implemented in the current application:

- Intention-first Today, Intentions, Inbox, Closed, and Add navigation
- Mixed resource types grouped under intentions
- Learn, Decide, Make, and Do completion criteria
- Time-aware minimum closure paths
- Clickable external resource links
- Specific “probably safe to skip” explanations
- Human-confirmed completion and closure
- Recorded decision and artifact details
- Reopen flow with retained completion details
- Mem0 storage and recall for durable completion context
- PDF and pasted-text research ingestion
- LlamaParse with local parsing fallback
- Section-aware chunking, embeddings, PostgreSQL storage, retrieval, claim extraction, and verification
- Developer research evaluation endpoints
- Developer-only evaluation harness at `/developer/evaluation`

The harness executes completion-type and minimum-path cases directly against production logic. Retrieval and citation measurements use persisted research data, while clustering and abstention remain visibly unscored until labeled datasets exist. Retrieval cases entered by a developer are retained locally between evaluation runs.

### What the currently displayed evaluation numbers mean

The cinematic walkthrough presents three executable MVP checks:

| Result | What it measures | Data source |
|---|---|---|
| 6/6 | Learn, Decide, Make, and Do resource-to-criterion compatibility rules | Six hand-written cases executed against production optimizer logic |
| 4/4 | Selected actions match the manually curated minimum-path baseline | A four-action gold path for the seeded RAG-evaluation intention |
| 90% | Estimated time avoided by selecting the 37-minute path instead of consuming all 21 resources | 37 selected minutes compared with 368 seeded total minutes |

These values are computed by the project and are not arbitrary display placeholders. However, they use a curated seeded scenario and should be described as **MVP deterministic checks**, not general proof of AI quality.

The following remain unscored until sufficient labeled, persisted cases exist:

- Intention clustering accuracy
- Relevant-evidence Recall@5
- Citation support rate
- Correct abstention

The evaluation UI deliberately reports “Not scored” or “Not enough test data” instead of manufacturing percentages.

---

## 12. Cinematic walkthrough and live demo

The project includes a self-contained cinematic HTML walkthrough:

[`walkthrough/the-backlog-of-you-walkthrough.html`](../walkthrough/the-backlog-of-you-walkthrough.html)

The walkthrough currently covers:

1. The product name and promise: **“Remember why you saved it. Finish what you started.”**
2. Mixed-resource ingestion.
3. Intention discovery.
4. Learn, Decide, Make, and Do completion criteria.
5. Evidence-backed coverage and minimum-path selection.
6. Meaningful progress records rather than empty completion checkboxes.
7. Mem0 progress recall.
8. LlamaParse, chunking, embedding, PostgreSQL evidence storage, and verification architecture.
9. How AI coding tools accelerated prompting, implementation, testing, and iteration.
10. The failure where reading incorrectly completed a Do criterion and the outcome-specific rule used to correct it.
11. The executable MVP evaluation checks described above.
12. Human-controlled closure and the final closed-loop result.

### Walkthrough controls

- **Start walkthrough:** retains the branded introduction for approximately 5.5 seconds, then begins autoplay.
- **Right arrow:** starts immediately from the first product screen or advances manually.
- **Left arrow:** returns to the previous screen.
- **Pause/play:** pauses or resumes autoplay.
- **Fullscreen:** enters or exits fullscreen presentation mode.
- **Live demonstration CTA:** opens `http://localhost:25529/` in a new tab.

The current walkthrough contains 21 timed screens and runs for approximately four minutes in autoplay, plus the optional introduction. For a strict five-minute presentation that must also include a meaningful live demonstration, the presenter should use manual navigation to skip secondary scenes or produce a shorter presentation cut.

### What “live demonstration” means

Screenshots inside the walkthrough explain the product but do not count as the live result. The final CTA should hand off to the running application, where the presenter demonstrates at least one real interaction—for example:

1. Open the active intention.
2. Show the shortest path changing with the available-time control.
3. Open a clickable source.
4. Record a Decide, Make, Learn, or Do outcome.
5. Show the recorded detail attached to the criterion.
6. Close or reopen the intention and show retained progress.

---

## 13. Current limitations and next product work

The following areas should be treated as next-stage work rather than fully solved claims:

- Automatic intention inference for large real-world imports needs broader evaluation.
- Completion-criteria inference needs user testing across domains beyond the seeded technical example.
- Minimum-path quality requires formal evaluation against alternative valid paths.
- Memory reuse across semantically similar but differently named criteria should use verified matching rather than criterion IDs alone.
- Authentication should eventually provide a server-backed user identity instead of a browser-generated local identity.
- Intention progress should move from local storage into the persistent application database.
- Saved URLs may not always contain full content; evidence-backed analysis requires ingestion of the underlying content or PDF.
- Processing and integration failures need consistent retry and recovery controls.
- Recommendation explanations should continue to be tested for specificity, accuracy, and consumer clarity.
- Embeddings are stored in `JSONB`, and cosine similarity currently scans candidate rows in application code; production scale requires `pgvector` or another indexed vector store.
- The executable 6/6, 4/4, and 90% checks use one curated seeded scenario and do not establish generalization across users or domains.
- The four-minute walkthrough leaves limited time for a live demonstration within a strict five-minute presentation.

---

## 14. Product success measures

Useful measures should reflect closure rather than content consumption:

- Percentage of imported resources assigned confidently to an intention
- Percentage intentionally left in Inbox due to uncertainty
- Number of resources reduced to a useful path
- Percentage of completion criteria with visible evidence
- User acceptance or correction of inferred criteria
- Recommended actions completed
- Intentions explicitly closed or consciously released
- Repeated recommendations avoided through remembered progress
- Incorrect coverage and skip decisions reported by users
- Time between saving resources and closing the underlying intention

Vanity metrics such as links saved, time spent in the app, or pages viewed should not define product success.

---

## 15. Product language guide

### Preferred language

- “What you were trying to accomplish”
- “What done looks like”
- “What can help me choose?”
- “What can teach me this?”
- “What can help me make this?”
- “What can I actually run?”
- “Shortest path forward”
- “Probably safe to skip”
- “You may be done”
- “Close this loop”
- “Keep previous progress”

### Avoid in the consumer product

- RAG evidence
- Internal evaluation
- Compression
- Retrieval score
- Vector similarity
- Claim prosecutor
- Algorithmic ranking
- Demo intention
- Synthetic data

Technical language belongs in developer documentation and evaluation APIs, not in the main experience.

---

## 16. One-sentence definition

> The Backlog of You turns saved resources into unfinished intentions, shows what done could mean, and recommends the smallest evidence-backed path the user can take to close each loop.
