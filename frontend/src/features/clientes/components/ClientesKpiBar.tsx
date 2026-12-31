// Etiqueta: Tira superior de tarjetas KPI de Programacion con filtro rapido por estado
import React from 'react';
import { CalendarClock, Clock, RefreshCw, UserX } from 'lucide-react';
import { parsearFiltroMulti } from '../../../utils/filtroMulti';

export interface ResumenClientesKpi {
  total: number;
  sin_programar: number;
  reprograma: number;
  ausente: number;
  regestion: number;
}

interface Props {
  resumen: ResumenClientesKpi;
  filtroEstado: string;
  onSelectEstado: (estado: string) => void;
}

export const ClientesKpiBar: React.FC<Props> = ({
  resumen,
  filtroEstado,
  onSelectEstado,
}) => {
  const porcentaje = (valor: number) =>
    resumen.total > 0 ? Math.round((valor / resumen.total) * 100) : 0;

  const tarjetas = [
    {
      id: 'SIN_PROGRAMAR',
      label: 'Sin Programar',
      valor: resumen.sin_programar,
      pct: porcentaje(resumen.sin_programar),
      icon: Clock,
      iconBg: 'bg-slate-100 text-slate-600',
      ringActivo: 'ring-2 ring-slate-900 border-slate-900',
      barra: 'bg-slate-500',
    },
    {
      id: 'REPROGRAMA',
      label: 'Reprogramación',
      valor: resumen.reprograma,
      pct: porcentaje(resumen.reprograma),
      icon: CalendarClock,
      iconBg: 'bg-pf-yellow/20 text-slate-900',
      ringActivo: 'ring-2 ring-pf-yellow border-pf-yellow',
      barra: 'bg-pf-yellow',
    },
    {
      id: 'AUSENTE',
      label: 'Ausente',
      valor: resumen.ausente,
      pct: porcentaje(resumen.ausente),
      icon: UserX,
      iconBg: 'bg-pf-red/10 text-pf-red',
      ringActivo: 'ring-2 ring-pf-red border-pf-red',
      barra: 'bg-pf-red',
    },
    {
      id: 'REGESTION',
      label: 'Regestión',
      valor: resumen.regestion,
      pct: porcentaje(resumen.regestion),
      icon: RefreshCw,
      iconBg: 'bg-sky-50 text-sky-600',
      ringActivo: 'ring-2 ring-sky-500 border-sky-500',
      barra: 'bg-sky-500',
    },
  ];

  const estadosSeleccionados = parsearFiltroMulti(filtroEstado);

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {tarjetas.map((t) => {
        const Icon = t.icon;
        const activa = estadosSeleccionados.length === 1 && estadosSeleccionados[0] === t.id;
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => onSelectEstado(activa ? 'TODOS' : t.id)}
            className={`pf-card p-4 text-left transition-all cursor-pointer hover:shadow-md ${
              activa ? t.ringActivo : 'hover:border-slate-300'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                {t.label}
              </span>
              <span className={`w-8 h-8 rounded-xl flex items-center justify-center ${t.iconBg}`}>
                <Icon className="w-4 h-4" />
              </span>
            </div>

            <div className="mt-2 flex items-baseline justify-between gap-2">
              <span className="text-2xl font-bold text-slate-900 font-mono tabular-nums tracking-tight">
                {t.valor}
              </span>
              <span className="text-[11px] font-mono font-semibold text-slate-400 tabular-nums">
                {t.pct}%
              </span>
            </div>

            <div className="mt-2.5 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${t.barra}`}
                style={{ width: `${t.pct}%` }}
              />
            </div>
          </button>
        );
      })}
    </div>
  );
};
