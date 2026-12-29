// Etiqueta: Utilidades criptograficas de contraseñas (scrypt) y firma/verificacion JWT HS256 nativa
import crypto from 'crypto';

const JWT_TTL_SECONDS = 12 * 60 * 60;

export interface PayloadTokenJwt {
  sub: string;
  dni: string;
  nombre: string;
  rol: string;
  contrata: string | null;
  cuadrilla: string | null;
  iat?: number;
  exp?: number;
}

const obtenerJwtSecret = (): string => {
  const secret = process.env.JWT_SECRET?.trim();
  if (secret) return secret;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET no configurado en el entorno de producción');
  }
  return 'pf-quantum-dev-local-secret-key';
};

export const hashPassword = (plain: string): string => {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `${salt}:${derived}`;
};

export const verificarPassword = (
  plain: string,
  hashGuardado: string | null,
  dniFallback: string
): boolean => {
  if (!hashGuardado) return plain === dniFallback;
  if (!hashGuardado.includes(':')) return plain === hashGuardado;
  const [salt, key] = hashGuardado.split(':');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(key, 'hex'), Buffer.from(derived, 'hex'));
};

export const verificarPasswordAsync = (
  plain: string,
  hashGuardado: string | null,
  dniFallback: string
): Promise<boolean> => {
  if (!hashGuardado) return Promise.resolve(plain === dniFallback);
  if (!hashGuardado.includes(':')) return Promise.resolve(plain === hashGuardado);
  const [salt, key] = hashGuardado.split(':');
  return new Promise((resolve, reject) => {
    crypto.scrypt(plain, salt, 64, (err, derivedKey) => {
      if (err) return reject(err);
      const bufKey = Buffer.from(key, 'hex');
      if (bufKey.length !== derivedKey.length) return resolve(false);
      resolve(crypto.timingSafeEqual(bufKey, derivedKey));
    });
  });
};

// Etiqueta: Emision de token JWT estandar RFC 7519 (HS256) sin librerias externas
export const firmarTokenJwt = (
  datos: Omit<PayloadTokenJwt, 'iat' | 'exp'>
): string => {
  const ahora = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({
      ...datos,
      iat: ahora,
      exp: ahora + JWT_TTL_SECONDS,
    })
  ).toString('base64url');

  const firma = crypto
    .createHmac('sha256', obtenerJwtSecret())
    .update(`${header}.${payload}`)
    .digest('base64url');

  return `${header}.${payload}.${firma}`;
};

// Etiqueta: Validacion criptografica y control de expiracion de token JWT
export const verificarTokenJwt = (token: string): PayloadTokenJwt | null => {
  const partes = token.split('.');
  if (partes.length !== 3) return null;

  const [headerB64, payloadB64, firmaRecibida] = partes;
  const firmaEsperada = crypto
    .createHmac('sha256', obtenerJwtSecret())
    .update(`${headerB64}.${payloadB64}`)
    .digest('base64url');

  const bufRecibida = Buffer.from(firmaRecibida);
  const bufEsperada = Buffer.from(firmaEsperada);
  if (
    bufRecibida.length !== bufEsperada.length ||
    !crypto.timingSafeEqual(bufRecibida, bufEsperada)
  ) {
    return null;
  }

  try {
    const payload = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8')
    ) as PayloadTokenJwt;
    const ahora = Math.floor(Date.now() / 1000);
    if (!payload.sub || !payload.exp || payload.exp < ahora) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
};