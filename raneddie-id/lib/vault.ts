import "server-only";
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

/**
 * Encryption at rest for app vaults kept in Clerk private metadata (RanEddie Authentication's
 * two-factor secrets). The key is derived from RANEDDIE_GAME_SECRET, so the stored value is
 * unreadable in the Clerk dashboard or a metadata export. Format: v1.<iv>.<ciphertext+tag> (base64url).
 */
function key(purpose: string): Buffer {
  const s = process.env.RANEDDIE_GAME_SECRET;
  if (!s || s.length < 32) throw new Error("RANEDDIE_GAME_SECRET must be set (at least 32 characters)");
  return Buffer.from(hkdfSync("sha256", s, "raneddie-vault", purpose, 32));
}

export function seal(plain: string, purpose: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(purpose), iv);
  const body = Buffer.concat([c.update(plain, "utf8"), c.final(), c.getAuthTag()]);
  return `v1.${iv.toString("base64url")}.${body.toString("base64url")}`;
}

export function open(sealed: string | undefined, purpose: string): string | null {
  if (!sealed) return null;
  const [v, iv, body] = sealed.split(".");
  if (v !== "v1" || !iv || !body) return null;
  try {
    const buf = Buffer.from(body, "base64url");
    const d = createDecipheriv("aes-256-gcm", key(purpose), Buffer.from(iv, "base64url"));
    d.setAuthTag(buf.subarray(buf.length - 16));
    return Buffer.concat([d.update(buf.subarray(0, buf.length - 16)), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}
