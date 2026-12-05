import "dotenv/config";
import express from "express";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { isLiveMode, payService } from "./pay.js";
import { Registry } from "./registry.js";
import { resolveName } from "./resolve.js";
import { getUniswapQuote } from "./uniswap.js";
import type { RegisterServiceInput } from "./types.js";

const app = express();
const registry = new Registry();
const port = Number(process.env.PORT ?? 3000);
const publicDir = join(dirname(fileURLToPath(import.meta.url)), "..", "public");

app.use(express.json());
app.use(express.static(publicDir));

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, payments: isLiveMode() ? "live" : "demo" });
});

/** Discover: list all services, optionally filtered by ?q= */
app.get("/api/services", (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q : undefined;
  res.json(registry.list(q));
});

/** Look up one service by its marketplace name */
app.get("/api/services/:name", (req, res) => {
  const service = registry.get(req.params.name);
  if (!service) {
    res.status(404).json({ error: `No service registered under "${req.params.name}"` });
    return;
  }
  res.json(service);
});

/** Register a new service */
app.post("/api/services", (req, res) => {
  const body = req.body as Partial<RegisterServiceInput>;
  const { name, title, description, hederaAccountId, endpointUrl } = body;
  const priceHbar = Number(body.priceHbar);

  if (!name || !title || !description || !hederaAccountId || !endpointUrl || !(priceHbar > 0)) {
    res.status(400).json({
      error:
        "Required: name, title, description, priceHbar (> 0), hederaAccountId, endpointUrl",
    });
    return;
  }
  if (!name.toLowerCase().endsWith(".agentpay.eth")) {
    res.status(400).json({ error: 'Service names must end in ".agentpay.eth"' });
    return;
  }
  if (!/^\d+\.\d+\.\d+$/.test(hederaAccountId)) {
    res.status(400).json({ error: 'hederaAccountId must look like "0.0.1234567"' });
    return;
  }

  try {
    const service = registry.register({
      name: name.toLowerCase(),
      title,
      description,
      priceHbar,
      hederaAccountId,
      endpointUrl,
    });
    res.status(201).json(service);
  } catch (err) {
    res.status(409).json({ error: (err as Error).message });
  }
});

/** Reference rate: live WETH/USDC price read from the Uniswap v3 pool */
app.get("/api/uniswap/quote", async (_req, res) => {
  try {
    res.json(await getUniswapQuote());
  } catch (err) {
    res.status(502).json({ error: (err as Error).message });
  }
});

/** Resolve a name: real ENS for *.eth, the registry for *.agentpay.eth */
app.post("/api/resolve", async (req, res) => {
  const { name } = req.body as { name?: string };
  if (!name) {
    res.status(400).json({ error: "Required: name" });
    return;
  }
  try {
    res.json(await resolveName(name, registry));
  } catch (err) {
    res.status(404).json({ error: (err as Error).message });
  }
});

/** Hire & pay a service: resolve its name, then transfer HBAR on Hedera */
app.post("/api/pay", async (req, res) => {
  const { serviceName, amount } = req.body as { serviceName?: string; amount?: number };
  if (!serviceName) {
    res.status(400).json({ error: "Required: serviceName" });
    return;
  }
  const service = registry.get(serviceName);
  if (!service) {
    res.status(404).json({ error: `No service registered under "${serviceName}"` });
    return;
  }
  const amountHbar = amount !== undefined ? Number(amount) : service.priceHbar;
  try {
    const resolution = await resolveName(service.name, registry);
    const payment = await payService({
      serviceName: service.name,
      toAccountId: service.hederaAccountId,
      amountHbar,
    });
    res.json({ service, resolution, payment });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.listen(port, () => {
  console.log(`AgentPay Market running at http://localhost:${port}`);
  console.log(
    isLiveMode()
      ? "Payments: LIVE (Hedera operator configured)"
      : "Payments: DEMO mode (no Hedera operator in .env — see SETUP.md)",
  );
});
