// Etiqueta: Casilla tactil personalizada y barra flotante inferior para programacion masiva sin saltos de layout
import React from 'react';
import { CalendarPlus, Check, CheckSquare, Minus, X } from 'lucide-react';

interface CasillaProps {
  checked: boolean;
  indeterminate?: boolean;
}

export const CasillaSeleccion: React.FC<CasillaProps> = ({ checked, indeterminate = false }) => {
  const activa = checked || indeterminate;
  return (
    <span
      className={`w-5 h-5 rounded-md flex items-center justify-center border transition-all ${
        activa
          ? 'bg-pf-red border-pf-red text-white shadow-xs scale-100'
          : 'bg-white border-slate-300 text-transparent group-hover/chk:border-pf-red group-hover/chk:bg-pf-red/5'
      }`}
    >
      {indeterminate && !checked ? (
        <Minus className="w-3.5 h-3.5 stroke-[3]" />
      ) : (
        <Check className="w-3.5 h-3.5 stroke-[3]" />
      )}
    </span>
  );
};

interface BarraProps {
  totalSeleccionados: number;
  programablesVisibles: number;
  todosVisiblesSeleccionados: boolean;
  onSeleccionarVisibles: () => void;
  onLimpiar: () => void;
  onProgramarLote: () => void;
}

export const SeleccionMasivaBar: React.FC<BarraProps> = ({
  totalSeleccionados,
  programablesVisibles,
  todosVisiblesSeleccionados,
  onSeleccionarVisibles,
  onLimpiar,
  onProgramarLote,
}) => {
  if (totalSeleccionados === 0) return null;

  return (
    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 pf-fade-in">
      <div className="bg-[#0F1117] text-white px-4 py-2.5 rounded-2xl shadow-2xl border border-white/10 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 pr-2 border-r border-white/10">
          <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-pf-yellow text-slate-950 tabular-nums">
            {totalSeleccionados}
          </span>
          <span className="text-xs font-semibold text-neutral-200 whitespace-nowrap">
            {totalSeleccionados === 1 ? 'seleccionado' : 'seleccionados'}
          </span>
        </div>

        {programablesVisibles > 0 && !todosVisiblesSeleccionados && (
          <button
            type="button"
            onClick={onSeleccionarVisibles}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white/[0.08] hover:bg-white/[0.14] text-white transition cursor-pointer"
          >
            <CheckSquare className="w-3.5 h-3.5 text-pf-yellow" />
            Marcar página ({programablesVisibles})
          </button>
        )}

        <button
          type="button"
          onClick={onLimpiar}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold text-neutral-300 hover:text-white hover:bg-white/[0.08] transition cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
          Deseleccionar
        </button>

        <button
          type="button"
          onClick={onProgramarLote}
          className="pf-btn-primary inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer shadow-lg"
        >
          <CalendarPlus className="w-4 h-4" />
          Programar {totalSeleccionados} {totalSeleccionados === 1 ? 'pedido' : 'pedidos'}
        </button>
      </div>
    </div>
  );
};