import { FastifyInstance } from 'fastify';
import { checkSupabaseConnection } from '../../lib/supabase.js';

export async function healthRoutes(fastify: FastifyInstance) {
  fastify.get(
    '/',
    {
      schema: {
        description: 'Verificación del estado de salud del backend y conexión con Supabase',
        tags: ['Sistema'],
        response: {
          200: {
            type: 'object',
            properties: {
              status: { type: 'string' },
              uptime: { type: 'number' },
              timestamp: { type: 'string' },
              supabase: {
                type: 'object',
                properties: {
                  connected: { type: 'boolean' },
                  message: { type: 'string' },
                  latencyMs: { type: 'number' },
                },
              },
            },
          },
          503: {
            type: 'object',
            properties: {
              status: { type: 'string' },
              uptime: { type: 'number' },
              timestamp: { type: 'string' },
              supabase: {
                type: 'object',
                properties: {
                  connected: { type: 'boolean' },
                  message: { type: 'string' },
                  latencyMs: { type: 'number' },
                },
              },
            },
          },
        },
      },
    },
    async (_request, reply) => {
      const supabaseHealth = await checkSupabaseConnection();

      const statusCode = supabaseHealth.connected ? 200 : 503;

      return reply.code(statusCode).send({
        status: supabaseHealth.connected ? 'healthy' : 'degraded',
        uptime: Math.floor(process.uptime()),
        timestamp: new Date().toISOString(),
        supabase: supabaseHealth,
      });
    }
  );
}
