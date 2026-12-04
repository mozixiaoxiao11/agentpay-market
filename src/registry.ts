import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { SEED_SERVICES } from "./seed.js";
import type { RegisterServiceInput, Service } from "./types.js";

const dataDir = join(dirname(fileURLToPath(import.meta.url)), "..", "data");
const registryFile = join(dataDir, "services.json");

/**
 * A tiny JSON-file-backed registry. On first run it seeds itself with the
 * sample services from seed.ts. Good enough for a hackathon demo and easy
 * to audit: the whole marketplace state is one readable JSON file.
 */
export class Registry {
  private services: Service[];

  constructor() {
    mkdirSync(dataDir, { recursive: true });
    if (existsSync(registryFile)) {
      this.services = JSON.parse(readFileSync(registryFile, "utf8")) as Service[];
    } else {
      this.services = [...SEED_SERVICES];
      this.persist();
    }
  }

  private persist(): void {
    writeFileSync(registryFile, JSON.stringify(this.services, null, 2), "utf8");
  }

  list(query?: string): Service[] {
    if (!query) return [...this.services];
    const q = query.toLowerCase();
    return this.services.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.title.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q),
    );
  }

  get(name: string): Service | undefined {
    return this.services.find((s) => s.name.toLowerCase() === name.toLowerCase());
  }

  register(input: RegisterServiceInput): Service {
    if (this.get(input.name)) {
      throw new Error(`A service named "${input.name}" is already registered`);
    }
    const service: Service = { ...input, registeredAt: new Date().toISOString() };
    this.services.push(service);
    this.persist();
    return service;
  }
}
