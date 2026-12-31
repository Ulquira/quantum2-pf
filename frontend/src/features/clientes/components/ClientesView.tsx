// Etiqueta: Vista principal de Programacion con filtros por columna y programacion individual o en lote
import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, RefreshCw, Upload } from 'lucide-react';
import { apiClient } from '../../../lib/apiClient';
import { leerArchivoExcelClientes } from '../utils/leerExcelClientes';
import type { ClienteUnico } from '../types/cliente.types';
import { ClientesKpiBar, type ResumenClientesKpi } from './ClientesKpiBar';
import { ClientesFiltrosBar } from './ClientesFiltrosBar';
import { ClientesTable } from './ClientesTable';
import { ClienteDetalleDrawer } from './ClienteDetalleDrawer';
import { ProgramarOrdenModal } from './ProgramarOrdenModal';
import { ProgramarLoteModal } from './ProgramarLoteModal';

interface Props {
  onOrdenProgramada?: () => void;
}

interface RespuestaClientes {
  data: ClienteUnico[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  resumen?: ResumenClientesKpi;
  filtros?: {
    distritos: string[];
    estadosValidacion: string[];
    estadosOperacion?: string[];
    zonas?: string[];
  };
}

const LIMIT = 25;

export const ClientesView: React.FC<Props> = () => {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const estadoDesdeUrl = searchParams.get('estado') || 'TODOS';
  const validacionDesdeUrl = (searchParams.get('validacion') || 'APROBADOS').toUpperCase();

  const [page, setPage] = useState(1);
  const [busqueda, setBusqueda] = useState('');
  const [busquedaDebounced, setBusquedaDebounced] = useState('');
  const [filtroDistrito, setFiltroDistrito] = useState('TODOS');
  const [filtroZona, setFiltroZona] = useState('TODOS');
  const [filtroValidacion, setFiltroValidacion] = useState(validacionDesdeUrl);
  const [filtroMesh, setFiltroMesh] = useState('TODOS');
  const [filtroEstado, setFiltroEstado] = useState(estadoDesdeUrl);
  const [fechaDesde, setFechaDesde] = useState('');
  const [fechaHasta, setFechaHasta] = useState('');
  const [importando, setImportando] = useState(false);
  const [clienteDetalle, setClienteDetalle] = useState<ClienteUnico | null>(null);
  const [clienteAProgramar, setClienteAProgramar] = useState<ClienteUnico | null>(null);
  const [seleccionados, setSeleccionados] = useState<string[]>([]);
  const [ultimoAnclaSeleccion, setUltimoAnclaSeleccion] = useState<string | null>(null);
  const [abrirLote, setAbrirLote] = useState(false);

  useEffect(() => {
    setFiltroEstado(estadoDesdeUrl);
  }, [estadoDesdeUrl]);

  useEffect(() => {
    setFiltroValidacion(validacionDesdeUrl);
  }, [validacionDesdeUrl]);

  const cambiarFiltroEstado = (nuevoEstado: string) => {
    setFiltroEstado(nuevoEstado);
    const next = new URLSearchParams(searchParams);
    if (!nuevoEstado || nuevoEstado === 'TODOS') next.delete('estado');
    else next.set('estado', nuevoEstado);
    setSearchParams(next, { replace: true });
  };

  useEffect(() => {
    const t = setTimeout(() => setBusquedaDebounced(busqueda), 250);
    return () => clearTimeout(t);
  }, [busqueda]);

  useEffect(() => {
    setPage(1);
  }, [
    busquedaDebounced,
    filtroDistrito,
    filtroZona,
    filtroValidacion,
    filtroMesh,
    filtroEstado,
    fechaDesde,
    fechaHasta,
  ]);

  const {
    data: respuesta,
    isLoading,
    isFetching,
    refetch: cargarClientes,
  } = useQuery({
    queryKey: [
      'clientes',
      page,
      busquedaDebounced,
      filtroDistrito,
      filtroZona,
      filtroMesh,
      filtroValidacion,
      filtroEstado,
      fechaDesde,
      fechaHasta,
    ],
    queryFn: async () => {
      const { data } = await apiClient.get<RespuestaClientes>('/clientes', {
        params: {
          page,
          limit: LIMIT,
          q: busquedaDebounced || undefined,
          distrito: filtroDistrito !== 'TODOS' ? filtroDistrito : undefined,
          zona: filtroZona !== 'TODOS' ? filtroZona : undefined,
          mesh: filtroMesh !== 'TODOS' ? filtroMesh : undefined,
          validacion: filtroValidacion !== 'TODOS' ? filtroValidacion : undefined,
          estado: filtroEstado !== 'TODOS' ? filtroEstado : undefined,
          fecha_desde: fechaDesde || undefined,
          fecha_hasta: fechaHasta || undefined,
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
  const estadosValidacionUnicos = respuesta?.filtros?.estadosValidacion || [];
  const estadosOperacionUnicos = respuesta?.filtros?.estadosOperacion || [];
  const zonasUnicas = respuesta?.filtros?.zonas || [];
  const resumenKpi: ResumenClientesKpi = respuesta?.resumen || {
    total,
    sin_programar: 0,
    reprograma: 0,
    ausente: 0,
    regestion: 0,
  };

  const manejarImportarExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const archivo = e.target.files?.[0];
    if (!archivo) return;
    setImportando(true);
    try {
      const registros = await leerArchivoExcelClientes(archivo);
      if (registros.length === 0) {
        alert('El archivo no contiene registros válidos.');
        return;
      }

      const CHUNK_SIZE = 500;
      let totalImportados = 0;
      for (let i = 0; i < registros.length; i += CHUNK_SIZE) {
        const lote = registros.slice(i, i + CHUNK_SIZE);
        const { data } = await apiClient.post<{ ok: boolean; importados: number }>(
          '/clientes/importar',
          { registros: lote }
        );
        totalImportados += Number(data.importados || 0);
      }

      alert(`Importación completada: ${totalImportados} registros procesados.`);
      setPage(1);
      await cargarClientes();
      queryClient.invalidateQueries({ queryKey: ['sidebar-resumen'] });
    } catch (err) {
      alert((err as Error).message);
    } finally {
      setImportando(false);
      e.target.value = '';
    }
  };

  const exportarCsvActual = () => {
    const headers = [
      'Pedido',
      'Fecha',
      'Tramo',
      'Cliente',
      'DNI',
      'Telefono',
      'Distrito',
      'Zona',
      'Plan',
      'UltimoEstado',
    ];
    const filas = clientes.map((c) => [
      c.valida_cod_pedido,
      (c.ultima_fecha_gestion || c.fecha_programacion || '').slice(0, 10),
      c.ultimo_tramo || c.horario || '',
      c.nom_cliente,
      c.dni_cliente,
      c.telefono || '',
      c.Distrito,
      c.Zona || '',
      c.Paquete || c.Campaña || '',
      c.ultimo_estado_op || 'SIN PROGRAMAR',
    ]);
    const csv = [headers, ...filas]
      .map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `programacion_perufibra_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Etiqueta: Seleccion individual o de punto a punto con Shift sobre pedidos programables
  const toggleSeleccionUno = (
    cod: string,
    shiftKey = false,
    rangoCodigos: string[] = []
  ) => {
    setSeleccionados((prev) => {
      if (shiftKey && ultimoAnclaSeleccion && rangoCodigos.length > 0) {
        const idxInicio = rangoCodigos.indexOf(ultimoAnclaSeleccion);
        const idxFin = rangoCodigos.indexOf(cod);
        if (idxInicio !== -1 && idxFin !== -1) {
          const desde = Math.min(idxInicio, idxFin);
          const hasta = Math.max(idxInicio, idxFin);
          const tramo = rangoCodigos.slice(desde, hasta + 1);
          const debeMarcar = !prev.includes(cod);
          if (debeMarcar) {
            return Array.from(new Set([...prev, ...tramo]));
          }
          return prev.filter((id) => !tramo.includes(id));
        }
      }
      return prev.includes(cod) ? prev.filter((id) => id !== cod) : [...prev, cod];
    });
    setUltimoAnclaSeleccion(cod);
  };

  return (
    <div className="p-4 lg:p-5 space-y-4 w-full">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <h1 className="text-2xl font-bold text-slate-900">Programación</h1>
          <span className="font-mono tabular-nums bg-slate-900/5 border border-slate-200/80 text-slate-700 text-xs font-semibold px-2.5 py-0.5 rounded-full">
            {total}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => cargarClientes()}
            title="Actualizar"
            className="pf-btn-secondary p-2 rounded-xl cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${isFetching ? 'animate-spin text-pf-red' : ''}`} />
          </button>

          <button
            type="button"
            onClick={exportarCsvActual}
            className="pf-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Exportar
          </button>

          <label className="pf-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            {importando ? 'Importando...' : 'Importar'}
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={manejarImportarExcel}
              disabled={importando}
              className="hidden"
            />
          </label>
        </div>
      </div>

      <ClientesKpiBar
        resumen={resumenKpi}
        filtroEstado={filtroEstado}
        onSelectEstado={cambiarFiltroEstado}
      />

      <ClientesFiltrosBar
        busqueda={busqueda}
        onBusquedaChange={setBusqueda}
        filtroValidacion={filtroValidacion}
        onValidacionChange={setFiltroValidacion}
        estadosValidacion={estadosValidacionUnicos}
        fechaDesde={fechaDesde}
        onFechaDesdeChange={setFechaDesde}
        fechaHasta={fechaHasta}
        onFechaHastaChange={setFechaHasta}
        hayFiltrosColumna={
          filtroDistrito !== 'TODOS' ||
          filtroZona !== 'TODOS' ||
          filtroMesh !== 'TODOS' ||
          filtroEstado !== 'TODOS'
        }
        onLimpiar={() => {
          setBusqueda('');
          const baseVal = validacionDesdeUrl === 'NO_APROBADOS' ? 'NO_APROBADOS' : 'APROBADOS';
          setFiltroValidacion(baseVal);
          setFiltroDistrito('TODOS');
          setFiltroZona('TODOS');
          setFiltroMesh('TODOS');
          cambiarFiltroEstado('TODOS');
          setFechaDesde('');
          setFechaHasta('');
        }}
      />

      {seleccionados.length > 0 && (
        <div className="pf-card px-4 py-2.5 flex items-center justify-between gap-3 border-pf-red/25 bg-pf-red/[0.03]">
          <span className="text-xs font-bold text-slate-900">
            {seleccionados.length}{' '}
            {seleccionados.length === 1 ? 'pedido seleccionado' : 'pedidos seleccionados'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSeleccionados([])}
              className="pf-btn-secondary px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
            >
              Deseleccionar
            </button>
            <button
              type="button"
              onClick={() => setAbrirLote(true)}
              className="pf-btn-primary inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
            >
              Programar seleccionados
            </button>
          </div>
        </div>
      )}

      {isLoading && !respuesta ? (
        <div className="pf-card p-16 text-center text-xs font-medium text-slate-400">
          Cargando pedidos...
        </div>
      ) : (
        <>
          <ClientesTable
            clientes={clientes}
            filtroDistrito={filtroDistrito}
            onDistritoChange={setFiltroDistrito}
            distritos={distritosUnicos}
            filtroZona={filtroZona}
            onZonaChange={setFiltroZona}
            zonas={zonasUnicas}
            filtroMesh={filtroMesh}
            onMeshChange={setFiltroMesh}
            filtroEstado={filtroEstado}
            onEstadoChange={cambiarFiltroEstado}
            estadosOperacion={estadosOperacionUnicos}
            seleccionados={seleccionados}
            onToggleSeleccion={toggleSeleccionUno}
            onToggleTodosSeleccion={setSeleccionados}
            onSelectDetalle={setClienteDetalle}
            onProgramar={setClienteAProgramar}
          />
          {totalPages > 1 && (
            <div className="pf-card px-4 py-3 flex items-center justify-between text-xs">
              <span className="font-mono text-slate-500 tabular-nums">
                Página {page} de {totalPages} · {total} registros
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="pf-btn-secondary px-3 py-1.5 rounded-xl font-semibold disabled:opacity-40 cursor-pointer"
                >
                  Anterior
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="pf-btn-secondary px-3 py-1.5 rounded-xl font-semibold disabled:opacity-40 cursor-pointer"
                >
                  Siguiente
                </button>
              </div>
            </div>
          )}
        </>
      )}

      <ClienteDetalleDrawer
        cliente={clienteDetalle}
        onClose={() => setClienteDetalle(null)}
        onProgramar={(c) => {
          setClienteDetalle(null);
          setClienteAProgramar(c);
        }}
      />

      <ProgramarOrdenModal
        cliente={clienteAProgramar}
        onClose={() => setClienteAProgramar(null)}
        onSuccess={() => {
          cargarClientes();
          queryClient.invalidateQueries({ queryKey: ['sidebar-resumen'] });
        }}
      />

      {abrirLote && (
        <ProgramarLoteModal
          clientes={clientes.filter((c) => seleccionados.includes(c.valida_cod_pedido))}
          onClose={() => setAbrirLote(false)}
          onSuccess={() => {
            setSeleccionados([]);
            cargarClientes();
            queryClient.invalidateQueries({ queryKey: ['sidebar-resumen'] });
          }}
        />
      )}
    </div>
  );
};