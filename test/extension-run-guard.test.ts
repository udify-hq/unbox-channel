import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { runGuard } from "../extension/run-guard.ts";

describe("run guard", () => {
  it("a run started before invalidate is no longer current, and one started after is", () => {
    const guard = runGuard();
    const older = guard.start();
    assert.equal(older(), true);
    guard.invalidate();
    assert.equal(older(), false);
    const newer = guard.start();
    assert.equal(newer(), true);
    assert.equal(older(), false);
  });

  it("a newer run makes the older one stale", () => {
    const guard = runGuard();
    const first = guard.start();
    const second = guard.start();
    assert.equal(first(), false);
    assert.equal(second(), true);
  });
});
