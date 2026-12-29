// Etiqueta: Barra superior de filtros con buscador, Validacion multiseleccion y rango de fechas
import React, { useMemo } from 'react';
import { Search, X } from 'lucide-react';
import { FiltroSelectMulti } from '../../../components/ui/FiltroSelectMulti';

interface Props {
  busqueda: string;
  onBusquedaChange: (val: string) => void;
  filtroValidacion: string;
  onValidacionChange: (val: string) => void;
  estadosValidacion: string[];
  fechaDesde: string;
  onFechaDesdeChange: (val: string) => void;
  fechaHasta: string;
  onFechaHastaChange: (val: string) => void;
  hayFiltrosColumna: boolean;
  onLimpiar: () => void;
}

export const ClientesFiltrosBar: React.FC<Props> = ({
  busqueda,
  onBusquedaChange,
  filtroValidacion,
  onValidacionChange,
  estadosValidacion,
  fechaDesde,
  onFechaDesdeChange,
  fechaHasta,
  onFechaHastaChange,
  hayFiltrosColumna,
  onLimpiar,
}) => {
  const opcionesValidacion = useMemo(() => {
    const base = [
      { value: 'APROBADOS', label: 'Aprobados (General)' },
      { value: 'NO_APROBADOS', label: 'No aprobados' },
    ];
    const clavesBase = new Set(base.map((b) => b.value));
    const extras = estadosValidacion
      .map((ev) => ev.trim())
      .filter((ev) => ev && !clavesBase.has(ev.toUpperCase()))
      .map((ev) => ({ value: ev, label: ev }));
    return [...base, ...extras];
  }, [estadosValidacion]);

  const hayFiltros =
    busqueda !== '' ||
    filtroValidacion !== 'TODOS' ||
    fechaDesde !== '' ||
    fechaHasta !== '' ||
    hayFiltrosColumna;

  return (
    <div className="pf-card p-3 flex flex-wrap items-center gap-2.5">
      <div className="relative flex-1 min-w-[240px]">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          placeholder="Buscar DNI, pedido, cliente, cuadrilla o comentario..."
          value={busqueda}
          onChange={(e) => onBusquedaChange(e.target.value)}
          className="pf-input w-full pl-9 pr-3 py-2 text-xs text-slate-900 placeholder:text-slate-400"
        />
      </div>

      <FiltroSelectMulti
        prefijo="Validación"
        etiquetaTodos="Todas"
        valor={filtroValidacion}
        opciones={opcionesValidacion}
        onChange={onValidacionChange}
      />

      <div className="flex items-center gap-1.5 border border-slate-200 rounded-[10px] px-2.5 py-1.5 bg-slate-50/70">
        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.04em]">Desde</span>
        <input
          type="date"
          value={fechaDesde}
          onChange={(e) => onFechaDesdeChange(e.target.value)}
          className="text-xs font-mono bg-transparent text-slate-800 focus:outline-none"
        />
        <span className="text-slate-300">|</span>
        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.04em]">Hasta</span>
        <input
          type="date"
          value={fechaHasta}
          onChange={(e) => onFechaHastaChange(e.target.value)}
          className="text-xs font-mono bg-transparent text-slate-800 focus:outline-none"
        />
      </div>

      {hayFiltros && (
        <button
          type="button"
          onClick={onLimpiar}
          className="flex items-center gap-1 px-2.5 py-2 text-xs font-semibold text-pf-red hover:bg-pf-red/8 rounded-lg transition cursor-pointer"
        >
          <X className="w-3.5 h-3.5" /> Limpiar filtros
        </button>
      )}
    </div>
  );
};