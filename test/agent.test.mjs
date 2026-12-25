import { test } from "node:test";
import assert from "node:assert/strict";
import { spentTodayXlm } from "../src/agent.mjs";

test("daily spend ledger sums in exact stroops, not floats", () => {
  const today = new Date().toISOString();
  const ledger = [
    { amountXlm: "0.1", at: today },
    { amountXlm: "0.2", at: today },
    { amountXlm: "0.0000001", at: today },
    { amountXlm: "9.9", at: "2020-01-01T00:00:00.000Z" },
  ];
  assert.equal(spentTodayXlm(ledger), "0.3000001");
});
