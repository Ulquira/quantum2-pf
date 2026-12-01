// Etiqueta: Tarjeta resumen del dia y rendimiento del tecnico en la vista inicial de la APK
import React from 'react';
import { CheckCircle2, ClipboardList, Clock, TrendingUp } from 'lucide-react';

interface Props {
  nombreTecnico: string;
  cuadrilla?: string | null;
  totalAsignadas: number;
  totalCerradas: number;
  totalFinalizadas?: number;
}

export const ResumenDiaTecnicoCard: React.FC<Props> = ({
  nombreTecnico,
  cuadrilla,
  totalAsignadas,
  totalCerradas,
  totalFinalizadas = totalCerradas,
}) => {
  const totalDia = totalAsignadas + totalCerradas;
  const efectividad =
    totalDia > 0 ? Math.round((totalFinalizadas / totalDia) * 100) : 0;

  return (
    <section className="rounded-2xl bg-[#0F1117] text-white p-4 shadow-sm border border-white/10 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[10px] font-bold uppercase tracking-wider text-pf-yellow">
            Resumen de hoy
          </div>
          <div className="text-sm font-bold truncate">
            {nombreTecnico}
            {cuadrilla ? ` · ${cuadrilla}` : ''}
          </div>
        </div>

        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/10 text-[11px] font-mono font-bold text-emerald-400 shrink-0">
          <TrendingUp className="w-3.5 h-3.5" />
          {efectividad}%
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-white/[0.06] px-2.5 py-2 border border-white/5">
          <div className="inline-flex items-center justify-center gap-1 text-[10px] text-neutral-400">
            <Clock className="w-3 h-3 text-pf-yellow" />
            <span>Activas</span>
          </div>
          <div className="text-lg font-mono font-bold tabular-nums mt-0.5">
            {totalAsignadas}
          </div>
        </div>

        <div className="rounded-xl bg-white/[0.06] px-2.5 py-2 border border-white/5">
          <div className="inline-flex items-center justify-center gap-1 text-[10px] text-neutral-400">
            <CheckCircle2 className="w-3 h-3 text-emerald-400" />
            <span>Cerradas</span>
          </div>
          <div className="text-lg font-mono font-bold tabular-nums mt-0.5">
            {totalCerradas}
          </div>
        </div>

        <div className="rounded-xl bg-white/[0.06] px-2.5 py-2 border border-white/5">
          <div className="inline-flex items-center justify-center gap-1 text-[10px] text-neutral-400">
            <ClipboardList className="w-3 h-3 text-pf-red" />
            <span>Total día</span>
          </div>
          <div className="text-lg font-mono font-bold tabular-nums mt-0.5">
            {totalDia}
          </div>
        </div>
      </div>

      <div className="space-y-1">
        <div className="flex items-center justify-between text-[10px] font-mono text-neutral-400">
          <span>Avance del día</span>
          <span>
            {totalCerradas} / {totalDia}
          </span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full rounded-full bg-pf-yellow transition-all duration-300"
            style={{ width: `${efectividad}%` }}
          />
        </div>
      </div>
    </section>
  );
};