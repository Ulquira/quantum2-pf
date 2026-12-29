// Etiqueta: Tira de KPIs del modulo de Averias y Tickets con prioridad visual Los.Rojo / Los.Verde
import React from 'react';
import {
  CheckCircle2,
  Headphones,
  Radio,
  Users,
  Wifi,
  Wrench,
} from 'lucide-react';
import type { ResumenTickets } from '../types/ticket.types';

interface Props {
  resumen: ResumenTickets;
  onSelectVista: (vista: 'PLANTA' | 'AT' | 'VT' | 'TODOS') => void;
  onSelectDerivacion?: (derivacion: string) => void;
}

export const TicketsKpiBar: React.FC<Props> = ({
  resumen,
  onSelectVista,
  onSelectDerivacion,
}) => {
  const tarjetas = [
    {
      id: 'planta',
      label: 'Planta Vigente',
      valor: resumen.planta_vigente,
      sub: `${resumen.planta_total} total`,
      icon: Users,
      iconBg: 'bg-sky-50 text-sky-600',
      onClick: () => onSelectVista('PLANTA'),
    },
    {
      id: 'at',
      label: 'Activos AT',
      valor: resumen.at_activos,
      sub: `${resumen.at_pendientes} pend.`,
      icon: Headphones,
      iconBg: 'bg-pf-yellow/20 text-slate-900',
      onClick: () => onSelectVista('AT'),
    },
    {
      id: 'vt',
      label: 'Activos VT',
      valor: resumen.vt_activos,
      sub: `${resumen.vt_programados} prog.`,
      icon: Wrench,
      iconBg: 'bg-slate-100 text-slate-700',
      onClick: () => onSelectVista('VT'),
    },
    {
      id: 'rojo',
      label: 'Los.Rojo',
      valor: resumen.los_rojo_activos,
      sub: 'Sin señal',
      icon: Radio,
      iconBg: 'bg-pf-red/10 text-pf-red',
      destacado: resumen.los_rojo_activos > 0 ? 'border-pf-red/30' : '',
      onClick: () => {
        onSelectVista('TODOS');
        onSelectDerivacion?.('LOS_ROJO');
      },
    },
    {
      id: 'verde',
      label: 'Los.Verde',
      valor: resumen.los_verde_activos,
      sub: 'En línea',
      icon: Wifi,
      iconBg: 'bg-emerald-50 text-emerald-600',
      onClick: () => {
        onSelectVista('TODOS');
        onSelectDerivacion?.('LOS_VERDE');
      },
    },
    {
      id: 'hoy',
      label: 'Cerrados Hoy',
      valor: resumen.finalizados_hoy,
      sub: 'Finalizados',
      icon: CheckCircle2,
      iconBg: 'bg-emerald-50 text-emerald-600',
      onClick: () => onSelectVista('TODOS'),
    },
  ];

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2.5">
      {tarjetas.map((t) => {
        const Icon = t.icon;
        return (
          <button
            key={t.id}
            type="button"
            onClick={t.onClick}
            className={`pf-card p-3 text-left transition hover:shadow-md hover:border-slate-300 cursor-pointer ${
              t.destacado || ''
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10.5px] font-bold uppercase tracking-[0.04em] text-slate-500 truncate">
                {t.label}
              </span>
              <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${t.iconBg}`}>
                <Icon className="w-3.5 h-3.5" />
              </span>
            </div>
            <div className="mt-1.5 flex items-baseline justify-between gap-2">
              <span className="text-xl font-bold text-slate-900 font-mono tabular-nums">
                {t.valor}
              </span>
              <span className="text-[10.5px] text-slate-400 truncate">{t.sub}</span>
            </div>
          </button>
        );
      })}
    </div>
  );
};
