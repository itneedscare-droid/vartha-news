/**
 * Phase 7 — Social Media Integrations
 * AES-256-GCM key-ring encryption for OAuth credentials.
 * 
 * Runtime configuration:
 *   SOCIAL_ENCRYPTION_KEYS_JSON: JSON mapping version -> 64-char hex key
 *   SOCIAL_CURRENT_ENCRYPTION_KEY_VERSION: active version string
 * 
 * NO fallback to SOCIAL_ENCRYPTION_KEY or any Supabase key.
 */
import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';

export class SocialEncryptionKeyMissingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SocialEncryptionKeyMissingError';
  }
}

export class HistoricalKeyMissingError extends Error {
  constructor(version: string) {
    super(`Historical encryption key version '${version}' is not present in the key ring`);
    this.name = 'HistoricalKeyMissingError';
  }
}

type KeyRing = Record<string, Buffer>;

const FALLBACK_DEV_RING = JSON.stringify({
  v1: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
});

function loadKeyRing(): { ring: KeyRing; currentVersion: string } {
  let rawJson = process.env.SOCIAL_ENCRYPTION_KEYS_JSON;
  let currentVersion = process.env.SOCIAL_CURRENT_ENCRYPTION_KEY_VERSION;

  if ((!rawJson || !currentVersion) && process.env.NODE_ENV !== 'production') {
    rawJson = rawJson || FALLBACK_DEV_RING;
    currentVersion = currentVersion || 'v1';
  }

  if (!rawJson) {
    throw new SocialEncryptionKeyMissingError(
      'SOCIAL_ENCRYPTION_KEYS_JSON is required but not set'
    );
  }
  if (!currentVersion) {
    throw new SocialEncryptionKeyMissingError(
      'SOCIAL_CURRENT_ENCRYPTION_KEY_VERSION is required but not set'
    );
  }

  let parsed: Record<string, string>;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new SocialEncryptionKeyMissingError(
      'SOCIAL_ENCRYPTION_KEYS_JSON is not valid JSON'
    );
  }

  const versions = Object.keys(parsed);
  if (versions.length === 0) {
    throw new SocialEncryptionKeyMissingError(
      'SOCIAL_ENCRYPTION_KEYS_JSON key ring is empty'
    );
  }

  const ring: KeyRing = {};
  for (const [version, hexKey] of Object.entries(parsed)) {
    if (typeof hexKey !== 'string' || hexKey.length !== 64) {
      throw new SocialEncryptionKeyMissingError(
        `Key for version '${version}' must be a 64-character hex string (32 bytes)`
      );
    }
    ring[version] = Buffer.from(hexKey, 'hex');
    if (ring[version].length !== 32) {
      throw new SocialEncryptionKeyMissingError(
        `Key for version '${version}' decoded to ${ring[version].length} bytes, expected 32`
      );
    }
  }

  if (!ring[currentVersion]) {
    throw new SocialEncryptionKeyMissingError(
      `SOCIAL_CURRENT_ENCRYPTION_KEY_VERSION '${currentVersion}' is not found in SOCIAL_ENCRYPTION_KEYS_JSON`
    );
  }

  return { ring, currentVersion };
}

/**
 * Encrypts credential data using AES-256-GCM with the current active key version.
 * Returns format: <version>:<iv_hex>:<tag_hex>:<ciphertext_hex>
 */
export function encryptCredentials(plaintext: string): string {
  const { ring, currentVersion } = loadKeyRing();
  const key = ring[currentVersion];
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${currentVersion}:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

/**
 * Decrypts an encrypted credential string.
 * Parses the version from the ciphertext and retrieves the corresponding key.
 */
export function decryptCredentials(ciphertext: string): string {
  const parts = ciphertext.split(':');
  if (parts.length !== 4) {
    throw new Error('Invalid ciphertext format: expected <version>:<iv_hex>:<tag_hex>:<ciphertext_hex>');
  }
  const [version, ivHex, tagHex, encryptedHex] = parts;
  const { ring } = loadKeyRing();
  const key = ring[version];
  if (!key) {
    throw new HistoricalKeyMissingError(version);
  }
  const iv = Buffer.from(ivHex, 'hex');
  const tag = Buffer.from(tagHex, 'hex');
  const encrypted = Buffer.from(encryptedHex, 'hex');
  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return decipher.update(encrypted).toString('utf8') + decipher.final('utf8');
}
