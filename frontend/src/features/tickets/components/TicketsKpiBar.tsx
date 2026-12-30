// Etiqueta: Tira de KPIs especifica por area independiente (ATC, AT o VT)
import React from 'react';
import {
  Activity,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  Headphones,
  PhoneCall,
  Radio,
  Users,
  Wifi,
  Wrench,
} from 'lucide-react';
import type { ResumenTickets } from '../types/ticket.types';

export type ModoAreaTickets = 'ATC' | 'AT' | 'VT';

interface Props {
  modo: ModoAreaTickets;
  resumen: ResumenTickets;
  onFiltrarEstado?: (estado: string) => void;
  onFiltrarDerivacion?: (derivacion: string) => void;
  onCambiarSubAtc?: (sub: 'BUSCADOR' | 'PLANTA' | 'CASOS', estadoServicio?: string) => void;
}

export const TicketsKpiBar: React.FC<Props> = ({
  modo,
  resumen,
  onFiltrarEstado,
  onFiltrarDerivacion,
  onCambiarSubAtc,
}) => {
  const tarjetas =
    modo === 'ATC'
      ? [
          {
            id: 'atc-llamadas',
            label: 'Llamadas Hoy',
            valor: resumen.interacciones_hoy,
            sub: 'Registradas',
            icon: PhoneCall,
            iconBg: 'bg-sky-50 text-sky-600',
            onClick: () => onCambiarSubAtc?.('BUSCADOR'),
          },
          {
            id: 'atc-planta',
            label: 'Planta Total',
            valor: resumen.planta_total,
            sub: 'Base clientes',
            icon: Users,
            iconBg: 'bg-slate-100 text-slate-600',
            onClick: () => onCambiarSubAtc?.('PLANTA', 'TODOS'),
          },
          {
            id: 'atc-vigentes',
            label: 'Vigentes',
            valor: resumen.planta_vigente,
            sub: 'Activos',
            icon: CheckCircle2,
            iconBg: 'bg-emerald-50 text-emerald-600',
            onClick: () => onCambiarSubAtc?.('PLANTA', 'VIGENTE'),
          },
          {
            id: 'atc-at',
            label: 'Activos AT',
            valor: resumen.at_activos,
            sub: '1ra línea',
            icon: Headphones,
            iconBg: 'bg-pf-yellow/20 text-slate-900',
            onClick: () => onCambiarSubAtc?.('CASOS'),
          },
          {
            id: 'atc-vt',
            label: 'Activos VT',
            valor: resumen.vt_activos,
            sub: '2da línea',
            icon: Wrench,
            iconBg: 'bg-slate-100 text-slate-700',
            onClick: () => onCambiarSubAtc?.('CASOS'),
          },
          {
            id: 'atc-rojo',
            label: 'Los.Rojo',
            valor: resumen.los_rojo_activos,
            sub: 'Sin señal',
            icon: Radio,
            iconBg: 'bg-pf-red/10 text-pf-red',
            destacado: resumen.los_rojo_activos > 0 ? 'border-pf-red/30' : '',
            onClick: () => {
              onCambiarSubAtc?.('CASOS');
              onFiltrarDerivacion?.('LOS_ROJO');
            },
          },
        ]
      : modo === 'AT'
      ? [
          {
            id: 'at-activos',
            label: 'Activos AT',
            valor: resumen.at_activos,
            sub: `${resumen.at_total} total`,
            icon: Headphones,
            iconBg: 'bg-pf-yellow/20 text-slate-900',
            onClick: () => {
              onFiltrarEstado?.('TODOS');
              onFiltrarDerivacion?.('TODOS');
            },
          },
          {
            id: 'at-pend',
            label: 'Pendientes',
            valor: resumen.at_pendientes,
            sub: 'Por tomar',
            icon: Clock,
            iconBg: 'bg-slate-100 text-slate-600',
            onClick: () => onFiltrarEstado?.('PENDIENTE'),
          },
          {
            id: 'at-en-at',
            label: 'En Atención',
            valor: resumen.at_en_atencion,
            sub: 'En curso',
            icon: Activity,
            iconBg: 'bg-sky-50 text-sky-600',
            onClick: () => onFiltrarEstado?.('EN_ATENCION'),
          },
          {
            id: 'at-rojo',
            label: 'Los.Rojo AT',
            valor: resumen.at_los_rojo_activos,
            sub: 'Sin señal',
            icon: Radio,
            iconBg: 'bg-pf-red/10 text-pf-red',
            destacado: resumen.at_los_rojo_activos > 0 ? 'border-pf-red/30' : '',
            onClick: () => onFiltrarDerivacion?.('LOS_ROJO'),
          },
          {
            id: 'at-esc',
            label: 'Escalados a VT',
            valor: resumen.at_escalados,
            sub: '2da línea',
            icon: ArrowUpRight,
            iconBg: 'bg-violet-50 text-violet-600',
            onClick: () => onFiltrarEstado?.('ESCALADO'),
          },
          {
            id: 'at-fin',
            label: 'Finalizados AT',
            valor: resumen.at_finalizados,
            sub: 'Resueltos',
            icon: CheckCircle2,
            iconBg: 'bg-emerald-50 text-emerald-600',
            onClick: () => onFiltrarEstado?.('FINALIZADO'),
          },
        ]
      : [
          {
            id: 'vt-activos',
            label: 'Activos VT',
            valor: resumen.vt_activos,
            sub: `${resumen.vt_total} total`,
            icon: Wrench,
            iconBg: 'bg-slate-100 text-slate-700',
            onClick: () => {
              onFiltrarEstado?.('TODOS');
              onFiltrarDerivacion?.('TODOS');
            },
          },
          {
            id: 'vt-pend',
            label: 'Pendientes',
            valor: resumen.vt_pendientes,
            sub: 'Por programar',
            icon: Clock,
            iconBg: 'bg-slate-100 text-slate-600',
            onClick: () => onFiltrarEstado?.('PENDIENTE'),
          },
          {
            id: 'vt-prog',
            label: 'Programados',
            valor: resumen.vt_programados,
            sub: 'Con cuadrilla',
            icon: CalendarClock,
            iconBg: 'bg-pf-yellow/20 text-slate-900',
            onClick: () => onFiltrarEstado?.('PROGRAMADO'),
          },
          {
            id: 'vt-rojo',
            label: 'Los.Rojo VT',
            valor: resumen.vt_los_rojo_activos,
            sub: 'Sin señal',
            icon: Radio,
            iconBg: 'bg-pf-red/10 text-pf-red',
            destacado: resumen.vt_los_rojo_activos > 0 ? 'border-pf-red/30' : '',
            onClick: () => onFiltrarDerivacion?.('LOS_ROJO'),
          },
          {
            id: 'vt-verde',
            label: 'Los.Verde VT',
            valor: resumen.vt_los_verde_activos,
            sub: 'En línea',
            icon: Wifi,
            iconBg: 'bg-emerald-50 text-emerald-600',
            onClick: () => onFiltrarDerivacion?.('LOS_VERDE'),
          },
          {
            id: 'vt-fin',
            label: 'Finalizados VT',
            valor: resumen.vt_finalizados,
            sub: 'Resueltos',
            icon: CheckCircle2,
            iconBg: 'bg-emerald-50 text-emerald-600',
            onClick: () => onFiltrarEstado?.('FINALIZADO'),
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
              <span
                className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${t.iconBg}`}
              >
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
