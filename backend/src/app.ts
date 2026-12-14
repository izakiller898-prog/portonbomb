import Fastify, { FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import { env } from './config/env.js';
import { AppError } from './lib/errors.js';
import { healthRoutes } from './modules/health/health.routes.js';
import { ingestRoutes } from './modules/ingest/ingest.routes.js';
import { dashboardRoutes } from './modules/dashboard/dashboard.routes.js';
import { alertsRoutes } from './modules/alerts/alerts.routes.js';
import { sitesRoutes } from './modules/sites/sites.routes.js';
import { gatesRoutes } from './modules/gates/gates.routes.js';
import { devicesRoutes } from './modules/devices/devices.routes.js';
import { telemetryRoutes } from './modules/telemetry/telemetry.routes.js';
import { workOrdersRoutes } from './modules/workOrders/workOrders.routes.js';
import { usersRoutes } from './modules/users/users.routes.js';
import { auditRoutes } from './modules/audit/audit.routes.js';

export function buildApp(): FastifyInstance {
  const fastify = Fastify({
    logger: {
      level: env.LOG_LEVEL,
      redact: ['req.headers.authorization', 'req.headers["x-api-key"]'],
    },
    disableRequestLogging: false,
    requestIdHeader: 'x-request-id',
  });

  // Security Headers
  fastify.register(helmet, {
    contentSecurityPolicy: false, // Allows Swagger UI to run cleanly in dev
  });

  // CORS Configuration
  const allowedOrigins = env.ALLOWED_ORIGINS.split(',').map((o) => o.trim());
  fastify.register(cors, {
    origin: (origin, cb) => {
      // Allow requests with no origin (like mobile apps, curl, or ESP32)
      if (!origin || allowedOrigins.includes(origin) || allowedOrigins.includes('*')) {
        cb(null, true);
        return;
      }
      cb(new Error('No autorizado por política CORS'), false);
    },
    credentials: true,
  });

  // Global Rate Limiting
  fastify.register(rateLimit, {
    max: 300,
    timeWindow: '1 minute',
  });

  // OpenAPI / Swagger Documentation
  fastify.register(swagger, {
    openapi: {
      info: {
        title: 'API de Monitoreo y Gestión de Portones IoT',
        description: 'Plataforma web y API REST para supervisión de motores, telemetría e ingestión de eventos IoT',
        version: '1.0.0',
      },
      servers: [
        {
          url: `http://localhost:${env.PORT}`,
          description: 'Servidor Local de Desarrollo',
        },
      ],
      components: {
        securitySchemes: {
          bearerAuth: {
            type: 'http',
            scheme: 'bearer',
            bearerFormat: 'JWT',
            description: 'Supabase Auth Access Token',
          },
          deviceTokenAuth: {
            type: 'http',
            scheme: 'bearer',
            description: 'Token individual de hardware para nodo ESP32',
          },
        },
      },
    },
  });

  fastify.register(swaggerUi, {
    routePrefix: '/docs',
    uiConfig: {
      docExpansion: 'list',
      deepLinking: false,
    },
    staticCSP: true,
  });

  // Centralized Error Handling
  fastify.setErrorHandler((error: any, request, reply) => {
    const requestId = request.id;

    if (error instanceof AppError) {
      request.log.warn({ err: error, requestId }, error.message);
      return reply.code(error.statusCode).send({
        code: error.code,
        message: error.message,
        details: error.details,
        requestId,
      });
    }

    // Fastify Validation Errors
    if (error && error.validation) {
      return reply.code(400).send({
        code: 'VALIDATION_ERROR',
        message: 'Error en la validación de los datos enviados',
        details: error.validation,
        requestId,
      });
    }

    const statusCode = typeof error?.statusCode === 'number' ? error.statusCode : 500;
    if (statusCode >= 400 && statusCode < 500) {
      request.log.warn({ err: error, requestId }, error.message);
      return reply.code(statusCode).send({
        code: error.code || 'CLIENT_ERROR',
        message:
          statusCode === 413
            ? 'El cuerpo de la solicitud supera el tamaño permitido'
            : statusCode === 429
              ? 'Demasiadas solicitudes. Espere un momento antes de reintentar.'
              : error.message,
        requestId,
      });
    }

    // Unhandled / Internal Errors (Never leak stack trace to client)
    request.log.error({ err: error, requestId }, 'Error interno no controlado');
    return reply.code(500).send({
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Ocurrió un error interno en el servidor. Por favor reintente más tarde.',
      requestId,
    });
  });

  // 404 Handler
  fastify.setNotFoundHandler((request, reply) => {
    reply.code(404).send({
      code: 'NOT_FOUND',
      message: `Ruta no encontrada: ${request.method} ${request.url}`,
      requestId: request.id,
    });
  });

  // Register API Routes
  fastify.register(
    async (api) => {
      api.register(healthRoutes, { prefix: '/health' });
      api.register(ingestRoutes, { prefix: '/ingest' });
      api.register(dashboardRoutes, { prefix: '/dashboard' });
      api.register(alertsRoutes, { prefix: '/alerts' });
      api.register(sitesRoutes, { prefix: '/sites' });
      api.register(gatesRoutes, { prefix: '/gates' });
      api.register(devicesRoutes, { prefix: '/devices' });
      api.register(telemetryRoutes, { prefix: '/telemetry' });
      api.register(workOrdersRoutes, { prefix: '/work-orders' });
      api.register(usersRoutes, { prefix: '/users' });
      api.register(auditRoutes, { prefix: '/audit-logs' });
    },
    { prefix: '/api/v1' }
  );

  return fastify;
}
