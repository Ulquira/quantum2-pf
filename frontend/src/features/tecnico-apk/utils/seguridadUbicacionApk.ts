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

const historialMuestras: MuestraCoordenadaReciente[] = [];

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

// Etiqueta: Heuristica anti-Fake GPS para saltos irreales, precision falsa y lecturas clonadas
const detectarAnomaliaCoordenada = (
  lat: number,
  lng: number,
  accuracy: number | null,
  speed: number | null
): boolean => {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return true;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return true;
  if (lat === 0 && lng === 0) return true;

  if (accuracy !== null && accuracy <= 0) return true;

  if (speed !== null && Number.isFinite(speed) && (speed < 0 || speed > 55)) {
    return true;
  }

  const ahora = Date.now();
  const previa = historialMuestras[historialMuestras.length - 1];

  if (previa && ahora - previa.timestampMs > 0) {
    const dtSeg = (ahora - previa.timestampMs) / 1000;
    const distMetros = calcularDistanciaHaversineM(previa.lat, previa.lng, lat, lng);

    // Salto mayor a 1.5 km en menos de 4 segundos indica teletransporte por Fake GPS
    if (dtSeg <= 4 && distMetros > 1500) {
      return true;
    }

    // Velocidad promedio imposible (> 60 m/s ~ 216 km/h) en ventanas mayores a 4s
    const velocidadImplicita = distMetros / dtSeg;
    if (dtSeg > 4 && velocidadImplicita > 60) {
      return true;
    }
  }

  // Detecta si se repiten exactamente las mismas coordenadas y accuracy en 4+ muestras consecutivas
  if (historialMuestras.length >= 3) {
    const ultimas3 = historialMuestras.slice(-3);
    const todasIguales =
      ultimas3.every(
        (m) => m.lat === lat && m.lng === lng && m.accuracy === accuracy
      ) &&
      previa !== undefined &&
      ahora - previa.timestampMs >= 25_000;
    if (todasIguales) {
      return true;
    }
  }

  historialMuestras.push({ lat, lng, accuracy, timestampMs: ahora });
  if (historialMuestras.length > 12) historialMuestras.shift();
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

    const esMockNativo = Boolean(
      (pos as unknown as { mockLocations?: boolean }).mockLocations
    );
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