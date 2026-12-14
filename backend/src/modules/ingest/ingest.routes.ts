import { FastifyInstance } from 'fastify';
import { authenticateDevice } from '../../middlewares/deviceAuth.js';
import { HeartbeatSchema, EventIngestSchema } from './ingest.schemas.js';
import { ingestService } from './ingest.service.js';
import { BadRequestError } from '../../lib/errors.js';

export async function ingestRoutes(fastify: FastifyInstance) {
  // Rate limiting specific to ingestion to protect from flooded devices
  const ingestRateLimit = {
    max: 120,
    timeWindow: '1 minute',
  };

  /**
   * POST /api/v1/ingest/heartbeat
   * Periodic keepalive from ESP32 node
   */
  fastify.post(
    '/heartbeat',
    {
      preHandler: [authenticateDevice],
      config: { rateLimit: ingestRateLimit },
      schema: {
        description: 'Recepción de latido (heartbeat) de nodo ESP32',
        tags: ['Ingestión IoT'],
        headers: {
          type: 'object',
          properties: {
            authorization: { type: 'string', description: 'Bearer <device_token>' },
          },
          required: ['authorization'],
        },
      },
    },
    async (request, reply) => {
      const parseResult = HeartbeatSchema.safeParse(request.body);
      if (!parseResult.success) {
        throw new BadRequestError('Payload de heartbeat inválido', parseResult.error.format());
      }

      const result = await ingestService.processHeartbeat(request.device!, parseResult.data);
      return reply.code(200).send(result);
    }
  );

  /**
   * POST /api/v1/ingest/events
   * Primary telemetry and event reporting endpoint
   */
  fastify.post(
    '/events',
    {
      preHandler: [authenticateDevice],
      config: { rateLimit: ingestRateLimit },
      schema: {
        description: 'Recepción de telemetría y eventos de motor desde nodo ESP32',
        tags: ['Ingestión IoT'],
        headers: {
          type: 'object',
          properties: {
            authorization: { type: 'string', description: 'Bearer <device_token>' },
          },
          required: ['authorization'],
        },
      },
    },
    async (request, reply) => {
      const parseResult = EventIngestSchema.safeParse(request.body);
      if (!parseResult.success) {
        throw new BadRequestError('Payload de evento inválido', parseResult.error.format());
      }

      const result = await ingestService.processEvent(request.device!, parseResult.data);
      return reply.code(200).send(result);
    }
  );
}

