# OrbitGuard — agent instructions

Run the demo: `npm install && npm run setup && npm run demo`
Tests: `npm test`
Merchant + dashboard: `MERCHANT_PUBLIC_KEY=<.env.local> npm start` → http://localhost:4021

Testnet only. `.env.local` holds testnet secrets and is gitignored — never commit it.
Policy logic lives in `src/policy.mjs` (pure functions); keep it I/O-free.
