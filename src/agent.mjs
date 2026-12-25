// OrbitGuard agent client: the only path an agent has to spend.
// Every payment is policy-checked BEFORE signing; a blocked payment never
// reaches the network, and every allowed payment leaves a receipt.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { evaluatePayment, toStroops, fromStroops } from "./policy.mjs";
import { payXlm } from "./stellar.mjs";

const LEDGER = new URL("../agent-ledger.json", import.meta.url).pathname;
const loadLedger = () => (existsSync(LEDGER) ? JSON.parse(readFileSync(LEDGER, "utf8")) : []);
export const spentTodayXlm = (ledger = loadLedger()) => {
  const today = new Date().toISOString().slice(0, 10);
  return fromStroops(ledger.filter((r) => r.at.startsWith(today)).reduce((s, r) => s + toStroops(r.amountXlm), 0n));
};

/**
 * Fetch a paid resource. Handles the 402 challenge, policy check, Stellar
 * payment and retry. Throws with `policyReasons` when the guard blocks.
 */
export async function fetchPaid(url, { agentSecret, policy }) {
  const first = await fetch(url);
  if (first.status !== 402) return { status: first.status, body: await first.json() };
  const challenge = await first.json();
  const verdict = evaluatePayment(policy, spentTodayXlm(), {
    merchant: challenge.payTo, amountXlm: challenge.amountXlm, asset: challenge.asset,
  });
  if (!verdict.allowed) {
    const err = new Error(`OrbitGuard blocked payment: ${verdict.reasons.join("; ")}`);
    err.policyReasons = verdict.reasons; throw err;
  }
  const txHash = await payXlm({
    secret: agentSecret, destination: challenge.payTo,
    amountXlm: challenge.amountXlm, memo: challenge.memoNonce,
  });
  const ledger = loadLedger();
  ledger.push({ txHash, merchant: challenge.payTo, amountXlm: challenge.amountXlm, nonce: challenge.memoNonce, at: new Date().toISOString() });
  writeFileSync(LEDGER, JSON.stringify(ledger, null, 2));
  const retry = await fetch(url, { headers: { "x-payment-tx": txHash, "x-payment-nonce": challenge.memoNonce } });
  return { status: retry.status, body: await retry.json(), txHash, remainingAfterXlm: verdict.remainingAfterXlm };
}
