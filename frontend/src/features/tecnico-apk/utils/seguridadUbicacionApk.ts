// Etiqueta: Verificacion estricta de ubicacion activa y deteccion anti-Fake GPS para la APK
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';

export type MotivoBloqueoUbicacion =
  | 'SIN_PERMISO'
  | 'GPS_DESACTIVADO'
  | 'SIN_SENAL'
  | 'FAKE_GPS'
  | 'ERROR_VERIFICACION'
  | null;

export interface EstadoSeguridadFuenteUbicacion {
  permisoConcedido: boolean;
  ubicacionActiva: boolean;
  posicionSimulada: boolean;
}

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

export interface ResultadoUbicacionNativa {
  locationEnabled: boolean;
  permissionGranted: boolean;
  positionAvailable: boolean;
  isMock?: boolean;
  latitude?: number;
  longitude?: number;
  accuracy?: number | null;
  speed?: number | null;
  timestamp?: number;
}

interface PluginSeguridadUbicacion {
  getQuickSecurityState(): Promise<ResultadoUbicacionNativa>;
  getCurrentLocation(): Promise<ResultadoUbicacionNativa>;
  openSettings(options: { appSettings: boolean }): Promise<void>;
}

const UbicacionNativa = registerPlugin<PluginSeguridadUbicacion>('LocationSecurity');

const STORAGE_ULTIMA_MUESTRA_KEY = 'pf_apk_ultima_muestra_gps';
const VENTANA_SALTO_RAPIDO_SEG = 15;
const DISTANCIA_SALTO_RAPIDO_M = 400;
const VELOCIDAD_MAX_MS = 45;
const VENTANA_MAX_COMPARACION_MS = 10 * 60 * 1000;

const historialMuestras: MuestraCoordenadaReciente[] = [];

export const obtenerMotivoBloqueoUbicacion = (
  estado: EstadoSeguridadFuenteUbicacion
): MotivoBloqueoUbicacion => {
  if (!estado.permisoConcedido) return 'SIN_PERMISO';
  if (!estado.ubicacionActiva) return 'GPS_DESACTIVADO';
  if (estado.posicionSimulada) return 'FAKE_GPS';
  return null;
};

export const obtenerMotivoPosicionNativa = (pos: {
  positionAvailable: boolean;
  isMock?: boolean;
  latitude?: number;
  longitude?: number;
}): MotivoBloqueoUbicacion => {
  if (pos.positionAvailable === false) return 'SIN_SENAL';
  if (
    pos.positionAvailable !== true ||
    typeof pos.isMock !== 'boolean' ||
    typeof pos.latitude !== 'number' ||
    !Number.isFinite(pos.latitude) ||
    typeof pos.longitude !== 'number' ||
    !Number.isFinite(pos.longitude)
  ) {
    return 'ERROR_VERIFICACION';
  }
  return pos.isMock ? 'FAKE_GPS' : null;
};

export const evaluarEstadoRapidoNativo = (
  permisoCapacitorConcedido: boolean,
  pos: ResultadoUbicacionNativa
): MotivoBloqueoUbicacion => {
  if (
    !pos ||
    typeof pos !== 'object' ||
    typeof pos.permissionGranted !== 'boolean' ||
    typeof pos.locationEnabled !== 'boolean'
  ) {
    return 'ERROR_VERIFICACION';
  }

  const motivoFuente = obtenerMotivoBloqueoUbicacion({
    permisoConcedido: permisoCapacitorConcedido && pos.permissionGranted,
    ubicacionActiva: pos.locationEnabled,
    posicionSimulada: pos.isMock === true,
  });
  if (motivoFuente) return motivoFuente;

  const motivoPosicion = obtenerMotivoPosicionNativa(pos);
  if (motivoPosicion) return motivoPosicion;

  if (
    typeof pos.latitude !== 'number' ||
    typeof pos.longitude !== 'number' ||
    Math.abs(pos.latitude) > 90 ||
    Math.abs(pos.longitude) > 180 ||
    (pos.latitude === 0 && pos.longitude === 0)
  ) {
    return 'FAKE_GPS';
  }

  return null;
};

export const resolverTransicionFaseRapida = (
  motivoPrevio: MotivoBloqueoUbicacion,
  motivoRapido: MotivoBloqueoUbicacion
): { siguienteMotivo: MotivoBloqueoUbicacion; requiereFaseCompleta: boolean } => {
  if (motivoRapido && motivoRapido !== 'SIN_SENAL') {
    return {
      siguienteMotivo: motivoRapido,
      requiereFaseCompleta: false,
    };
  }

  if (motivoPrevio === 'FAKE_GPS' || motivoPrevio === 'ERROR_VERIFICACION') {
    return {
      siguienteMotivo: motivoPrevio,
      requiereFaseCompleta: true,
    };
  }

  return {
    siguienteMotivo: motivoRapido,
    requiereFaseCompleta: true,
  };
};

export const verificarEstadoRapidoUbicacionApk = async (
  solicitarSiFalta = false
): Promise<{ aplicable: boolean; motivo: MotivoBloqueoUbicacion }> => {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') {
    return { aplicable: false, motivo: null };
  }

  try {
    const permisoActual = await Geolocation.checkPermissions();
    let permisoConcedido =
      permisoActual.location === 'granted' || permisoActual.coarseLocation === 'granted';

    if (!permisoConcedido) {
      if (!solicitarSiFalta) {
        return { aplicable: true, motivo: 'SIN_PERMISO' };
      }
      const permisoSolicitado = await Geolocation.requestPermissions({
        permissions: ['location', 'coarseLocation'],
      });
      permisoConcedido =
        permisoSolicitado.location === 'granted' ||
        permisoSolicitado.coarseLocation === 'granted';
      if (!permisoConcedido) {
        return { aplicable: true, motivo: 'SIN_PERMISO' };
      }
    }

    const pos = await UbicacionNativa.getQuickSecurityState();
    return {
      aplicable: true,
      motivo: evaluarEstadoRapidoNativo(permisoConcedido, pos),
    };
  } catch (error) {
    const detalle =
      error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
    return {
      aplicable: true,
      motivo:
        detalle.includes('permission') || detalle.includes('denied')
          ? 'SIN_PERMISO'
          : 'ERROR_VERIFICACION',
    };
  }
};

export const debeBloquearUsoTecnico = (
  esAndroidApk: boolean,
  ordenActiva: boolean,
  motivo: MotivoBloqueoUbicacion
): boolean => {
  if (!motivo) return false;
  if (esAndroidApk && motivo === 'SIN_SENAL') return false;
  return esAndroidApk || ordenActiva;
};

export const abrirAjustesUbicacionApk = async (
  motivo: Exclude<MotivoBloqueoUbicacion, null>
): Promise<void> => {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return;
  await UbicacionNativa.openSettings({ appSettings: motivo === 'SIN_PERMISO' });
};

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

// Etiqueta: Evalua permisos, estado de ubicacion, ubicaciones simuladas y anomalias de movimiento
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
    const permisoActual = await Geolocation.checkPermissions();
    let permisoConcedido =
      permisoActual.location === 'granted' || permisoActual.coarseLocation === 'granted';

    if (!permisoConcedido) {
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
      const permisoSolicitado = await Geolocation.requestPermissions({
        permissions: ['location', 'coarseLocation'],
      });
      permisoConcedido =
        permisoSolicitado.location === 'granted' ||
        permisoSolicitado.coarseLocation === 'granted';
      if (!permisoConcedido) {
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

    const pos = await UbicacionNativa.getCurrentLocation();
    if (
      !pos ||
      typeof pos !== 'object' ||
      typeof pos.permissionGranted !== 'boolean' ||
      typeof pos.locationEnabled !== 'boolean'
    ) {
      return {
        valida: false,
        motivo: 'ERROR_VERIFICACION',
        lat: null,
        lng: null,
        precision_m: null,
        velocidad_ms: null,
        capturado_at: ahoraIso,
      };
    }
    const motivoFuente = obtenerMotivoBloqueoUbicacion({
      permisoConcedido: permisoConcedido && pos.permissionGranted,
      ubicacionActiva: pos.locationEnabled,
      posicionSimulada: pos.isMock === true,
    });

    if (motivoFuente) {
      return {
        valida: false,
        motivo: motivoFuente,
        lat: null,
        lng: null,
        precision_m: null,
        velocidad_ms: null,
        capturado_at: ahoraIso,
      };
    }

    const motivoPosicionNativa = obtenerMotivoPosicionNativa(pos);
    if (motivoPosicionNativa) {
      return {
        valida: false,
        motivo: motivoPosicionNativa,
        lat: null,
        lng: null,
        precision_m: null,
        velocidad_ms: null,
        capturado_at: ahoraIso,
      };
    }

    if (typeof pos.latitude !== 'number' || typeof pos.longitude !== 'number') {
      return {
        valida: false,
        motivo: 'ERROR_VERIFICACION',
        lat: null,
        lng: null,
        precision_m: null,
        velocidad_ms: null,
        capturado_at: ahoraIso,
      };
    }

    const lat = Number(pos.latitude.toFixed(7));
    const lng = Number(pos.longitude.toFixed(7));
    const acc = typeof pos.accuracy === 'number' ? Math.round(pos.accuracy) : null;
    const spd = typeof pos.speed === 'number' ? pos.speed : null;

    if (detectarAnomaliaCoordenada(lat, lng, acc, spd)) {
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
  } catch (error) {
    const detalle =
      error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
    return {
      valida: false,
      motivo:
        detalle.includes('permission') || detalle.includes('denied')
          ? 'SIN_PERMISO'
          : 'ERROR_VERIFICACION',
      lat: null,
      lng: null,
      precision_m: null,
      velocidad_ms: null,
      capturado_at: ahoraIso,
    };
  }
};