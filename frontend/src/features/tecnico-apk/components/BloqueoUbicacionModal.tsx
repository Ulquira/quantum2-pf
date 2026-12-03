// Etiqueta: Bloqueo operativo cuando la ubicacion esta desactivada, sin permiso o con Fake GPS
import React from 'react';
import { ShieldAlert, LocateOff, RefreshCw, Settings, LogOut } from 'lucide-react';
import { PeruFibraLogo } from '../../../components/brand/PeruFibraLogo';
import type { MotivoBloqueoUbicacion } from '../utils/seguridadUbicacionApk';

interface Props {
  motivo: Exclude<MotivoBloqueoUbicacion, null>;
  verificando: boolean;
  onReintentar: () => void;
  onAbrirAjustes: () => void;
  onLogout: () => void;
}

const TITULO_BLOQUEO: Record<Exclude<MotivoBloqueoUbicacion, null>, string> = {
  SIN_PERMISO: 'Permiso de ubicación requerido',
  GPS_DESACTIVADO: 'Ubicación desactivada',
  SIN_SENAL: 'No se pudo verificar la ubicación',
  FAKE_GPS: 'Ubicación simulada detectada',
  ERROR_VERIFICACION: 'No se pudo verificar el dispositivo',
};

const CODIGO_BLOQUEO: Record<Exclude<MotivoBloqueoUbicacion, null>, string> = {
  SIN_PERMISO: 'GPS-PERM-01',
  GPS_DESACTIVADO: 'GPS-OFF-02',
  SIN_SENAL: 'GPS-SIGNAL-04',
  FAKE_GPS: 'GPS-MOCK-03',
  ERROR_VERIFICACION: 'GPS-VERIFY-05',
};

export const BloqueoUbicacionModal: React.FC<Props> = ({
  motivo,
  verificando,
  onReintentar,
  onAbrirAjustes,
  onLogout,
}) => {
  return (
    <div className="fixed inset-0 z-50 bg-[#0F1117]/95 backdrop-blur-xs flex items-center justify-center p-5 text-white">
      <div className="w-full max-w-sm bg-white text-slate-900 rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        <div className="h-1.5 w-full bg-pf-red" />

        <div className="p-6 space-y-5 text-center">
          <div className="flex justify-center">
            <PeruFibraLogo variant="on-white" className="h-8" />
          </div>

          <div className="mx-auto w-14 h-14 rounded-2xl bg-pf-red/10 text-pf-red flex items-center justify-center">
            {motivo === 'FAKE_GPS' ? (
              <ShieldAlert className="w-7 h-7" />
            ) : (
              <LocateOff className="w-7 h-7" />
            )}
          </div>

          <div className="space-y-1">
            <span className="inline-block font-mono text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-pf-red/10 text-pf-red">
              {verificando ? 'GPS-CHECK-00' : CODIGO_BLOQUEO[motivo]}
            </span>
            <h2 className="text-lg font-bold text-slate-900">
              {verificando ? 'Verificando ubicación...' : TITULO_BLOQUEO[motivo]}
            </h2>
            <p className="text-xs text-slate-500">
              {verificando
                ? 'Espera mientras comprobamos el permiso y la ubicación del dispositivo.'
                : motivo === 'FAKE_GPS'
                  ? 'Desactiva la ubicación simulada y vuelve a verificar.'
                  : motivo === 'SIN_PERMISO'
                    ? 'Concede el permiso de ubicación para continuar.'
                    : motivo === 'GPS_DESACTIVADO'
                      ? 'Activa la ubicación del dispositivo para continuar.'
                      : motivo === 'SIN_SENAL'
                        ? 'No se obtuvo una posición actual. Vuelve a intentarlo cuando tengas señal.'
                        : 'No se pudo completar la comprobación de ubicación. Reintenta o revisa los permisos.'}
            </p>
          </div>

          <button
            type="button"
            disabled={verificando}
            onClick={onReintentar}
            className="pf-btn-primary w-full py-3 px-4 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${verificando ? 'animate-spin' : ''}`} />
            <span>{verificando ? 'Verificando...' : 'Verificar ubicación'}</span>
          </button>
          <button
            type="button"
            disabled={verificando}
            onClick={onAbrirAjustes}
            className="w-full py-2.5 px-4 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
          >
            <Settings className="w-4 h-4" />
            <span>{motivo === 'SIN_PERMISO' ? 'Abrir permisos de la app' : 'Abrir ajustes de ubicación'}</span>
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="w-full py-2 px-4 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 text-slate-500 hover:bg-slate-50 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Cerrar sesión</span>
          </button>
        </div>
      </div>
    </div>
  );
};