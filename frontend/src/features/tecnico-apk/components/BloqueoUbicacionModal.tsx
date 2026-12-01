// Etiqueta: Bloqueo operativo cuando la ubicacion esta desactivada, sin permiso o con Fake GPS
import React from 'react';
import { ShieldAlert, LocateOff, RefreshCw } from 'lucide-react';
import { PeruFibraLogo } from '../../../components/brand/PeruFibraLogo';
import type { MotivoBloqueoUbicacion } from '../utils/seguridadUbicacionApk';

interface Props {
  motivo: Exclude<MotivoBloqueoUbicacion, null>;
  verificando: boolean;
  onReintentar: () => void;
}

const TITULO_BLOQUEO: Record<Exclude<MotivoBloqueoUbicacion, null>, string> = {
  SIN_PERMISO: 'Permiso de ubicación requerido',
  GPS_DESACTIVADO: 'Ubicación desactivada',
  FAKE_GPS: 'Ubicación simulada detectada',
};

const CODIGO_BLOQUEO: Record<Exclude<MotivoBloqueoUbicacion, null>, string> = {
  SIN_PERMISO: 'GPS-PERM-01',
  GPS_DESACTIVADO: 'GPS-OFF-02',
  FAKE_GPS: 'GPS-MOCK-03',
};

export const BloqueoUbicacionModal: React.FC<Props> = ({
  motivo,
  verificando,
  onReintentar,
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
              {CODIGO_BLOQUEO[motivo]}
            </span>
            <h2 className="text-lg font-bold text-slate-900">{TITULO_BLOQUEO[motivo]}</h2>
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
        </div>
      </div>
    </div>
  );
};