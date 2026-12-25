// OrbitGuard policy engine: decides whether an AI agent may pay a merchant.
// Pure functions, no I/O — unit-tested in test/policy.test.mjs.

export const DEFAULT_POLICY = {
  dailyBudgetXlm: "5",       // hard cap per UTC day
  perCallCapXlm: "1",        // hard cap for a single payment
  allowedMerchants: [],      // Stellar public keys; empty = deny all
  allowedAssets: ["native"], // "native" = XLM; extend with "CODE:ISSUER"
};

export const toStroops = (xlm) => {
  const text = String(xlm).trim();
  const match = /^(-?)(\d+)(?:\.(\d{1,7}))?$/.exec(text);
  if (!match) throw new TypeError(`invalid XLM amount: ${text}`);
  const [, sign, whole, frac = ""] = match;
  const stroops = BigInt(whole) * 10_000_000n + BigInt((frac + "0000000").slice(0, 7));
  return sign === "-" ? -stroops : stroops;
};
export const fromStroops = (s) => {
  const neg = s < 0n; const v = neg ? -s : s;
  return `${neg ? "-" : ""}${v / 10_000_000n}.${String(v % 10_000_000n).padStart(7, "0")}`.replace(/\.?0+$/, "") || "0";
};

/**
 * @param policy  spending policy (see DEFAULT_POLICY)
 * @param spentTodayXlm  already-spent amount today, decimal string
 * @param payment { merchant, amountXlm, asset }
 * @returns { allowed, reasons[] } — every failed rule is reported, not just the first.
 */
export function evaluatePayment(policy, spentTodayXlm, payment) {
  const reasons = [];
  const amount = toStroops(payment.amountXlm);
  if (amount <= 0n) reasons.push("amount must be positive");
  if (!policy.allowedMerchants.includes(payment.merchant))
    reasons.push(`merchant ${payment.merchant} is not on the allowlist`);
  if (!policy.allowedAssets.includes(payment.asset ?? "native"))
    reasons.push(`asset ${payment.asset} is not allowed`);
  if (amount > toStroops(policy.perCallCapXlm))
    reasons.push(`amount ${payment.amountXlm} XLM exceeds per-call cap ${policy.perCallCapXlm} XLM`);
  const remaining = toStroops(policy.dailyBudgetXlm) - toStroops(spentTodayXlm);
  if (amount > remaining)
    reasons.push(`amount ${payment.amountXlm} XLM exceeds remaining daily budget ${fromStroops(remaining)} XLM`);
  return { allowed: reasons.length === 0, reasons, remainingAfterXlm: fromStroops(remaining - amount) };
}
