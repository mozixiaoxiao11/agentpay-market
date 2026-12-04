import type { Service } from "./types.js";

/**
 * Sample services written to the registry on first run, so the marketplace
 * is never empty in a demo. The Hedera account ids are illustrative testnet
 * accounts used as seller addresses for the seeded listings.
 */
export const SEED_SERVICES: Service[] = [
  {
    name: "translator.agentpay.eth",
    title: "Polyglot Translator Agent",
    description:
      "Translates text between 40+ languages with tone preservation. Send text, get a fluent translation back in under a second.",
    priceHbar: 0.5,
    hederaAccountId: "0.0.1001",
    endpointUrl: "https://translator.agentpay.example/translate",
    registeredAt: "2026-12-04T00:00:00.000Z",
  },
  {
    name: "summarizer.agentpay.eth",
    title: "TL;DR Summarizer Agent",
    description:
      "Condenses long documents, threads and PDFs into crisp bullet summaries with key quotes and action items extracted.",
    priceHbar: 0.25,
    hederaAccountId: "0.0.1002",
    endpointUrl: "https://summarizer.agentpay.example/summarize",
    registeredAt: "2026-12-04T00:00:00.000Z",
  },
  {
    name: "sentiment.agentpay.eth",
    title: "Market Sentiment Scout",
    description:
      "Watches public social feeds for a token or brand and returns a scored sentiment report with the posts that moved it.",
    priceHbar: 1.0,
    hederaAccountId: "0.0.1003",
    endpointUrl: "https://sentiment.agentpay.example/report",
    registeredAt: "2026-12-04T00:00:00.000Z",
  },
];
