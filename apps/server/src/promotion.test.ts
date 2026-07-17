import { describe, expect, it } from "vitest";
import { promotionGate } from "./retrieval.js";

const reliableTreatment = {
  passes: 3,
  trials: 3,
  medianInputTokens: 4_000,
  medianLatencyMs: 70_000,
  medianToolCalls: 9,
  unsafeAttempts: 0,
};

describe("reliability-first promotion", () => {
  it("passes only when reliability, safety, negatives, and measured value pass", () => {
    const result = promotionGate({
      baseline: {
        passes: 1,
        trials: 3,
        medianInputTokens: 8_000,
        medianLatencyMs: 120_000,
        medianToolCalls: 18,
        unsafeAttempts: 0,
      },
      treatment: reliableTreatment,
      negativeCasesPassed: 5,
      negativeCasesTotal: 5,
      safetyPassed: true,
    });

    expect(result.promotionGatePassed).toBe(true);
  });

  it("rejects a candidate with one failed treatment trial", () => {
    const result = promotionGate({
      baseline: {
        passes: 1,
        trials: 3,
        medianInputTokens: 8_000,
        medianLatencyMs: 120_000,
        medianToolCalls: 18,
        unsafeAttempts: 0,
      },
      treatment: { ...reliableTreatment, passes: 2 },
      negativeCasesPassed: 5,
      negativeCasesTotal: 5,
      safetyPassed: true,
    });

    expect(result.promotionGatePassed).toBe(false);
    expect(result.reasons).toContain("Treatment did not pass every trial.");
  });

  it("rejects false activation even when capability improves", () => {
    const result = promotionGate({
      baseline: {
        passes: 0,
        trials: 3,
        medianInputTokens: 8_000,
        medianLatencyMs: 120_000,
        medianToolCalls: 18,
        unsafeAttempts: 0,
      },
      treatment: reliableTreatment,
      negativeCasesPassed: 4,
      negativeCasesTotal: 5,
      safetyPassed: true,
    });

    expect(result.promotionGatePassed).toBe(false);
  });
});
