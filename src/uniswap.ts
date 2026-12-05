import { Contract, JsonRpcProvider } from "ethers";

/**
 * Uniswap v3 reference pricing.
 *
 * AgentPay reads the live WETH/USDC pool price on Ethereum mainnet directly
 * from Uniswap v3 contracts (Factory.getPool + Pool.slot0) through a public
 * RPC endpoint — no API key, no off-chain price feed. The marketplace uses
 * it as a reference rate so agent service prices can be compared against the
 * broader market. Read-only: it never signs or submits anything.
 */

const FACTORY = "0x1F98431c8aD98523631AE4a59f267346ea31F984"; // Uniswap v3 Factory (mainnet)
const WETH = "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2";
const USDC = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48";
const FEE_TIER = 3000; // 0.30% pool

const FACTORY_ABI = [
  "function getPool(address tokenA, address tokenB, uint24 fee) view returns (address pool)",
];
const POOL_ABI = [
  "function slot0() view returns (uint160 sqrtPriceX96, int24 tick, uint16 observationIndex, uint16 observationCardinality, uint16 observationCardinalityNext, uint8 feeProtocol, bool unlocked)",
  "function token0() view returns (address)",
];

export interface UniswapQuote {
  pair: string;
  feeTier: number;
  pool: string;
  /** Human-readable price: USDC per 1 ETH, from the pool's slot0 */
  usdcPerEth: number;
  source: string;
  network: string;
  fetchedAt: string;
}

const rpcUrl = process.env.ETH_RPC_URL ?? "https://ethereum-rpc.publicnode.com";
let provider: JsonRpcProvider | undefined;

function getProvider(): JsonRpcProvider {
  provider ??= new JsonRpcProvider(rpcUrl);
  return provider;
}

let cache: { quote: UniswapQuote; at: number } | undefined;
const CACHE_MS = 60_000;

export async function getUniswapQuote(): Promise<UniswapQuote> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.quote;

  const p = getProvider();
  const factory = new Contract(FACTORY, FACTORY_ABI, p);
  const poolAddress: string = await factory.getPool(WETH, USDC, FEE_TIER);
  if (!poolAddress || poolAddress === "0x0000000000000000000000000000000000000000") {
    throw new Error("Uniswap v3 WETH/USDC pool not found");
  }
  const pool = new Contract(poolAddress, POOL_ABI, p);
  const [slot0, token0] = await Promise.all([pool.slot0(), pool.token0()]);
  const sqrtPriceX96 = slot0.sqrtPriceX96 as bigint;

  // slot0 price = token1/token0 in raw units: (sqrtPriceX96 / 2^96)^2.
  const sqrtP = Number(sqrtPriceX96) / 2 ** 96;
  const rawPrice = sqrtP * sqrtP;
  // token0 is USDC (6 decimals) for this pool; token1 is WETH (18 decimals).
  // USDC per ETH = 10^(18-6) / rawPrice. If the pool's token0 were WETH
  // instead, the relation inverts.
  const usdcPerEth =
    (token0 as string).toLowerCase() === USDC.toLowerCase()
      ? 1e12 / rawPrice
      : rawPrice * 1e12;

  const quote: UniswapQuote = {
    pair: "WETH/USDC",
    feeTier: FEE_TIER,
    pool: poolAddress,
    usdcPerEth: Math.round(usdcPerEth * 100) / 100,
    source: "Uniswap v3 pool slot0, read on-chain via public RPC",
    network: "Ethereum mainnet",
    fetchedAt: new Date().toISOString(),
  };
  cache = { quote, at: Date.now() };
  return quote;
}
