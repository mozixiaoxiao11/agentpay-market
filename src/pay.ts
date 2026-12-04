import {
  AccountId,
  Client,
  Hbar,
  PrivateKey,
  TransferTransaction,
} from "@hashgraph/sdk";

export interface PayResult {
  /** "live" = a real transfer was submitted; "demo" = nothing was sent */
  mode: "live" | "demo";
  serviceName: string;
  toAccountId: string;
  amountHbar: number;
  network: string;
  /** Present only in live mode — a demo NEVER invents a transaction id */
  transactionId?: string;
  hashscanUrl?: string;
  /** Present only in demo mode: why no real transfer happened */
  reason?: string;
  message: string;
}

function networkName(): string {
  return (process.env.HEDERA_NETWORK ?? "testnet").toLowerCase();
}

function operatorConfig(): { id: string; key: string } | null {
  const id = process.env.HEDERA_OPERATOR_ID?.trim();
  const key = process.env.HEDERA_OPERATOR_KEY?.trim();
  if (!id || !key) return null;
  return { id, key };
}

export function isLiveMode(): boolean {
  return operatorConfig() !== null;
}

/**
 * Pay a service's Hedera account for a hire.
 *
 * Live mode: builds and executes a real HBAR TransferTransaction on Hedera
 * testnet with @hashgraph/sdk and returns the real transaction id plus a
 * HashScan link.
 *
 * Demo mode (no funded operator configured): validates the request, builds
 * the exact transfer that WOULD be submitted, and returns it clearly marked
 * as a demo with the reason. It never fabricates a transaction id or hash.
 */
export async function payService(params: {
  serviceName: string;
  toAccountId: string;
  amountHbar: number;
}): Promise<PayResult> {
  const { serviceName, toAccountId, amountHbar } = params;
  const network = networkName();

  if (!/^\d+\.\d+\.\d+$/.test(toAccountId)) {
    throw new Error(`"${toAccountId}" is not a valid Hedera account id (expected e.g. 0.0.1234567)`);
  }
  if (!(amountHbar > 0)) {
    throw new Error("Amount must be a positive number of HBAR");
  }

  const operator = operatorConfig();
  if (!operator) {
    return {
      mode: "demo",
      serviceName,
      toAccountId,
      amountHbar,
      network,
      reason:
        "No funded Hedera operator account is configured (HEDERA_OPERATOR_ID / HEDERA_OPERATOR_KEY are empty in .env), so no transfer was submitted.",
      message:
        `DEMO MODE: a transfer of ${amountHbar} HBAR to ${toAccountId} on Hedera ${network} was prepared and validated but NOT sent. ` +
        "Add a funded testnet operator account to .env (see SETUP.md) to make payments real.",
    };
  }

  const client =
    network === "mainnet" ? Client.forMainnet() : Client.forTestnet();
  client.setOperator(AccountId.fromString(operator.id), parsePrivateKey(operator.key));

  try {
    const tx = await new TransferTransaction()
      .addHbarTransfer(operator.id, Hbar.fromTinybars(-toTinybars(amountHbar)))
      .addHbarTransfer(toAccountId, Hbar.fromTinybars(toTinybars(amountHbar)))
      .execute(client);
    const receipt = await tx.getReceipt(client);
    if (receipt.status.toString() !== "SUCCESS") {
      throw new Error(`Transfer failed with status ${receipt.status.toString()}`);
    }
    const transactionId = tx.transactionId.toString();
    return {
      mode: "live",
      serviceName,
      toAccountId,
      amountHbar,
      network,
      transactionId,
      hashscanUrl: `https://${network}.hashscan.io/transaction/${transactionId}`,
      message: `Paid ${amountHbar} HBAR to ${toAccountId} on Hedera ${network}.`,
    };
  } finally {
    client.close();
  }
}

function toTinybars(hbar: number): number {
  return Math.round(hbar * 100_000_000);
}

/** Portal keys are usually DER-encoded; raw hex ECDSA keys also occur. */
function parsePrivateKey(raw: string): PrivateKey {
  try {
    return PrivateKey.fromStringDer(raw);
  } catch {
    return PrivateKey.fromStringECDSA(raw);
  }
}
