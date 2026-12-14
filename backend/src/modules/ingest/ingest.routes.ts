import { FastifyInstance } from 'fastify';
import { authenticateDevice } from '../../middlewares/deviceAuth.js';
import { HeartbeatSchema, EventIngestSchema } from './ingest.schemas.js';
import { ingestService } from './ingest.service.js';
import { BadRequestError } from '../../lib/errors.js';
import { FrameError, FRAME_MAX_LENGTH, parseFrame } from './frame.codec.js';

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

  fastify.post(
    '/frame',
    {
      preHandler: [authenticateDevice],
      bodyLimit: FRAME_MAX_LENGTH * 2,
      config: { rateLimit: ingestRateLimit },
      schema: {
        description: 'Recepción de trama compacta PB1 (texto plano) desde nodo ESP32: telemetría (T), evento crítico (A) o latido (H)',
        tags: ['Ingestión IoT'],
        consumes: ['text/plain'],
        headers: {
          type: 'object',
          properties: {
            authorization: { type: 'string', description: 'Bearer <device_token>' },
          },
        },
      },
    },
    async (request, reply) => {
      let frame;
      try {
        frame = parseFrame(request.body);
      } catch (err) {
        if (err instanceof FrameError) {
          throw new BadRequestError(`Trama inválida: ${err.message}`);
        }
        throw err;
      }

      if (frame.uid !== request.device!.device_uid) {
        throw new BadRequestError(
          `Discrepancia en device_uid: la trama indica '${frame.uid}' pero el token autentica a '${request.device!.device_uid}'`
        );
      }

      if (frame.kind === 'heartbeat') {
        await ingestService.processHeartbeat(request.device!, frame.heartbeat);
        return reply.code(200).send({ accepted: true, duplicate: false, alert_generated: false, seq: frame.seq });
      }

      const result = await ingestService.processEvent(request.device!, frame.event, {
        rawFrame: frame.raw,
        seq: frame.seq,
      });
      return reply.code(200).send({
        accepted: result.accepted,
        duplicate: result.duplicate,
        alert_generated: Boolean(result.alert_generated),
        seq: frame.seq,
      });
    }
  );
}
