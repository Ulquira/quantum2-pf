// Etiqueta: Drawer de gestion de ticket con cadena ATC->AT->VT, escalamiento atomico y timeline de logs
import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Loader2,
  Radio,
  Save,
  UserCheck,
  Wifi,
  X,
} from 'lucide-react';
import { apiClient } from '../../../lib/apiClient';
import {
  claseBadgeDerivacion,
  claseBadgeEstadoTicket,
  etiquetaDerivacionOnt,
  type TicketDetalleResponse,
  type TipoDerivacionOnt,
} from '../types/ticket.types';

interface Props {
  ticketId: string | number | null;
  onClose: () => void;
  onCambiarTicket: (nuevoId: string | number) => void;
  onActualizado: () => void;
}

interface CatalogoUsuarios {
  partners: string[];
  cuadrillas: {
    cuadrilla: string;
    partner: string;
    id_user: string;
    nombre_tecnico: string;
  }[];
}

const TRAMOS_HORARIOS = ['08:00 - 12:00', '12:00 - 16:00', '16:00 - 20:00'];

export const TicketDetalleDrawer: React.FC<Props> = ({
  ticketId,
  onClose,
  onCambiarTicket,
  onActualizado,
}) => {
  const queryClient = useQueryClient();

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['ticket-detalle', ticketId],
    queryFn: async () => {
      const res = await apiClient.get<TicketDetalleResponse>(`/tickets/${ticketId}/detalle`);
      return res.data;
    },
    enabled: Boolean(ticketId),
  });

  const { data: catalogo } = useQuery({
    queryKey: ['usuarios-catalogo'],
    queryFn: async () => {
      const res = await apiClient.get<CatalogoUsuarios>('/usuarios/catalogo');
      return res.data;
    },
    enabled: Boolean(ticketId),
    staleTime: 60_000,
  });

  const ticket = data?.ticket;
  const cadena = data?.cadena_caso || [];
  const logs = data?.logs || [];

  const [tipoDerivacion, setTipoDerivacion] = useState<TipoDerivacionOnt>('LOS_ROJO');
  const [obsArea, setObsArea] = useState('');
  const [solucion, setSolucion] = useState('');
  const [estadoVt, setEstadoVt] = useState('PROGRAMADO');
  const [partner, setPartner] = useState('');
  const [cuadrilla, setCuadrilla] = useState('');
  const [fechaProg, setFechaProg] = useState('');
  const [tramo, setTramo] = useState(TRAMOS_HORARIOS[0]);
  const [mostrarEscalado, setMostrarEscalado] = useState(false);
  const [motivoEscalamiento, setMotivoEscalamiento] = useState('');
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!ticket) return;
    setTipoDerivacion(ticket.tipo_derivacion || 'LOS_ROJO');
    setObsArea(ticket.obs_area || '');
    setSolucion(ticket.solucion || '');
    setEstadoVt(ticket.estado || 'PENDIENTE');
    setPartner(ticket.partner || '');
    setCuadrilla(ticket.cuadrilla || '');
    setFechaProg(ticket.fecha_programacion ? ticket.fecha_programacion.slice(0, 10) : '');
    setTramo(ticket.tramo || TRAMOS_HORARIOS[0]);
    setMostrarEscalado(false);
    setMotivoEscalamiento('');
  }, [ticket]);

  if (!ticketId) return null;

  const cerrado =
    ticket && ['FINALIZADO', 'ESCALADO', 'CANCELADO'].includes(ticket.estado.toUpperCase());

  const cuadrillasFiltradas = (catalogo?.cuadrillas || []).filter(
    (c) => !partner || c.partner.toUpperCase() === partner.toUpperCase()
  );

  const refrescar = async () => {
    await refetch();
    queryClient.invalidateQueries({ queryKey: ['tickets-resumen'] });
    queryClient.invalidateQueries({ queryKey: ['tickets'] });
    queryClient.invalidateQueries({ queryKey: ['planta-clientes'] });
    onActualizado();
  };

  const tomarCaso = async () => {
    if (!ticket) return;
    setGuardando(true);
    try {
      await apiClient.patch(`/tickets/${ticket.id_ticket}`, { tomar_caso: true });
      await refrescar();
    } catch (err) {
      alert((err as Error).message);
    } finally {
      setGuardando(false);
    }
  };

  const guardarCambios = async (estadoForzado?: string) => {
    if (!ticket) return;
    setGuardando(true);
    try {
      await apiClient.patch(`/tickets/${ticket.id_ticket}`, {
        tipo_derivacion: tipoDerivacion,
        obs_area: obsArea,
        solucion,
        estado: estadoForzado || (ticket.area_actual === 'VT' ? estadoVt : undefined),
        partner: ticket.area_actual === 'VT' ? partner || null : undefined,
        cuadrilla: ticket.area_actual === 'VT' ? cuadrilla || null : undefined,
        fecha_programacion: ticket.area_actual === 'VT' ? fechaProg || null : undefined,
        tramo: ticket.area_actual === 'VT' ? tramo || null : undefined,
      });
      await refrescar();
    } catch (err) {
      alert((err as Error).message);
    } finally {
      setGuardando(false);
    }
  };

  const escalarAVt = async () => {
    if (!ticket) return;
    if (!obsArea.trim() && !motivoEscalamiento.trim()) {
      alert('Registre el diagnóstico AT o motivo antes de escalar a VT.');
      return;
    }
    setGuardando(true);
    try {
      const res = await apiClient.post<{
        ok: boolean;
        codigo_ticket_nuevo: string;
        id_ticket_nuevo: number;
      }>(`/tickets/${ticket.id_ticket}/escalar`, {
        area_destino: 'VT',
        tipo_derivacion: tipoDerivacion,
        motivo_escalamiento: motivoEscalamiento.trim() || undefined,
        obs_area: obsArea.trim() || undefined,
        fecha_programacion: fechaProg || undefined,
        tramo: fechaProg ? tramo : undefined,
      });
      await refrescar();
      onCambiarTicket(res.data.id_ticket_nuevo);
    } catch (err) {
      alert((err as Error).message);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/35 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col overflow-hidden"
      >
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-lg font-bold font-mono">
                {ticket?.codigo_ticket || 'Cargando...'}
              </span>
              {ticket && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${claseBadgeDerivacion(
                    ticket.tipo_derivacion
                  )}`}
                >
                  {etiquetaDerivacionOnt(ticket.tipo_derivacion)}
                </span>
              )}
              {ticket?.derivacion_detalle && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white/10 text-white/90">
                  {ticket.derivacion_detalle}
                </span>
              )}
            </div>
            {ticket && (
              <div className="text-[11px] text-slate-300 font-mono mt-0.5">
                {ticket.codigo_caso} · Área {ticket.area_actual} · Pedido {ticket.cod_pedido}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {isLoading || !ticket ? (
          <div className="flex-1 flex items-center justify-center">
            <Loader2 className="w-6 h-6 animate-spin text-pf-red" />
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
            {/* Cadena del caso (ATC -> AT -> VT) */}
            {cadena.length > 1 && (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                <div className="text-[10.5px] font-bold uppercase tracking-[0.04em] text-slate-500">
                  Cadena del Caso ({ticket.codigo_caso})
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {cadena.map((item, idx) => {
                    const activo = item.id_ticket === ticket.id_ticket;
                    const badge = claseBadgeEstadoTicket(item.estado);
                    return (
                      <React.Fragment key={item.id_ticket}>
                        {idx > 0 && <span className="text-slate-400">→</span>}
                        <button
                          type="button"
                          onClick={() => onCambiarTicket(item.id_ticket)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-mono font-semibold cursor-pointer ${
                            activo
                              ? 'border-pf-red bg-pf-red/10 text-pf-red'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                          }`}
                        >
                          {item.codigo_ticket}
                          <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} />
                          <span className="font-sans text-[10px] font-medium text-slate-500">
                            {item.estado}
                          </span>
                        </button>
                      </React.Fragment>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Datos cliente */}
            <section className="p-3.5 rounded-xl border border-slate-200/80 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-900 text-sm">{ticket.nom_cliente}</span>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${
                    claseBadgeEstadoTicket(ticket.estado).pill
                  }`}
                >
                  {ticket.estado.replace('_', ' ')}
                </span>
              </div>
              <div className="text-slate-600">{ticket.direccion_cliente || 'Sin dirección'}</div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500">
                <span>DNI: <b className="font-mono text-slate-700">{ticket.dni_cliente || '—'}</b></span>
                <span>Tel: <b className="font-mono text-slate-700">{ticket.telefono_contacto || '—'}</b></span>
                <span>Distrito: <b className="text-slate-700">{ticket.distrito || '—'}</b></span>
                <span>Zona: <b className="text-slate-700">{ticket.zona || '—'}</b></span>
              </div>
              {ticket.obs_atc && (
                <div className="mt-2 p-2.5 rounded-lg bg-slate-50 text-slate-700 whitespace-pre-wrap leading-relaxed">
                  <span className="font-bold text-slate-500 uppercase text-[10px] block mb-0.5">
                    Observación ATC / Origen ({ticket.asesor_atc_nombre || 'ATC'})
                  </span>
                  {ticket.obs_atc}
                </div>
              )}
            </section>

            {/* Gestion operativa */}
            {!cerrado ? (
              <section className="space-y-3.5 p-4 rounded-xl border border-slate-200 bg-slate-50/40">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[11px] font-bold uppercase tracking-[0.04em] text-slate-500">
                    Gestión de {ticket.area_actual === 'AT' ? '1.ª Línea (AT)' : '2.ª Línea (VT)'}
                  </h3>
                  {!ticket.asesor_area_nombre && (
                    <button
                      type="button"
                      disabled={guardando}
                      onClick={tomarCaso}
                      className="pf-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer"
                    >
                      <UserCheck className="w-3.5 h-3.5 text-pf-red" />
                      Tomar caso
                    </button>
                  )}
                </div>

                {/* Derivacion ONT */}
                <div className="flex items-center gap-2">
                  <span className="text-slate-500 font-semibold">ONT:</span>
                  {(['LOS_ROJO', 'LOS_VERDE', 'OTRO'] as const).map((op) => (
                    <button
                      key={op}
                      type="button"
                      onClick={() => setTipoDerivacion(op)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                        tipoDerivacion === op
                          ? op === 'LOS_ROJO'
                            ? 'bg-pf-red text-white border-pf-red'
                            : op === 'LOS_VERDE'
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-slate-800 text-white border-slate-800'
                          : 'bg-white border-slate-200 text-slate-600'
                      }`}
                    >
                      {op === 'LOS_ROJO' && <Radio className="w-3 h-3" />}
                      {op === 'LOS_VERDE' && <Wifi className="w-3 h-3" />}
                      {etiquetaDerivacionOnt(op)}
                    </button>
                  ))}
                </div>

                {ticket.area_actual === 'VT' && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Estado VT</label>
                      <select
                        value={estadoVt}
                        onChange={(e) => setEstadoVt(e.target.value)}
                        className="pf-input w-full px-2.5 py-1.5 text-xs"
                      >
                        <option value="PENDIENTE">PENDIENTE</option>
                        <option value="PROGRAMADO">PROGRAMADO</option>
                        <option value="REPROGRAMA">REPROGRAMA</option>
                        <option value="AUSENTE">AUSENTE</option>
                        <option value="FINALIZADO">FINALIZADO</option>
                        <option value="CANCELADO">CANCELADO</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Fecha visita</label>
                      <input
                        type="date"
                        value={fechaProg}
                        onChange={(e) => setFechaProg(e.target.value)}
                        className="pf-input w-full px-2.5 py-1.5 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Partner</label>
                      <select
                        value={partner}
                        onChange={(e) => {
                          setPartner(e.target.value);
                          setCuadrilla('');
                        }}
                        className="pf-input w-full px-2.5 py-1.5 text-xs"
                      >
                        <option value="">-- Sin asignar --</option>
                        {(catalogo?.partners || []).map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Cuadrilla</label>
                      <select
                        value={cuadrilla}
                        onChange={(e) => setCuadrilla(e.target.value)}
                        className="pf-input w-full px-2.5 py-1.5 text-xs"
                      >
                        <option value="">-- Sin asignar --</option>
                        {cuadrillasFiltradas.map((c) => (
                          <option key={c.id_user} value={c.cuadrilla}>
                            {c.cuadrilla} ({c.nombre_tecnico})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-span-2">
                      <label className="block font-semibold text-slate-600 mb-1">Tramo horario</label>
                      <select
                        value={tramo}
                        onChange={(e) => setTramo(e.target.value)}
                        className="pf-input w-full px-2.5 py-1.5 text-xs"
                      >
                        {TRAMOS_HORARIOS.map((tr) => (
                          <option key={tr} value={tr}>
                            {tr}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block font-semibold text-slate-600 mb-1">
                    Diagnóstico / Notas {ticket.area_actual}
                  </label>
                  <textarea
                    rows={3}
                    value={obsArea}
                    onChange={(e) => setObsArea(e.target.value)}
                    placeholder="Pruebas remotas, potencias, validación de CTO o hallazgos..."
                    className="pf-input w-full px-3 py-2 text-xs resize-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-600 mb-1">
                    Solución / Cierre (opcional al guardar)
                  </label>
                  <input
                    type="text"
                    value={solucion}
                    onChange={(e) => setSolucion(e.target.value)}
                    placeholder="Ej: Reinicio remoto / cambio de conector SC/APC"
                    className="pf-input w-full px-3 py-2 text-xs"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={guardando}
                      onClick={() => guardarCambios()}
                      className="pf-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      Guardar
                    </button>
                    <button
                      type="button"
                      disabled={guardando}
                      onClick={() => guardarCambios('FINALIZADO')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Resolver y Cerrar
                    </button>
                  </div>

                  {ticket.area_actual === 'AT' && (
                    <button
                      type="button"
                      onClick={() => setMostrarEscalado((prev) => !prev)}
                      className="pf-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold cursor-pointer"
                    >
                      <ArrowUpRight className="w-3.5 h-3.5" />
                      Escalar a VT
                    </button>
                  )}
                </div>

                {ticket.area_actual === 'AT' && mostrarEscalado && (
                  <div className="mt-2 p-3.5 rounded-xl bg-pf-red/[0.04] border border-pf-red/25 space-y-2.5">
                    <div className="font-bold text-pf-red">
                      Escalamiento a Visita Técnica (generará un correlativo VT-XXXX)
                    </div>
                    <input
                      type="text"
                      value={motivoEscalamiento}
                      onChange={(e) => setMotivoEscalamiento(e.target.value)}
                      placeholder="Motivo de escalamiento (ej: Atenuación alta / rotura física)"
                      className="pf-input w-full px-3 py-1.5 text-xs bg-white"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="date"
                        value={fechaProg}
                        onChange={(e) => setFechaProg(e.target.value)}
                        className="pf-input w-full px-2.5 py-1.5 text-xs font-mono bg-white"
                      />
                      <select
                        value={tramo}
                        onChange={(e) => setTramo(e.target.value)}
                        className="pf-input w-full px-2.5 py-1.5 text-xs bg-white"
                      >
                        {TRAMOS_HORARIOS.map((tr) => (
                          <option key={tr} value={tr}>
                            {tr}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setMostrarEscalado(false)}
                        className="pf-btn-secondary px-3 py-1.5 rounded-lg font-semibold cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        disabled={guardando}
                        onClick={escalarAVt}
                        className="pf-btn-primary inline-flex items-center gap-1 px-3 py-1.5 rounded-lg font-semibold cursor-pointer"
                      >
                        <ArrowUpRight className="w-3.5 h-3.5" />
                        Confirmar Escalado a VT
                      </button>
                    </div>
                  </div>
                )}
              </section>
            ) : (
              <section className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 text-slate-600 space-y-1">
                <div className="font-bold text-slate-800">
                  Ticket cerrado ({ticket.estado})
                </div>
                {ticket.solucion && <div>Solución: {ticket.solucion}</div>}
                {ticket.obs_area && <div>Notas: {ticket.obs_area}</div>}
              </section>
            )}

            {/* Timeline de logs */}
            <section className="space-y-2.5">
              <h3 className="text-[11px] font-bold uppercase tracking-[0.04em] text-slate-500 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                Historial del Caso ({logs.length})
              </h3>
              <div className="space-y-2">
                {logs.map((log) => (
                  <div
                    key={log.id_log}
                    className="p-2.5 rounded-lg border border-slate-200/80 bg-white space-y-0.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">
                        <span className="font-mono text-pf-red mr-1.5">{log.codigo_ticket}</span>
                        {log.accion.replace('_', ' ')}
                      </span>
                      <span className="text-[10.5px] font-mono text-slate-400">
                        {log.fecha_evento?.slice(0, 16).replace('T', ' ')}
                      </span>
                    </div>
                    {log.detalle && <div className="text-slate-600">{log.detalle}</div>}
                    <div className="text-[10.5px] text-slate-400">
                      {log.usuario_nombre || 'Sistema'} {log.usuario_rol ? `· ${log.usuario_rol}` : ''}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
};
