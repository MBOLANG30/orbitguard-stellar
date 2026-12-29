// Extended testnet scenarios (29 Dec 2026): two more policy-approved
// payments at different prices settle on Stellar testnet, then three
// distinct policy blocks (per-call cap, merchant allowlist, daily budget)
// are proven to stop payment before anything is signed.
// Testnet only, friendbot funds, no real XLM.
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { fetchPaid, spentTodayXlm } from "./agent.mjs";

const env = Object.fromEntries(readFileSync(new URL("../.env.local", import.meta.url), "utf8")
  .split("\n").filter((l) => l.includes("=")).map((l) => l.split(/=(.*)/s).slice(0, 2)));
const PORT = 4022;
const basePolicy = { dailyBudgetXlm: "5", perCallCapXlm: "1", allowedMerchants: [env.MERCHANT_PUBLIC_KEY], allowedAssets: ["native"] };

async function withServer(priceXlm, fn) {
  const server = spawn("node", ["src/server.mjs"], {
    env: { ...process.env, PORT, MERCHANT_PUBLIC_KEY: env.MERCHANT_PUBLIC_KEY, PRICE_XLM: priceXlm },
    stdio: ["ignore", "pipe", "inherit"],
  });
  await new Promise((r) => server.stdout.once("data", r));
  try { return await fn(); } finally { server.kill(); }
}

const results = [];
for (const price of ["0.25", "0.5"]) {
  const ok = await withServer(price, () =>
    fetchPaid(`http://localhost:${PORT}/api/quote`, { agentSecret: env.AGENT_SECRET, policy: basePolicy }));
  console.log(`ALLOWED ${price} XLM  status ${ok.status}  tx ${ok.txHash}  ledger ${ok.body.receipt.ledger}`);
  console.log(`  explorer: https://stellar.expert/explorer/testnet/tx/${ok.txHash}`);
  results.push({ scenario: `allowed_${price}`, txHash: ok.txHash, ledger: ok.body.receipt.ledger });
}

const blocks = [
  ["per-call cap 0.10 < price 0.25", { ...basePolicy, perCallCapXlm: "0.10" }],
  ["merchant not on allowlist", { ...basePolicy, allowedMerchants: [] }],
  ["daily budget exhausted", { ...basePolicy, dailyBudgetXlm: spentTodayXlm() }],
];
for (const [name, policy] of blocks) {
  try {
    await withServer("0.25", () =>
      fetchPaid(`http://localhost:${PORT}/api/quote`, { agentSecret: env.AGENT_SECRET, policy }));
    console.log(`ERROR: ${name} should have been blocked`);
    process.exitCode = 1;
  } catch (e) {
    console.log(`BLOCKED (${name}): ${e.message}`);
    results.push({ scenario: `blocked_${name}`, reasons: e.policyReasons });
  }
}
console.log("spentTodayXlm:", spentTodayXlm());
console.log(JSON.stringify(results, null, 2));
