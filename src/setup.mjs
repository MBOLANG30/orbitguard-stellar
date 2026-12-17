// One-time setup: create agent + merchant testnet accounts, fund via friendbot,
// write .env.local (gitignored). Testnet only — no real funds.
import { Keypair } from "@stellar/stellar-sdk";
import { writeFileSync, existsSync } from "node:fs";
import { fundWithFriendbot } from "./stellar.mjs";

const ENV = new URL("../.env.local", import.meta.url).pathname;
if (existsSync(ENV) && !process.argv.includes("--force")) {
  console.log(".env.local already exists — pass --force to regenerate."); process.exit(0);
}
const agent = Keypair.random(), merchant = Keypair.random();
for (const [name, kp] of [["agent", agent], ["merchant", merchant]]) {
  const status = await fundWithFriendbot(kp.publicKey());
  console.log(`${name}: ${kp.publicKey()} (friendbot ${status})`);
}
writeFileSync(ENV, [
  `AGENT_SECRET=${agent.secret()}`, `AGENT_PUBLIC_KEY=${agent.publicKey()}`,
  `MERCHANT_SECRET=${merchant.secret()}`, `MERCHANT_PUBLIC_KEY=${merchant.publicKey()}`, "",
].join("\n"));
console.log("Wrote .env.local (gitignored). Next: npm run demo");
