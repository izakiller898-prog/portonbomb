import { FastifyRequest, FastifyReply } from 'fastify';
import { getAdminClient } from '../lib/supabase.js';
import { hashDeviceToken } from '../lib/crypto.js';
import { UnauthorizedError } from '../lib/errors.js';
import { isSupabaseConfigured } from '../config/env.js';

export interface AuthenticatedDevice {
  id: string;
  company_id: string;
  device_uid: string;
  name: string;
}

declare module 'fastify' {
  interface FastifyRequest {
    device?: AuthenticatedDevice;
  }
}

/**
 * Middleware for authenticating ESP32 / IoT device requests.
 * Tokens are sent via Authorization: Bearer <token>.
 * Token is securely hashed with salt/pepper and matched against active device_tokens.
 */
export async function authenticateDevice(request: FastifyRequest, _reply: FastifyReply) {
  const authHeader = request.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new UnauthorizedError('Credencial de dispositivo requerida en encabezado Authorization: Bearer <token>');
  }

  const rawToken = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!rawToken) {
    throw new UnauthorizedError('Token de dispositivo no proporcionado');
  }

  // Fallback demo tokens for offline/sandbox testing when Supabase is not yet configured
  if (!isSupabaseConfigured()) {
    if (rawToken === 'devtok_demo_port001_secretkey') {
      request.device = {
        id: '44444444-4444-4444-4444-444444444441',
        company_id: '11111111-1111-1111-1111-111111111111',
        device_uid: 'ESP32-PORT-001',
        name: '[DEMO] Nodo ESP32 Acceso Principal',
      };
      return;
    }
    if (rawToken.startsWith('devtok_demo_')) {
      request.device = {
        id: '44444444-4444-4444-4444-444444444443',
        company_id: '11111111-1111-1111-1111-111111111111',
        device_uid: 'ESP32-PORT-003',
        name: '[DEMO] Nodo ESP32 Andén Norte',
      };
      return;
    }
  }

  const tokenHash = hashDeviceToken(rawToken);
  const adminClient = getAdminClient();

  // Find active, unrevoked token and join device
  const { data: tokenRecord, error } = await adminClient
    .from('device_tokens')
    .select(`
      id,
      device_id,
      is_revoked,
      device:devices (
        id,
        company_id,
        device_uid,
        name,
        status
      )
    `)
    .eq('token_hash', tokenHash)
    .eq('is_revoked', false)
    .single();

  if (error || !tokenRecord || !tokenRecord.device) {
    throw new UnauthorizedError('Dispositivo desconocido, token inválido o credencial revocada');
  }

  const device = Array.isArray(tokenRecord.device) ? tokenRecord.device[0] : tokenRecord.device;

  request.device = {
    id: device.id,
    company_id: device.company_id,
    device_uid: device.device_uid,
    name: device.name,
  };
}

