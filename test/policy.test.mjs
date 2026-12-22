import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePayment } from "../src/policy.mjs";

const policy = { dailyBudgetXlm: "5", perCallCapXlm: "1", allowedMerchants: ["GMERCHANT"], allowedAssets: ["native"] };
const pay = (over = {}) => ({ merchant: "GMERCHANT", amountXlm: "0.5", asset: "native", ...over });

test("allows a payment inside every limit", () => {
  const r = evaluatePayment(policy, "1.25", pay());
  assert.equal(r.allowed, true); assert.equal(r.remainingAfterXlm, "3.25");
});
test("blocks a merchant not on the allowlist", () => {
  const r = evaluatePayment(policy, "0", pay({ merchant: "GSTRANGER" }));
  assert.equal(r.allowed, false); assert.match(r.reasons[0], /allowlist/);
});
test("blocks amounts over the per-call cap", () => {
  assert.equal(evaluatePayment(policy, "0", pay({ amountXlm: "1.0000001" })).allowed, false);
});
test("blocks when the daily budget would be exceeded, exact-boundary allowed", () => {
  assert.equal(evaluatePayment(policy, "4.5", pay()).allowed, true);
  assert.equal(evaluatePayment(policy, "4.5000001", pay()).allowed, false);
});
test("reports every failed rule at once", () => {
  const r = evaluatePayment(policy, "5", pay({ merchant: "GX", amountXlm: "9", asset: "USDC:GISSUER" }));
  assert.equal(r.reasons.length, 4);
});
test("stroop precision: 0.1 + 0.2 style amounts stay exact", () => {
  const r = evaluatePayment(policy, "0.3000000", pay({ amountXlm: "0.2000000" }));
  assert.equal(r.remainingAfterXlm, "4.5");
});

test("blocks negative amounts (regression: minus sign must not be ignored)", () => {
  const r = evaluatePayment(policy, "0", pay({ amountXlm: "-0.5" }));
  assert.equal(r.allowed, false); assert.match(r.reasons.join(" "), /amount must be positive/);
});
test("blocks zero amounts", () => {
  assert.equal(evaluatePayment(policy, "0", pay({ amountXlm: "0" })).allowed, false);
  assert.equal(evaluatePayment(policy, "0", pay({ amountXlm: "0.0000000" })).allowed, false);
});
test("rejects malformed amounts instead of guessing", () => {
  for (const bad of ["abc", "1.2.3", "", "1e3", "0.12345678", "--1", "NaN"])
    assert.throws(() => evaluatePayment(policy, "0", pay({ amountXlm: bad })), TypeError, bad);
});
test("boundary: exactly at per-call cap allowed, one stroop over blocked", () => {
  assert.equal(evaluatePayment(policy, "0", pay({ amountXlm: "1" })).allowed, true);
  assert.equal(evaluatePayment(policy, "0", pay({ amountXlm: "1.0000001" })).allowed, false);
});
test("boundary: smallest stroop amount allowed inside limits", () => {
  const r = evaluatePayment(policy, "4.9999999", pay({ amountXlm: "0.0000001" }));
  assert.equal(r.allowed, true); assert.equal(r.remainingAfterXlm, "0");
});
