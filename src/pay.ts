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
  /** Which transport carried a live payment: native SDK gRPC or Hashio EVM relay */
  transport?: "native" | "evm-relay";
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
 * HashScan link. If the native gRPC transport is unreachable from the host
 * (some sandboxes/cloud shells block it), it falls back to the Hashio EVM
 * relay: a signed EVM transfer of HBAR to the recipient account's EVM
 * address — still a real, on-chain Hedera payment, verifiable on HashScan.
 * HEDERA_TRANSPORT=native|relay|auto (default auto) selects the behaviour.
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

  const transportPref = (
    process.env.HEDERA_TRANSPORT ?? "auto"
  ).toLowerCase();
  let nativeError: Error | null = null;

  if (transportPref !== "relay") {
    try {
      return await payNative(operator, serviceName, toAccountId, amountHbar, network);
    } catch (err) {
      nativeError = err as Error;
      if (transportPref === "native") throw nativeError;
      // "auto": fall through to the EVM relay below.
    }
  }

  try {
    return await payViaRelay(operator, serviceName, toAccountId, amountHbar, network);
  } catch (relayErr) {
    if (nativeError) {
      throw new Error(
        `Native transfer failed (${nativeError.message}); EVM relay fallback also failed (${(relayErr as Error).message})`,
      );
    }
    throw relayErr;
  }
}

/** Native transport: HBAR TransferTransaction via @hashgraph/sdk (gRPC). */
async function payNative(
  operator: { id: string; key: string },
  serviceName: string,
  toAccountId: string,
  amountHbar: number,
  network: string,
): Promise<PayResult> {
  const client =
    network === "mainnet" ? Client.forMainnet() : Client.forTestnet();
  client.setOperator(AccountId.fromString(operator.id), parsePrivateKey(operator.key));
  // Bound the attempt so the "auto" fallback to the relay stays responsive.
  client.setMaxAttempts(3);
  client.setRequestTimeout(20_000);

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
      transport: "native",
      message: `Paid ${amountHbar} HBAR to ${toAccountId} on Hedera ${network}.`,
    };
  } finally {
    client.close();
  }
}

/**
 * Relay transport: a signed EVM transfer of HBAR via the Hashio JSON-RPC
 * relay, to the recipient account's EVM address (looked up on the mirror
 * node). Settles on Hedera and is verifiable on HashScan like any other
 * transaction. Used when native gRPC is unreachable from the host.
 */
async function payViaRelay(
  operator: { id: string; key: string },
  serviceName: string,
  toAccountId: string,
  amountHbar: number,
  network: string,
): Promise<PayResult> {
  const evmAddress = await fetchEvmAddress(toAccountId, network);
  if (!evmAddress) {
    throw new Error(
      `Recipient ${toAccountId} was not found on Hedera ${network} (no EVM address on the mirror node)`,
    );
  }
  const { JsonRpcProvider, Wallet, parseEther } = await import("ethers");
  const provider = new JsonRpcProvider(`https://${network}.hashio.io/api`);
  const wallet = new Wallet(operatorHexKey(operator.key), provider);
  const tx = await wallet.sendTransaction({
    to: evmAddress,
    value: parseEther(amountHbar.toString()),
  });
  const receipt = await tx.wait();
  if (!receipt || receipt.status !== 1) {
    throw new Error("EVM relay transfer did not confirm successfully");
  }
  return {
    mode: "live",
    serviceName,
    toAccountId,
    amountHbar,
    network,
    transactionId: tx.hash,
    hashscanUrl: `https://${network}.hashscan.io/transaction/${tx.hash}`,
    transport: "evm-relay",
    message: `Paid ${amountHbar} HBAR to ${toAccountId} on Hedera ${network} via the Hashio EVM relay.`,
  };
}

/** The account's EVM address from the public mirror node, or null. */
async function fetchEvmAddress(
  accountId: string,
  network: string,
): Promise<string | null> {
  const base =
    network === "mainnet"
      ? "https://mainnet-public.mirrornode.hedera.com"
      : "https://testnet.mirrornode.hedera.com";
  try {
    const res = await fetch(`${base}/api/v1/accounts/${accountId}`);
    if (!res.ok) return null;
    const json = (await res.json()) as { evm_address?: string };
    return json.evm_address ?? null;
  } catch {
    return null;
  }
}

/** Raw hex private key for ethers, from a DER or hex operator key. */
function operatorHexKey(raw: string): string {
  try {
    return "0x" + PrivateKey.fromStringDer(raw).toStringRaw();
  } catch {
    return raw.startsWith("0x") ? raw : "0x" + raw;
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
