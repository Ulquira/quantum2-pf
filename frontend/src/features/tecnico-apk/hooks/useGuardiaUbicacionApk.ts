// Etiqueta: Hook de vigilancia continua de ubicacion y anti-Fake GPS para la APK del tecnico
import { useCallback, useEffect, useRef, useState } from 'react';
import { verificarUbicacionSeguraApk } from '../utils/seguridadUbicacionApk';
import type { MotivoBloqueoUbicacion } from '../utils/seguridadUbicacionApk';

const INTERVALO_CHEQUEO_MS = 15_000;

export const useGuardiaUbicacionApk = () => {
  const [motivoBloqueo, setMotivoBloqueo] =
    useState<MotivoBloqueoUbicacion>('ERROR_VERIFICACION');
  const [verificando, setVerificando] = useState(true);
  const verificacionEnCurso = useRef(false);

  const validarUbicacion = useCallback(
    async (solicitarSiFalta = false) => {
      if (verificacionEnCurso.current) return false;

      verificacionEnCurso.current = true;
      setVerificando(true);
      try {
        const res = await verificarUbicacionSeguraApk(solicitarSiFalta);
        if (!res.valida) {
          setMotivoBloqueo(res.motivo || 'GPS_DESACTIVADO');
          return false;
        }
        setMotivoBloqueo(null);
        return true;
      } catch (error) {
        console.error('[APK Ubicacion] No se pudo verificar el dispositivo:', error);
        setMotivoBloqueo('ERROR_VERIFICACION');
        return false;
      } finally {
        verificacionEnCurso.current = false;
        setVerificando(false);
      }
    },
    []
  );

  useEffect(() => {
    void validarUbicacion(false);

    const validarAlVolver = () => {
      if (document.visibilityState === 'visible') void validarUbicacion(false);
    };
    const intervalo = window.setInterval(validarAlVolver, INTERVALO_CHEQUEO_MS);
    document.addEventListener('visibilitychange', validarAlVolver);
    window.addEventListener('focus', validarAlVolver);

    return () => {
      window.clearInterval(intervalo);
      document.removeEventListener('visibilitychange', validarAlVolver);
      window.removeEventListener('focus', validarAlVolver);
    };
  }, [validarUbicacion]);

  return {
    motivoBloqueo,
    verificando,
    validarUbicacion,
  };
};