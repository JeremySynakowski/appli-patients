import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

/** Empreinte salée par une fonction lente, sous la forme « sel:empreinte ». */
export function empreinte(secret: string, sel = randomBytes(16)): string {
  const calculee = scryptSync(secret, sel, 32, { N: 2 ** 15, maxmem: 64 * 1024 * 1024 });
  return `${sel.toString("hex")}:${calculee.toString("hex")}`;
}

export function correspond(secret: string, enregistree: string | undefined): boolean {
  if (!enregistree) return false;
  const sel = Buffer.from(enregistree.split(":")[0]!, "hex");
  return timingSafeEqual(Buffer.from(empreinte(secret, sel)), Buffer.from(enregistree));
}

export function verifierFormat(code: string): void {
  if (!/^\d{4}$/.test(code)) throw new Error("Le code doit comporter 4 chiffres.");
}
