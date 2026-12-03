// Etiqueta: Verificacion estricta de ubicacion activa y deteccion anti-Fake GPS para la APK
import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';

export type MotivoBloqueoUbicacion =
  | 'SIN_PERMISO'
  | 'GPS_DESACTIVADO'
  | 'FAKE_GPS'
  | null;

export interface ResultadoVerificacionUbicacion {
  valida: boolean;
  motivo: MotivoBloqueoUbicacion;
  lat: number | null;
  lng: number | null;
  precision_m: number | null;
  velocidad_ms: number | null;
  capturado_at: string;
}

interface MuestraCoordenadaReciente {
  lat: number;
  lng: number;
  accuracy: number | null;
  timestampMs: number;
}

const STORAGE_ULTIMA_MUESTRA_KEY = 'pf_apk_ultima_muestra_gps';
const VENTANA_SALTO_RAPIDO_SEG = 15;
const DISTANCIA_SALTO_RAPIDO_M = 400;
const VELOCIDAD_MAX_MS = 45;
const VENTANA_MAX_COMPARACION_MS = 10 * 60 * 1000;

const historialMuestras: MuestraCoordenadaReciente[] = [];

const leerUltimaMuestraPersistida = (): MuestraCoordenadaReciente | null => {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(STORAGE_ULTIMA_MUESTRA_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<MuestraCoordenadaReciente>;
    if (
      typeof parsed.lat === 'number' &&
      Number.isFinite(parsed.lat) &&
      typeof parsed.lng === 'number' &&
      Number.isFinite(parsed.lng) &&
      typeof parsed.timestampMs === 'number' &&
      Number.isFinite(parsed.timestampMs)
    ) {
      return {
        lat: parsed.lat,
        lng: parsed.lng,
        accuracy: typeof parsed.accuracy === 'number' ? parsed.accuracy : null,
        timestampMs: parsed.timestampMs,
      };
    }
  } catch {
    // Ignora errores de almacenamiento local
  }
  return null;
};

const guardarUltimaMuestraPersistida = (muestra: MuestraCoordenadaReciente): void => {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(STORAGE_ULTIMA_MUESTRA_KEY, JSON.stringify(muestra));
  } catch {
    // Ignora errores de almacenamiento local
  }
};

const calcularDistanciaHaversineM = (
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number => {
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const rM = 6371000;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return 2 * rM * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const esPosicionSimuladaNativa = (pos: unknown): boolean => {
  if (!pos || typeof pos !== 'object') return false;
  const obj = pos as Record<string, unknown>;
  return Boolean(obj.mockLocations || obj.isMock || obj.mock);
};

// Etiqueta: Heuristica anti-Fake GPS para saltos bruscos, velocidades irreales y flags de simulacion
const detectarAnomaliaCoordenada = (
  lat: number,
  lng: number,
  accuracy: number | null,
  speed: number | null
): boolean => {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return true;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return true;
  if (lat === 0 && lng === 0) return true;

  if (accuracy !== null && (!Number.isFinite(accuracy) || accuracy <= 0)) return true;

  if (speed !== null && Number.isFinite(speed) && (speed < 0 || speed > VELOCIDAD_MAX_MS)) {
    return true;
  }

  const ahora = Date.now();
  const previaMemoria = historialMuestras[historialMuestras.length - 1];
  const previaPersistida = leerUltimaMuestraPersistida();
  const previa =
    previaMemoria && (!previaPersistida || previaMemoria.timestampMs >= previaPersistida.timestampMs)
      ? previaMemoria
      : previaPersistida;

  if (previa && ahora > previa.timestampMs && ahora - previa.timestampMs <= VENTANA_MAX_COMPARACION_MS) {
    const dtSeg = Math.max(0.25, (ahora - previa.timestampMs) / 1000);
    const distMetros = calcularDistanciaHaversineM(previa.lat, previa.lng, lat, lng);

    // Salto brusco en pocos segundos (ej. > 400m en <= 15s) indica teletransporte
    if (dtSeg <= VENTANA_SALTO_RAPIDO_SEG && distMetros > DISTANCIA_SALTO_RAPIDO_M) {
      return true;
    }

    // Velocidad implicita por encima del limite operativo (> 45 m/s ~ 162 km/h)
    const velocidadImplicita = distMetros / dtSeg;
    if (velocidadImplicita > VELOCIDAD_MAX_MS) {
      return true;
    }
  }

  const muestraActual: MuestraCoordenadaReciente = {
    lat,
    lng,
    accuracy,
    timestampMs: ahora,
  };
  historialMuestras.push(muestraActual);
  if (historialMuestras.length > 12) historialMuestras.shift();
  guardarUltimaMuestraPersistida(muestraActual);
  return false;
};

// Etiqueta: Evalua permiso, servicio GPS activo y bandera mock en Android/Capacitor y Web
export const verificarUbicacionSeguraApk = async (
  solicitarSiFalta = true
): Promise<ResultadoVerificacionUbicacion> => {
  const ahoraIso = new Date().toISOString();

  if (!Capacitor.isNativePlatform()) {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      return {
        valida: false,
        motivo: 'GPS_DESACTIVADO',
        lat: null,
        lng: null,
        precision_m: null,
        velocidad_ms: null,
        capturado_at: ahoraIso,
      };
    }

    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = Number(pos.coords.latitude.toFixed(7));
          const lng = Number(pos.coords.longitude.toFixed(7));
          const acc = pos.coords.accuracy !== null ? Math.round(pos.coords.accuracy) : null;
          const spd = pos.coords.speed ?? null;

          if (detectarAnomaliaCoordenada(lat, lng, acc, spd)) {
            resolve({
              valida: false,
              motivo: 'FAKE_GPS',
              lat,
              lng,
              precision_m: acc,
              velocidad_ms: spd,
              capturado_at: ahoraIso,
            });
            return;
          }

          resolve({
            valida: true,
            motivo: null,
            lat,
            lng,
            precision_m: acc,
            velocidad_ms: spd,
            capturado_at: new Date(pos.timestamp || Date.now()).toISOString(),
          });
        },
        (err) => {
          resolve({
            valida: false,
            motivo: err?.code === 1 ? 'SIN_PERMISO' : 'GPS_DESACTIVADO',
            lat: null,
            lng: null,
            precision_m: null,
            velocidad_ms: null,
            capturado_at: ahoraIso,
          });
        },
        { enableHighAccuracy: true, timeout: 9000, maximumAge: 0 }
      );
    });
  }

  try {
    let perm = await Geolocation.checkPermissions();
    const concedido = perm.location === 'granted' || perm.coarseLocation === 'granted';

    if (!concedido) {
      if (!solicitarSiFalta) {
        return {
          valida: false,
          motivo: 'SIN_PERMISO',
          lat: null,
          lng: null,
          precision_m: null,
          velocidad_ms: null,
          capturado_at: ahoraIso,
        };
      }
      perm = await Geolocation.requestPermissions({
        permissions: ['location', 'coarseLocation'],
      });
      if (perm.location !== 'granted' && perm.coarseLocation !== 'granted') {
        return {
          valida: false,
          motivo: 'SIN_PERMISO',
          lat: null,
          lng: null,
          precision_m: null,
          velocidad_ms: null,
          capturado_at: ahoraIso,
        };
      }
    }

    const pos = await Geolocation.getCurrentPosition({
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 0,
    });

    const esMockNativo = esPosicionSimuladaNativa(pos);
    const lat = Number(pos.coords.latitude.toFixed(7));
    const lng = Number(pos.coords.longitude.toFixed(7));
    const acc = pos.coords.accuracy !== null ? Math.round(pos.coords.accuracy) : null;
    const spd = pos.coords.speed ?? null;

    if (esMockNativo || detectarAnomaliaCoordenada(lat, lng, acc, spd)) {
      return {
        valida: false,
        motivo: 'FAKE_GPS',
        lat,
        lng,
        precision_m: acc,
        velocidad_ms: spd,
        capturado_at: ahoraIso,
      };
    }

    return {
      valida: true,
      motivo: null,
      lat,
      lng,
      precision_m: acc,
      velocidad_ms: spd,
      capturado_at: new Date(pos.timestamp || Date.now()).toISOString(),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
    const sinPermiso = msg.includes('denied') || msg.includes('permission');
    return {
      valida: false,
      motivo: sinPermiso ? 'SIN_PERMISO' : 'GPS_DESACTIVADO',
      lat: null,
      lng: null,
      precision_m: null,
      velocidad_ms: null,
      capturado_at: ahoraIso,
    };
  }
};