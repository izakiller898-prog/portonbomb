import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { authenticateUser } from '../../middlewares/auth.js';
import { requireRole } from '../../middlewares/roles.js';
import { getAdminClient } from '../../lib/supabase.js';
import { BadRequestError, NotFoundError, ForbiddenError } from '../../lib/errors.js';
import { isSupabaseConfigured } from '../../config/env.js';

const UserInviteSchema = z.object({
  email: z.string().email(),
  first_name: z.string().min(2).max(50),
  last_name: z.string().min(2).max(50),
  role: z.enum(['admin', 'technician', 'auditor']),
  phone: z.string().max(20).optional(),
});

const RoleUpdateSchema = z.object({
  role: z.enum(['admin', 'technician', 'auditor']),
});

const StatusUpdateSchema = z.object({
  is_active: z.boolean(),
});

export async function usersRoutes(fastify: FastifyInstance) {
  /**
   * GET /api/v1/users
   * List all company members (Admin only)
   */
  fastify.get(
    '/',
    {
      preHandler: [authenticateUser, requireRole(['admin'])],
      schema: { description: 'Listar usuarios de la empresa (Administrador)', tags: ['Usuarios'] },
    },
    async (request, reply) => {
      const user = request.user!;

      if (!isSupabaseConfigured()) {
        return reply.send([
          { id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', email: 'admin@protec-demo.cl', first_name: 'Carlos', last_name: 'Mendoza', role: 'admin', is_active: true, phone: '+56 9 9123 4567' },
          { id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', email: 'tecnico@protec-demo.cl', first_name: 'Ana', last_name: 'Valenzuela', role: 'technician', is_active: true, phone: '+56 9 8234 5678' },
          { id: 'cccccccc-cccc-cccc-cccc-cccccccccccc', email: 'auditor@protec-demo.cl', first_name: 'Roberto', last_name: 'Soto', role: 'auditor', is_active: true, phone: '+56 9 7345 6789' },
        ]);
      }

      const client = request.supabaseUserClient || getAdminClient();

      const { data, error } = await client
        .from('profiles')
        .select('id, email, first_name, last_name, role, phone, is_active, created_at')
        .eq('company_id', user.company_id)
        .order('created_at', { ascending: true });

      if (error) throw error;
      return reply.send(data || []);
    }
  );

  /**
   * POST /api/v1/users/invite
   * Create / Invite a user to the company
   */
  fastify.post(
    '/invite',
    {
      preHandler: [authenticateUser, requireRole(['admin'])],
      schema: { description: 'Crear e invitar a un usuario nuevo a la empresa', tags: ['Usuarios'] },
    },
    async (request, reply) => {
      const body = UserInviteSchema.parse(request.body);
      const user = request.user!;

      if (!isSupabaseConfigured()) {
        return reply.code(201).send({
          id: 'mock-invited-user-id',
          ...body,
          company_id: user.company_id,
          is_active: true,
          message: 'Usuario creado exitosamente (modo demo)',
        });
      }

      const admin = getAdminClient();

      // Check if email already in use in company
      const { data: existingProfile } = await admin
        .from('profiles')
        .select('id')
        .eq('email', body.email)
        .maybeSingle();

      if (existingProfile) {
        throw new BadRequestError('Ya existe un usuario registrado con este correo electrónico');
      }

      // Create Supabase Auth User with temporary invite
      const { data: authUser, error: authError } = await admin.auth.admin.createUser({
        email: body.email,
        email_confirm: true,
        user_metadata: {
          first_name: body.first_name,
          last_name: body.last_name,
        },
      });

      if (authError || !authUser.user) {
        throw new BadRequestError(`Error en autenticación: ${authError?.message}`);
      }

      // Create Profile in public.profiles
      const { data: profile, error: profileError } = await admin
        .from('profiles')
        .insert({
          id: authUser.user.id,
          company_id: user.company_id,
          first_name: body.first_name,
          last_name: body.last_name,
          email: body.email,
          phone: body.phone,
          role: body.role,
          is_active: true,
        })
        .select()
        .single();

      if (profileError) {
        // Rollback auth user
        await admin.auth.admin.deleteUser(authUser.user.id);
        throw new BadRequestError(`Error al crear perfil: ${profileError.message}`);
      }

      await admin.from('audit_logs').insert({
        company_id: user.company_id,
        user_id: user.id,
        action: 'INVITE_USER',
        entity_type: 'profile',
        entity_id: profile.id,
        details: { email: body.email, role: body.role },
      });

      return reply.code(201).send(profile);
    }
  );

  /**
   * PUT /api/v1/users/:id/role
   * Update user role (cannot change own role)
   */
  fastify.put(
    '/:id/role',
    {
      preHandler: [authenticateUser, requireRole(['admin'])],
      schema: { description: 'Modificar rol asignado a un usuario', tags: ['Usuarios'] },
    },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const body = RoleUpdateSchema.parse(request.body);
      const user = request.user!;

      if (id === user.id) {
        throw new ForbiddenError('No puede modificar su propio rol para prevenir pérdida de acceso administrativo');
      }

      if (!isSupabaseConfigured()) {
        return reply.send({ id, role: body.role, message: 'Rol actualizado (modo demo)' });
      }

      const client = request.supabaseUserClient || getAdminClient();

      const { data, error } = await client
        .from('profiles')
        .update({ role: body.role })
        .eq('id', id)
        .eq('company_id', user.company_id)
        .select()
        .single();

      if (error || !data) throw new NotFoundError('Usuario no encontrado');

      await client.from('audit_logs').insert({
        company_id: user.company_id,
        user_id: user.id,
        action: 'UPDATE_USER_ROLE',
        entity_type: 'profile',
        entity_id: id,
        details: { new_role: body.role },
      });

      return reply.send(data);
    }
  );

  /**
   * PUT /api/v1/users/:id/status
   * Activate or deactivate user account
   */
  fastify.put(
    '/:id/status',
    {
      preHandler: [authenticateUser, requireRole(['admin'])],
      schema: { description: 'Activar o desactivar cuenta de usuario', tags: ['Usuarios'] },
    },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const body = StatusUpdateSchema.parse(request.body);
      const user = request.user!;

      if (id === user.id) {
        throw new ForbiddenError('No puede desactivar su propia cuenta de administrador');
      }

      if (!isSupabaseConfigured()) {
        return reply.send({ id, is_active: body.is_active, message: 'Estado de usuario actualizado (modo demo)' });
      }

      const client = request.supabaseUserClient || getAdminClient();

      const { data, error } = await client
        .from('profiles')
        .update({ is_active: body.is_active })
        .eq('id', id)
        .eq('company_id', user.company_id)
        .select()
        .single();

      if (error || !data) throw new NotFoundError('Usuario no encontrado');

      await client.from('audit_logs').insert({
        company_id: user.company_id,
        user_id: user.id,
        action: body.is_active ? 'ACTIVATE_USER' : 'DEACTIVATE_USER',
        entity_type: 'profile',
        entity_id: id,
        details: { is_active: body.is_active },
      });

      return reply.send(data);
    }
  );
}

