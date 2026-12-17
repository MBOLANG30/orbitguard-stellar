// End-to-end demo: boots the merchant server, then shows
//  1) an allowed agent payment settling on Stellar testnet, and
//  2) an over-cap payment blocked by policy before anything is signed.
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { fetchPaid } from "./agent.mjs";

const env = Object.fromEntries(readFileSync(new URL("../.env.local", import.meta.url), "utf8")
  .split("\n").filter((l) => l.includes("=")).map((l) => l.split(/=(.*)/s).slice(0, 2)));
const PORT = 4021;
const server = spawn("node", ["src/server.mjs"], {
  env: { ...process.env, PORT, MERCHANT_PUBLIC_KEY: env.MERCHANT_PUBLIC_KEY, PRICE_XLM: "0.25" },
  stdio: ["ignore", "pipe", "inherit"],
});
await new Promise((r) => server.stdout.once("data", r));
try {
  const policy = { dailyBudgetXlm: "5", perCallCapXlm: "1", allowedMerchants: [env.MERCHANT_PUBLIC_KEY], allowedAssets: ["native"] };
  console.log("— 1) Allowed payment (0.25 XLM, merchant allowlisted) —");
  const ok = await fetchPaid(`http://localhost:${PORT}/api/quote`, { agentSecret: env.AGENT_SECRET, policy });
  console.log(`status ${ok.status}  tx ${ok.txHash}`);
  console.log(`explorer: https://stellar.expert/explorer/testnet/tx/${ok.txHash}`);
  console.log("body:", JSON.stringify(ok.body, null, 2));

  console.log("\n— 2) Blocked payment (per-call cap 0.10 XLM < price 0.25) —");
  try {
    await fetchPaid(`http://localhost:${PORT}/api/quote`, { agentSecret: env.AGENT_SECRET, policy: { ...policy, perCallCapXlm: "0.10" } });
    console.log("ERROR: payment should have been blocked");
  } catch (e) { console.log("blocked as designed:", e.message); }

  console.log("\n— 3) Blocked merchant (allowlist empty) —");
  try {
    await fetchPaid(`http://localhost:${PORT}/api/quote`, { agentSecret: env.AGENT_SECRET, policy: { ...policy, allowedMerchants: [] } });
    console.log("ERROR: payment should have been blocked");
  } catch (e) { console.log("blocked as designed:", e.message); }
} finally { server.kill(); }
