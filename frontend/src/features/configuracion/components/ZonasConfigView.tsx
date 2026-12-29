// Etiqueta: Tablero de Zonas Operativas con Distrito, Provincia filtrable y Control de Zonas a la derecha
import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Loader2, MapPinned, RefreshCw, Search } from 'lucide-react';
import { apiClient } from '../../../lib/apiClient';
import { ColumnaFiltroHeader } from '../../clientes/components/ColumnaFiltroHeader';
import { coincideFiltroMulti } from '../../../utils/filtroMulti';
import { ZonasCatalogoBar } from './ZonasCatalogoBar';
import type { ZonaCatalogoItem } from './ZonasCatalogoBar';

interface DistritoZonaItem {
  id_zona_distrito: number;
  distrito: string;
  distrito_norm: string;
  provincia: string;
  zona: string;
}

interface ZonasControlResponse {
  zonas: ZonaCatalogoItem[];
  distritos: DistritoZonaItem[];
}

export const ZonasConfigView: React.FC = () => {
  const queryClient = useQueryClient();
  const [busqueda, setBusqueda] = useState('');
  const [filtroZona, setFiltroZona] = useState('TODOS');
  const [filtroProvincia, setFiltroProvincia] = useState('TODOS');
  const [seleccionados, setSeleccionados] = useState<string[]>([]);
  const [zonaMasiva, setZonaMasiva] = useState('');
  const [guardandoId, setGuardandoId] = useState<string | null>(null);
  const [guardadoOkId, setGuardadoOkId] = useState<string | null>(null);
  const [sincronizando, setSincronizando] = useState(false);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['zonas-control'],
    queryFn: async () => {
      const res = await apiClient.get<ZonasControlResponse>('/operaciones/zonas-control');
      return res.data;
    },
  });

  const zonas = data?.zonas || [];
  const distritos = data?.distritos || [];
  const totalSinZona = useMemo(
    () => distritos.filter((d) => !d.zona.trim()).length,
    [distritos]
  );

  const opcionesProvincia = useMemo(() => {
    const unicas = new Set<string>();
    let haySinProvincia = false;
    distritos.forEach((d) => {
      const p = (d.provincia || '').trim().toUpperCase();
      if (p) unicas.add(p);
      else haySinProvincia = true;
    });
    const lista = Array.from(unicas)
      .sort()
      .map((p) => ({ value: p, label: p }));
    return haySinProvincia
      ? [{ value: 'SIN_PROVINCIA', label: 'SIN PROVINCIA' }, ...lista]
      : lista;
  }, [distritos]);

  const distritosFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return distritos.filter((d) => {
      const z = d.zona.trim().toUpperCase();
      const prov = (d.provincia || '').trim().toUpperCase();
      const okZona =
        filtroZona === 'TODOS'
          ? true
          : filtroZona === 'SIN_ZONA'
          ? !z
          : z === filtroZona;
      const okProv = coincideFiltroMulti(filtroProvincia, prov, 'SIN_PROVINCIA');
      const okTexto =
        !q ||
        d.distrito.toLowerCase().includes(q) ||
        prov.toLowerCase().includes(q) ||
        z.toLowerCase().includes(q);
      return okZona && okProv && okTexto;
    });
  }, [distritos, busqueda, filtroZona, filtroProvincia]);

  const refrescarTodo = async () => {
    await refetch();
    queryClient.invalidateQueries({ queryKey: ['clientes'] });
  };

  const cambiarZonaIndividual = async (distrito: string, distNorm: string, zona: string) => {
    setGuardandoId(distNorm);
    try {
      await apiClient.patch('/operaciones/zonas-control/distrito', { distrito, zona });
      await refrescarTodo();
      setGuardadoOkId(distNorm);
      window.setTimeout(() => {
        setGuardadoOkId((prev) => (prev === distNorm ? null : prev));
      }, 1400);
    } finally {
      setGuardandoId(null);
    }
  };

  const aplicarAsignacionMasiva = async () => {
    if (seleccionados.length === 0) return;
    setSincronizando(true);
    try {
      await apiClient.post('/operaciones/zonas-control/asignar-masivo', {
        distritos: seleccionados,
        zona: zonaMasiva,
      });
      setSeleccionados([]);
      await refrescarTodo();
    } finally {
      setSincronizando(false);
    }
  };

  const todosVisiblesMarcados =
    distritosFiltrados.length > 0 &&
    distritosFiltrados.every((d) => seleccionados.includes(d.distrito_norm));

  return (
    <div className="p-6 space-y-5 w-full">
      {/* Etiqueta: Encabezado directo con contador de distritos y sincronizacion BD */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <h1 className="text-2xl font-bold text-slate-900">Zonas Operativas</h1>
          <span className="font-mono tabular-nums bg-slate-900/5 border border-slate-200/80 text-slate-700 text-xs font-semibold px-2.5 py-0.5 rounded-full">
            {distritos.length} distritos
          </span>
        </div>

        <button
          type="button"
          disabled={sincronizando}
          onClick={async () => {
            setSincronizando(true);
            try {
              await apiClient.post('/operaciones/zonas-control/sincronizar');
              await refrescarTodo();
            } finally {
              setSincronizando(false);
            }
          }}
          className="pf-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${sincronizando ? 'animate-spin' : ''}`} />
          Extraer Distritos BD
        </button>
      </div>

      {/* Etiqueta: Disposicion modular (Tabla Distritos/Provincia a la izquierda + Control de Zonas a la derecha) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-4 lg:order-2 lg:sticky lg:top-6">
          <ZonasCatalogoBar
            zonas={zonas}
            totalDistritos={distritos.length}
            totalSinZona={totalSinZona}
            filtroZona={filtroZona}
            onSelectZona={setFiltroZona}
            onCrearZona={async (nombre) => {
              await apiClient.post('/operaciones/zonas-control/catalogo', { nombre });
              await refrescarTodo();
            }}
            onRenombrarZona={async (idZona, nombreActual, nuevoNombre) => {
              await apiClient.patch(`/operaciones/zonas-control/catalogo/${idZona}`, {
                nombre: nuevoNombre,
              });
              if (filtroZona === nombreActual) setFiltroZona(nuevoNombre);
              await refrescarTodo();
            }}
            onEliminarZona={async (zona) => {
              await apiClient.delete(`/operaciones/zonas-control/catalogo-id/${zona.id_zona}`);
              if (filtroZona === zona.nombre) setFiltroZona('TODOS');
              await refrescarTodo();
            }}
          />
        </div>

        <div className="lg:col-span-8 lg:order-1 space-y-3.5">
          <div className="pf-card p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Buscar distrito, provincia o zona..."
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                className="pf-input w-full pl-9 pr-3 py-2 text-xs text-slate-900"
              />
            </div>

            {seleccionados.length > 0 && (
              <div className="flex items-center gap-2 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200">
                <span className="text-xs font-bold text-slate-800">
                  {seleccionados.length} sel.
                </span>
                <select
                  value={zonaMasiva}
                  onChange={(e) => setZonaMasiva(e.target.value)}
                  className="pf-input px-2.5 py-1.5 text-xs font-semibold text-slate-800"
                >
                  <option value="">-- Sin zona --</option>
                  {zonas.map((z) => (
                    <option key={z.id_zona} value={z.nombre}>
                      {z.nombre}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={aplicarAsignacionMasiva}
                  className="pf-btn-primary px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  Asignar
                </button>
              </div>
            )}
          </div>

          <div className="pf-card overflow-x-auto">
            {isLoading ? (
              <div className="py-16 flex justify-center">
                <Loader2 className="w-5 h-5 animate-spin text-pf-red" />
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-[13px]">
                <thead>
                  <tr className="border-b border-slate-200/80 text-[11px] font-semibold uppercase tracking-[0.04em] text-slate-500 bg-slate-50/80">
                    <th className="py-3.5 px-4 w-10 whitespace-nowrap">
                      <input
                        type="checkbox"
                        checked={todosVisiblesMarcados}
                        onChange={(e) =>
                          setSeleccionados(
                            e.target.checked ? distritosFiltrados.map((d) => d.distrito_norm) : []
                          )
                        }
                        className="accent-[#D80319] cursor-pointer"
                      />
                    </th>
                    <th className="py-3.5 px-4 whitespace-nowrap">Distrito</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">
                      <ColumnaFiltroHeader
                        titulo="Provincia"
                        valor={filtroProvincia}
                        opciones={opcionesProvincia}
                        onChange={setFiltroProvincia}
                      />
                    </th>
                    <th className="py-3.5 px-4 w-72 whitespace-nowrap">Zona Operativa</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {distritosFiltrados.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-12 text-center text-xs text-slate-400">
                        Sin distritos para el filtro seleccionado
                      </td>
                    </tr>
                  )}
                  {distritosFiltrados.map((d) => {
                    const marcado = seleccionados.includes(d.distrito_norm);
                    const zonaActual = d.zona.trim().toUpperCase();
                    const provinciaActual = (d.provincia || '').trim().toUpperCase();
                    return (
                      <tr key={d.distrito_norm} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3 px-4">
                          <input
                            type="checkbox"
                            checked={marcado}
                            onChange={(e) =>
                              setSeleccionados((prev) =>
                                e.target.checked
                                  ? [...prev, d.distrito_norm]
                                  : prev.filter((id) => id !== d.distrito_norm)
                              )
                            }
                            className="accent-[#D80319] cursor-pointer"
                          />
                        </td>
                        <td className="py-3 px-4 font-semibold text-slate-900 flex items-center gap-2">
                          <MapPinned className="w-4 h-4 text-pf-red shrink-0" />
                          {d.distrito}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {provinciaActual ? (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200/80">
                              {provinciaActual}
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <select
                              value={zonaActual}
                              disabled={guardandoId === d.distrito_norm}
                              onChange={(e) =>
                                cambiarZonaIndividual(d.distrito, d.distrito_norm, e.target.value)
                              }
                              className={`pf-input w-56 px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                                zonaActual
                                  ? 'text-slate-900'
                                  : 'text-pf-red border-pf-red/30 bg-pf-red/4'
                              }`}
                            >
                              <option value="">-- Sin asignar --</option>
                              {zonas.map((z) => (
                                <option key={z.id_zona} value={z.nombre}>
                                  {z.nombre}
                                </option>
                              ))}
                            </select>
                            {guardandoId === d.distrito_norm && (
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-pf-red" />
                            )}
                            {guardadoOkId === d.distrito_norm && (
                              <Check className="w-4 h-4 text-emerald-600" />
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};