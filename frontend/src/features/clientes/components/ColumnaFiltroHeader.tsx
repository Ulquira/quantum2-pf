// Etiqueta: Filtro interactivo en cabecera de columna con scroll interno habilitado
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ListFilter, Search, X } from 'lucide-react';

export interface OpcionFiltroColumna {
  value: string;
  label: string;
}

interface Props {
  titulo: string;
  valor: string;
  opciones: OpcionFiltroColumna[];
  onChange: (nuevoValor: string) => void;
}

export const ColumnaFiltroHeader: React.FC<Props> = ({
  titulo,
  valor,
  opciones,
  onChange,
}) => {
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [abierto, setAbierto] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const [pos, setPos] = useState({ top: 0, left: 0 });

  const activo = valor !== 'TODOS';
  const etiquetaActiva = useMemo(
    () => opciones.find((o) => o.value === valor)?.label || valor,
    [opciones, valor]
  );

  const opcionesFiltradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return opciones;
    return opciones.filter((o) => o.label.toLowerCase().includes(q));
  }, [opciones, busqueda]);

  const abrirMenu = () => {
    if (!btnRef.current) return;
    const rect = btnRef.current.getBoundingClientRect();
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - 252));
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
    // Etiqueta: Ignora el scroll interno del propio menu desplegable para permitir scrollear distritos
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
    <div className="inline-flex items-center gap-1">
      <button
        ref={btnRef}
        type="button"
        onClick={abrirMenu}
        className={`inline-flex items-center gap-1.5 py-1 px-1.5 -ml-1.5 rounded-lg transition cursor-pointer ${
          activo
            ? 'bg-pf-red/10 text-pf-red font-bold'
            : 'hover:bg-slate-200/60 hover:text-slate-700'
        }`}
      >
        <span>{titulo}</span>
        {activo && (
          <span className="max-w-[95px] truncate text-[9px] font-mono bg-pf-red text-white px-1.5 py-0.2 rounded">
            {etiquetaActiva}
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
            className="fixed z-50 w-60 bg-white rounded-xl shadow-xl border border-slate-200/90 py-1.5 text-xs normal-case tracking-normal font-normal pf-fade-in"
          >
            {opciones.length > 6 && (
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

            <div
              onWheel={(e) => e.stopPropagation()}
              className="max-h-64 overflow-y-auto overscroll-contain px-1 space-y-0.5"
            >
              <button
                type="button"
                onClick={() => {
                  onChange('TODOS');
                  setAbierto(false);
                }}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left transition cursor-pointer ${
                  valor === 'TODOS'
                    ? 'bg-pf-red/8 text-pf-red font-bold'
                    : 'text-slate-700 hover:bg-slate-100 font-medium'
                }`}
              >
                <span>Todos</span>
                {valor === 'TODOS' && <Check className="w-3.5 h-3.5 text-pf-red shrink-0" />}
              </button>

              {opcionesFiltradas.map((op) => {
                const sel = valor === op.value;
                return (
                  <button
                    key={op.value}
                    type="button"
                    onClick={() => {
                      onChange(op.value);
                      setAbierto(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left transition cursor-pointer ${
                      sel
                        ? 'bg-pf-red/8 text-pf-red font-bold'
                        : 'text-slate-700 hover:bg-slate-100 font-medium'
                    }`}
                  >
                    <span className="truncate">{op.label}</span>
                    {sel && <Check className="w-3.5 h-3.5 text-pf-red shrink-0" />}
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