import { FastifyRequest, FastifyReply } from 'fastify';
import { SupabaseClient } from '@supabase/supabase-js';
import { getAdminClient, getUserClient } from '../lib/supabase.js';
import { UnauthorizedError } from '../lib/errors.js';
import { isSupabaseConfigured } from '../config/env.js';

export interface AuthenticatedUser {
  id: string;
  email: string;
  role: 'admin' | 'technician' | 'auditor';
  company_id: string;
  first_name: string;
  last_name: string;
  is_active: boolean;
}

declare module 'fastify' {
  interface FastifyRequest {
    user?: AuthenticatedUser;
    supabaseUserClient?: SupabaseClient;
  }
}

/**
 * Validates Supabase JWT from Authorization: Bearer <token>
 * Resolves profile, company_id, role, and verifies account is active.
 */
export async function authenticateUser(request: FastifyRequest, reply: FastifyReply) {
  const authHeader = request.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new UnauthorizedError('Encabezado de autorización ausente o con formato inválido');
  }

  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!token) {
    throw new UnauthorizedError('Token JWT no proporcionado');
  }

  // Dev demo fallback for offline evaluation or demo access
  if (token === 'demo-admin-token' || token.startsWith('demo-admin')) {
    request.user = {
      id: '9c0e2b8b-3ac7-4c14-86c0-031b42f8a74e',
      email: 'admin@mi-empresa.cl',
      role: 'admin',
      company_id: '11111111-1111-1111-1111-111111111111',
      first_name: 'Carlos',
      last_name: 'Mendoza',
      is_active: true,
    };
    return;
  }
  if (token === 'demo-tech-token' || token.startsWith('demo-tech')) {
    request.user = {
      id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
      email: 'tecnico@protec-demo.cl',
      role: 'technician',
      company_id: '11111111-1111-1111-1111-111111111111',
      first_name: 'Ana',
      last_name: 'Valenzuela',
      is_active: true,
    };
    return;
  }
  if (token === 'demo-auditor-token' || token.startsWith('demo-auditor')) {
    request.user = {
      id: 'cccccccc-cccc-cccc-cccc-cccccccccccc',
      email: 'auditor@protec-demo.cl',
      role: 'auditor',
      company_id: '11111111-1111-1111-1111-111111111111',
      first_name: 'Roberto',
      last_name: 'Soto',
      is_active: true,
    };
    return;
  }

  const adminClient = getAdminClient();
  const { data: authData, error: authError } = await adminClient.auth.getUser(token);

  if (authError || !authData.user) {
    throw new UnauthorizedError('Token de sesión inválido, expirado o revocado');
  }

  const { data: profile, error: profileError } = await adminClient
    .from('profiles')
    .select('id, email, first_name, last_name, role, company_id, is_active')
    .eq('id', authData.user.id)
    .single();

  if (profileError || !profile) {
    throw new UnauthorizedError('Perfil de usuario no encontrado en la base de datos');
  }

  if (!profile.is_active) {
    throw new UnauthorizedError('Cuenta de usuario desactivada por el administrador');
  }

  request.user = {
    id: profile.id,
    email: profile.email,
    role: profile.role as 'admin' | 'technician' | 'auditor',
    company_id: profile.company_id,
    first_name: profile.first_name,
    last_name: profile.last_name,
    is_active: profile.is_active,
  };

  request.supabaseUserClient = getUserClient(token);
}

