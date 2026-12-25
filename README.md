# 🛡️ OrbitGuard — policy-guarded AI agent payments on Stellar

**Agents pay, policies decide, receipts prove it.**

AI agents can now hold wallets and pay for APIs (x402 / MPP on Stellar), but
giving an agent a raw secret key means giving it your whole balance.
OrbitGuard is the missing guardrail: a spending-policy layer that sits
between an agent and its Stellar wallet, plus a merchant endpoint and a
public receipts dashboard so humans can audit every payment.

Built for **Stellar Hacks: Full Orbit** (DoraHacks, Dec 2026), from the
official idea *"Agent wallet with real limits"*.

## How it works

1. Agent requests a paid resource → merchant replies **HTTP 402** with a
   Stellar payment challenge (`payTo`, `amountXlm`, one-time `memoNonce`).
2. **Policy engine** (`src/policy.mjs`, pure + unit-tested) checks the
   payment *before anything is signed*: merchant allowlist, asset allowlist,
   per-call cap, remaining daily budget — all in exact stroop arithmetic.
   A blocked payment never reaches the network, and every failed rule is
   reported, not just the first.
3. Allowed payments settle as a native XLM payment on Stellar with the
   nonce as memo. The agent ledger records spend for the daily budget.
4. Merchant **verifies on-chain via Horizon** (destination, amount, memo,
   success) before serving content. Nonces are single-use — replaying a
   transaction hash returns `409 nonce_already_redeemed`.
5. Every verified payment lands on the **receipts dashboard** with an
   explorer link.

## Verified on Stellar testnet

- Agent: `GAMT3JFK2CD2SRH4TGY6HYVPLH3HIW72VI7MCSLLVVCTTKJO7MG56XTA`
- Merchant: `GB7EUP3HSH33JIC5WVZNP7JEX6XFOLU7EIZFAQZLAF3YVH5CIXOXRGK7`
- Demo payment (0.25 XLM, policy-approved, merchant-verified, ledger 6298555):
  [`b00c6c51…50cef`](https://stellar.expert/explorer/testnet/tx/b00c6c51717de01ab8642cbd5bf1a6d036203cb20994c9f3870fc118ea850cef)
- Demo video (88s, testnet, no real funds): https://youtu.be/TmTU9dNqHYw
- Policy tests: **12/12 passing** (`npm test`), including regression tests
  added 22 Dec 2026 after local verification found a negative amount
  (`-0.5` XLM) slipping past the old parser — amounts are now parsed with a
  strict pattern, negative/zero amounts are blocked, and malformed amounts
  throw instead of being guessed. A 25 Dec 2026 recheck also moved the
  daily-spend ledger and merchant amount verification from float sums to
  the same exact stroop arithmetic, with a regression test.

## How to run

Requires Node 20+. Testnet only — accounts are funded by friendbot, no real
funds involved.

```bash
npm install
npm run setup   # create + fund agent & merchant testnet accounts (.env.local, gitignored)
npm test        # unit tests (12)
npm run demo    # end-to-end: 1 allowed payment + 2 policy-blocked payments
```

Merchant server + dashboard on its own:

```bash
MERCHANT_PUBLIC_KEY=<from .env.local> PRICE_XLM=0.25 npm start
# http://localhost:4021          receipts dashboard
# GET /api/quote                 402 challenge → pay → retry with x-payment-tx / x-payment-nonce
# GET /api/receipts              verified receipts as JSON
```

## Use it as a library

```js
import { fetchPaid } from "./src/agent.mjs";

const policy = {
  dailyBudgetXlm: "5",          // hard cap per UTC day
  perCallCapXlm: "1",           // hard cap per payment
  allowedMerchants: ["G..."],   // only these Stellar accounts may be paid
  allowedAssets: ["native"],
};
const { body, txHash } = await fetchPaid("https://api.example.com/quote", {
  agentSecret: process.env.AGENT_SECRET, policy,
});
```

## Honest scope

- This is an **x402-style** flow over classic Stellar payments, not a full
  x402/MPP facilitator implementation; the challenge/verify/receipt shape
  mirrors x402 so it can be swapped for the real facilitator.
- Policy enforcement is client-side (the agent's own process). The
  production hardening path is a Soroban smart account whose `__check_auth`
  enforces the same policy on-chain — the policy engine here is written as
  pure functions so it ports directly.
- Native XLM only for now; the policy already models other assets
  (`CODE:ISSUER`), verification is the part to extend.

## Layout

| File | What |
|---|---|
| `src/policy.mjs` | Pure spending-policy engine (stroop-exact) |
| `src/agent.mjs` | Agent client: 402 → policy → pay → retry, spend ledger |
| `src/server.mjs` | Merchant 402 endpoint, on-chain verification, receipts API |
| `src/stellar.mjs` | Horizon helpers: friendbot, payment, verification |
| `src/setup.mjs` / `src/demo.mjs` | Testnet account setup / end-to-end demo |
| `public/index.html` | Receipts dashboard |
| `test/policy.test.mjs` | Policy unit tests |

MIT licensed.
