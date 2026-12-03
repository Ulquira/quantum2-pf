// Etiqueta: Hook de vigilancia continua de ubicacion y anti-Fake GPS para la APK del tecnico
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  resolverTransicionFaseRapida,
  verificarEstadoRapidoUbicacionApk,
  verificarUbicacionSeguraApk,
} from '../utils/seguridadUbicacionApk';
import type { MotivoBloqueoUbicacion } from '../utils/seguridadUbicacionApk';

const INTERVALO_CHEQUEO_MS = 15_000;

export const useGuardiaUbicacionApk = () => {
  const [motivoBloqueo, setMotivoBloqueo] = useState<MotivoBloqueoUbicacion>(null);
  const [verificando, setVerificando] = useState(false);
  const motivoActualRef = useRef<MotivoBloqueoUbicacion>(null);
  const enCursoFondoRef = useRef(false);
  const ultimoIntentoIdRef = useRef(0);
  const montadoRef = useRef(true);

  const actualizarMotivo = useCallback((nuevoMotivo: MotivoBloqueoUbicacion) => {
    motivoActualRef.current = nuevoMotivo;
    if (montadoRef.current) {
      setMotivoBloqueo(nuevoMotivo);
    }
  }, []);

  const validarUbicacion = useCallback(
    async (solicitarSiFalta = false) => {
      if (!solicitarSiFalta && enCursoFondoRef.current) return false;

      const intentoId = ++ultimoIntentoIdRef.current;
      if (solicitarSiFalta) {
        if (montadoRef.current) setVerificando(true);
      } else {
        enCursoFondoRef.current = true;
      }

      try {
        const rapido = await verificarEstadoRapidoUbicacionApk(solicitarSiFalta);
        if (intentoId !== ultimoIntentoIdRef.current) return false;

        if (rapido.aplicable) {
          const transicion = resolverTransicionFaseRapida(
            motivoActualRef.current,
            rapido.motivo
          );
          actualizarMotivo(transicion.siguienteMotivo);

          if (!transicion.requiereFaseCompleta) {
            return false;
          }

          if (
            solicitarSiFalta &&
            (transicion.siguienteMotivo === null || transicion.siguienteMotivo === 'SIN_SENAL') &&
            montadoRef.current
          ) {
            setVerificando(false);
          }
        }

        const res = await verificarUbicacionSeguraApk(solicitarSiFalta);
        if (intentoId !== ultimoIntentoIdRef.current) return false;

        if (!res.valida) {
          actualizarMotivo(res.motivo || 'GPS_DESACTIVADO');
          return false;
        }
        actualizarMotivo(null);
        return true;
      } catch (error) {
        if (intentoId === ultimoIntentoIdRef.current) {
          console.error('[APK Ubicacion] No se pudo verificar el dispositivo:', error);
          actualizarMotivo('ERROR_VERIFICACION');
        }
        return false;
      } finally {
        if (!solicitarSiFalta) {
          enCursoFondoRef.current = false;
        }
        if (solicitarSiFalta && intentoId === ultimoIntentoIdRef.current && montadoRef.current) {
          setVerificando(false);
        }
      }
    },
    [actualizarMotivo]
  );

  useEffect(() => {
    montadoRef.current = true;
    const inicioTimer = window.setTimeout(() => {
      void validarUbicacion(false);
    }, 0);

    const validarAlVolver = () => {
      if (document.visibilityState === 'visible') void validarUbicacion(false);
    };
    const intervalo = window.setInterval(validarAlVolver, INTERVALO_CHEQUEO_MS);
    document.addEventListener('visibilitychange', validarAlVolver);
    window.addEventListener('focus', validarAlVolver);

    return () => {
      montadoRef.current = false;
      window.clearTimeout(inicioTimer);
      window.clearInterval(intervalo);
      document.removeEventListener('visibilitychange', validarAlVolver);
      document.removeEventListener('focus', validarAlVolver);
    };
  }, [validarUbicacion]);

  return {
    motivoBloqueo,
    verificando,
    validarUbicacion,
  };
};