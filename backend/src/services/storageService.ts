// Etiqueta: Servicio Cloud Storage (buquantum) con Signed URLs v4 (GET/PUT), auto-CORS y fallback local
import { Storage } from '@google-cloud/storage';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Request, Response } from 'express';

const GCS_PREFIX = 'gcs://';
const LOCAL_PREFIX = 'local://';
const LOCAL_UPLOAD_ROOT = path.resolve(process.cwd(), 'uploads');

const SIGNED_URL_EXPIRES_MS = 2 * 60 * 60 * 1000;
const SIGNED_URL_CACHE_TTL_MS = 90 * 60 * 1000;
const MAX_SIGNED_URL_CACHE = 2000;

const gcpProjectId = process.env.GCP_PROJECT_ID?.trim();
const gcsBucketName = process.env.GCS_BUCKET_NAME?.trim();
const preferredDriver = (
  process.env.STORAGE_DRIVER || (gcsBucketName ? 'gcs' : 'local')
).toLowerCase();

const storageClient = gcsBucketName
  ? new Storage(gcpProjectId ? { projectId: gcpProjectId } : undefined)
  : null;

let corsVerificado = false;

export const ensureBucketCors = async (): Promise<void> => {
  if (corsVerificado || preferredDriver !== 'gcs' || !storageClient || !gcsBucketName) return;
  corsVerificado = true;
  if (process.env.GCS_AUTO_CORS === 'false') return;

  try {
    const bucket = storageClient.bucket(gcsBucketName);
    const [metadata] = await bucket.getMetadata();
    const tienePut =
      Array.isArray(metadata.cors) &&
      metadata.cors.some((rule) => Array.isArray(rule.method) && rule.method.includes('PUT'));

    if (!tienePut) {
      await bucket.setCorsConfiguration([
        {
          maxAgeSeconds: 3600,
          method: ['GET', 'HEAD', 'PUT', 'OPTIONS'],
          origin: ['*'],
          responseHeader: ['Content-Type', 'Content-Length', 'ETag'],
        },
      ]);
      console.log(`[Storage] CORS PUT habilitado en gs://${gcsBucketName}`);
    }
  } catch (error) {
    console.warn(
      `[Storage] No se pudo auto-configurar CORS en ${gcsBucketName} (usará fallback si aplica):`,
      (error as Error).message
    );
  }
};

interface CachedSignedUrl {
  url: string;
  expiresAt: number;
}

// Etiqueta: Cache en memoria de Signed URLs para respuesta en 0ms al abrir galerias
const signedUrlCache = new Map<string, CachedSignedUrl>();

interface ParsedDataUrl {
  buffer: Buffer;
  contentType: string;
  extension: string;
}

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
};

const EXT_TO_MIME: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.heic': 'image/heic',
};

const sanitizeSegment = (value: string): string =>
  value.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80) || 'general';

// Etiqueta: Estampa horaria exacta en zona America/Lima para nombres de archivo y metadatos
const obtenerTimestampLima = (
  fecha: Date = new Date()
): {
  fechaStamp: string;
  horaStamp: string;
  legibleLima: string;
  isoConOffset: string;
} => {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Lima',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(fecha);

  const mapa = Object.fromEntries(
    partes.filter((p) => p.type !== 'literal').map((p) => [p.type, p.value])
  );

  const fechaStamp = `${mapa.year}-${mapa.month}-${mapa.day}`;
  const horaStamp = `${mapa.hour}-${mapa.minute}-${mapa.second}`;
  const legibleLima = `${fechaStamp} ${mapa.hour}:${mapa.minute}:${mapa.second} PET`;
  const isoConOffset = `${fechaStamp}T${mapa.hour}:${mapa.minute}:${mapa.second}-05:00`;

  return { fechaStamp, horaStamp, legibleLima, isoConOffset };
};

export const parseImageDataUrl = (dataUrl: string): ParsedDataUrl => {
  const match = /^data:([^;]+);base64,(.+)$/s.exec(dataUrl.trim());
  if (!match) {
    throw new Error('Formato de imagen inválido: se esperaba un data URL en Base64');
  }

  const contentType = match[1].toLowerCase();
  const base64Payload = match[2];
  const buffer = Buffer.from(base64Payload, 'base64');

  if (buffer.length === 0) {
    throw new Error('La imagen recibida está vacía');
  }

  const extension = MIME_TO_EXT[contentType] || 'jpg';
  return { buffer, contentType, extension };
};

const saveToLocalDisk = async (objectPath: string, buffer: Buffer): Promise<string> => {
  const fullPath = path.join(LOCAL_UPLOAD_ROOT, objectPath);
  await fs.promises.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.promises.writeFile(fullPath, buffer);
  return `${LOCAL_PREFIX}${objectPath}`;
};

export interface UploadEvidenceResult {
  storageRef: string;
  driver: 'gcs' | 'local';
  sizeBytes: number;
}

export interface SignedUploadSession {
  modo: 'GCS_DIRECT' | 'LEGACY_BASE64';
  uploadUrl?: string;
  storageRef?: string;
  contentType?: string;
}

// Etiqueta: Firma URL v4 PUT para subida directa desde el APK/Web hacia GCS sin pasar Base64 por el backend
export const createEvidenceUploadSession = async (
  idOperacion: string,
  seccion: string,
  rawContentType?: string
): Promise<SignedUploadSession> => {
  if (preferredDriver !== 'gcs' || !storageClient || !gcsBucketName) {
    return { modo: 'LEGACY_BASE64' };
  }

  void ensureBucketCors();

  const contentType = (rawContentType || 'image/jpeg').trim().toLowerCase();
  const extension = MIME_TO_EXT[contentType] || 'jpg';
  const normalizedMime = extension === 'jpg' ? 'image/jpeg' : contentType;

  const safeOp = sanitizeSegment(idOperacion);
  const safeSec = sanitizeSegment(seccion);
  const { fechaStamp, horaStamp } = obtenerTimestampLima();
  const uniqueName = `${fechaStamp}_${horaStamp}-${crypto.randomBytes(4).toString('hex')}.${extension}`;
  const objectPath = `img_quantum/evidencias/${safeOp}/${safeSec}/${uniqueName}`;

  try {
    const [uploadUrl] = await storageClient
      .bucket(gcsBucketName)
      .file(objectPath)
      .getSignedUrl({
        version: 'v4',
        action: 'write',
        expires: Date.now() + 15 * 60 * 1000,
        contentType: normalizedMime,
      });

    return {
      modo: 'GCS_DIRECT',
      uploadUrl,
      storageRef: `${GCS_PREFIX}${objectPath}`,
      contentType: normalizedMime,
    };
  } catch (error) {
    console.warn(
      '[Storage] No se pudo firmar PUT directo, usando fallback Base64:',
      (error as Error).message
    );
    return { modo: 'LEGACY_BASE64' };
  }
};

// Etiqueta: Verifica que el objeto subido directamente pertenezca a la orden y exista en el bucket
export const verifyDirectUploadedEvidence = async (
  idOperacion: string,
  storageRef: string
): Promise<boolean> => {
  if (!storageRef.startsWith(GCS_PREFIX) || !storageClient || !gcsBucketName) {
    return false;
  }
  const safeOp = sanitizeSegment(idOperacion);
  const objectPath = storageRef.slice(GCS_PREFIX.length);
  const expectedPrefix = `img_quantum/evidencias/${safeOp}/`;
  if (!objectPath.startsWith(expectedPrefix) || objectPath.includes('..')) {
    return false;
  }
  const [exists] = await storageClient.bucket(gcsBucketName).file(objectPath).exists();
  return Boolean(exists);
};

// Etiqueta: Subida de respaldo a gs://buquantum/img_quantum/evidencias/<OP>/<SECCION>/
export const uploadEvidenceImage = async (
  idOperacion: string,
  seccion: string,
  dataUrl: string
): Promise<UploadEvidenceResult> => {
  const { buffer, contentType, extension } = parseImageDataUrl(dataUrl);
  const safeOp = sanitizeSegment(idOperacion);
  const safeSec = sanitizeSegment(seccion);
  const { fechaStamp, horaStamp, legibleLima, isoConOffset } = obtenerTimestampLima();
  const uniqueName = `${fechaStamp}_${horaStamp}-${crypto.randomBytes(4).toString('hex')}.${extension}`;
  const objectPath = `img_quantum/evidencias/${safeOp}/${safeSec}/${uniqueName}`;

  if (preferredDriver === 'gcs' && storageClient && gcsBucketName) {
    try {
      const file = storageClient.bucket(gcsBucketName).file(objectPath);
      await file.save(buffer, {
        resumable: false,
        contentType,
        metadata: {
          cacheControl: 'public, max-age=31536000',
          customTime: isoConOffset,
          metadata: {
            fecha_hora_lima: legibleLima,
            operacion: safeOp,
            seccion: safeSec,
          },
        },
      });
      return {
        storageRef: `${GCS_PREFIX}${objectPath}`,
        driver: 'gcs',
        sizeBytes: buffer.length,
      };
    } catch (error) {
      const msg = (error as Error).message || String(error);
      console.warn(
        `[Storage] Falló subida a GCS (${gcsBucketName}): ${msg}. Guardando en disco local.`
      );
    }
  }

  const storageRef = await saveToLocalDisk(objectPath, buffer);
  return {
    storageRef,
    driver: 'local',
    sizeBytes: buffer.length,
  };
};

// Etiqueta: Eliminacion fisica en GCS o disco local + limpieza de cache de URL firmada
export const deleteEvidenceImage = async (storageRef: string | null | undefined): Promise<void> => {
  if (!storageRef) return;

  if (storageRef.startsWith(GCS_PREFIX) && storageClient && gcsBucketName) {
    const objectPath = storageRef.slice(GCS_PREFIX.length);
    signedUrlCache.delete(objectPath);
    try {
      await storageClient.bucket(gcsBucketName).file(objectPath).delete({ ignoreNotFound: true });
    } catch (error) {
      console.warn(
        `[Storage] No se pudo eliminar objeto GCS ${objectPath}:`,
        (error as Error).message
      );
    }
    return;
  }

  if (storageRef.startsWith(LOCAL_PREFIX)) {
    const objectPath = storageRef.slice(LOCAL_PREFIX.length);
    const fullPath = path.resolve(LOCAL_UPLOAD_ROOT, objectPath);
    if (!fullPath.startsWith(LOCAL_UPLOAD_ROOT)) return;
    await fs.promises.unlink(fullPath).catch(() => {});
  }
};

// Etiqueta: Streaming de respaldo para archivos locales o entornos sin firma IAM
export const streamEvidenceImage = async (storageRef: string, res: Response): Promise<void> => {
  if (storageRef.startsWith(GCS_PREFIX)) {
    if (!storageClient || !gcsBucketName) {
      res.status(503).json({ error: 'GCS no configurado en el servidor' });
      return;
    }
    const objectPath = storageRef.slice(GCS_PREFIX.length);
    const file = storageClient.bucket(gcsBucketName).file(objectPath);
    const ext = path.extname(objectPath).toLowerCase();
    res.setHeader('Content-Type', EXT_TO_MIME[ext] || 'image/jpeg');
    res.setHeader('Cache-Control', 'private, max-age=3600');

    const stream = file.createReadStream();
    stream.on('error', (err) => {
      if (!res.headersSent) {
        res.status(404).json({ error: `No se pudo leer la imagen desde GCS: ${err.message}` });
      }
    });
    stream.pipe(res);
    return;
  }

  if (storageRef.startsWith(LOCAL_PREFIX)) {
    const objectPath = storageRef.slice(LOCAL_PREFIX.length);
    const fullPath = path.resolve(LOCAL_UPLOAD_ROOT, objectPath);
    if (!fullPath.startsWith(LOCAL_UPLOAD_ROOT) || !fs.existsSync(fullPath)) {
      res.status(404).json({ error: 'Imagen local no encontrada' });
      return;
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.setHeader('Content-Type', EXT_TO_MIME[ext] || 'image/jpeg');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    fs.createReadStream(fullPath).pipe(res);
    return;
  }

  if (storageRef.startsWith('data:')) {
    const { buffer, contentType } = parseImageDataUrl(storageRef);
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.send(buffer);
    return;
  }

  res.redirect(storageRef);
};

// Etiqueta: Construye URL de proxy del backend respetando HTTPS detras de Cloud Run
export const buildPublicEvidenceUrl = (
  req: Request,
  idEvidencia: number,
  rawUrlArchivo: string
): string => {
  if (rawUrlArchivo.startsWith(GCS_PREFIX) || rawUrlArchivo.startsWith(LOCAL_PREFIX)) {
    const forwardedProto = req.header('x-forwarded-proto')?.split(',')[0]?.trim();
    const protocol = forwardedProto || req.protocol;
    const host = req.get('host');
    return `${protocol}://${host}/api/apk/evidencias/${idEvidencia}/archivo`;
  }
  return rawUrlArchivo;
};

// Etiqueta: Genera Signed URL v4 directa hacia Google Cloud Storage con cache y fallback seguro
export const resolvePublicEvidenceUrl = async (
  req: Request,
  idEvidencia: number,
  rawUrlArchivo: string
): Promise<string> => {
  if (rawUrlArchivo.startsWith(GCS_PREFIX) && storageClient && gcsBucketName) {
    const objectPath = rawUrlArchivo.slice(GCS_PREFIX.length);
    const ahora = Date.now();
    const enCache = signedUrlCache.get(objectPath);

    if (enCache && enCache.expiresAt > ahora) {
      return enCache.url;
    }

    try {
      const [signedUrl] = await storageClient
        .bucket(gcsBucketName)
        .file(objectPath)
        .getSignedUrl({
          version: 'v4',
          action: 'read',
          expires: ahora + SIGNED_URL_EXPIRES_MS,
        });

      if (signedUrlCache.size >= MAX_SIGNED_URL_CACHE) {
        const claveMasAntigua = signedUrlCache.keys().next().value;
        if (claveMasAntigua) signedUrlCache.delete(claveMasAntigua);
      }

      signedUrlCache.set(objectPath, {
        url: signedUrl,
        expiresAt: ahora + SIGNED_URL_CACHE_TTL_MS,
      });

      return signedUrl;
    } catch (error) {
      console.warn(
        `[Storage] Fallback a proxy local para ${objectPath}:`,
        (error as Error).message
      );
    }
  }

  return buildPublicEvidenceUrl(req, idEvidencia, rawUrlArchivo);
};