import crypto from 'crypto';
import { env } from '../config/env.js';

/**
 * Generates a SHA-256 hash of the device bearer token combined with the server pepper.
 * Ensures bearer tokens are never stored in plaintext in the database.
 */
export function hashDeviceToken(token: string): string {
  return crypto
    .createHash('sha256')
    .update(`${token}:${env.DEVICE_TOKEN_PEPPER}`)
    .digest('hex');
}

/**
 * Generates a secure, cryptographically random provisioning token for a device.
 * Prefixed with 'devtok_' for easy identification.
 */
export function generateDeviceToken(): { token: string; hash: string; hint: string } {
  const randomBytes = crypto.randomBytes(32).toString('hex');
  const token = `devtok_${randomBytes}`;
  const hash = hashDeviceToken(token);
  const hint = `tok_...${token.slice(-6)}`;
  return { token, hash, hint };
}

