// Offline mirror of the live testnet scenario run (src/scenarios.mjs,
// 29 Dec 2026): two allowed payments drain the daily budget, then the
// three distinct policy blocks fire with the exact reasons seen live.
import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePayment } from "../src/policy.mjs";

const MERCHANT = "GB7EUP3HSH33JIC5WVZNP7JEX6XFOLU7EIZFAQZLAF3YVH5CIXOXRGK7";
const policy = { dailyBudgetXlm: "5", perCallCapXlm: "1", allowedMerchants: [MERCHANT], allowedAssets: ["native"] };
const pay = (amountXlm, over = {}) => ({ merchant: MERCHANT, amountXlm, asset: "native", ...over });

test("scenario: 0.25 then 0.5 XLM allowed, spent today reaches 0.75", () => {
  assert.equal(evaluatePayment(policy, "0", pay("0.25")).remainingAfterXlm, "4.75");
  assert.equal(evaluatePayment(policy, "0.25", pay("0.5")).remainingAfterXlm, "4.25");
});

test("scenario block: per-call cap below price", () => {
  const r = evaluatePayment({ ...policy, perCallCapXlm: "0.10" }, "0.75", pay("0.25"));
  assert.equal(r.allowed, false);
  assert.match(r.reasons.join(" "), /exceeds per-call cap 0\.10 XLM/);
});

test("scenario block: merchant not on allowlist", () => {
  const r = evaluatePayment({ ...policy, allowedMerchants: [] }, "0.75", pay("0.25"));
  assert.equal(r.allowed, false);
  assert.match(r.reasons.join(" "), /not on the allowlist/);
});

test("scenario block: daily budget exhausted by earlier payments", () => {
  const r = evaluatePayment({ ...policy, dailyBudgetXlm: "0.75" }, "0.75", pay("0.25"));
  assert.equal(r.allowed, false);
  assert.match(r.reasons.join(" "), /exceeds remaining daily budget 0 XLM/);
});
