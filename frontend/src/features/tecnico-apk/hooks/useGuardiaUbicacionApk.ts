// Etiqueta: Hook de vigilancia continua de ubicacion y anti-Fake GPS para la APK del tecnico
import { useCallback, useEffect, useState } from 'react';
import { verificarUbicacionSeguraApk } from '../utils/seguridadUbicacionApk';
import type { MotivoBloqueoUbicacion } from '../utils/seguridadUbicacionApk';

const INTERVALO_CHEQUEO_MS = 12_000;

export const useGuardiaUbicacionApk = (activo = true) => {
  const [motivoBloqueo, setMotivoBloqueo] = useState<MotivoBloqueoUbicacion>(null);
  const [verificando, setVerificando] = useState(false);

  const validarUbicacion = useCallback(
    async (solicitarSiFalta = false) => {
      if (!activo) {
        setMotivoBloqueo(null);
        return true;
      }

      setVerificando(true);
      try {
        const res = await verificarUbicacionSeguraApk(solicitarSiFalta);
        if (!res.valida) {
          setMotivoBloqueo(res.motivo || 'GPS_DESACTIVADO');
          return false;
        }
        setMotivoBloqueo(null);
        return true;
      } finally {
        setVerificando(false);
      }
    },
    [activo]
  );

  useEffect(() => {
    if (!activo) {
      setMotivoBloqueo(null);
      return;
    }

    let montado = true;

    void validarUbicacion(false).then((ok) => {
      if (montado && !ok) {
        void validarUbicacion(true);
      }
    });

    const alVolverPantalla = () => {
      if (document.visibilityState === 'visible') {
        void validarUbicacion(false);
      }
    };

    const alGanarFoco = () => {
      void validarUbicacion(false);
    };

    document.addEventListener('visibilitychange', alVolverPantalla);
    window.addEventListener('focus', alGanarFoco);

    const intervalo = window.setInterval(() => {
      void validarUbicacion(false);
    }, INTERVALO_CHEQUEO_MS);

    return () => {
      montado = false;
      document.removeEventListener('visibilitychange', alVolverPantalla);
      window.removeEventListener('focus', alGanarFoco);
      window.clearInterval(intervalo);
    };
  }, [activo, validarUbicacion]);

  return {
    motivoBloqueo,
    verificando,
    validarUbicacion,
  };
};