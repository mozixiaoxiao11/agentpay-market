# SETUP — make payments real (about 2 minutes)

AgentPay Market runs payments in **demo mode** until a funded Hedera testnet
operator account is configured. In demo mode the pay endpoint prepares and
validates the transfer but sends nothing, and says so clearly.

To make payments real you need a free Hedera **testnet** account with test
HBAR in it. The Hedera Portal gives you one for free.

## Steps

1. **Create a portal account**
   Go to <https://portal.hedera.com> and sign up (email + password), then
   create a **Testnet** account. The portal generates an ECDSA keypair and
   funds the account with test HBAR automatically.

2. **Copy two values from the portal**
   On your testnet account page you will see:
   - **Account ID** — looks like `0.0.1234567`
   - **Private key** — the ECDSA private key (DER-encoded hex string).
     Click "show" / export on the account card to reveal it. Treat it like a
     password: it only controls testnet funds, but don't share it publicly.

3. **Paste them into `.env`**
   In the project root, edit `.env` and set:
   ```
   HEDERA_OPERATOR_ID=0.0.1234567
   HEDERA_OPERATOR_KEY=<the private key you copied>
   HEDERA_NETWORK=testnet
   ```
   (Replace the locally generated placeholder key that is in the file now —
   that key controls no account.)

4. **Restart the server**
   ```
   npm run dev
   ```
   The startup log should now say `Payments: LIVE`, and the banner on the
   web page switches to "Payments LIVE on Hedera testnet".

5. **Try it**
   Click **Hire & Pay** on any service. The payment result shows a real
   transaction id and a HashScan testnet link you can open to see the
   transfer on-chain.

## Notes

- `.env` is gitignored — your key is never committed.
- Test HBAR has no real-world value; if the balance runs low, the portal
  lets you request more.
- Seller accounts in the seeded listings are illustrative. Register your own
  service with your portal account id as the payee to receive payments
  yourself.

## Payment transports

`HEDERA_TRANSPORT` in `.env` selects how live payments are submitted:

- `auto` (default) — native Hedera SDK transfer first; if the host cannot
  reach the nodes' gRPC endpoints, it falls back to the Hashio EVM relay.
- `native` — native SDK only.
- `relay` — Hashio EVM relay only: a signed EVM transfer of HBAR to the
  recipient account's EVM address (resolved via the mirror node). This is a
  real on-chain Hedera payment and returns a HashScan link, exactly like the
  native path; the response marks it `"transport": "evm-relay"`.

The sandbox this project was built in blocks outbound gRPC to Hedera nodes
(every node returns BUSY through its egress proxy), so its `.env` uses
`relay`. On a normal host, `auto` uses the native path.
