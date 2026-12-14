import { describe, it, expect } from 'vitest';
import { hashDeviceToken, generateDeviceToken } from './crypto.js';

describe('Dispositivos IoT - Criptografía y Tokens', () => {
  it('genera un token aleatorio con prefijo devtok_ y su correspondiente hash', () => {
    const { token, hash, hint } = generateDeviceToken();

    expect(token).toBeDefined();
    expect(token.startsWith('devtok_')).toBe(true);
    expect(hash).toBeDefined();
    expect(hash.length).toBe(64); // SHA-256 hexadecimal length
    expect(hint.startsWith('tok_...')).toBe(true);
  });

  it('produce el mismo hash SHA-256 para el mismo token y pepper', () => {
    const token = 'devtok_test_deterministic_token_12345';
    const hash1 = hashDeviceToken(token);
    const hash2 = hashDeviceToken(token);

    expect(hash1).toBe(hash2);
  });

  it('produce hashes distintos para tokens distintos', () => {
    const hash1 = hashDeviceToken('devtok_token_alpha');
    const hash2 = hashDeviceToken('devtok_token_beta');

    expect(hash1).not.toBe(hash2);
  });
});

