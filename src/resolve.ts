import { JsonRpcProvider } from "ethers";
import type { Registry } from "./registry.js";

export interface ResolveResult {
  name: string;
  source: "ens" | "registry";
  /** Ethereum address — present for real ENS names */
  address?: string;
  /** Hedera account id — present for registry (*.agentpay.eth) names */
  hederaAccountId?: string;
  title?: string;
  endpointUrl?: string;
}

const rpcUrl = process.env.ETH_RPC_URL ?? "https://ethereum-rpc.publicnode.com";
let provider: JsonRpcProvider | undefined;

function getProvider(): JsonRpcProvider {
  provider ??= new JsonRpcProvider(rpcUrl);
  return provider;
}

/**
 * Resolve a name to who gets paid.
 *
 * - Names ending in `.agentpay.eth` are marketplace names: they resolve from
 *   the local registry to the seller's Hedera account id.
 * - Any other `.eth` name is resolved for real against Ethereum mainnet ENS
 *   using ethers.js and a public RPC endpoint.
 */
export async function resolveName(name: string, registry: Registry): Promise<ResolveResult> {
  const normalized = name.trim().toLowerCase();

  if (normalized.endsWith(".agentpay.eth")) {
    const service = registry.get(normalized);
    if (!service) {
      throw new Error(`No service registered under "${normalized}"`);
    }
    return {
      name: normalized,
      source: "registry",
      hederaAccountId: service.hederaAccountId,
      title: service.title,
      endpointUrl: service.endpointUrl,
    };
  }

  if (normalized.endsWith(".eth")) {
    const address = await getProvider().resolveName(normalized);
    if (!address) {
      throw new Error(`ENS name "${normalized}" did not resolve to an address`);
    }
    return { name: normalized, source: "ens", address };
  }

  throw new Error(
    `"${name}" is not a resolvable name — use a real ENS name (e.g. vitalik.eth) or a marketplace name ending in .agentpay.eth`,
  );
}
