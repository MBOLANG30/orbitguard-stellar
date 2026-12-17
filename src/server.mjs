// OrbitGuard merchant + dashboard server.
// A paid API endpoint guarded by an HTTP-402-style Stellar payment challenge,
// plus a public receipts dashboard so humans can audit what agents paid for.
import { createServer } from "node:http";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { verifyPayment } from "./stellar.mjs";

const PORT = process.env.PORT ?? 4021;
const MERCHANT = process.env.MERCHANT_PUBLIC_KEY;
const PRICE_XLM = process.env.PRICE_XLM ?? "0.25";
if (!MERCHANT) { console.error("Set MERCHANT_PUBLIC_KEY (run: npm run setup)"); process.exit(1); }

const DB = new URL("../receipts.json", import.meta.url).pathname;
const receipts = existsSync(DB) ? JSON.parse(readFileSync(DB, "utf8")) : [];
const challenges = new Map(); // nonce -> {amountXlm, expiresAt, usedByTx}
const save = () => writeFileSync(DB, JSON.stringify(receipts, null, 2));
const json = (res, code, body) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(body, null, 2)); };

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  try {
    if (url.pathname === "/api/receipts") return json(res, 200, { merchant: MERCHANT, priceXlm: PRICE_XLM, receipts });
    if (url.pathname === "/api/quote") {
      const txHash = req.headers["x-payment-tx"];
      const nonce = req.headers["x-payment-nonce"];
      if (!txHash || !nonce) {
        const fresh = randomBytes(8).toString("hex");
        challenges.set(fresh, { amountXlm: PRICE_XLM, expiresAt: Date.now() + 5 * 60_000, usedByTx: null });
        return json(res, 402, {
          error: "payment_required", scheme: "stellar-x402-style", network: "testnet",
          payTo: MERCHANT, amountXlm: PRICE_XLM, asset: "native", memoNonce: fresh,
          instructions: "Pay amountXlm to payTo with memo=memoNonce, then retry with headers x-payment-tx and x-payment-nonce.",
        });
      }
      const challenge = challenges.get(nonce);
      if (!challenge) return json(res, 400, { error: "unknown_nonce" });
      if (challenge.usedByTx) return json(res, 409, { error: "nonce_already_redeemed", txHash: challenge.usedByTx });
      if (Date.now() > challenge.expiresAt) return json(res, 410, { error: "challenge_expired" });
      const verdict = await verifyPayment({ txHash, destination: MERCHANT, amountXlm: challenge.amountXlm, nonce });
      if (!verdict.ok) return json(res, 402, { error: "payment_not_verified", reason: verdict.reason });
      challenge.usedByTx = txHash;
      const receipt = { txHash, nonce, payer: verdict.payer, paidXlm: verdict.paidXlm, ledger: verdict.ledger, at: new Date().toISOString() };
      receipts.push(receipt); save();
      return json(res, 200, { quote: "OrbitGuard: agents pay, policies decide, receipts prove it.", receipt });
    }
    if (url.pathname === "/") {
      res.writeHead(200, { "content-type": "text/html" });
      return res.end(readFileSync(new URL("../public/index.html", import.meta.url), "utf8"));
    }
    return json(res, 404, { error: "not_found" });
  } catch (e) { return json(res, 500, { error: String(e.message ?? e) }); }
});
server.listen(PORT, () => console.log(`OrbitGuard merchant on http://localhost:${PORT}  payTo=${MERCHANT} price=${PRICE_XLM} XLM`));
