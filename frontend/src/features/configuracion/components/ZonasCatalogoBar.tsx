// Etiqueta: Modulo de Control de Zonas Operativas (crear, renombrar, eliminar y filtrar)
import React, { useState } from 'react';
import { Check, Layers, Pencil, Plus, Trash2, X } from 'lucide-react';

export interface ZonaCatalogoItem {
  id_zona: number;
  nombre: string;
  total_distritos: number;
}

interface Props {
  zonas: ZonaCatalogoItem[];
  totalDistritos: number;
  totalSinZona: number;
  filtroZona: string;
  onSelectZona: (zona: string) => void;
  onCrearZona: (nombre: string) => Promise<void>;
  onRenombrarZona: (idZona: number, nombreActual: string, nuevoNombre: string) => Promise<void>;
  onEliminarZona: (zona: ZonaCatalogoItem) => Promise<void>;
}

export const ZonasCatalogoBar: React.FC<Props> = ({
  zonas,
  totalDistritos,
  totalSinZona,
  filtroZona,
  onSelectZona,
  onCrearZona,
  onRenombrarZona,
  onEliminarZona,
}) => {
  const [nuevaZona, setNuevaZona] = useState('');
  const [creando, setCreando] = useState(false);
  const [editandoId, setEditandoId] = useState<number | null>(null);
  const [valorEdicion, setValorEdicion] = useState('');
  const [confirmarBorrarId, setConfirmarBorrarId] = useState<number | null>(null);
  const [procesandoId, setProcesandoId] = useState<number | null>(null);

  const manejarCrear = async (e: React.FormEvent) => {
    e.preventDefault();
    const limpio = nuevaZona.trim().toUpperCase();
    if (!limpio) return;
    setCreando(true);
    try {
      await onCrearZona(limpio);
      setNuevaZona('');
    } catch (err) {
      alert((err as Error).message);
    } finally {
      setCreando(false);
    }
  };

  const guardarEdicion = async (z: ZonaCatalogoItem) => {
    const limpio = valorEdicion.trim().toUpperCase();
    if (!limpio || limpio === z.nombre) {
      setEditandoId(null);
      return;
    }
    setProcesandoId(z.id_zona);
    try {
      await onRenombrarZona(z.id_zona, z.nombre, limpio);
      setEditandoId(null);
    } catch (err) {
      alert((err as Error).message);
    } finally {
      setProcesandoId(null);
    }
  };

  const ejecutarBorrado = async (z: ZonaCatalogoItem) => {
    setProcesandoId(z.id_zona);
    try {
      await onEliminarZona(z);
      setConfirmarBorrarId(null);
    } catch (err) {
      alert((err as Error).message);
    } finally {
      setProcesandoId(null);
    }
  };

  return (
    <section className="pf-card overflow-hidden flex flex-col">
      {/* Etiqueta: Cabecera del modulo de Control de Zonas */}
      <div className="px-4 py-3.5 border-b border-slate-200/80 flex items-center justify-between bg-slate-50/70">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-pf-red" />
          <h2 className="text-sm font-bold text-slate-900">Control de Zonas</h2>
        </div>
        <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700 tabular-nums">
          {zonas.length}
        </span>
      </div>

      {/* Etiqueta: Formulario de alta de nueva Zona Operativa */}
      <form onSubmit={manejarCrear} className="p-3.5 border-b border-slate-100 flex gap-2">
        <input
          type="text"
          placeholder="Ej: LIMA SUR"
          value={nuevaZona}
          onChange={(e) => setNuevaZona(e.target.value.toUpperCase())}
          className="pf-input flex-1 px-3 py-2 text-xs font-semibold text-slate-900 placeholder:font-normal placeholder:text-slate-400"
        />
        <button
          type="submit"
          disabled={creando || !nuevaZona.trim()}
          className="pf-btn-primary inline-flex items-center gap-1 px-3.5 py-2 rounded-xl text-xs font-semibold disabled:opacity-50 cursor-pointer shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          Agregar
        </button>
      </form>

      {/* Etiqueta: Filtros rapidos globales de distritos */}
      <div className="px-3.5 py-2.5 border-b border-slate-100 grid grid-cols-2 gap-2 bg-slate-50/40">
        <button
          type="button"
          onClick={() => onSelectZona('TODOS')}
          className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
            filtroZona === 'TODOS'
              ? 'bg-slate-900 text-white border-slate-900'
              : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
          }`}
        >
          <span>Todos</span>
          <span className="font-mono text-[11px] tabular-nums">{totalDistritos}</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectZona('SIN_ZONA')}
          className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
            filtroZona === 'SIN_ZONA'
              ? 'bg-pf-red text-white border-pf-red'
              : 'bg-white text-pf-red border-pf-red/25 hover:bg-pf-red/5'
          }`}
        >
          <span>Sin Zona</span>
          <span className="font-mono text-[11px] tabular-nums">{totalSinZona}</span>
        </button>
      </div>

      {/* Etiqueta: Tabla de administracion de Zonas (editar y eliminar) */}
      <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto">
        {zonas.length === 0 && (
          <div className="py-10 text-center text-xs text-slate-400">Sin zonas registradas</div>
        )}

        {zonas.map((z) => {
          const activa = filtroZona === z.nombre;
          const enEdicion = editandoId === z.id_zona;
          const enConfirmacion = confirmarBorrarId === z.id_zona;
          const ocupado = procesandoId === z.id_zona;

          return (
            <div
              key={z.id_zona}
              className={`px-3.5 py-2.5 flex items-center justify-between gap-2 transition ${
                activa ? 'bg-pf-red/6' : 'hover:bg-slate-50'
              }`}
            >
              {enEdicion ? (
                <div className="flex items-center gap-1.5 flex-1">
                  <input
                    type="text"
                    autoFocus
                    value={valorEdicion}
                    onChange={(e) => setValorEdicion(e.target.value.toUpperCase())}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') guardarEdicion(z);
                      if (e.key === 'Escape') setEditandoId(null);
                    }}
                    className="pf-input flex-1 px-2.5 py-1 text-xs font-bold text-slate-900"
                  />
                  <button
                    type="button"
                    disabled={ocupado}
                    onClick={() => guardarEdicion(z)}
                    className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditandoId(null)}
                    className="p-1.5 rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : enConfirmacion ? (
                <div className="flex items-center justify-between w-full gap-2">
                  <span className="text-xs font-bold text-pf-red truncate">
                    ¿Eliminar {z.nombre}?
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={ocupado}
                      onClick={() => ejecutarBorrado(z)}
                      className="px-2.5 py-1 rounded-lg bg-pf-red text-white text-[11px] font-bold hover:bg-pf-red-hover cursor-pointer"
                    >
                      Eliminar
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmarBorrarId(null)}
                      className="px-2 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-semibold hover:bg-slate-200 cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => onSelectZona(activa ? 'TODOS' : z.nombre)}
                    className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        activa ? 'bg-pf-red' : 'bg-pf-yellow'
                      }`}
                    />
                    <span
                      className={`text-xs truncate ${
                        activa ? 'font-bold text-pf-red' : 'font-semibold text-slate-800'
                      }`}
                    >
                      {z.nombre}
                    </span>
                    <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 tabular-nums shrink-0">
                      {z.total_distritos} dist.
                    </span>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      title="Renombrar zona"
                      onClick={() => {
                        setConfirmarBorrarId(null);
                        setEditandoId(z.id_zona);
                        setValorEdicion(z.nombre);
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Eliminar zona"
                      onClick={() => {
                        setEditandoId(null);
                        setConfirmarBorrarId(z.id_zona);
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-pf-red hover:bg-pf-red/10 transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};