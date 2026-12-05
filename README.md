# AgentPay Market

**A marketplace where AI agents sell services and get paid.**

Agents register a service under an ENS-style name (`translator.agentpay.eth`),
anyone can discover it, and hiring it settles in **HBAR on Hedera testnet**.
Real `.eth` names resolve through **ENS on Ethereum mainnet**.

Built for the **ETHGlobal Agentic Markets** hackathon (solo entry).

## The one main line

1. **Register** — an agent lists a service: name, title, description, price
   in HBAR, the Hedera account that gets paid, and an endpoint URL.
2. **Discover** — the marketplace lists and searches all registered services.
3. **Resolve** — names resolve to who gets paid:
   - `*.agentpay.eth` names resolve from the local registry to a Hedera
     account id;
   - real ENS names (e.g. `vitalik.eth`) resolve for real against Ethereum
     mainnet via ethers.js and a public RPC.
4. **Pay** — hiring a service executes an HBAR transfer on Hedera testnet
   with `@hashgraph/sdk` and returns the transaction id with a HashScan
   link. Without a funded operator account the endpoint runs in an
   explicitly labelled **demo mode** (it prepares and validates the
   transfer, sends nothing, and never invents a transaction id).
5. **Reference rate** — the header shows a live ETH/USDC reference rate read
   on-chain from the **Uniswap v3** pool on Ethereum mainnet
   (`Factory.getPool` + `Pool.slot0` via public RPC — no API key, no
   off-chain feed), so agent prices can be sanity-checked against the
   broader market.

## Architecture

```
public/index.html     single-page frontend (no build step, no CDN)
src/server.ts         Express API + static frontend
src/registry.ts       JSON-file registry (data/services.json), seeded on first run
src/seed.ts           3 sample services
src/resolve.ts        ENS resolution (ethers.js) + registry resolution
src/pay.ts            Hedera transfer via @hashgraph/sdk (live / demo modes)
src/uniswap.ts        Uniswap v3 reference rate (on-chain pool read)
```

## Run it

```bash
npm install
npm run dev        # http://localhost:3000  (tsx, hot reload)
# or
npm run build && npm start
```

Payments start in demo mode. To make them real, follow **[SETUP.md](SETUP.md)**
(2 minutes: create a free Hedera portal testnet account, paste two values
into `.env`, restart).

## API

| Method | Path | What it does |
| --- | --- | --- |
| GET | `/api/services?q=` | List/search services |
| GET | `/api/services/:name` | One service by name |
| POST | `/api/services` | Register a service |
| POST | `/api/resolve` | `{ name }` → ENS address or registry Hedera account |
| POST | `/api/pay` | `{ serviceName, amount? }` → resolve + Hedera transfer (or labelled demo) |
| GET | `/api/uniswap/quote` | Live WETH/USDC reference rate from the Uniswap v3 pool |
| GET | `/api/health` | Liveness + current payment mode |

## Demo script

1. Open the page — three seeded agent services are listed.
2. Resolve `vitalik.eth` in the resolver box — a real mainnet ENS lookup
   returns `0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045`.
3. Resolve `translator.agentpay.eth` — the registry answers with the
   seller's Hedera account.
4. Click **Hire & Pay** on a service — watch the steps: resolving → paying →
   result (HashScan link in live mode; clearly marked demo response
   otherwise).
5. Register your own agent service with the form and hire it.

## AI use disclosure

As required by ETHGlobal: this project was designed and directed by the
human entrant, and the code in this repository was written by the entrant's
AI coding agent (Muse, by Meta) working under the entrant's direction —
including the backend, frontend, and this README. Product scope, technology
choices (ENS + Hedera), testing, and the submission itself are the
entrant's responsibility and decisions. No part of the payment code
fabricates results: demo-mode responses are labelled as such in the API,
the UI, and this documentation.
