// Etiqueta: Pantalla principal de resumen y estadisticas del tecnico con filtro superior y sin listado de ordenes
import React from 'react';
import {
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  MapPin,
  TrendingUp,
  Users,
} from 'lucide-react';
import type { SesionUsuario } from '../../auth/types/auth.types';

export type FiltroPeriodoStats = 'HOY' | 'TODOS';

interface Props {
  usuario: SesionUsuario;
  periodo: FiltroPeriodoStats;
  onPeriodoChange: (p: FiltroPeriodoStats) => void;
  fechaFiltro: string;
  onFechaFiltroChange: (fecha: string) => void;
  totalAsignadas: number;
  totalCerradas: number;
  totalFinalizadas: number;
  onIrAOrdenes: () => void;
}

export const EstadisticasDiaApkView: React.FC<Props> = ({
  usuario,
  periodo,
  onPeriodoChange,
  fechaFiltro,
  onFechaFiltroChange,
  totalAsignadas,
  totalCerradas,
  totalFinalizadas,
  onIrAOrdenes,
}) => {
  const nombreCompleto =
    `${usuario.nombres || ''} ${usuario.apellidos || ''}`.trim() || usuario.dni;
  const totalDia = totalAsignadas + totalCerradas;
  const otrasCerradas = Math.max(0, totalCerradas - totalFinalizadas);
  const efectividad = totalDia > 0 ? Math.round((totalFinalizadas / totalDia) * 100) : 0;
  const avanceCierre = totalDia > 0 ? Math.round((totalCerradas / totalDia) * 100) : 0;

  return (
    <div className="space-y-4 pb-6">
      {/* Filtro superior: Hoy / Todos + Fecha puntual */}
      <section className="bg-white rounded-2xl p-3 border border-neutral-200 shadow-xs space-y-2.5">
        <div className="grid grid-cols-2 gap-1.5 bg-neutral-100 p-1 rounded-xl text-xs font-bold">
          <button
            type="button"
            onClick={() => {
              onPeriodoChange('HOY');
              onFechaFiltroChange('');
            }}
            className={`py-1.5 rounded-lg transition cursor-pointer ${
              periodo === 'HOY' && !fechaFiltro
                ? 'bg-white text-pf-red shadow-2xs'
                : 'text-neutral-600 hover:text-neutral-900'
            }`}
          >
            Hoy
          </button>
          <button
            type="button"
            onClick={() => {
              onPeriodoChange('TODOS');
              onFechaFiltroChange('');
            }}
            className={`py-1.5 rounded-lg transition cursor-pointer ${
              periodo === 'TODOS' && !fechaFiltro
                ? 'bg-white text-pf-red shadow-2xs'
                : 'text-neutral-600 hover:text-neutral-900'
            }`}
          >
            Todos
          </button>
        </div>

        <div className="flex items-center gap-2 border border-neutral-200 rounded-xl px-3 py-1.5 bg-neutral-50/70">
          <Calendar className="w-3.5 h-3.5 text-pf-red shrink-0" />
          <span className="text-[11px] font-bold text-neutral-500 shrink-0">Fecha:</span>
          <input
            type="date"
            value={fechaFiltro}
            onChange={(e) => onFechaFiltroChange(e.target.value)}
            className="w-full text-xs font-mono bg-transparent text-neutral-800 focus:outline-none"
          />
          {fechaFiltro && (
            <button
              type="button"
              onClick={() => onFechaFiltroChange('')}
              className="text-[11px] font-bold text-pf-red shrink-0 cursor-pointer"
            >
              Limpiar
            </button>
          )}
        </div>
      </section>

      {/* Encabezado plomo oscuro con perfil y efectividad */}
      <section className="rounded-2xl bg-slate-300 text-slate-900 p-5 shadow-xs border border-slate-400/80 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <span className="inline-block text-[10px] font-bold uppercase tracking-widest text-pf-red">
              {fechaFiltro ? `Fecha ${fechaFiltro}` : periodo === 'HOY' ? 'Panel del Día' : 'Historial General'}
            </span>
            <h2 className="text-lg font-extrabold leading-tight truncate text-slate-900">{nombreCompleto}</h2>
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-700 font-semibold">
              {usuario.cuadrilla && (
                <span className="inline-flex items-center gap-1 bg-white/80 px-2 py-0.5 rounded-md border border-slate-300/80">
                  <Users className="w-3 h-3 text-pf-red" />
                  {usuario.cuadrilla}
                </span>
              )}
              {usuario.contrata && (
                <span className="inline-flex items-center gap-1 bg-white/80 px-2 py-0.5 rounded-md border border-slate-300/80">
                  <Building2 className="w-3 h-3 text-pf-red" />
                  {usuario.contrata}
                </span>
              )}
            </div>
          </div>

          <div className="text-right shrink-0 bg-white/85 rounded-2xl px-3 py-2 border border-slate-300/80">
            <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
              Efectividad
            </div>
            <div className="text-xl font-mono font-extrabold text-emerald-700 tabular-nums flex items-center justify-end gap-1">
              <TrendingUp className="w-4 h-4" />
              {efectividad}%
            </div>
          </div>
        </div>

        <div className="space-y-1.5 pt-1">
          <div className="flex items-center justify-between text-[11px] font-mono font-semibold text-slate-700">
            <span>Cierre de órdenes</span>
            <span className="tabular-nums">
              {totalCerradas} / {totalDia} ({avanceCierre}%)
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-slate-300/90 overflow-hidden">
            <div
              className="h-full rounded-full bg-pf-red transition-all duration-300"
              style={{ width: `${avanceCierre}%` }}
            />
          </div>
        </div>
      </section>

      {/* Tarjetas de métricas */}
      <section className="grid grid-cols-2 gap-3">
        <div className="bg-white rounded-2xl p-4 border border-neutral-200 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-neutral-500">
            <span>Activas</span>
            <Clock className="w-4 h-4 text-pf-yellow" />
          </div>
          <div className="text-2xl font-mono font-extrabold text-neutral-900 tabular-nums mt-1.5">
            {totalAsignadas}
          </div>
          <div className="text-[11px] text-neutral-400 mt-0.5">Pendientes o en ruta</div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-neutral-200 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-neutral-500">
            <span>Instaladas</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-mono font-extrabold text-emerald-700 tabular-nums mt-1.5">
            {totalFinalizadas}
          </div>
          <div className="text-[11px] text-neutral-400 mt-0.5">Finalizadas conformes</div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-neutral-200 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-neutral-500">
            <span>Incidencias</span>
            <ClipboardList className="w-4 h-4 text-pf-red" />
          </div>
          <div className="text-2xl font-mono font-extrabold text-neutral-900 tabular-nums mt-1.5">
            {otrasCerradas}
          </div>
          <div className="text-[11px] text-neutral-400 mt-0.5">Reprogramadas / cerradas</div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-neutral-200 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-neutral-500">
            <span>Total</span>
            <MapPin className="w-4 h-4 text-pf-red" />
          </div>
          <div className="text-2xl font-mono font-extrabold text-neutral-900 tabular-nums mt-1.5">
            {totalDia}
          </div>
          <div className="text-[11px] text-neutral-400 mt-0.5">Carga registrada</div>
        </div>
      </section>

      {/* Botón principal para pasar a Mis Órdenes */}
      <button
        type="button"
        onClick={onIrAOrdenes}
        className="w-full pf-btn-primary py-3.5 px-4 rounded-2xl text-sm font-bold flex items-center justify-center gap-2 shadow-sm cursor-pointer"
      >
        <span>Ir a Mis Órdenes</span>
        <ArrowRight className="w-4 h-4" />
      </button>
    </div>
  );
};