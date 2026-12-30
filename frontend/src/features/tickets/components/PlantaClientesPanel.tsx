// Etiqueta: Panel de consulta ATC sobre la Planta Total de Clientes con importacion Excel/CSV
import React, { useEffect, useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  PlusCircle,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { apiClient } from '../../../lib/apiClient';
import { FiltroSelectMulti } from '../../../components/ui/FiltroSelectMulti';
import { leerArchivoExcelPlanta } from '../utils/leerExcelPlanta';
import {
  claseBadgeEstadoServicio,
  type PlantaCliente,
} from '../types/ticket.types';

interface Props {
  estadoInicial?: string;
  onCrearTicket: (cliente: PlantaCliente) => void;
  onVerTicket: (codigoTicket: string) => void;
}

interface RespuestaPlanta {
  data: PlantaCliente[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  filtros: {
    distritos: string[];
  };
}

const OPCIONES_ESTADO_SERVICIO = [
  { value: 'VIGENTE', label: 'Vigente' },
  { value: 'SUSPENSION', label: 'Suspensión' },
  { value: 'BAJA', label: 'Baja' },
];

const LIMIT = 25;

export const PlantaClientesPanel: React.FC<Props> = ({
  estadoInicial = 'TODOS',
  onCrearTicket,
  onVerTicket,
}) => {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [busqueda, setBusqueda] = useState('');
  const [busquedaDebounced, setBusquedaDebounced] = useState('');
  const [filtroEstado, setFiltroEstado] = useState(estadoInicial);
  const [filtroDistrito, setFiltroDistrito] = useState('TODOS');
  const [importando, setImportando] = useState(false);
  const [progresoImport, setProgresoImport] = useState('');

  useEffect(() => {
    setFiltroEstado(estadoInicial);
  }, [estadoInicial]);

  useEffect(() => {
    const t = window.setTimeout(() => setBusquedaDebounced(busqueda.trim()), 250);
    return () => window.clearTimeout(t);
  }, [busqueda]);

  useEffect(() => {
    setPage(1);
  }, [busquedaDebounced, filtroEstado, filtroDistrito]);

  const { data: respuesta, isLoading, refetch } = useQuery({
    queryKey: ['planta-clientes', page, busquedaDebounced, filtroEstado, filtroDistrito],
    queryFn: async () => {
      const { data } = await apiClient.get<RespuestaPlanta>('/tickets/planta', {
        params: {
          page,
          limit: LIMIT,
          q: busquedaDebounced || undefined,
          estado: filtroEstado !== 'TODOS' ? filtroEstado : undefined,
          distrito: filtroDistrito !== 'TODOS' ? filtroDistrito : undefined,
        },
      });
      return data;
    },
    placeholderData: keepPreviousData,
  });

  const clientes = respuesta?.data || [];
  const total = respuesta?.pagination?.total || 0;
  const totalPages = respuesta?.pagination?.totalPages || 1;
  const distritosUnicos = respuesta?.filtros?.distritos || [];

  const manejarImportar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const archivo = e.target.files?.[0];
    if (!archivo) return;
    setImportando(true);
    setProgresoImport('Leyendo archivo...');
    try {
      const registros = await leerArchivoExcelPlanta(archivo);
      if (registros.length === 0) {
        alert('El archivo no contiene registros válidos de clientes.');
        return;
      }

      const CHUNK_SIZE = 500;
      let totalImportados = 0;
      for (let i = 0; i < registros.length; i += CHUNK_SIZE) {
        const lote = registros.slice(i, i + CHUNK_SIZE);
        setProgresoImport(
          `Importando ${Math.min(i + CHUNK_SIZE, registros.length)} / ${registros.length}...`
        );
        const { data } = await apiClient.post<{ ok: boolean; importados: number }>(
          '/tickets/planta/importar',
          { registros: lote }
        );
        totalImportados += Number(data.importados || 0);
      }

      alert(`Importación completada: ${totalImportados} clientes actualizados en planta.`);
      setPage(1);
      await refetch();
      queryClient.invalidateQueries({ queryKey: ['tickets-resumen'] });
    } catch (err) {
      alert((err as Error).message);
    } finally {
      setImportando(false);
      setProgresoImport('');
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-3.5">
      <div className="pf-card p-3 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Buscar DNI, código de pedido, cliente o teléfono..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            className="pf-input w-full pl-9 pr-3 py-2 text-xs text-slate-900 placeholder:text-slate-400"
          />
        </div>

        <FiltroSelectMulti
          prefijo="Estado"
          etiquetaTodos="Todos"
          valor={filtroEstado}
          opciones={OPCIONES_ESTADO_SERVICIO}
          onChange={setFiltroEstado}
        />

        {distritosUnicos.length > 0 && (
          <FiltroSelectMulti
            prefijo="Distrito"
            etiquetaTodos="Todos"
            valor={filtroDistrito}
            opciones={distritosUnicos.map((d) => ({ value: d, label: d }))}
            onChange={setFiltroDistrito}
          />
        )}

        {(busqueda !== '' || filtroEstado !== 'TODOS' || filtroDistrito !== 'TODOS') && (
          <button
            type="button"
            onClick={() => {
              setBusqueda('');
              setFiltroEstado('TODOS');
              setFiltroDistrito('TODOS');
            }}
            className="flex items-center gap-1 px-2.5 py-2 text-xs font-semibold text-pf-red hover:bg-pf-red/8 rounded-lg transition cursor-pointer"
          >
            <X className="w-3.5 h-3.5" /> Limpiar
          </button>
        )}

        <label className="pf-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer ml-auto">
          <Upload className="w-3.5 h-3.5" />
          <span>{importando ? progresoImport || 'Importando...' : 'Importar'}</span>
          <input
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={manejarImportar}
            disabled={importando}
            className="hidden"
          />
        </label>
      </div>

      <div className="pf-card overflow-x-auto">
        <table className="w-full text-left border-collapse text-[12.5px]">
          <thead>
            <tr className="border-b border-slate-200/80 text-[10.5px] font-semibold uppercase tracking-[0.04em] text-slate-500 bg-slate-50/80">
              <th className="py-3 px-2.5 xl:px-3 whitespace-nowrap">Pedido</th>
              <th className="py-3 px-2.5 xl:px-3 whitespace-nowrap">Cliente / DNI</th>
              <th className="py-3 px-2.5 xl:px-3 whitespace-nowrap">Servicio</th>
              <th className="py-3 px-2.5 xl:px-3 whitespace-nowrap">Plan</th>
              <th className="py-3 px-2.5 xl:px-3 whitespace-nowrap">Distrito / Zona</th>
              <th className="py-3 px-2.5 xl:px-3 whitespace-nowrap">Tickets</th>
              <th className="py-3 pl-2 pr-3 text-right whitespace-nowrap">Acción</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading && !respuesta && (
              <tr>
                <td colSpan={7} className="py-14 text-center text-xs text-slate-400">
                  Consultando base de clientes...
                </td>
              </tr>
            )}
            {!isLoading && clientes.length === 0 && (
              <tr>
                <td colSpan={7} className="py-14 text-center text-xs text-slate-400">
                  No hay clientes registrados para esta búsqueda. Importe un archivo Excel o CSV para cargar la planta total.
                </td>
              </tr>
            )}
            {clientes.map((c) => {
              const activos = Number(c.tickets_activos_count || 0);
              return (
                <tr key={c.cod_pedido} className="hover:bg-slate-50/90 transition-colors">
                  <td className="py-3 px-2.5 xl:px-3 whitespace-nowrap font-mono font-semibold text-slate-900 tracking-[0.02em]">
                    <div>{c.cod_pedido}</div>
                    {c.cod_pedido_win && (
                      <div className="text-[10.5px] font-normal text-slate-400 truncate max-w-[130px]">
                        {c.cod_pedido_win}
                      </div>
                    )}
                  </td>

                  <td className="py-3 px-2.5 xl:px-3 min-w-[165px] max-w-[230px] space-y-0.5">
                    <div
                      className="font-semibold text-slate-900 leading-snug line-clamp-1"
                      title={c.nom_cliente}
                    >
                      {c.nom_cliente}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 truncate">
                      {c.dni_cliente || '—'}
                      {c.telefono ? ` · ${c.telefono}` : ''}
                    </div>
                  </td>

                  <td className="py-3 px-2.5 xl:px-3 whitespace-nowrap space-y-1">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-semibold leading-none ${claseBadgeEstadoServicio(
                        c.estado_servicio
                      )}`}
                    >
                      {c.estado_servicio}
                    </span>
                    {c.evento_masivo && (
                      <div className="flex items-center gap-1 text-[10px] font-semibold text-amber-700">
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                        <span className="truncate max-w-[120px]" title={c.evento_masivo}>
                          {c.evento_masivo}
                        </span>
                      </div>
                    )}
                  </td>

                  <td
                    className="py-3 px-2.5 xl:px-3 max-w-[155px] truncate text-xs text-slate-700"
                    title={c.plan || ''}
                  >
                    {c.plan || '—'}
                  </td>

                  <td className="py-3 px-2.5 xl:px-3 max-w-[150px] space-y-0.5">
                    <div className="text-xs font-semibold text-slate-700 truncate" title={c.distrito || ''}>
                      {c.distrito || '—'}
                    </div>
                    {c.zona && (
                      <span className="inline-flex px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-600">
                        {c.zona}
                      </span>
                    )}
                  </td>

                  <td className="py-3 px-2.5 xl:px-3 whitespace-nowrap">
                    {activos > 0 && c.ultimo_ticket_codigo ? (
                      <button
                        type="button"
                        onClick={() => onVerTicket(c.ultimo_ticket_codigo!)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-pf-red/10 text-pf-red text-[10.5px] font-mono font-semibold hover:bg-pf-red/15 transition cursor-pointer"
                      >
                        {c.ultimo_ticket_codigo} ({activos})
                      </button>
                    ) : c.ultimo_ticket_codigo ? (
                      <button
                        type="button"
                        onClick={() => onVerTicket(c.ultimo_ticket_codigo!)}
                        className="text-[11px] font-mono text-slate-500 hover:text-pf-red hover:underline cursor-pointer"
                      >
                        {c.ultimo_ticket_codigo}
                      </button>
                    ) : (
                      <span className="text-[11px] text-slate-400">Sin tickets</span>
                    )}
                  </td>

                  <td className="py-3 pl-2 pr-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onCrearTicket(c)}
                      className="pf-btn-primary inline-flex items-center gap-1 text-[11.5px] font-semibold px-2.5 py-1.5 rounded-lg cursor-pointer"
                    >
                      <PlusCircle className="w-3.5 h-3.5" />
                      Crear Ticket
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="pf-card px-4 py-2.5 flex items-center justify-between text-xs">
          <span className="font-mono text-slate-500 tabular-nums">
            Página {page} de {totalPages} · {total} clientes
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="pf-btn-secondary inline-flex items-center gap-1 px-3 py-1.5 rounded-lg font-semibold disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Anterior
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="pf-btn-secondary inline-flex items-center gap-1 px-3 py-1.5 rounded-lg font-semibold disabled:opacity-40 cursor-pointer"
            >
              Siguiente <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
