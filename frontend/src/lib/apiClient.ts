// Etiqueta: Cliente HTTP Axios con inyeccion Bearer JWT, cabeceras de actor y cierre limpio ante 401
import axios from 'axios';

const REMOTE_API_ORIGIN = 'https://quantum-api-890927779001.us-east4.run.app';
const LOCAL_API_ORIGIN = 'http://localhost:4000';

const asegurarSufijoApi = (url: string): string => {
  const limpia = url.trim().replace(/\/+$/, '');
  return limpia.endsWith('/api') ? limpia : `${limpia}/api`;
};

const envUrl = (import.meta.env.VITE_API_URL as string | undefined)?.trim();

export const API_BASE_URL = asegurarSufijoApi(
  envUrl || (import.meta.env.DEV ? LOCAL_API_ORIGIN : REMOTE_API_ORIGIN)
);

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

interface SesionLocalDetectada {
  storageKey: string;
  id_user: string;
  nombres: string;
  apellidos: string;
  rol: string;
  token?: string;
}

const PRIMARY_SESSION_KEY = 'pf_sesion_activa';

const parsearSesionRaw = (key: string, raw: string | null): SesionLocalDetectada | null => {
  if (!raw || !raw.startsWith('{')) return null;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (typeof parsed.id_user === 'string' && typeof parsed.rol === 'string') {
      return {
        storageKey: key,
        id_user: parsed.id_user,
        nombres: typeof parsed.nombres === 'string' ? parsed.nombres : '',
        apellidos: typeof parsed.apellidos === 'string' ? parsed.apellidos : '',
        rol: parsed.rol,
        token: typeof parsed.token === 'string' ? parsed.token : undefined,
      };
    }
  } catch {
    // Ignora entradas que no sean JSON de sesion
  }
  return null;
};

// Etiqueta: Lectura O(1) de la sesion activa en localStorage con fallback seguro
const obtenerSesionAlmacenada = (): SesionLocalDetectada | null => {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  const directa = parsearSesionRaw(
    PRIMARY_SESSION_KEY,
    window.localStorage.getItem(PRIMARY_SESSION_KEY)
  );
  if (directa) return directa;

  for (let i = 0; i < window.localStorage.length; i++) {
    const key = window.localStorage.key(i);
    if (!key || key === PRIMARY_SESSION_KEY) continue;
    const encontrada = parsearSesionRaw(key, window.localStorage.getItem(key));
    if (encontrada) return encontrada;
  }
  return null;
};

// Etiqueta: Interceptor de salida con token Bearer JWT y cabeceras de auditoria
apiClient.interceptors.request.use((config) => {
  const sesion = obtenerSesionAlmacenada();
  if (sesion) {
    if (sesion.token) {
      config.headers.set('Authorization', `Bearer ${sesion.token}`);
    }
    const nombreCompleto = `${sesion.nombres} ${sesion.apellidos}`.trim();
    config.headers.set('x-user-id', encodeURIComponent(sesion.id_user));
    if (nombreCompleto) {
      config.headers.set('x-user-name', encodeURIComponent(nombreCompleto));
    }
    if (sesion.rol) {
      config.headers.set('x-user-rol', encodeURIComponent(sesion.rol));
    }
  }
  return config;
});

// Etiqueta: Interceptor de respuesta con limpieza automatica de sesion caducada (401)
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const reqUrl = String(error?.config?.url || '');

    if (status === 401 && !reqUrl.includes('/auth/login') && typeof window !== 'undefined') {
      const sesion = obtenerSesionAlmacenada();
      if (sesion?.storageKey) {
        window.localStorage.removeItem(sesion.storageKey);
        window.location.reload();
      }
    }

    const serverMessage = error?.response?.data?.error;
    const message =
      typeof serverMessage === 'string' && serverMessage.trim()
        ? serverMessage
        : error instanceof Error
        ? error.message
        : 'Error de conexión con el servidor';
    return Promise.reject(new Error(message));
  }
);