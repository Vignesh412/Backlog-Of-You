import { readFile } from "node:fs/promises";
import { initialIntentionState } from "../../artifacts/backlog-of-you/src/features/intentions/demo-data";
import {
  minimumClosurePath,
  resourceCanCompleteCriterion,
} from "../../artifacts/backlog-of-you/src/features/intentions/optimizer";

type CompatibilityCase = {
  id: string;
  exampleType: "success" | "failure_prevention";
  resourceId: string;
  criterionId: string;
  expected: boolean;
  reason: string;
};

type EvaluationSet = {
  name: string;
  compatibilityCases: CompatibilityCase[];
  minimumPathCase: {
    id: string;
    intentionId: string;
    expectedResourceIds: string[];
    expectedMinutes: number;
    reason: string;
  };
};

const datasetUrl = new URL("../../evals/compact-evaluation-set.json", import.meta.url);
const dataset = JSON.parse(await readFile(datasetUrl, "utf8")) as EvaluationSet;

const compatibilityResults = dataset.compatibilityCases.map((testCase) => {
  const resource = initialIntentionState.resources.find(
    (item) => item.id === testCase.resourceId,
  );
  const intention = initialIntentionState.intentions.find((item) =>
    item.criteria.some((criterion) => criterion.id === testCase.criterionId),
  );
  const criterion = intention?.criteria.find(
    (item) => item.id === testCase.criterionId,
  );
  if (!resource || !criterion) {
    return { ...testCase, actual: null, passed: false, error: "Fixture not found" };
  }
  const actual = resourceCanCompleteCriterion(resource, criterion);
  return { ...testCase, actual, passed: actual === testCase.expected };
});

const pathIntention = initialIntentionState.intentions.find(
  (item) => item.id === dataset.minimumPathCase.intentionId,
);
if (!pathIntention) throw new Error("Minimum-path intention fixture not found");
const pathResources = initialIntentionState.resources.filter(
  (item) => item.intentionId === pathIntention.id,
);
const path = minimumClosurePath(pathIntention, pathResources);
const actualIds = path.actions.map((action) => action.resource.id).sort();
const expectedIds = [...dataset.minimumPathCase.expectedResourceIds].sort();
const pathPassed =
  JSON.stringify(actualIds) === JSON.stringify(expectedIds) &&
  path.minutes === dataset.minimumPathCase.expectedMinutes &&
  path.canClose;

const passedCompatibility = compatibilityResults.filter(
  (item) => item.passed,
).length;
const totalCases = compatibilityResults.length + 1;
const passedCases = passedCompatibility + Number(pathPassed);

console.log(`\n${dataset.name}`);
console.log("=".repeat(dataset.name.length));
for (const result of compatibilityResults) {
  const expected = result.expected ? "ALLOW" : "REJECT";
  const actual =
    result.actual == null ? "ERROR" : result.actual ? "ALLOW" : "REJECT";
  console.log(
    `${result.passed ? "PASS" : "FAIL"}  ${result.id} [${result.exampleType}] expected=${expected} actual=${actual}`,
  );
}
console.log(
  `${pathPassed ? "PASS" : "FAIL"}  ${dataset.minimumPathCase.id} expected=${dataset.minimumPathCase.expectedMinutes}m/${expectedIds.length} resources actual=${path.minutes}m/${actualIds.length} resources`,
);
console.log(`\nResult: ${passedCases}/${totalCases} cases passed.`);

if (passedCases !== totalCases) process.exitCode = 1;
