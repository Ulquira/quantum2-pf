// Etiqueta: Middleware Express de autenticacion JWT e inyeccion segura de identidad para auditoria
import type { NextFunction, Request, Response } from 'express';
import { verificarTokenJwt } from './authUtils';
import type { PayloadTokenJwt } from './authUtils';

declare global {
  namespace Express {
    interface Request {
      usuarioAuth?: PayloadTokenJwt;
    }
  }
}

const esRutaPublica = (method: string, path: string): boolean => {
  if (method === 'OPTIONS') return true;
  if (method === 'POST' && path === '/auth/login') return true;
  if (method === 'GET' && path === '/health') return true;
  if (method === 'GET' && /^\/apk\/evidencias\/\d+\/archivo$/.test(path)) return true;
  return false;
};

export const verificarTokenApi = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  if (esRutaPublica(req.method, req.path)) {
    next();
    return;
  }

  const authHeader = req.header('authorization') || '';
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  if (!match) {
    res.status(401).json({ error: 'Sesión requerida. Inicie sesión nuevamente.' });
    return;
  }

  const payload = verificarTokenJwt(match[1].trim());
  if (!payload) {
    res.status(401).json({ error: 'Sesión expirada o inválida. Ingrese nuevamente.' });
    return;
  }

  req.usuarioAuth = payload;
  req.headers['x-user-id'] = encodeURIComponent(payload.sub);
  req.headers['x-user-name'] = encodeURIComponent(payload.nombre);
  req.headers['x-user-rol'] = encodeURIComponent(payload.rol);

  next();
};

export const requerirRoles =
  (...rolesPermitidos: string[]) =>
  (req: Request, res: Response, next: NextFunction): void => {
    const rolUsuario = (req.usuarioAuth?.rol || '').trim().toUpperCase();
    if (!rolUsuario || !rolesPermitidos.includes(rolUsuario)) {
      res.status(403).json({ error: 'No cuenta con permisos para realizar esta acción.' });
      return;
    }
    next();
  };