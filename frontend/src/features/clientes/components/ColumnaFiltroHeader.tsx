// Etiqueta: Filtro interactivo de seleccion multiple en cabecera de columna con scroll interno habilitado
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ListFilter, Search, X } from 'lucide-react';
import {
  alternarValorFiltroMulti,
  parsearFiltroMulti,
} from '../../../utils/filtroMulti';

export interface OpcionFiltroColumna {
  value: string;
  label: string;
}

interface Props {
  titulo: string;
  valor: string;
  opciones: OpcionFiltroColumna[];
  onChange: (nuevoValor: string) => void;
  multiple?: boolean;
}

export const ColumnaFiltroHeader: React.FC<Props> = ({
  titulo,
  valor,
  opciones,
  onChange,
  multiple = true,
}) => {
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [abierto, setAbierto] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const [pos, setPos] = useState({ top: 0, left: 0 });

  const seleccionados = useMemo(() => parsearFiltroMulti(valor), [valor]);
  const activo = seleccionados.length > 0;

  const resumenActivo = useMemo(() => {
    if (seleccionados.length === 0) return '';
    const primeraLabel =
      opciones.find((o) => o.value === seleccionados[0])?.label || seleccionados[0];
    if (seleccionados.length === 1) return primeraLabel;
    if (primeraLabel.length <= 12) return `${primeraLabel} +${seleccionados.length - 1}`;
    return `${seleccionados.length} seleccionados`;
  }, [opciones, seleccionados]);

  const opcionesFiltradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return opciones;
    return opciones.filter((o) => o.label.toLowerCase().includes(q));
  }, [opciones, busqueda]);

  const abrirMenu = () => {
    if (!btnRef.current) return;
    const rect = btnRef.current.getBoundingClientRect();
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - 268));
    setPos({ top: rect.bottom + 6, left });
    setBusqueda('');
    setAbierto((prev) => !prev);
  };

  useEffect(() => {
    if (!abierto) return;
    const cerrarAfuera = (e: MouseEvent) => {
      const target = e.target as Node;
      if (btnRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setAbierto(false);
    };
    const cerrarEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAbierto(false);
    };
    // Etiqueta: Ignora el scroll interno del propio menu desplegable para permitir scrollear opciones
    const cerrarScrollExterno = (e: Event) => {
      const target = e.target;
      if (menuRef.current && target instanceof Node && menuRef.current.contains(target)) {
        return;
      }
      setAbierto(false);
    };
    const cerrarResize = () => setAbierto(false);

    document.addEventListener('mousedown', cerrarAfuera);
    window.addEventListener('keydown', cerrarEsc);
    window.addEventListener('scroll', cerrarScrollExterno, true);
    window.addEventListener('resize', cerrarResize);
    return () => {
      document.removeEventListener('mousedown', cerrarAfuera);
      window.removeEventListener('keydown', cerrarEsc);
      window.removeEventListener('scroll', cerrarScrollExterno, true);
      window.removeEventListener('resize', cerrarResize);
    };
  }, [abierto]);

  return (
    <div className="inline-flex items-center gap-1 whitespace-nowrap">
      <button
        ref={btnRef}
        type="button"
        onClick={abrirMenu}
        className={`inline-flex items-center gap-1 py-1 px-1.5 -ml-1.5 rounded-lg whitespace-nowrap uppercase tracking-[0.04em] text-[11px] font-semibold transition cursor-pointer ${
          activo
            ? 'bg-pf-red/10 text-pf-red'
            : 'text-slate-500 hover:bg-slate-200/60 hover:text-slate-800'
        }`}
      >
        <span>{titulo}</span>
        {activo && (
          <span className="max-w-[96px] truncate text-[10px] font-semibold normal-case tracking-normal leading-tight bg-pf-red text-white px-1.5 py-0.5 rounded-md">
            {resumenActivo}
          </span>
        )}
        <ListFilter className={`w-3.5 h-3.5 shrink-0 ${activo ? 'text-pf-red' : 'text-slate-400'}`} />
      </button>

      {activo && (
        <button
          type="button"
          title="Quitar filtro"
          onClick={(e) => {
            e.stopPropagation();
            onChange('TODOS');
          }}
          className="p-0.5 rounded hover:bg-pf-red/15 text-pf-red transition cursor-pointer"
        >
          <X className="w-3 h-3" />
        </button>
      )}

      {abierto &&
        createPortal(
          <div
            ref={menuRef}
            style={{ top: pos.top, left: pos.left }}
            className="fixed z-50 w-64 bg-white rounded-xl shadow-xl border border-slate-200/90 py-1.5 text-xs normal-case tracking-normal font-normal pf-fade-in"
          >
            {opciones.length > 5 && (
              <div className="px-2 pb-1.5 mb-1 border-b border-slate-100">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    autoFocus
                    placeholder="Filtrar..."
                    value={busqueda}
                    onChange={(e) => setBusqueda(e.target.value)}
                    className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-800 focus:outline-none focus:border-pf-red"
                  />
                </div>
              </div>
            )}

            <div className="px-1.5 pb-1 mb-1 border-b border-slate-100 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  onChange('TODOS');
                  setAbierto(false);
                }}
                className={`px-2 py-1 rounded-md text-xs transition cursor-pointer ${
                  !activo
                    ? 'bg-pf-red/10 text-pf-red font-semibold'
                    : 'text-slate-600 hover:bg-slate-100 font-medium'
                }`}
              >
                Todos
              </button>

              {activo && multiple && (
                <button
                  type="button"
                  onClick={() => onChange('TODOS')}
                  className="px-2 py-1 rounded-md text-[11px] font-semibold text-pf-red hover:bg-pf-red/10 transition cursor-pointer"
                >
                  Limpiar ({seleccionados.length})
                </button>
              )}
            </div>

            <div
              onWheel={(e) => e.stopPropagation()}
              className="max-h-64 overflow-y-auto overscroll-contain px-1.5 space-y-0.5"
            >
              {opcionesFiltradas.map((op) => {
                const marcado = seleccionados.includes(op.value);
                return (
                  <button
                    key={op.value}
                    type="button"
                    onClick={() => {
                      if (multiple) {
                        onChange(alternarValorFiltroMulti(valor, op.value));
                      } else {
                        onChange(op.value);
                        setAbierto(false);
                      }
                    }}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-[12.5px] transition cursor-pointer ${
                      marcado
                        ? 'bg-pf-red/8 text-slate-900 font-semibold'
                        : 'text-slate-700 hover:bg-slate-100 font-medium'
                    }`}
                  >
                    {multiple && (
                      <span
                        className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition ${
                          marcado
                            ? 'bg-pf-red border-pf-red text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {marcado && <Check className="w-3 h-3 stroke-[3]" />}
                      </span>
                    )}
                    <span className="truncate leading-snug tracking-normal">{op.label}</span>
                    {!multiple && marcado && <Check className="w-3.5 h-3.5 text-pf-red shrink-0 ml-auto" />}
                  </button>
                );
              })}

              {opcionesFiltradas.length === 0 && (
                <div className="py-3 text-center text-[11px] text-slate-400">Sin coincidencias</div>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
