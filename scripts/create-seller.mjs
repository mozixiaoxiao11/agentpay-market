// Create a second Hedera TESTNET account to act as a paid "seller" in the
// AgentPay demo, funded from the operator account in .env.
// Writes the new account's credentials to data/seller-account.json
// (gitignored). Prints only the account id and balance — never the key.
import "dotenv/config";
import { writeFileSync } from "node:fs";
import {
  AccountCreateTransaction,
  AccountId,
  Client,
  Hbar,
  PrivateKey,
} from "@hashgraph/sdk";

const id = process.env.HEDERA_OPERATOR_ID?.trim();
const rawKey = process.env.HEDERA_OPERATOR_KEY?.trim();
if (!id || !rawKey) {
  console.error("Operator not configured in .env");
  process.exit(1);
}

let operatorKey;
try {
  operatorKey = PrivateKey.fromStringDer(rawKey);
} catch {
  operatorKey = PrivateKey.fromStringECDSA(rawKey);
}

const client = Client.forTestnet();
client.setOperator(AccountId.fromString(id), operatorKey);

const sellerKey = PrivateKey.generateECDSA();
const tx = await new AccountCreateTransaction()
  .setKey(sellerKey.publicKey)
  .setInitialBalance(new Hbar(10))
  .execute(client);
const receipt = await tx.getReceipt(client);
const accountId = receipt.accountId.toString();

writeFileSync(
  new URL("../data/seller-account.json", import.meta.url),
  JSON.stringify(
    {
      accountId,
      keyType: "ECDSA",
      privateKeyDer: sellerKey.toStringDer(),
      createdAt: new Date().toISOString(),
      note: "Testnet demo seller account for AgentPay Market. Gitignored — never commit.",
    },
    null,
    2,
  ),
  { mode: 0o600 },
);

console.log(`Seller account created: ${accountId} (initial balance 10 HBAR, testnet)`);
client.close();
