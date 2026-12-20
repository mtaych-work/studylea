/**
 * AES-256-GCM encryption for sensitive values (e.g. LLM API keys).
 *
 * The master key must be provided via ENCRYPTION_MASTER_KEY env var (32 bytes / 64 hex chars).
 * If not set, a deterministic fallback is used — NOT suitable for production.
 */

import crypto from "crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;
const TAG_LENGTH = 16;
const KEY_LENGTH = 32;

let warnedMissingMasterKey = false;

function getMasterKey(): Buffer {
  const raw = process.env.ENCRYPTION_MASTER_KEY;
  if (raw) {
    const buf = Buffer.from(raw, "hex");
    if (buf.length === KEY_LENGTH) return buf;
    if (!warnedMissingMasterKey) {
      warnedMissingMasterKey = true;
      console.warn(
        "[Security] ENCRYPTION_MASTER_KEY is set but invalid (expected 64 hex chars / 32 bytes). Falling back to dev key.",
      );
    }
  } else if (!warnedMissingMasterKey) {
    warnedMissingMasterKey = true;
    console.warn(
      "[Security] ENCRYPTION_MASTER_KEY is not set. Using insecure dev fallback key — set a 64-hex-char ENCRYPTION_MASTER_KEY in .env.local and production (Vercel).",
    );
  }
  // Fallback: derive a stable key from a constant (dev only)
  const fallback = Buffer.alloc(KEY_LENGTH, 0);
  for (let i = 0; i < "mindvault-dev-master-key-do-not-use-in-production".length; i++) {
    fallback[i % KEY_LENGTH] ^= "mindvault-dev-master-key-do-not-use-in-production".charCodeAt(i);
  }
  return fallback;
}

export function encrypt(plaintext: string): { encrypted: string; iv: string } {
  const key = getMasterKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    encrypted: Buffer.concat([encrypted, tag]).toString("base64"),
    iv: iv.toString("base64"),
  };
}

export function decrypt(encrypted: string, iv: string): string {
  const key = getMasterKey();
  const ivBuf = Buffer.from(iv, "base64");
  const data = Buffer.from(encrypted, "base64");
  const tag = data.slice(-TAG_LENGTH);
  const ciphertext = data.slice(0, -TAG_LENGTH);
  const decipher = crypto.createDecipheriv(ALGORITHM, key, ivBuf);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString("utf8");
}