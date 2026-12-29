// Etiqueta: Vista principal de Averias / Tickets (Consulta Planta ATC, Bandeja AT, Bandeja VT y Todos)
import React, { useEffect, useState } from 'react';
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
import { TicketsKpiBar } from './TicketsKpiBar';
import { PlantaClientesPanel } from './PlantaClientesPanel';
import { TicketsTable } from './TicketsTable';
import { CrearTicketModal } from './CrearTicketModal';
import { TicketDetalleDrawer } from './TicketDetalleDrawer';
import type {
  PlantaCliente,
  ResumenTickets,
  TicketItem,
} from '../types/ticket.types';

type VistaTickets = 'PLANTA' | 'AT' | 'VT' | 'TODOS';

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
  at_activos: 0,
  at_pendientes: 0,
  at_en_atencion: 0,
  vt_activos: 0,
  vt_pendientes: 0,
  vt_programados: 0,
  los_rojo_activos: 0,
  los_verde_activos: 0,
  finalizados_hoy: 0,
};

export const TicketsView: React.FC = () => {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const vistaRaw = (searchParams.get('vista') || 'PLANTA').toUpperCase();
  const vistaActiva: VistaTickets = ['PLANTA', 'AT', 'VT', 'TODOS'].includes(vistaRaw)
    ? (vistaRaw as VistaTickets)
    : 'PLANTA';

  const [page, setPage] = useState(1);
  const [busqueda, setBusqueda] = useState('');
  const [busquedaDebounced, setBusquedaDebounced] = useState('');
  const [filtroArea, setFiltroArea] = useState('TODOS');
  const [filtroDerivacion, setFiltroDerivacion] = useState('TODOS');
  const [filtroDistrito, setFiltroDistrito] = useState('TODOS');
  const [filtroEstado, setFiltroEstado] = useState('TODOS');
  const [soloUltimo, setSoloUltimo] = useState(true);
  const [clienteNuevoTicket, setClienteNuevoTicket] = useState<PlantaCliente | null>(null);
  const [ticketSeleccionado, setTicketSeleccionado] = useState<string | number | null>(null);

  const cambiarVista = (nueva: VistaTickets) => {
    const next = new URLSearchParams(searchParams);
    next.set('vista', nueva);
    setSearchParams(next, { replace: true });
    setPage(1);
    setFiltroArea('TODOS');
  };

  useEffect(() => {
    const t = window.setTimeout(() => setBusquedaDebounced(busqueda.trim()), 250);
    return () => window.clearTimeout(t);
  }, [busqueda]);

  useEffect(() => {
    setPage(1);
  }, [vistaActiva, busquedaDebounced, filtroArea, filtroDerivacion, filtroDistrito, filtroEstado, soloUltimo]);

  const { data: resumen = RESUMEN_VACIO, refetch: refetchResumen } = useQuery({
    queryKey: ['tickets-resumen'],
    queryFn: async () => {
      const { data } = await apiClient.get<ResumenTickets>('/tickets/resumen');
      return data;
    },
    refetchInterval: 30_000,
  });

  const areaParam =
    vistaActiva === 'AT'
      ? 'AT'
      : vistaActiva === 'VT'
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
      vistaActiva,
      page,
      busquedaDebounced,
      areaParam,
      filtroDerivacion,
      filtroDistrito,
      filtroEstado,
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
          solo_ultimo: soloUltimo ? '1' : '0',
        },
      });
      return data;
    },
    enabled: vistaActiva !== 'PLANTA',
    placeholderData: keepPreviousData,
  });

  const tickets = respTickets?.data || [];
  const totalTickets = respTickets?.pagination?.total || 0;
  const totalPages = respTickets?.pagination?.totalPages || 1;
  const distritosTickets = respTickets?.filtros?.distritos || [];

  const refrescarTodo = () => {
    refetchResumen();
    if (vistaActiva !== 'PLANTA') refetchTickets();
    queryClient.invalidateQueries({ queryKey: ['planta-clientes'] });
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
    a.download = `tickets_${vistaActiva.toLowerCase()}_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="p-4 lg:p-5 space-y-4 w-full pf-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold text-slate-900">Averías / Tickets</h1>
            <span className="font-mono tabular-nums bg-slate-900/5 border border-slate-200/80 text-slate-700 text-xs font-semibold px-2.5 py-0.5 rounded-full">
              {vistaActiva === 'PLANTA' ? resumen.planta_total : totalTickets}
            </span>
          </div>

          <div className="inline-flex bg-white rounded-xl p-1 border border-slate-200/80 text-xs font-semibold">
            {(
              [
                { id: 'PLANTA', label: 'Planta (ATC)' },
                { id: 'AT', label: 'AT (1ra Línea)' },
                { id: 'VT', label: 'VT (2da Línea)' },
                { id: 'TODOS', label: 'Todos' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => cambiarVista(tab.id)}
                className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                  vistaActiva === tab.id
                    ? 'bg-pf-red text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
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

          {vistaActiva !== 'PLANTA' && (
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
        resumen={resumen}
        onSelectVista={cambiarVista}
        onSelectDerivacion={(deriv) => setFiltroDerivacion(deriv)}
      />

      {vistaActiva === 'PLANTA' ? (
        <PlantaClientesPanel
          onCrearTicket={setClienteNuevoTicket}
          onVerTicket={(cod) => setTicketSeleccionado(cod)}
        />
      ) : (
        <div className="space-y-3.5">
          <div className="pf-card p-3 flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Buscar AT-0001, VT-0001, caso, DNI, cliente o cuadrilla..."
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                className="pf-input w-full pl-9 pr-3 py-2 text-xs text-slate-900 placeholder:text-slate-400"
              />
            </div>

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
              filtroEstado !== 'TODOS') && (
              <button
                type="button"
                onClick={() => {
                  setBusqueda('');
                  setFiltroArea('TODOS');
                  setFiltroDerivacion('TODOS');
                  setFiltroDistrito('TODOS');
                  setFiltroEstado('TODOS');
                }}
                className="flex items-center gap-1 px-2.5 py-2 text-xs font-semibold text-pf-red hover:bg-pf-red/8 rounded-lg transition cursor-pointer"
              >
                <X className="w-3.5 h-3.5" /> Limpiar filtros
              </button>
            )}
          </div>

          <TicketsTable
            tickets={tickets}
            mostrarFiltroArea={vistaActiva === 'TODOS'}
            filtroArea={filtroArea}
            onAreaChange={setFiltroArea}
            filtroDerivacion={filtroDerivacion}
            onDerivacionChange={setFiltroDerivacion}
            filtroDistrito={filtroDistrito}
            onDistritoChange={setFiltroDistrito}
            distritos={distritosTickets}
            filtroEstado={filtroEstado}
            onEstadoChange={setFiltroEstado}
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
