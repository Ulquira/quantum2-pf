// Etiqueta: Buscador ATC tipo CRM 360 con historial de llamadas/interacciones y tickets por Documento
import React, { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Headphones,
  Loader2,
  MessageSquare,
  PhoneCall,
  PlusCircle,
  Search,
  Send,
  Ticket,
  UserRound,
  Wrench,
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
} from '../types/ticket.types';

interface Props {
  onCrearTicket: (cliente: PlantaCliente) => void;
  onVerTicket: (ticketId: string | number) => void;
  onIrBasePlanta: () => void;
}

const CANALES = [
  { value: 'LLAMADA_ENTRANTE', label: 'Llamada entrante' },
  { value: 'WHATSAPP', label: 'WhatsApp' },
  { value: 'LLAMADA_SALIENTE', label: 'Llamada saliente' },
  { value: 'PRESENCIAL', label: 'Presencial' },
];

const CATEGORIAS = [
  { value: 'CONSULTA', label: 'Consulta general' },
  { value: 'SEGUIMIENTO', label: 'Seguimiento de ticket' },
  { value: 'AVERIA_RESUELTA', label: 'Avería resuelta en llamada' },
  { value: 'FACTURACION', label: 'Facturación / Pagos' },
  { value: 'RECLAMO', label: 'Reclamo' },
  { value: 'COMERCIAL', label: 'Solicitud comercial' },
];

const RESULTADOS = [
  { value: 'RESUELTO_EN_LLAMADA', label: 'Resuelto en 1er contacto' },
  { value: 'SEGUIMIENTO_REGISTRADO', label: 'Seguimiento registrado' },
  { value: 'DERIVACION_PENDIENTE', label: 'Requiere derivación' },
  { value: 'SIN_RESPUESTA', label: 'Sin respuesta / cortó' },
];

const etiquetaAmigable = (valor: string, lista: { value: string; label: string }[]): string =>
  lista.find((i) => i.value === valor)?.label || valor.replace(/_/g, ' ');

export const AtcBuscadorWorkspace: React.FC<Props> = ({
  onCrearTicket,
  onVerTicket,
  onIrBasePlanta,
}) => {
  const queryClient = useQueryClient();
  const [termino, setTermino] = useState('');
  const [queryActiva, setQueryActiva] = useState('');
  const [codPedidoActivo, setCodPedidoActivo] = useState<string | null>(null);
  const [filtroTimeline, setFiltroTimeline] = useState<'TODO' | 'INTERACCIONES' | 'TICKETS'>(
    'TODO'
  );

  // Formulario de registro de llamada / interaccion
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

  // Autoselecciona cuando hay coincidencia unica
  useEffect(() => {
    if (!resultadosBusqueda || resultadosBusqueda.length !== 1) return;
    setCodPedidoActivo(resultadosBusqueda[0].cod_pedido);
  }, [resultadosBusqueda]);

  const {
    data: expediente,
    isFetching: cargandoExpediente,
    refetch: refetchExpediente,
  } = useQuery({
    queryKey: ['atc-expediente', codPedidoActivo],
    queryFn: async () => {
      const { data } = await apiClient.get<AtcExpedienteResponse>(
        `/tickets/atc/cliente/${encodeURIComponent(codPedidoActivo!)}/expediente`
      );
      return data;
    },
    enabled: Boolean(codPedidoActivo),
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
    setCodPedidoActivo(null);
    setQueryActiva(limpio);
  };

  const limpiarBusqueda = () => {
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
      setAvisoOk('Interacción registrada correctamente.');
      await refetchExpediente();
      queryClient.invalidateQueries({ queryKey: ['tickets-resumen'] });
      queryClient.invalidateQueries({ queryKey: ['atc-buscar'] });
      window.setTimeout(() => setAvisoOk(''), 3000);
    } catch (err) {
      alert((err as Error).message);
    } finally {
      setGuardandoInt(false);
    }
  };

  // Timeline unificado de evolucion del cliente (interacciones + tickets ordenados por fecha)
  const timeline = useMemo(() => {
    if (!expediente) return [];
    const items: Array<{
      id: string;
      tipo: 'INTERACCION' | 'TICKET';
      fecha: string;
      interaccion?: AtcExpedienteResponse['interacciones'][number];
      ticket?: AtcExpedienteResponse['tickets'][number];
    }> = [];

    if (filtroTimeline !== 'TICKETS') {
      for (const inter of expediente.interacciones) {
        items.push({
          id: `int-${inter.id_interaccion}`,
          tipo: 'INTERACCION',
          fecha: inter.created_at,
          interaccion: inter,
        });
      }
    }

    if (filtroTimeline !== 'INTERACCIONES') {
      for (const tkt of expediente.tickets) {
        items.push({
          id: `tkt-${tkt.id_ticket}`,
          tipo: 'TICKET',
          fecha: tkt.created_at,
          ticket: tkt,
        });
      }
    }

    return items.sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime());
  }, [expediente, filtroTimeline]);

  const listaResultados = resultadosBusqueda || [];
  const mostrarListaResultados =
    queryActiva.length >= 2 && !buscando && listaResultados.length > 1 && !codPedidoActivo;
  const sinResultados = queryActiva.length >= 2 && !buscando && listaResultados.length === 0;

  return (
    <div className="space-y-4">
      {/* Buscador principal ATC */}
      <form onSubmit={ejecutarBusqueda} className="pf-card p-4 space-y-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[260px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              autoFocus
              value={termino}
              onChange={(e) => setTermino(e.target.value)}
              placeholder="Ingrese Documento (DNI / CE / RUC), Código de Pedido o Nombre del cliente..."
              className="pf-input w-full pl-10 pr-9 py-2.5 text-sm text-slate-900 placeholder:text-slate-400"
            />
            {termino && (
              <button
                type="button"
                onClick={limpiarBusqueda}
                className="p-1 text-slate-400 hover:text-slate-700 absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <button
            type="submit"
            disabled={termino.trim().length < 2 || buscando}
            className="pf-btn-primary inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            {buscando ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Search className="w-4 h-4" />
            )}
            Buscar cliente
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
          <span>
            Consulte por documento para ver el estado del servicio, registrar la llamada y revisar la evolución de tickets.
          </span>
          <button
            type="button"
            onClick={onIrBasePlanta}
            className="text-pf-red font-semibold hover:underline cursor-pointer"
          >
            Ver / importar base planta →
          </button>
        </div>
      </form>

      {/* Estado inicial */}
      {!queryActiva && !codPedidoActivo && (
        <div className="pf-card py-16 px-6 text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <UserRound className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-bold text-slate-800">
            Busque un cliente para iniciar la atención
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Escriba el número de documento (DNI/CE/RUC), código de pedido o nombre completo y presione Enter para abrir su expediente 360°.
          </p>
        </div>
      )}

      {/* Sin coincidencias */}
      {sinResultados && (
        <div className="pf-card py-12 px-6 text-center space-y-2">
          <p className="text-sm font-semibold text-slate-800">
            No se encontraron clientes para &quot;{queryActiva}&quot;
          </p>
          <p className="text-xs text-slate-500">
            Verifique el documento o asegúrese de haber cargado la base total en{' '}
            <button
              type="button"
              onClick={onIrBasePlanta}
              className="text-pf-red font-semibold hover:underline cursor-pointer"
            >
              Base Planta
            </button>
            .
          </p>
        </div>
      )}

      {/* Selector cuando hay multiples coincidencias */}
      {mostrarListaResultados && (
        <div className="pf-card overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-100 bg-slate-50/70 text-xs font-semibold text-slate-600">
            {listaResultados.length} coincidencias encontradas — seleccione un cliente:
          </div>
          <div className="divide-y divide-slate-100">
            {listaResultados.map((cli) => (
              <button
                key={cli.cod_pedido}
                type="button"
                onClick={() => setCodPedidoActivo(cli.cod_pedido)}
                className="w-full px-4 py-3 text-left hover:bg-slate-50 transition flex flex-wrap items-center justify-between gap-3 cursor-pointer"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900 text-[13px]">
                      {cli.nom_cliente}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${claseBadgeEstadoServicio(
                        cli.estado_servicio
                      )}`}
                    >
                      {cli.estado_servicio}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-500">
                    DNI: {cli.dni_cliente || '—'} · Pedido: {cli.cod_pedido} · {cli.distrito || '—'}
                  </div>
                </div>
                <div className="flex items-center gap-2 text-[11px]">
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 font-semibold">
                    {Number(cli.interacciones_count || 0)} llamadas
                  </span>
                  {Number(cli.tickets_activos_count || 0) > 0 && (
                    <span className="px-2 py-0.5 rounded-md bg-pf-red/10 text-pf-red font-semibold">
                      {cli.tickets_activos_count} ticket(s) activo(s)
                    </span>
                  )}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Cargando expediente */}
      {codPedidoActivo && cargandoExpediente && !expediente && (
        <div className="pf-card py-16 flex items-center justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-pf-red" />
        </div>
      )}

      {/* Expediente 360 del cliente */}
      {codPedidoActivo && expediente && (
        <div className="space-y-4">
          {listaResultados.length > 1 && (
            <button
              type="button"
              onClick={() => setCodPedidoActivo(null)}
              className="text-xs font-semibold text-slate-600 hover:text-pf-red cursor-pointer"
            >
              ← Volver a las {listaResultados.length} coincidencias
            </button>
          )}

          {/* Switcher de contratos si el DNI tiene varios */}
          {expediente.contratos_mismo_dni.length > 1 && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-slate-500">
                Contratos del documento ({expediente.contratos_mismo_dni.length}):
              </span>
              {expediente.contratos_mismo_dni.map((ct) => (
                <button
                  key={ct.cod_pedido}
                  type="button"
                  onClick={() => setCodPedidoActivo(ct.cod_pedido)}
                  className={`px-2.5 py-1 rounded-lg border font-mono text-[11px] font-semibold cursor-pointer ${
                    ct.cod_pedido === expediente.cliente.cod_pedido
                      ? 'border-pf-red bg-pf-red/10 text-pf-red'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                  }`}
                >
                  {ct.cod_pedido} · {ct.estado_servicio}
                </button>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Columna izquierda: Ficha + Registrar Llamada */}
            <div className="lg:col-span-5 space-y-4">
              <section className="pf-card p-4 space-y-3 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 leading-snug">
                      {expediente.cliente.nom_cliente}
                    </h2>
                    <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                      DNI: {expediente.cliente.dni_cliente || '—'} · Pedido:{' '}
                      {expediente.cliente.cod_pedido}
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[10.5px] font-semibold shrink-0 ${claseBadgeEstadoServicio(
                      expediente.cliente.estado_servicio
                    )}`}
                  >
                    {expediente.cliente.estado_servicio}
                  </span>
                </div>

                {expediente.cliente.evento_masivo && (
                  <div className="flex items-start gap-2 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px]">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      <b>Evento masivo:</b> {expediente.cliente.evento_masivo}
                    </span>
                  </div>
                )}

                <div className="space-y-1.5 text-slate-600 pt-1 border-t border-slate-100">
                  <div>
                    <b className="text-slate-800">Plan:</b> {expediente.cliente.plan || '—'}
                  </div>
                  <div>
                    <b className="text-slate-800">Dirección:</b>{' '}
                    {expediente.cliente.direccion || '—'}
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1">
                    <span>
                      <b className="text-slate-800">Distrito:</b>{' '}
                      {expediente.cliente.distrito || '—'}
                    </span>
                    <span>
                      <b className="text-slate-800">Zona:</b> {expediente.cliente.zona || '—'}
                    </span>
                  </div>
                  <div>
                    <b className="text-slate-800">Teléfonos:</b>{' '}
                    <span className="font-mono">
                      {[expediente.cliente.telefono, expediente.cliente.telefono_alternativo]
                        .filter(Boolean)
                        .join(' · ') || '—'}
                    </span>
                  </div>
                </div>

                {expediente.cliente.datos_servicio && (
                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/70 flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-mono text-slate-600">
                    {Boolean(expediente.cliente.datos_servicio.sn_ont) && (
                      <span>SN: {String(expediente.cliente.datos_servicio.sn_ont)}</span>
                    )}
                    {Boolean(expediente.cliente.datos_servicio.cto_uso) && (
                      <span>CTO: {String(expediente.cliente.datos_servicio.cto_uso)}</span>
                    )}
                    {Boolean(expediente.cliente.datos_servicio.puerto) && (
                      <span>Pto: {String(expediente.cliente.datos_servicio.puerto)}</span>
                    )}
                  </div>
                )}

                <div className="pt-1 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onCrearTicket(expediente.cliente)}
                    className="pf-btn-primary w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    <PlusCircle className="w-4 h-4" />
                    Crear Ticket AT / VT
                  </button>
                </div>
              </section>

              {/* Formulario rapido de llamada / interaccion ATC */}
              <form
                onSubmit={registrarInteraccion}
                className="pf-card p-4 space-y-3 text-xs"
              >
                <div className="flex items-center gap-2">
                  <PhoneCall className="w-4 h-4 text-pf-red" />
                  <h3 className="font-bold text-slate-900">
                    Registrar llamada / interacción ATC
                  </h3>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Canal</label>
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
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Categoría</label>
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
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Resultado</label>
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
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Teléfono</label>
                    <input
                      type="text"
                      value={telefonoContacto}
                      onChange={(e) => setTelefonoContacto(e.target.value)}
                      placeholder="999999999"
                      className="pf-input w-full px-2.5 py-1.5 text-xs font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-600 mb-1">
                    Resumen de la llamada / evolución
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={resumen}
                    onChange={(e) => setResumen(e.target.value)}
                    placeholder="Detalle lo conversado con el cliente, pruebas realizadas o acuerdo alcanzado..."
                    className="pf-input w-full px-3 py-2 text-xs resize-none"
                  />
                </div>

                {avisoOk && (
                  <div className="flex items-center gap-1.5 text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-lg font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {avisoOk}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={guardandoInt || !resumen.trim()}
                  className="pf-btn-secondary w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold border-slate-300 hover:border-pf-red hover:text-pf-red cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  {guardandoInt ? 'Guardando...' : 'Guardar registro de llamada'}
                </button>
              </form>
            </div>

            {/* Columna derecha: Tickets activos + Timeline de evolucion */}
            <div className="lg:col-span-7 space-y-4">
              {expediente.tickets_activos.length > 0 && (
                <div className="pf-card p-3.5 border-pf-red/30 bg-pf-red/[0.03] space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-pf-red">
                    <AlertTriangle className="w-4 h-4" />
                    {expediente.tickets_activos.length}{' '}
                    {expediente.tickets_activos.length === 1
                      ? 'ticket activo en curso'
                      : 'tickets activos en curso'}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {expediente.tickets_activos.map((t) => (
                      <button
                        key={t.id_ticket}
                        type="button"
                        onClick={() => onVerTicket(t.id_ticket)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-pf-red/25 text-xs font-mono font-semibold text-slate-900 hover:border-pf-red cursor-pointer"
                      >
                        <span className="text-pf-red">{t.codigo_ticket}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[9.5px] font-sans ${claseBadgeDerivacion(
                            t.tipo_derivacion
                          )}`}
                        >
                          {etiquetaDerivacionOnt(t.tipo_derivacion)}
                        </span>
                        <span className="text-[10px] font-sans text-slate-500">
                          {t.estado.replace('_', ' ')}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <section className="pf-card p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-slate-500" />
                    <h3 className="text-sm font-bold text-slate-900">
                      Evolución e historial del cliente
                    </h3>
                  </div>

                  <div className="inline-flex bg-slate-100 rounded-lg p-0.5 text-[11px] font-semibold">
                    {(
                      [
                        {
                          id: 'TODO',
                          label: `Todo (${
                            expediente.resumen_cliente.total_interacciones +
                            expediente.resumen_cliente.total_tickets
                          })`,
                        },
                        {
                          id: 'INTERACCIONES',
                          label: `Llamadas (${expediente.resumen_cliente.total_interacciones})`,
                        },
                        {
                          id: 'TICKETS',
                          label: `Tickets (${expediente.resumen_cliente.total_tickets})`,
                        },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setFiltroTimeline(tab.id)}
                        className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                          filtroTimeline === tab.id
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                {timeline.length === 0 ? (
                  <div className="py-12 text-center text-xs text-slate-400">
                    Este cliente aún no registra llamadas ni tickets.
                  </div>
                ) : (
                  <div className="space-y-2.5 max-h-[600px] overflow-y-auto pr-1">
                    {timeline.map((ev) => {
                      if (ev.tipo === 'INTERACCION' && ev.interaccion) {
                        const it = ev.interaccion;
                        const esChat = it.canal === 'WHATSAPP';
                        return (
                          <div
                            key={ev.id}
                            className="p-3 rounded-xl border border-slate-200/80 bg-white space-y-1.5 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                                <span className="w-6 h-6 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
                                  {esChat ? (
                                    <MessageSquare className="w-3.5 h-3.5" />
                                  ) : (
                                    <PhoneCall className="w-3.5 h-3.5" />
                                  )}
                                </span>
                                <span>{etiquetaAmigable(it.canal, CANALES)}</span>
                                <span className="text-slate-300">·</span>
                                <span className="text-slate-600 font-medium">
                                  {etiquetaAmigable(it.categoria, CATEGORIAS)}
                                </span>
                              </div>
                              <span className="text-[10.5px] font-mono text-slate-400">
                                {it.created_at?.slice(0, 16).replace('T', ' ')}
                              </span>
                            </div>

                            <p className="text-slate-700 whitespace-pre-wrap leading-relaxed">
                              {it.resumen}
                            </p>

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[10.5px]">
                              <div className="flex items-center gap-2">
                                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-semibold">
                                  {it.resultado.replace(/_/g, ' ')}
                                </span>
                                {it.codigo_ticket && (
                                  <button
                                    type="button"
                                    onClick={() => onVerTicket(it.id_ticket || it.codigo_ticket!)}
                                    className="px-2 py-0.5 rounded-md bg-pf-red/10 text-pf-red font-mono font-semibold hover:bg-pf-red/15 cursor-pointer"
                                  >
                                    {it.codigo_ticket}
                                  </button>
                                )}
                              </div>
                              <span className="text-slate-400">
                                {it.asesor_nombre || 'ATC'}
                              </span>
                            </div>
                          </div>
                        );
                      }

                      if (ev.tipo === 'TICKET' && ev.ticket) {
                        const tk = ev.ticket;
                        const badgeEst = claseBadgeEstadoTicket(tk.estado);
                        return (
                          <button
                            key={ev.id}
                            type="button"
                            onClick={() => onVerTicket(tk.id_ticket)}
                            className="w-full text-left p-3 rounded-xl border border-slate-200 bg-slate-50/60 hover:border-pf-red/40 hover:bg-white transition space-y-1.5 text-xs cursor-pointer"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                                    tk.area_actual === 'VT'
                                      ? 'bg-pf-red/10 text-pf-red'
                                      : 'bg-pf-yellow/25 text-slate-900'
                                  }`}
                                >
                                  {tk.area_actual === 'VT' ? (
                                    <Wrench className="w-3.5 h-3.5" />
                                  ) : (
                                    <Headphones className="w-3.5 h-3.5" />
                                  )}
                                </span>
                                <span className="font-mono font-bold text-slate-900">
                                  {tk.codigo_ticket}
                                </span>
                                <span className="text-[10.5px] font-mono text-slate-400">
                                  ({tk.codigo_caso})
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${claseBadgeDerivacion(
                                    tk.tipo_derivacion
                                  )}`}
                                >
                                  {etiquetaDerivacionOnt(tk.tipo_derivacion)}
                                </span>
                              </div>
                              <span className="text-[10.5px] font-mono text-slate-400">
                                {tk.created_at?.slice(0, 16).replace('T', ' ')}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 text-slate-700">
                              <Ticket className="w-3.5 h-3.5 text-slate-400" />
                              <span className="font-semibold">{tk.tipo_averia || 'Avería'}</span>
                              {tk.motivo && (
                                <span className="text-slate-500">— {tk.motivo}</span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-semibold ${badgeEst.pill}`}
                              >
                                <span className={`w-1.5 h-1.5 rounded-full ${badgeEst.dot}`} />
                                {tk.estado.replace('_', ' ')}
                              </span>
                              <span className="text-slate-400">
                                {tk.solucion ? `Sol: ${tk.solucion}` : 'Clic para gestionar →'}
                              </span>
                            </div>
                          </button>
                        );
                      }

                      return null;
                    })}
                  </div>
                )}
              </section>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
