// Etiqueta: Servicio de geolocalizacion segura, bateria y sincronizacion de jornada
import { apiClient } from '../../../lib/apiClient';
import type {
  CoordenadaGps,
  JornadaActivaApk,
  PingUbicacionPayload,
} from '../types/rastreo.types';
import { solicitarPermisosInicialesApk } from '../utils/camaraGaleriaApk';

const OFFLINE_GPS_KEY = 'pf_apk_gps_offline_pings';
const MAX_OFFLINE_PINGS = 120;

export interface RespuestaEstadoJornada {
  en_jornada: boolean;
  jornada: JornadaActivaApk | null;
  apagado_por_gestor: boolean;
  tiene_ordenes_activas: boolean;
  puede_iniciar_auto: boolean;
}

export interface RespuestaIniciarJornada {
  ok?: boolean;
  en_jornada: boolean;
  apagado_por_gestor?: boolean;
  jornada: JornadaActivaApk | null;
}

// Etiqueta: Distancia Haversine en metros para detectar movimiento real vs quietud
export const calcularDistanciaMetros = (
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number => {
  const R = 6371000;
  const toRad = (g: number) => (g * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

import { verificarUbicacionSeguraApk } from '../utils/seguridadUbicacionApk';

// Etiqueta: Extraccion GPS segura con bloqueo si esta desactivada o simula ubicacion (Fake GPS)
export const capturarCoordenadaGps = async (
  altaPrecision = true,
  _timeoutMs = 10000
): Promise<CoordenadaGps> => {
  void altaPrecision;
  const check = await verificarUbicacionSeguraApk(true);

  if (!check.valida || check.lat === null || check.lng === null) {
    const errCode = check.motivo === 'SIN_PERMISO' ? 1 : 2;
    const mensaje =
      check.motivo === 'FAKE_GPS'
        ? 'FAKE_GPS'
        : check.motivo === 'SIN_PERMISO'
        ? 'Permiso de ubicación denegado'
        : 'Ubicación desactivada';
    throw Object.assign(new Error(mensaje), { code: errCode, motivo: check.motivo });
  }

  return {
    lat: check.lat,
    lng: check.lng,
    precision_m: check.precision_m,
    velocidad_ms: check.velocidad_ms,
    capturado_at: check.capturado_at,
  };
};

// Etiqueta: Lectura de porcentaje de bateria del dispositivo
export const obtenerNivelBateria = async (): Promise<number | null> => {
  try {
    const nav = navigator as Navigator & {
      getBattery?: () => Promise<{ level: number }>;
    };
    if (!nav.getBattery) return null;
    const bat = await nav.getBattery();
    return Number.isFinite(bat.level) ? Math.round(bat.level * 100) : null;
  } catch {
    return null;
  }
};

// Etiqueta: Endpoints de control de jornada y envio de coordenadas
export const consultarJornadaActiva = async (
  idUser: string
): Promise<RespuestaEstadoJornada> => {
  await solicitarPermisosInicialesApk();
  const { data } = await apiClient.get<Partial<RespuestaEstadoJornada>>(
    `/rastreo/jornada/${encodeURIComponent(idUser)}`
  );
  return {
    en_jornada: Boolean(data.en_jornada),
    jornada: data.jornada ?? null,
    apagado_por_gestor: Boolean(data.apagado_por_gestor),
    tiene_ordenes_activas: Boolean(data.tiene_ordenes_activas),
    puede_iniciar_auto: Boolean(data.puede_iniciar_auto),
  };
};

export const iniciarJornadaApi = async (payload: {
  id_user: string;
  lat: number | null;
  lng: number | null;
  precision_m: number | null;
  bateria: number | null;
  forzado_por_gestor?: boolean;
}): Promise<RespuestaIniciarJornada> => {
  const { data } = await apiClient.post<RespuestaIniciarJornada>(
    '/rastreo/jornada/iniciar',
    payload
  );
  return data;
};

export const finalizarJornadaApi = async (payload: {
  id_user: string;
  lat: number | null;
  lng: number | null;
  motivo_cierre?: string;
}): Promise<{ ok: boolean; en_jornada: boolean }> => {
  const { data } = await apiClient.post<{ ok: boolean; en_jornada: boolean }>(
    '/rastreo/jornada/finalizar',
    payload
  );
  return data;
};

export const enviarPingUbicacionApi = async (ping: PingUbicacionPayload): Promise<void> => {
  await apiClient.post('/rastreo/ubicacion', ping);
};

export const enviarLoteUbicacionesApi = async (
  idUser: string,
  puntos: PingUbicacionPayload[]
): Promise<void> => {
  await apiClient.post('/rastreo/ubicacion/lote', { id_user: idUser, puntos });
};

// Etiqueta: Cola local de pings GPS cuando no hay cobertura 4G
export const leerPingsOffline = (): PingUbicacionPayload[] => {
  try {
    const raw = localStorage.getItem(OFFLINE_GPS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PingUbicacionPayload[]) : [];
  } catch {
    return [];
  }
};

export const guardarPingOffline = (ping: PingUbicacionPayload): void => {
  try {
    const previos = leerPingsOffline();
    const nuevos = [...previos, ping].slice(-MAX_OFFLINE_PINGS);
    localStorage.setItem(OFFLINE_GPS_KEY, JSON.stringify(nuevos));
  } catch {
    // Ignora si el almacenamiento local esta lleno
  }
};

export const vaciarPingsOffline = (): void => {
  try {
    localStorage.removeItem(OFFLINE_GPS_KEY);
  } catch {
    // Sin accion adicional
  }
};