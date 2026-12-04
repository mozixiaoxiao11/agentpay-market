export interface Service {
  /** ENS-style name, e.g. "translator.agentpay.eth" */
  name: string;
  title: string;
  description: string;
  /** Price per call, in HBAR */
  priceHbar: number;
  /** Seller's Hedera account id, e.g. "0.0.1234567" */
  hederaAccountId: string;
  /** Where the service can be invoked */
  endpointUrl: string;
  /** ISO timestamp of registration */
  registeredAt: string;
}

export interface RegisterServiceInput {
  name: string;
  title: string;
  description: string;
  priceHbar: number;
  hederaAccountId: string;
  endpointUrl: string;
}
