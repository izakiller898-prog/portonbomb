import { FastifyRequest, FastifyReply } from 'fastify';
import { ForbiddenError, UnauthorizedError } from '../lib/errors.js';

export function requireRole(allowedRoles: Array<'admin' | 'technician' | 'auditor'>) {
  return async (request: FastifyRequest, _reply: FastifyReply) => {
    if (!request.user) {
      throw new UnauthorizedError('Se requiere usuario autenticado');
    }

    if (!allowedRoles.includes(request.user.role)) {
      throw new ForbiddenError(
        `Acceso denegado: El rol '${request.user.role}' no tiene permiso para este recurso. Roles permitidos: ${allowedRoles.join(', ')}`
      );
    }
  };
}

