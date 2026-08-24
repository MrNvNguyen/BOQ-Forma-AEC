import assert from "node:assert/strict";
import test from "node:test";

import {
  ACTIVE_JOB_MAX_AGE_MS,
  MAX_CONSECUTIVE_JOB_STATUS_FAILURES,
  jobProgressSignature,
  jobStatusRetryDelayMs,
  parseActiveJobCheckpoint,
} from "../lib/job-resume.ts";

const checkpoint = {
  jobId: "32a4afb8-44d3-4197-81a7-a1b98fe4e330",
  fallbackDiscipline: "MEP",
  sourceLabel: "Autodesk Forma AEC Data Model",
  modelLabel: "C08-One-NK-ZZ-M3-MEP-0001.rvt",
  startedAt: 10_000,
};

test("restores a valid large-model checkpoint and rejects stale data", () => {
  assert.deepEqual(
    parseActiveJobCheckpoint(JSON.stringify(checkpoint), 20_000),
    checkpoint,
  );
  assert.equal(
    parseActiveJobCheckpoint(
      JSON.stringify(checkpoint),
      checkpoint.startedAt + ACTIVE_JOB_MAX_AGE_MS + 1,
    ),
    null,
  );
  assert.equal(parseActiveJobCheckpoint("not json", 20_000), null);
});

test("rejects checkpoints with an unsupported discipline or invalid job id", () => {
  assert.equal(
    parseActiveJobCheckpoint(
      JSON.stringify({ ...checkpoint, fallbackDiscipline: "Unknown" }),
      20_000,
    ),
    null,
  );
  assert.equal(
    parseActiveJobCheckpoint(
      JSON.stringify({ ...checkpoint, jobId: "short" }),
      20_000,
    ),
    null,
  );
});

test("uses a bounded retry delay for temporary status failures", () => {
  assert.equal(jobStatusRetryDelayMs(1), 2_000);
  assert.equal(jobStatusRetryDelayMs(5), 10_000);
  assert.equal(jobStatusRetryDelayMs(MAX_CONSECUTIVE_JOB_STATUS_FAILURES), 30_000);
  assert.equal(jobStatusRetryDelayMs(500), 30_000);
});

test("detects actual model progress without treating retry labels as progress", () => {
  const initial = jobProgressSignature({
    status: "processing",
    progress: 35,
    aecCategory: "Pipes",
    aecProcessedCount: 250,
  });
  assert.equal(
    initial,
    jobProgressSignature({
      status: "processing",
      progress: 35,
      aecCategory: "Pipes",
      aecProcessedCount: 250,
    }),
  );
  assert.notEqual(
    initial,
    jobProgressSignature({
      status: "processing",
      progress: 35,
      aecCategory: "Pipes",
      aecProcessedCount: 275,
    }),
  );
});
