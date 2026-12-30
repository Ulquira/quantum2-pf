// Etiqueta: Vista dedicada por area independiente (ATC, AT o VT) con filtros URL sincronizados
import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { apiClient } from '../../../lib/apiClient';
import type { CatalogoEstado } from '../../configuracion/types/configuracion.types';
import { TicketsKpiBar, type ModoAreaTickets } from './TicketsKpiBar';
import { AtcBuscadorWorkspace } from './AtcBuscadorWorkspace';
import { PlantaClientesPanel } from './PlantaClientesPanel';
import { TicketsTable } from './TicketsTable';
import { CrearTicketModal } from './CrearTicketModal';
import { TicketDetalleDrawer } from './TicketDetalleDrawer';
import type {
  PlantaCliente,
  ResumenTickets,
  TicketItem,
} from '../types/ticket.types';

interface Props {
  modo: ModoAreaTickets;
}

interface RespuestaTickets {
  data: TicketItem[];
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

const LIMIT = 25;

const RESUMEN_VACIO: ResumenTickets = {
  planta_total: 0,
  planta_vigente: 0,
  interacciones_hoy: 0,
  at_total: 0,
  at_activos: 0,
  at_pendientes: 0,
  at_en_atencion: 0,
  at_escalados: 0,
  at_finalizados: 0,
  at_los_rojo_activos: 0,
  at_los_verde_activos: 0,
  vt_total: 0,
  vt_activos: 0,
  vt_pendientes: 0,
  vt_programados: 0,
  vt_finalizados: 0,
  vt_los_rojo_activos: 0,
  vt_los_verde_activos: 0,
  los_rojo_activos: 0,
  los_verde_activos: 0,
  finalizados_hoy: 0,
};

const TITULOS_MODO: Record<ModoAreaTickets, { titulo: string; subtitulo: string }> = {
  ATC: {
    titulo: 'ATC — Atención al Cliente',
    subtitulo: 'Búsqueda por documento, historial de llamadas y creación de tickets AT/VT',
  },
  AT: {
    titulo: 'AT — Atención Tecnológica',
    subtitulo: 'Bandeja de 1.ª línea (tickets AT-XXXX y escalamiento a VT)',
  },
  VT: {
    titulo: 'VT — Visita Técnica',
    subtitulo: 'Bandeja de 2.ª línea (tickets VT-XXXX, agenda y cuadrillas)',
  },
};

export const TicketsView: React.FC<Props> = ({ modo }) => {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const subAtcRaw = (searchParams.get('sub') || 'BUSCADOR').toUpperCase();
  const subAtc: 'BUSCADOR' | 'CASOS' | 'PLANTA' =
    subAtcRaw === 'CASOS' ? 'CASOS' : subAtcRaw === 'PLANTA' ? 'PLANTA' : 'BUSCADOR';
  const codPedidoUrl = searchParams.get('cod_pedido') || null;
  const estadoServicioUrl = (searchParams.get('estado_servicio') || 'TODOS').toUpperCase();
  const estadoUrl = (searchParams.get('estado') || 'TODOS').toUpperCase();
  const derivacionUrl = (searchParams.get('derivacion') || 'TODOS').toUpperCase();

  const [page, setPage] = useState(1);
  const [busqueda, setBusqueda] = useState('');
  const [busquedaDebounced, setBusquedaDebounced] = useState('');
  const [filtroArea, setFiltroArea] = useState('TODOS');
  const [filtroDerivacion, setFiltroDerivacion] = useState(derivacionUrl);
  const [filtroDistrito, setFiltroDistrito] = useState('TODOS');
  const [filtroEstado, setFiltroEstado] = useState(estadoUrl);
  const [fechaDesde, setFechaDesde] = useState('');
  const [fechaHasta, setFechaHasta] = useState('');
  const [soloUltimo, setSoloUltimo] = useState(estadoUrl !== 'ESCALADO');
  const [clienteNuevoTicket, setClienteNuevoTicket] = useState<PlantaCliente | null>(null);
  const [ticketSeleccionado, setTicketSeleccionado] = useState<string | number | null>(null);

  useEffect(() => {
    setFiltroEstado(estadoUrl);
    if (estadoUrl === 'ESCALADO') {
      setSoloUltimo(false);
    }
  }, [estadoUrl, modo]);

  useEffect(() => {
    setFiltroDerivacion(derivacionUrl);
  }, [derivacionUrl, modo]);

  useEffect(() => {
    setPage(1);
    setFiltroArea('TODOS');
  }, [modo]);

  useEffect(() => {
    const t = window.setTimeout(() => setBusquedaDebounced(busqueda.trim()), 250);
    return () => window.clearTimeout(t);
  }, [busqueda]);

  useEffect(() => {
    setPage(1);
  }, [
    modo,
    subAtc,
    busquedaDebounced,
    filtroArea,
    filtroDerivacion,
    filtroDistrito,
    filtroEstado,
    fechaDesde,
    fechaHasta,
    soloUltimo,
  ]);

  const cambiarSubAtc = (nuevoSub: 'BUSCADOR' | 'PLANTA' | 'CASOS', estadoServicio?: string) => {
    const next = new URLSearchParams();
    if (nuevoSub === 'CASOS') {
      next.set('sub', 'CASOS');
    } else if (nuevoSub === 'PLANTA') {
      next.set('sub', 'PLANTA');
      if (estadoServicio && estadoServicio !== 'TODOS') {
        next.set('estado_servicio', estadoServicio);
      }
    }
    setSearchParams(next, { replace: true });
  };

  const cambiarFiltroEstado = (nuevoEstado: string) => {
    setFiltroEstado(nuevoEstado);
    if (nuevoEstado === 'ESCALADO') setSoloUltimo(false);
    if (modo !== 'ATC') {
      const next = new URLSearchParams(searchParams);
      if (!nuevoEstado || nuevoEstado === 'TODOS') next.delete('estado');
      else next.set('estado', nuevoEstado);
      setSearchParams(next, { replace: true });
    }
  };

  const cambiarFiltroDerivacion = (nuevaDeriv: string) => {
    setFiltroDerivacion(nuevaDeriv);
    if (modo !== 'ATC') {
      const next = new URLSearchParams(searchParams);
      if (!nuevaDeriv || nuevaDeriv === 'TODOS') next.delete('derivacion');
      else next.set('derivacion', nuevaDeriv);
      setSearchParams(next, { replace: true });
    }
  };

  const { data: itemsCatalogoEstados = [] } = useQuery({
    queryKey: ['catalogo-estados', 'activos-completo'],
    queryFn: async () => {
      const { data } = await apiClient.get<CatalogoEstado[]>('/configuracion/estados', {
        params: { activos: 1 },
      });
      return Array.isArray(data) ? data : [];
    },
    enabled: modo === 'VT',
    staleTime: 5 * 60_000,
  });

  const estadosCatalogoVt = useMemo(
    () => Array.from(new Set(itemsCatalogoEstados.map((i) => i.estado))),
    [itemsCatalogoEstados]
  );

  const { data: resumen = RESUMEN_VACIO, refetch: refetchResumen } = useQuery({
    queryKey: ['tickets-resumen'],
    queryFn: async () => {
      const { data } = await apiClient.get<ResumenTickets>('/tickets/resumen');
      return data;
    },
    refetchInterval: 30_000,
  });

  const mostrarBuscador = modo === 'ATC' && subAtc === 'BUSCADOR';
  const mostrarPlanta = modo === 'ATC' && subAtc === 'PLANTA';
  const areaParam =
    modo === 'AT'
      ? 'AT'
      : modo === 'VT'
      ? 'VT'
      : filtroArea !== 'TODOS'
      ? filtroArea
      : undefined;

  const {
    data: respTickets,
    isFetching: cargandoTickets,
    refetch: refetchTickets,
  } = useQuery({
    queryKey: [
      'tickets',
      modo,
      page,
      busquedaDebounced,
      areaParam,
      filtroDerivacion,
      filtroDistrito,
      filtroEstado,
      fechaDesde,
      fechaHasta,
      soloUltimo,
    ],
    queryFn: async () => {
      const { data } = await apiClient.get<RespuestaTickets>('/tickets', {
        params: {
          page,
          limit: LIMIT,
          q: busquedaDebounced || undefined,
          area: areaParam,
          tipo_derivacion: filtroDerivacion !== 'TODOS' ? filtroDerivacion : undefined,
          distrito: filtroDistrito !== 'TODOS' ? filtroDistrito : undefined,
          estado: filtroEstado !== 'TODOS' ? filtroEstado : undefined,
          fecha_desde: modo === 'VT' && fechaDesde ? fechaDesde : undefined,
          fecha_hasta: modo === 'VT' && fechaHasta ? fechaHasta : undefined,
          solo_ultimo: soloUltimo ? '1' : '0',
        },
      });
      return data;
    },
    enabled: !mostrarPlanta && !mostrarBuscador,
    placeholderData: keepPreviousData,
  });

  const tickets = respTickets?.data || [];
  const totalTickets = respTickets?.pagination?.total || 0;
  const totalPages = respTickets?.pagination?.totalPages || 1;
  const distritosTickets = respTickets?.filtros?.distritos || [];

  const refrescarTodo = () => {
    refetchResumen();
    if (!mostrarPlanta && !mostrarBuscador) refetchTickets();
    queryClient.invalidateQueries({ queryKey: ['planta-clientes'] });
    queryClient.invalidateQueries({ queryKey: ['atc-expediente'] });
    queryClient.invalidateQueries({ queryKey: ['atc-buscar'] });
  };

  const exportarCsv = () => {
    if (tickets.length === 0) return;
    const headers = [
      'Ticket',
      'Caso',
      'Pedido',
      'DNI',
      'Cliente',
      'Area',
      'Derivacion_ONT',
      'Tipo_Averia',
      'Motivo',
      'Estado',
      'Distrito',
      'Zona',
      'Responsable',
    ];
    const filas = tickets.map((t) => [
      t.codigo_ticket,
      t.codigo_caso,
      t.cod_pedido,
      t.dni_cliente,
      t.nom_cliente,
      t.area_actual,
      t.tipo_derivacion,
      t.tipo_averia || '',
      t.motivo || '',
      t.estado,
      t.distrito || '',
      t.zona || '',
      t.area_actual === 'VT' ? t.cuadrilla || t.partner || '' : t.asesor_area_nombre || '',
    ]);
    const csv = [headers, ...filas]
      .map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tickets_${modo.toLowerCase()}_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const meta = TITULOS_MODO[modo];
  const contadorHeader = mostrarPlanta ? resumen.planta_total : totalTickets;

  return (
    <div
      className={
        mostrarBuscador
          ? 'p-3 lg:p-4 space-y-3 w-full pf-fade-in'
          : 'p-4 lg:p-5 space-y-4 w-full pf-fade-in'
      }
    >
      {mostrarBuscador ? (
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200/80">
          <div className="flex items-center gap-3">
            <h1 className="text-lg font-bold text-slate-900">ATC</h1>
            <div className="inline-flex bg-white rounded-lg p-0.5 border border-slate-200/80 text-xs font-semibold">
              <button
                type="button"
                onClick={() => cambiarSubAtc('BUSCADOR')}
                className="px-2.5 py-1 rounded-md bg-pf-red text-white shadow-xs cursor-pointer"
              >
                Buscador
              </button>
              <button
                type="button"
                onClick={() => cambiarSubAtc('CASOS')}
                className="px-2.5 py-1 rounded-md text-slate-600 hover:text-slate-900 transition cursor-pointer"
              >
                Casos
              </button>
              <button
                type="button"
                onClick={() => cambiarSubAtc('PLANTA')}
                className="px-2.5 py-1 rounded-md text-slate-600 hover:text-slate-900 transition cursor-pointer"
              >
                Planta
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={refrescarTodo}
            title="Actualizar"
            className="pf-btn-secondary p-1.5 rounded-lg cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${cargandoTickets ? 'animate-spin text-pf-red' : ''}`} />
          </button>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <div className="flex items-center gap-2.5">
                  <h1 className="text-2xl font-bold text-slate-900">{meta.titulo}</h1>
                  <span className="font-mono tabular-nums bg-slate-900/5 border border-slate-200/80 text-slate-700 text-xs font-semibold px-2.5 py-0.5 rounded-full">
                    {contadorHeader}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">{meta.subtitulo}</p>
              </div>

              {modo === 'ATC' && (
                <div className="inline-flex bg-white rounded-xl p-1 border border-slate-200/80 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => cambiarSubAtc('BUSCADOR')}
                    className="px-3 py-1.5 rounded-lg text-slate-600 hover:text-slate-900 transition cursor-pointer"
                  >
                    Buscador
                  </button>
                  <button
                    type="button"
                    onClick={() => cambiarSubAtc('CASOS')}
                    className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                      subAtc === 'CASOS'
                        ? 'bg-pf-red text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Casos
                  </button>
                  <button
                    type="button"
                    onClick={() => cambiarSubAtc('PLANTA')}
                    className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                      subAtc === 'PLANTA'
                        ? 'bg-pf-red text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Planta
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={refrescarTodo}
                title="Actualizar"
                className="pf-btn-secondary p-2 rounded-xl cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${cargandoTickets ? 'animate-spin text-pf-red' : ''}`} />
              </button>

              {!mostrarPlanta && (
                <button
                  type="button"
                  onClick={exportarCsv}
                  disabled={tickets.length === 0}
                  className="pf-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold disabled:opacity-40 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Exportar
                </button>
              )}
            </div>
          </div>

          <TicketsKpiBar
            modo={modo}
            resumen={resumen}
            onFiltrarEstado={cambiarFiltroEstado}
            onFiltrarDerivacion={cambiarFiltroDerivacion}
            onCambiarSubAtc={cambiarSubAtc}
          />
        </>
      )}

      {mostrarBuscador ? (
        <AtcBuscadorWorkspace
          codPedidoInicial={codPedidoUrl}
          onCrearTicket={setClienteNuevoTicket}
          onVerTicket={(id) => setTicketSeleccionado(id)}
        />
      ) : mostrarPlanta ? (
        <PlantaClientesPanel
          estadoInicial={estadoServicioUrl}
          onVerTicket={(cod) => setTicketSeleccionado(cod)}
          onVerCliente={(codPedido) => {
            const next = new URLSearchParams();
            next.set('cod_pedido', codPedido);
            setSearchParams(next, { replace: true });
          }}
        />
      ) : (
        <div className="space-y-3.5">
          <div className="pf-card p-3 flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder={
                  modo === 'AT'
                    ? 'Buscar AT-0001, caso, DNI, cliente o motivo...'
                    : modo === 'VT'
                    ? 'Buscar VT-0001, caso, DNI, cliente o cuadrilla...'
                    : 'Buscar AT-0001, VT-0001, caso, DNI o cliente...'
                }
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                className="pf-input w-full pl-9 pr-3 py-2 text-xs text-slate-900 placeholder:text-slate-400"
              />
            </div>

            {modo === 'VT' && (
              <div className="flex items-center gap-1.5 px-2 py-1 rounded-xl border border-slate-200/80 bg-white text-[11px]">
                <span className="font-bold uppercase tracking-[0.04em] text-slate-400">
                  Desde
                </span>
                <input
                  type="date"
                  value={fechaDesde}
                  onChange={(e) => setFechaDesde(e.target.value)}
                  className="font-mono text-slate-700 outline-none bg-transparent"
                />
                <span className="text-slate-300">|</span>
                <span className="font-bold uppercase tracking-[0.04em] text-slate-400">
                  Hasta
                </span>
                <input
                  type="date"
                  value={fechaHasta}
                  onChange={(e) => setFechaHasta(e.target.value)}
                  className="font-mono text-slate-700 outline-none bg-transparent"
                />
              </div>
            )}

            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 px-2.5 py-1.5 rounded-lg hover:bg-slate-50 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={soloUltimo}
                onChange={(e) => setSoloUltimo(e.target.checked)}
                className="accent-[#D80319] rounded cursor-pointer"
              />
              Solo último del caso
            </label>

            {(busqueda !== '' ||
              filtroArea !== 'TODOS' ||
              filtroDerivacion !== 'TODOS' ||
              filtroDistrito !== 'TODOS' ||
              filtroEstado !== 'TODOS' ||
              fechaDesde !== '' ||
              fechaHasta !== '') && (
              <button
                type="button"
                onClick={() => {
                  setBusqueda('');
                  setFiltroArea('TODOS');
                  cambiarFiltroDerivacion('TODOS');
                  setFiltroDistrito('TODOS');
                  cambiarFiltroEstado('TODOS');
                  setFechaDesde('');
                  setFechaHasta('');
                  setSoloUltimo(true);
                }}
                className="flex items-center gap-1 px-2.5 py-2 text-xs font-semibold text-pf-red hover:bg-pf-red/8 rounded-lg transition cursor-pointer"
              >
                <X className="w-3.5 h-3.5" /> Limpiar filtros
              </button>
            )}
          </div>

          <TicketsTable
            modo={modo}
            tickets={tickets}
            mostrarFiltroArea={modo === 'ATC'}
            filtroArea={filtroArea}
            onAreaChange={setFiltroArea}
            filtroDerivacion={filtroDerivacion}
            onDerivacionChange={cambiarFiltroDerivacion}
            filtroDistrito={filtroDistrito}
            onDistritoChange={setFiltroDistrito}
            distritos={distritosTickets}
            filtroEstado={filtroEstado}
            onEstadoChange={cambiarFiltroEstado}
            estadosDisponibles={modo === 'VT' ? estadosCatalogoVt : undefined}
            onSelectTicket={(t) => setTicketSeleccionado(t.id_ticket)}
          />

          {totalPages > 1 && (
            <div className="pf-card px-4 py-2.5 flex items-center justify-between text-xs">
              <span className="font-mono text-slate-500 tabular-nums">
                Página {page} de {totalPages} · {totalTickets} tickets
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
      )}

      {clienteNuevoTicket && (
        <CrearTicketModal
          cliente={clienteNuevoTicket}
          onClose={() => setClienteNuevoTicket(null)}
          onCreated={(res) => {
            setClienteNuevoTicket(null);
            refrescarTodo();
            queryClient.invalidateQueries({ queryKey: ['tickets'] });
            setTicketSeleccionado(res.id_ticket);
          }}
        />
      )}

      <TicketDetalleDrawer
        ticketId={ticketSeleccionado}
        onClose={() => setTicketSeleccionado(null)}
        onCambiarTicket={(nuevoId) => setTicketSeleccionado(nuevoId)}
        onActualizado={refrescarTodo}
      />
    </div>
  );
};
