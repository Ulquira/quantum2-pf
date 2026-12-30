// Etiqueta: Vista minimalista ATC de 3 columnas (Buscador/Registro | Datos Totales | Logs Completos)
import React, { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Plus,
  Search,
  Send,
  X,
} from 'lucide-react';
import { apiClient } from '../../../lib/apiClient';
import {
  claseBadgeDerivacion,
  claseBadgeEstadoServicio,
  claseBadgeEstadoTicket,
  etiquetaDerivacionOnt,
  type AtcExpedienteResponse,
  type PlantaCliente,
  type TicketItem,
  type TicketLogItem,
} from '../types/ticket.types';

interface Props {
  codPedidoInicial?: string | null;
  onCrearTicket: (cliente: PlantaCliente) => void;
  onVerTicket: (ticketId: string | number) => void;
}

const CANALES = [
  { value: 'LLAMADA_ENTRANTE', label: 'Llamada entrante' },
  { value: 'WHATSAPP', label: 'WhatsApp' },
  { value: 'LLAMADA_SALIENTE', label: 'Llamada saliente' },
  { value: 'PRESENCIAL', label: 'Presencial' },
];

const CATEGORIAS = [
  { value: 'CONSULTA', label: 'Consulta general' },
  { value: 'SEGUIMIENTO', label: 'Seguimiento ticket' },
  { value: 'AVERIA_RESUELTA', label: 'Avería resuelta' },
  { value: 'FACTURACION', label: 'Facturación / Pagos' },
  { value: 'RECLAMO', label: 'Reclamo' },
  { value: 'COMERCIAL', label: 'Solicitud comercial' },
];

const RESULTADOS = [
  { value: 'RESUELTO_EN_LLAMADA', label: 'Resuelto en llamada' },
  { value: 'SEGUIMIENTO_REGISTRADO', label: 'Seguimiento' },
  { value: 'DERIVACION_PENDIENTE', label: 'Requiere derivación' },
  { value: 'SIN_RESPUESTA', label: 'Sin respuesta' },
];

const etiquetaAmigable = (valor: string, lista: { value: string; label: string }[]): string =>
  lista.find((i) => i.value === valor)?.label || valor.replace(/_/g, ' ');

const formatearFecha = (raw?: string | null): string => {
  if (!raw) return '—';
  return String(raw).slice(0, 10);
};

const formatearFechaHora = (raw?: string | null): string => {
  if (!raw) return '—';
  return String(raw).slice(0, 16).replace('T', ' ');
};

const FilaDato: React.FC<{ etiqueta: string; valor?: string | number | null; mono?: boolean }> = ({
  etiqueta,
  valor,
  mono = false,
}) => {
  const texto = valor !== undefined && valor !== null && String(valor).trim() !== '' ? String(valor) : '—';
  return (
    <div className="grid grid-cols-12 gap-2 py-1 text-[12px] leading-snug">
      <span className="col-span-5 text-slate-400 font-medium truncate">{etiqueta}</span>
      <span
        className={`col-span-7 text-slate-800 break-words ${
          mono ? 'font-mono text-[11.5px]' : 'font-medium'
        }`}
      >
        {texto}
      </span>
    </div>
  );
};

const claseAreaChip = (area: string): string => {
  const norm = area.toUpperCase();
  if (norm === 'VT') return 'bg-pf-red/10 text-pf-red';
  if (norm === 'AT') return 'bg-pf-yellow/25 text-slate-900';
  return 'bg-sky-50 text-sky-700';
};

type FiltroLogs = 'TODO' | 'LLAMADAS' | 'TICKETS' | 'MOVIMIENTOS';

interface LogUnificado {
  id: string;
  tipo: 'LLAMADA' | 'TICKET' | 'MOVIMIENTO';
  fecha: string;
  codigo: string;
  area: string;
  canal?: string;
  motivo?: string;
  estado: string;
  ont?: string;
  responsable: string;
  detalle: string;
  solucion?: string | null;
  ticketClick?: string | number | null;
  ticketRaw?: TicketItem;
  movRaw?: TicketLogItem;
}

export const AtcBuscadorWorkspace: React.FC<Props> = ({
  codPedidoInicial,
  onCrearTicket,
  onVerTicket,
}) => {
  const queryClient = useQueryClient();
  const [termino, setTermino] = useState(codPedidoInicial || '');
  const [queryActiva, setQueryActiva] = useState('');
  const [codPedidoActivo, setCodPedidoActivo] = useState<string | null>(codPedidoInicial || null);
  const [filtroLogs, setFiltroLogs] = useState<FiltroLogs>('TODO');

  useEffect(() => {
    if (codPedidoInicial) {
      setCodPedidoActivo(codPedidoInicial);
      setTermino(codPedidoInicial);
    }
  }, [codPedidoInicial]);

  const [canal, setCanal] = useState('LLAMADA_ENTRANTE');
  const [categoria, setCategoria] = useState('CONSULTA');
  const [resultado, setResultado] = useState('SEGUIMIENTO_REGISTRADO');
  const [telefonoContacto, setTelefonoContacto] = useState('');
  const [resumen, setResumen] = useState('');
  const [guardandoInt, setGuardandoInt] = useState(false);
  const [avisoOk, setAvisoOk] = useState('');

  const {
    data: resultadosBusqueda,
    isFetching: buscando,
    refetch: refetchBusqueda,
  } = useQuery({
    queryKey: ['atc-buscar', queryActiva],
    queryFn: async () => {
      const { data } = await apiClient.get<{ data: PlantaCliente[] }>('/tickets/atc/buscar', {
        params: { q: queryActiva },
      });
      return data.data || [];
    },
    enabled: queryActiva.length >= 2,
  });

  // Derivar el pedido seleccionado cuando la busqueda devuelve un unico resultado
  const codPedidoEfectivo =
    codPedidoActivo ??
    (resultadosBusqueda && resultadosBusqueda.length === 1
      ? resultadosBusqueda[0].cod_pedido
      : null);

  const {
    data: expediente,
    isFetching: cargandoExpediente,
    refetch: refetchExpediente,
  } = useQuery({
    queryKey: ['atc-expediente', codPedidoEfectivo],
    queryFn: async () => {
      const { data } = await apiClient.get<AtcExpedienteResponse>(
        `/tickets/atc/cliente/${encodeURIComponent(codPedidoEfectivo!)}/expediente`
      );
      return data;
    },
    enabled: Boolean(codPedidoEfectivo),
  });

  useEffect(() => {
    if (expediente?.cliente) {
      setTelefonoContacto(
        expediente.cliente.telefono || expediente.cliente.telefono_alternativo || ''
      );
    }
  }, [expediente?.cliente?.cod_pedido]);

  const ejecutarBusqueda = (e?: React.FormEvent) => {
    e?.preventDefault();
    const limpio = termino.trim();
    if (limpio.length < 2) return;
    if (limpio === queryActiva) {
      void refetchBusqueda();
      if (codPedidoEfectivo) {
        void refetchExpediente();
      }
      return;
    }
    setCodPedidoActivo(null);
    setQueryActiva(limpio);
  };

  const limpiar = () => {
    setTermino('');
    setQueryActiva('');
    setCodPedidoActivo(null);
    setResumen('');
    setAvisoOk('');
  };

  const registrarInteraccion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expediente?.cliente || !resumen.trim()) return;
    setGuardandoInt(true);
    setAvisoOk('');
    try {
      await apiClient.post('/tickets/atc/interacciones', {
        cod_pedido: expediente.cliente.cod_pedido,
        canal,
        categoria,
        resultado,
        telefono_contacto: telefonoContacto.trim(),
        resumen: resumen.trim(),
      });
      setResumen('');
      setAvisoOk('Llamada guardada.');
      await refetchExpediente();
      queryClient.invalidateQueries({ queryKey: ['tickets-resumen'] });
      queryClient.invalidateQueries({ queryKey: ['atc-buscar'] });
      window.setTimeout(() => setAvisoOk(''), 2500);
    } catch (err) {
      alert((err as Error).message);
    } finally {
      setGuardandoInt(false);
    }
  };

  const logsUnificados = useMemo<LogUnificado[]>(() => {
    if (!expediente) return [];
    const lista: LogUnificado[] = [];

    if (filtroLogs === 'TODO' || filtroLogs === 'LLAMADAS') {
      for (const it of expediente.interacciones) {
        lista.push({
          id: `call-${it.id_interaccion}`,
          tipo: 'LLAMADA',
          fecha: it.created_at,
          codigo: it.codigo_ticket || 'ATC',
          area: 'ATC',
          canal: etiquetaAmigable(it.canal, CANALES),
          motivo: etiquetaAmigable(it.categoria, CATEGORIAS),
          estado: etiquetaAmigable(it.resultado, RESULTADOS),
          responsable: [it.asesor_nombre, it.asesor_rol].filter(Boolean).join(' · ') || 'ATC',
          detalle: it.resumen,
          ticketClick: it.id_ticket || it.codigo_ticket || null,
        });
      }
    }

    if (filtroLogs === 'TODO' || filtroLogs === 'TICKETS') {
      for (const tk of expediente.tickets) {
        const resp =
          tk.area_actual === 'VT'
            ? tk.cuadrilla || tk.partner || 'Sin cuadrilla'
            : tk.asesor_area_nombre || tk.asesor_atc_nombre || 'Sin asignar';
        lista.push({
          id: `tkt-${tk.id_ticket}`,
          tipo: 'TICKET',
          fecha: tk.created_at,
          codigo: tk.codigo_ticket,
          area: tk.area_actual,
          canal: tk.medio || undefined,
          motivo: [tk.tipo_averia, tk.motivo].filter(Boolean).join(' · ') || 'Avería',
          estado: tk.estado.replace('_', ' '),
          ont: tk.tipo_derivacion,
          responsable: resp,
          detalle: tk.obs_area || tk.obs_atc || 'Sin observaciones registradas.',
          solucion: tk.solucion,
          ticketClick: tk.id_ticket,
          ticketRaw: tk,
        });
      }
    }

    const ticketLogs = expediente.ticket_logs || [];
    if (filtroLogs === 'MOVIMIENTOS' || filtroLogs === 'TODO') {
      for (const mv of ticketLogs) {
        // Evitar duplicar la entrada inicial CREACION dentro de TODO
        if (filtroLogs === 'TODO' && mv.accion === 'CREACION') continue;
        lista.push({
          id: `mov-${mv.id_log}`,
          tipo: 'MOVIMIENTO',
          fecha: mv.fecha_evento,
          codigo: mv.codigo_ticket,
          area: mv.area_nueva || mv.area_anterior || 'AT',
          motivo: mv.accion.replace('_', ' '),
          estado: mv.estado_nuevo ? mv.estado_nuevo.replace('_', ' ') : mv.accion,
          responsable: [mv.usuario_nombre, mv.usuario_rol].filter(Boolean).join(' · ') || 'Sistema',
          detalle: mv.detalle || '',
          ticketClick: mv.id_ticket,
          movRaw: mv,
        });
      }
    }

    return lista.sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime());
  }, [expediente, filtroLogs]);

  const listaResultados = resultadosBusqueda || [];
  const sinResultados = queryActiva.length >= 2 && !buscando && listaResultados.length === 0;
  const ds = expediente?.cliente.datos_servicio || null;
  const ubicacionInterna = [ds?.condominio, ds?.torre, ds?.dpto]
    .filter((v) => v !== undefined && v !== null && String(v).trim() !== '' && String(v).trim() !== ',')
    .join(' · ');

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-0 bg-white border border-slate-200/80 rounded-xl overflow-hidden lg:h-[calc(100vh-84px)]">
      {/* COLUMNA 1: Buscador + Coincidencias + Registro rapido de llamada */}
      <aside className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-slate-200/80 flex flex-col min-h-0">
        <form onSubmit={ejecutarBusqueda} className="p-3.5 border-b border-slate-100 space-y-2 shrink-0">
          <label className="block text-[10.5px] font-bold uppercase tracking-[0.06em] text-slate-400">
            Buscar cliente
          </label>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              autoFocus
              value={termino}
              onChange={(e) => setTermino(e.target.value)}
              placeholder="Documento, pedido o nombre..."
              className="pf-input w-full pl-8 pr-8 py-2 text-xs text-slate-900 placeholder:text-slate-400"
            />
            {termino && (
              <button
                type="button"
                onClick={limpiar}
                className="p-0.5 text-slate-400 hover:text-slate-700 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <button
            type="submit"
            disabled={termino.trim().length < 2 || buscando}
            className="pf-btn-primary w-full inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            {buscando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
            Buscar
          </button>
        </form>

        <div className="flex-1 overflow-y-auto min-h-0 divide-y divide-slate-100">
          {/* Lista compacta de coincidencias */}
          {sinResultados && (
            <div className="p-4 text-xs text-slate-500">
              <p>Sin resultados para &quot;{queryActiva}&quot;.</p>
            </div>
          )}

          {listaResultados.length > 1 && (
            <div className="p-2.5 space-y-1">
              <div className="px-1.5 text-[10px] font-bold uppercase tracking-[0.06em] text-slate-400">
                Coincidencias ({listaResultados.length})
              </div>
              {listaResultados.map((cli) => {
                const activo = cli.cod_pedido === codPedidoEfectivo;
                return (
                  <button
                    key={cli.cod_pedido}
                    type="button"
                    onClick={() => setCodPedidoActivo(cli.cod_pedido)}
                    className={`w-full text-left px-2.5 py-2 rounded-lg transition cursor-pointer ${
                      activo
                        ? 'bg-pf-red/[0.07] border border-pf-red/25'
                        : 'hover:bg-slate-50 border border-transparent'
                    }`}
                  >
                    <div className="text-xs font-semibold text-slate-900 truncate">
                      {cli.nom_cliente}
                    </div>
                    <div className="flex items-center justify-between gap-1 text-[10.5px] font-mono text-slate-500 mt-0.5">
                      <span className="truncate">{cli.dni_cliente || cli.cod_pedido}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded font-sans text-[9.5px] font-semibold ${claseBadgeEstadoServicio(
                          cli.estado_servicio
                        )}`}
                      >
                        {cli.estado_servicio}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Contratos del mismo documento */}
          {expediente && expediente.contratos_mismo_dni.length > 1 && (
            <div className="p-3 space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-[0.06em] text-slate-400">
                Contratos del documento ({expediente.contratos_mismo_dni.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {expediente.contratos_mismo_dni.map((ct) => (
                  <button
                    key={ct.cod_pedido}
                    type="button"
                    onClick={() => setCodPedidoActivo(ct.cod_pedido)}
                    className={`px-2 py-1 rounded-md border text-[10.5px] font-mono font-semibold cursor-pointer ${
                      ct.cod_pedido === expediente.cliente.cod_pedido
                        ? 'border-pf-red bg-pf-red/10 text-pf-red'
                        : 'border-slate-200 text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    {ct.cod_pedido}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Accion crear ticket + formulario minimalista de llamada */}
          {expediente && (
            <form onSubmit={registrarInteraccion} className="p-3.5 space-y-2.5 text-xs">
              <button
                type="button"
                onClick={() => onCrearTicket(expediente.cliente)}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Crear Ticket AT / VT
              </button>

              <div className="pt-2 border-t border-slate-100 space-y-2">
                <div className="text-[10.5px] font-bold uppercase tracking-[0.06em] text-slate-400">
                  Registrar interacción
                </div>

                <select
                  value={canal}
                  onChange={(e) => setCanal(e.target.value)}
                  className="pf-input w-full px-2.5 py-1.5 text-xs"
                >
                  {CANALES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>

                <select
                  value={categoria}
                  onChange={(e) => setCategoria(e.target.value)}
                  className="pf-input w-full px-2.5 py-1.5 text-xs"
                >
                  {CATEGORIAS.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>

                <select
                  value={resultado}
                  onChange={(e) => setResultado(e.target.value)}
                  className="pf-input w-full px-2.5 py-1.5 text-xs"
                >
                  {RESULTADOS.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>

                <input
                  type="text"
                  value={telefonoContacto}
                  onChange={(e) => setTelefonoContacto(e.target.value)}
                  placeholder="Teléfono contacto"
                  className="pf-input w-full px-2.5 py-1.5 text-xs font-mono"
                />

                <textarea
                  rows={3}
                  required
                  value={resumen}
                  onChange={(e) => setResumen(e.target.value)}
                  placeholder="Motivo y detalle de la llamada..."
                  className="pf-input w-full px-2.5 py-2 text-xs resize-none"
                />

                {avisoOk && (
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {avisoOk}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={guardandoInt || !resumen.trim()}
                  className="pf-btn-secondary w-full inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold hover:border-pf-red hover:text-pf-red cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  {guardandoInt ? 'Guardando...' : 'Guardar llamada'}
                </button>
              </div>
            </form>
          )}
        </div>
      </aside>

      {/* COLUMNA 2: Datos totales del cliente */}
      <section className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200/80 flex flex-col min-h-0">
        <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2 shrink-0">
          <span className="text-[10.5px] font-bold uppercase tracking-[0.06em] text-slate-400">
            Datos del cliente
          </span>
          {expediente && (
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${claseBadgeEstadoServicio(
                expediente.cliente.estado_servicio
              )}`}
            >
              {expediente.cliente.estado_servicio}
            </span>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-4 min-h-0">
          {!codPedidoEfectivo ? (
            <div className="h-full min-h-[200px] flex items-center justify-center text-xs text-slate-400 text-center">
              Digite un documento para ver la ficha completa.
            </div>
          ) : cargandoExpediente && !expediente ? (
            <div className="h-full min-h-[200px] flex items-center justify-center">
              <Loader2 className="w-5 h-5 animate-spin text-pf-red" />
            </div>
          ) : expediente ? (
            <div className="space-y-4">
              <div className="space-y-1">
                <h2 className="text-base font-bold text-slate-900 leading-snug">
                  {expediente.cliente.nom_cliente}
                </h2>
                <div className="text-[11px] font-mono text-slate-500">
                  {expediente.cliente.dni_cliente || 'Sin documento'} · Pedido{' '}
                  {expediente.cliente.cod_pedido}
                </div>
                {expediente.cliente.evento_masivo && (
                  <div className="mt-2 flex items-start gap-1.5 text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200/80 rounded-lg px-2.5 py-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>Masivo: {expediente.cliente.evento_masivo}</span>
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100">
                <div className="text-[10px] font-bold uppercase tracking-[0.06em] text-slate-400 mb-1.5">
                  Identificación y Contacto
                </div>
                <FilaDato etiqueta="Documento" valor={expediente.cliente.dni_cliente} mono />
                <FilaDato etiqueta="Cód. Pedido" valor={expediente.cliente.cod_pedido} mono />
                <FilaDato etiqueta="Pedido WIN" valor={expediente.cliente.cod_pedido_win} mono />
                <FilaDato etiqueta="Teléfono" valor={expediente.cliente.telefono} mono />
                <FilaDato
                  etiqueta="Tel. Alternativo"
                  valor={expediente.cliente.telefono_alternativo}
                  mono
                />
              </div>

              <div className="pt-3 border-t border-slate-100">
                <div className="text-[10px] font-bold uppercase tracking-[0.06em] text-slate-400 mb-1.5">
                  Servicio
                </div>
                <FilaDato etiqueta="Plan" valor={expediente.cliente.plan} />
                <FilaDato
                  etiqueta="Estado / SubEstado"
                  valor={[expediente.cliente.estado_servicio, expediente.cliente.subestado_servicio]
                    .filter(Boolean)
                    .join(' · ')}
                />
                <FilaDato etiqueta="Situación" valor={expediente.cliente.situacion} />
                <FilaDato
                  etiqueta="F. Instalación"
                  valor={formatearFecha(expediente.cliente.fecha_instalacion)}
                  mono
                />
                <FilaDato
                  etiqueta="F. Activación"
                  valor={formatearFecha(expediente.cliente.fecha_activacion)}
                  mono
                />
                {expediente.cliente.fecha_ultima_suspension && (
                  <FilaDato
                    etiqueta="F. Suspensión"
                    valor={formatearFecha(expediente.cliente.fecha_ultima_suspension)}
                    mono
                  />
                )}
                {expediente.cliente.fecha_baja && (
                  <FilaDato
                    etiqueta="F. Baja"
                    valor={formatearFecha(expediente.cliente.fecha_baja)}
                    mono
                  />
                )}
                {Boolean(ds?.plazo) && <FilaDato etiqueta="Plazo" valor={String(ds?.plazo)} />}
                {Boolean(ds?.recurrente) && (
                  <FilaDato etiqueta="Recurrente" valor={`S/ ${String(ds?.recurrente)}`} mono />
                )}
              </div>

              <div className="pt-3 border-t border-slate-100">
                <div className="text-[10px] font-bold uppercase tracking-[0.06em] text-slate-400 mb-1.5">
                  Ubicación
                </div>
                <FilaDato etiqueta="Dirección" valor={expediente.cliente.direccion} />
                {ubicacionInterna && <FilaDato etiqueta="Predio" valor={ubicacionInterna} />}
                <FilaDato etiqueta="Distrito" valor={expediente.cliente.distrito} />
                <FilaDato
                  etiqueta="Provincia / Depto"
                  valor={[expediente.cliente.provincia, expediente.cliente.departamento]
                    .filter(Boolean)
                    .join(' · ')}
                />
                <FilaDato etiqueta="Zona" valor={expediente.cliente.zona} />
              </div>

              {ds && (
                <div className="pt-3 border-t border-slate-100">
                  <div className="text-[10px] font-bold uppercase tracking-[0.06em] text-slate-400 mb-1.5">
                    Red / Equipos
                  </div>
                  <FilaDato etiqueta="SN ONT" valor={ds.sn_ont as string} mono />
                  {Boolean(ds.sn_mesh) && (
                    <FilaDato etiqueta="SN Mesh" valor={String(ds.sn_mesh)} mono />
                  )}
                  <FilaDato etiqueta="CTO" valor={ds.cto_uso as string} mono />
                  <FilaDato etiqueta="Puerto" valor={ds.puerto as string} mono />
                  {Boolean(ds.rx_cto) && (
                    <FilaDato etiqueta="RX CTO" valor={String(ds.rx_cto)} mono />
                  )}
                  {Boolean(ds.rx_roseta) && (
                    <FilaDato etiqueta="RX Roseta" valor={String(ds.rx_roseta)} mono />
                  )}
                </div>
              )}
            </div>
          ) : null}
        </div>
      </section>

      {/* COLUMNA 3: Logs completos de interacciones y evolucion */}
      <section className="lg:col-span-5 flex flex-col min-h-0">
        <div className="px-4 py-2.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <span className="text-[10.5px] font-bold uppercase tracking-[0.06em] text-slate-400">
            Logs e interacciones
          </span>

          <div className="inline-flex bg-slate-100 rounded-lg p-0.5 text-[10.5px] font-semibold">
            {(
              [
                { id: 'TODO', label: 'Todo' },
                { id: 'LLAMADAS', label: 'Llamadas' },
                { id: 'TICKETS', label: 'Tickets' },
                { id: 'MOVIMIENTOS', label: 'Movimientos' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFiltroLogs(tab.id)}
                className={`px-2 py-0.5 rounded-md transition cursor-pointer ${
                  filtroLogs === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Franja minima de tickets activos */}
        {expediente && expediente.tickets_activos.length > 0 && (
          <div className="px-4 py-2 bg-pf-red/[0.04] border-b border-pf-red/15 flex flex-wrap items-center gap-1.5 shrink-0 text-[11px]">
            <span className="font-semibold text-pf-red">Activos:</span>
            {expediente.tickets_activos.map((t) => (
              <button
                key={t.id_ticket}
                type="button"
                onClick={() => onVerTicket(t.id_ticket)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-pf-red/25 font-mono font-semibold text-slate-900 hover:border-pf-red cursor-pointer"
              >
                <span className="text-pf-red">{t.codigo_ticket}</span>
                <span className="font-sans text-[10px] text-slate-500">{t.estado.replace('_', ' ')}</span>
              </button>
            ))}
          </div>
        )}

        <div className="flex-1 overflow-y-auto min-h-0 divide-y divide-slate-100">
          {!codPedidoEfectivo ? (
            <div className="h-full min-h-[200px] flex items-center justify-center text-xs text-slate-400">
              Aquí aparecerá el historial completo de interacciones.
            </div>
          ) : logsUnificados.length === 0 ? (
            <div className="h-full min-h-[200px] flex items-center justify-center text-xs text-slate-400">
              Sin registros en este filtro.
            </div>
          ) : (
            logsUnificados.map((item) => {
              const clickable = Boolean(item.ticketClick);
              const badgeEst =
                item.tipo === 'TICKET' ? claseBadgeEstadoTicket(item.estado.replace(' ', '_')) : null;
              return (
                <div
                  key={item.id}
                  onClick={() => {
                    if (item.ticketClick) onVerTicket(item.ticketClick);
                  }}
                  className={`px-4 py-3 space-y-1.5 text-xs ${
                    clickable ? 'hover:bg-slate-50/90 cursor-pointer' : ''
                  }`}
                >
                  {/* Linea superior: Codigo | Area | ONT | Estado | Fecha */}
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono font-bold text-slate-900">{item.codigo}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${claseAreaChip(
                          item.area
                        )}`}
                      >
                        {item.area}
                      </span>
                      {item.ont && (
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold leading-none ${claseBadgeDerivacion(
                            item.ont
                          )}`}
                        >
                          {etiquetaDerivacionOnt(item.ont)}
                        </span>
                      )}
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                          badgeEst ? badgeEst.pill : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {item.estado}
                      </span>
                    </div>
                    <span className="text-[10.5px] font-mono text-slate-400 whitespace-nowrap">
                      {formatearFechaHora(item.fecha)}
                    </span>
                  </div>

                  {/* Filas estructuradas y resaltadas */}
                  <div className="space-y-1 pt-0.5">
                    {item.motivo && (
                      <div className="grid grid-cols-12 gap-2 items-baseline text-[11.5px]">
                        <span className="col-span-3 text-[10px] font-bold uppercase tracking-[0.04em] text-slate-400">
                          Motivo
                        </span>
                        <span className="col-span-9 font-semibold text-slate-900">
                          {item.motivo}
                        </span>
                      </div>
                    )}
                    {item.canal && (
                      <div className="grid grid-cols-12 gap-2 items-baseline text-[11.5px]">
                        <span className="col-span-3 text-[10px] font-bold uppercase tracking-[0.04em] text-slate-400">
                          Canal
                        </span>
                        <span className="col-span-9 font-medium text-slate-700">
                          {item.canal}
                        </span>
                      </div>
                    )}
                    <div className="grid grid-cols-12 gap-2 items-baseline text-[11.5px]">
                      <span className="col-span-3 text-[10px] font-bold uppercase tracking-[0.04em] text-slate-400">
                        Resp.
                      </span>
                      <span className="col-span-9 font-medium text-slate-700">
                        {item.responsable}
                      </span>
                    </div>
                  </div>

                  {/* Comentario completo resaltado en fila propia */}
                  {item.detalle && (
                    <div className="rounded-lg bg-slate-50 border border-slate-200/70 border-l-2 border-l-pf-red/60 px-2.5 py-1.5 space-y-0.5">
                      <div className="text-[10px] font-bold uppercase tracking-[0.04em] text-slate-400">
                        Comentario
                      </div>
                      <p className="text-slate-800 whitespace-pre-wrap leading-relaxed">
                        {item.detalle}
                      </p>
                    </div>
                  )}

                  {item.solucion && (
                    <div className="rounded-lg bg-emerald-50/70 border border-emerald-200/70 border-l-2 border-l-emerald-500 px-2.5 py-1.5 space-y-0.5">
                      <div className="text-[10px] font-bold uppercase tracking-[0.04em] text-emerald-600">
                        Solución
                      </div>
                      <div className="text-[11.5px] font-medium text-emerald-800">
                        {item.solucion}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
};
