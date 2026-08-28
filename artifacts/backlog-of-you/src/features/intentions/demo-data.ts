import type { IntentionState, ResourceType } from "./types";

const INTENTION_ID = "langgraph-adoption";

const evidence: Record<string, Record<string, string>> = {
  "internal-incident": { reliability: "INC-2471 records two duplicate refund attempts after a worker restarted between tool execution and state persistence.", decision: "The incident makes resumable execution and idempotent tool calls non-negotiable for any orchestration choice." },
  "internal-constraints": { decision: "ADR-042 limits the first release to Python, Postgres, and the existing support-service deployment boundary.", reliability: "SEC-19 requires a human approval boundary before refund_approval and an auditable record of every tool call.", rfc: "The note names the owner, deadline, constraints, rollback expectation, and reviewers required in the RFC." },
  "langgraph-repo": { decision: "The repository exposes graph orchestration, durable execution, human-in-the-loop controls, and memory as first-class capabilities.", spike: "The examples provide a starting point for a stateful workflow using StateGraph and a checkpointer." },
  "langgraph-persistence": { reliability: "The persistence guide explains checkpoints, threads, pending writes, replay, and PostgresSaver using a configurable thread_id.", spike: "It identifies the exact primitives needed to test restart recovery: PostgresSaver, thread_id, checkpoints, and replay." },
  "langgraph-interrupts": { reliability: "The interrupts guide shows how interrupt() pauses execution and Command resumes it with human input.", spike: "The pattern maps directly to the refund_approval gate required by SEC-19." },
  "langgraph-durable": { reliability: "The durable-execution guide describes replay requirements, determinism, idempotent side effects, and task boundaries." },
  "langsmith-observability": { reliability: "LangSmith tracing provides run-level visibility for agent steps, tool calls, errors, latency, and evaluation feedback.", rfc: "The guide supplies an observable-operation option and its integration cost for the RFC trade-off section." },
  "openai-agents": { decision: "The Agents SDK offers a smaller set of primitives—agents, handoffs, guardrails, sessions, and tracing—for comparison with graph orchestration." },
  "temporal-workflows": { decision: "Temporal provides a workflow-first durability alternative and clarifies when application-level orchestration may not be enough.", reliability: "Its durable execution model is an operational baseline for restart recovery and idempotency trade-offs." },
  "architecture-scorecard": { decision: "The scorecard compares LangGraph, the OpenAI Agents SDK, and the existing queue across durability, approvals, observability, complexity, and lock-in.", rfc: "It provides an evidence table that can be copied into the adoption RFC rather than reconstructed from memory." },
  "rfc-template": { rfc: "The template requires context, options, evidence, rejected alternatives, rollout, success metrics, owners, risks, and rollback." },
  "spike-plan": { spike: "PERF-88 defines a production-shaped test: interrupt at refund_approval, restart the worker, resume via thread_id, and verify exactly one tool execution.", reliability: "Acceptance requires zero duplicate refunds, a complete trace, recovery within 30 seconds, and a recorded rollback result." },
};

const resource = (id: string, type: ResourceType, title: string, url: string | undefined, action: string, actionKind: "LEARN" | "DO" | "BUILD" | "DECIDE", minutes: number, contributions: Array<[string, "STRONG" | "PARTIAL" | "WEAK", number]>, source: string, uniqueValue: string[]): IntentionState["resources"][number] => ({
  id, type, title, url, source, intentionId: INTENTION_ID, assignmentConfidence: "CONFIDENT", consumed: false,
  minimumAction: action, actionKind, minimumMinutes: minutes,
  contributions: contributions.map(([criterionId, coverage, confidence]) => ({ criterionId, coverage, confidence, evidence: evidence[id]?.[criterionId] ?? "This source is relevant context, but it does not independently settle this part of the decision." })),
  uniqueValue,
});

export const initialIntentionState: IntentionState = {
  intentions: [{
    id: INTENTION_ID,
    title: "Decide whether to adopt LangGraph for our support agent",
    inferredPurpose: "Choose a production orchestration approach for a customer-support agent that must resume interrupted work, require human approval for refunds, and remain observable under load.",
    confidence: "CONFIDENT", status: "ACTIVE", createdAt: new Date().toISOString(),
    owner: "Maya Chen · VP Engineering", team: "Customer Support Platform", decisionDeadline: "Architecture review · Friday",
    constraints: ["Python and Postgres in the existing service boundary", "Human approval before refund_approval executes", "No duplicate side effects after a worker restart", "A reversible first release with observable success criteria"],
    criteria: [
      { id: "decision", description: "Choose LangGraph or a simpler orchestration approach", kind: "DECIDE", status: "PARTIALLY_COVERED", userApproved: true },
      { id: "reliability", description: "Verify recovery, approvals, and observability against our incidents", kind: "KNOW", status: "PARTIALLY_COVERED", userApproved: true },
      { id: "rfc", description: "Write an adoption RFC with risks, owners, rollout, and rollback", kind: "BUILD", status: "MISSING", userApproved: true },
      { id: "spike", description: "Run a restart-and-resume spike before committing the team", kind: "DO", status: "MISSING", userApproved: true },
    ],
  }],
  resources: [
    resource("internal-incident", "text", "INC-2471 · Duplicate refund after worker restart", undefined, "Extract the non-negotiable failure condition", "LEARN", 4, [["reliability", "STRONG", .98], ["decision", "PARTIAL", .93]], "Internal incident report", ["actual failure condition", "exact identifier INC-2471"]),
    resource("internal-constraints", "text", "ADR-042 + SEC-19 · Architecture and security constraints", undefined, "Confirm the constraints every option must satisfy", "DECIDE", 5, [["decision", "STRONG", .98], ["reliability", "STRONG", .97], ["rfc", "PARTIAL", .9]], "Internal engineering notes", ["team-specific constraints", "refund_approval boundary"]),
    resource("architecture-scorecard", "text", "Architecture option scorecard", undefined, "Choose an option and record the trade-off you accept", "DECIDE", 7, [["decision", "STRONG", .97], ["rfc", "STRONG", .91]], "Decision workspace", ["side-by-side option comparison"]),
    resource("langgraph-repo", "github", "langchain-ai/langgraph", "https://github.com/langchain-ai/langgraph", "Inspect core primitives and one checkpointing example", "LEARN", 10, [["decision", "STRONG", .94], ["spike", "PARTIAL", .84]], "GitHub", ["maintained implementation", "StateGraph API"]),
    resource("langgraph-persistence", "article", "LangGraph persistence", "https://docs.langchain.com/oss/python/langgraph/persistence", "Read checkpoints, threads, replay, and pending writes", "LEARN", 8, [["reliability", "STRONG", .97], ["spike", "STRONG", .93]], "LangChain docs", ["PostgresSaver", "thread_id", "replay semantics"]),
    resource("langgraph-interrupts", "article", "LangGraph interrupts", "https://docs.langchain.com/oss/python/langgraph/interrupts", "Read the human-approval and resume pattern", "LEARN", 6, [["reliability", "STRONG", .97], ["spike", "STRONG", .94]], "LangChain docs", ["interrupt()", "Command resume"]),
    resource("langgraph-durable", "article", "LangGraph durable execution", "https://docs.langchain.com/oss/python/langgraph/durable-execution", "Check determinism, task boundaries, and idempotent side effects", "LEARN", 7, [["reliability", "STRONG", .95]], "LangChain docs", ["durability caveats", "idempotency requirements"]),
    resource("langsmith-observability", "article", "LangSmith observability for agents", "https://docs.langchain.com/langsmith/observability", "Assess tracing coverage and operational overhead", "LEARN", 7, [["reliability", "STRONG", .91], ["rfc", "PARTIAL", .84]], "LangSmith docs", ["trace-level operations evidence"]),
    resource("openai-agents", "github", "openai/openai-agents-python", "https://github.com/openai/openai-agents-python", "Compare its smaller agent, handoff, guardrail, session, and tracing model", "LEARN", 8, [["decision", "STRONG", .9]], "GitHub", ["simpler orchestration alternative"]),
    resource("temporal-workflows", "article", "Temporal durable execution", "https://docs.temporal.io/workflows", "Compare workflow durability and operational cost", "LEARN", 10, [["decision", "PARTIAL", .84], ["reliability", "PARTIAL", .86]], "Temporal docs", ["durable-workflow baseline"]),
    resource("autogen-repo", "github", "microsoft/autogen", "https://github.com/microsoft/autogen", "Skim the orchestration model as a secondary alternative", "LEARN", 8, [["decision", "WEAK", .7]], "GitHub", ["multi-agent alternative"]),
    resource("crewai-repo", "github", "crewAIInc/crewAI", "https://github.com/crewAIInc/crewAI", "Skim the crew-and-flow model", "LEARN", 7, [["decision", "WEAK", .68]], "GitHub", ["role-based orchestration alternative"]),
    resource("rfc-template", "text", "Production agent adoption RFC template", undefined, "Draft the RFC using the selected option and evidence table", "BUILD", 12, [["rfc", "STRONG", .99]], "Internal template", ["decision record", "rollout and rollback"]),
    resource("spike-plan", "text", "PERF-88 · Restart-and-resume spike plan", undefined, "Run the spike and record the observed result", "DO", 15, [["spike", "STRONG", .99], ["reliability", "STRONG", .96]], "Internal test plan", ["production-shaped acceptance criteria", "exact identifier PERF-88"]),
    resource("langgraph-examples", "github", "LangGraph examples", "https://github.com/langchain-ai/langgraph/tree/main/examples", "Use only if the spike needs a starting implementation", "DO", 15, [["spike", "PARTIAL", .82]], "GitHub", ["reference implementations"]),
    resource("langgraph-video", "youtube", "Building reliable agents with LangGraph", "https://www.youtube.com/results?search_query=LangGraph+durable+agents", "Watch only the checkpointing and human-approval segment", "LEARN", 12, [["reliability", "PARTIAL", .72]], "YouTube", ["visual explanation"]),
  ],
};
