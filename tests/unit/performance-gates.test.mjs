import test from "node:test";
import assert from "node:assert/strict";
import {
  allPassed,
  evaluateLighthouse,
  lighthouseRoutes,
  lighthouseProfiles,
} from "../performance/checks.mjs";

const complete = () =>
  lighthouseRoutes.flatMap((route) =>
    lighthouseProfiles.map((formFactor) => ({
      route,
      formFactor,
      contentValid: true,
      scores: { performance: 1, accessibility: 1, "best-practices": 1, seo: 1 },
      metrics: {
        "largest-contentful-paint": 1000,
        "cumulative-layout-shift": 0,
        "total-blocking-time": 0,
        "first-contentful-paint": 800,
        "server-response-time": 100,
      },
    })),
  );

test("release gates reject missing, blocked and incomplete evidence", () => {
  for (const rows of [
    [],
    null,
    [{ status: "BLOCKED" }],
    [{ status: "PASS" }, { status: "FAIL" }],
    [{}],
  ])
    assert.equal(allPassed(rows), false);
  assert.equal(allPassed(evaluateLighthouse(complete())), true);
  for (const rows of [
    [],
    complete().slice(1),
    [...complete(), complete()[0]],
    null,
  ])
    assert.equal(allPassed(evaluateLighthouse(rows)), false);
});

test("Lighthouse gate rejects invalid content, invalid metrics and below-target scores", () => {
  for (const change of [
    (row) => {
      row.contentValid = false;
    },
    (row) => {
      row.runtimeError = { code: "PAGE_HUNG" };
    },
    (row) => {
      row.metrics["largest-contentful-paint"] = 2501;
    },
    (row) => {
      row.metrics["largest-contentful-paint"] = null;
    },
    (row) => {
      row.metrics["largest-contentful-paint"] = -1;
    },
    (row) => {
      delete row.metrics;
    },
    (row) => {
      row.scores.accessibility = 0.94;
    },
    (row) => {
      row.scores.performance = 90;
    },
    (row) => {
      delete row.scores;
    },
    (row) => {
      row.route = "/unexpected/";
    },
  ]) {
    const rows = complete();
    change(rows[0]);
    assert.equal(allPassed(evaluateLighthouse(rows)), false);
  }
});

test("staging SEO requires verified noindex protection and retains technical thresholds", () => {
  const rows = complete().map((row) => ({
    ...row,
    environment: "staging",
    indexingPolicyValid: true,
  }));
  assert.equal(allPassed(evaluateLighthouse(rows)), true);
  rows[0].indexingPolicyValid = false;
  assert.equal(allPassed(evaluateLighthouse(rows)), false);
  delete rows[0].indexingPolicyValid;
  assert.equal(allPassed(evaluateLighthouse(rows)), false);
  rows[0].indexingPolicyValid = true;
  rows[0].scores.seo = 0.9;
  assert.equal(allPassed(evaluateLighthouse(rows)), false);
});
