// Etiqueta: Drawer de ticket homologado al diseño SaaS de Operaciones conservando el Historial del Caso
import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Cpu,
  History,
  Loader2,
  Lock,
  Phone,
  Radio,
  Router,
  Save,
  User,
  UserCheck,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { apiClient } from '../../../lib/apiClient';
import { MesaEstadoSection } from '../../operaciones/components/MesaEstadoSection';
import type { CatalogoEstado } from '../../configuracion/types/configuracion.types';
import {
  claseBadgeDerivacion,
  claseBadgeEstadoTicket,
  etiquetaDerivacionOnt,
  type TicketDetalleResponse,
  type TicketLogItem,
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

type TabDrawerTicket = 'GESTION' | 'TECNICO' | 'HISTORIAL';

const TRAMOS_HORARIOS = ['08:00 - 12:00', '12:00 - 16:00', '16:00 - 20:00'];

const ESTADOS_CERRADOS = new Set([
  'FINALIZADO',
  'ESCALADO',
  'CANCELADO',
  'SIN FACILIDADES TÉCNICAS',
  'INASISTENCIA',
]);

const BloqueHistorialCaso: React.FC<{ logs: TicketLogItem[]; titulo?: string }> = ({
  logs,
  titulo = 'Historial del Caso',
}) => (
  <section className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-2.5 text-xs">
    <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
      <History className="w-3.5 h-3.5 text-pf-red" />
      {titulo} ({logs.length})
    </h3>

    {logs.length === 0 ? (
      <div className="py-4 text-center text-xs text-slate-400">
        Sin eventos registrados aún.
      </div>
    ) : (
      <div className="space-y-2">
        {logs.map((log) => (
          <div
            key={log.id_log}
            className="p-3 rounded-xl border border-slate-100 bg-slate-50/70 space-y-1"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono font-bold text-pf-red">{log.codigo_ticket}</span>
                <span className="font-semibold text-slate-900">
                  {log.accion.replace(/_/g, ' ')}
                </span>
                {log.estado_nuevo && (
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-white border border-slate-200/80 text-slate-600">
                    {log.estado_anterior && log.estado_anterior !== log.estado_nuevo
                      ? `${log.estado_anterior} → ${log.estado_nuevo}`
                      : log.estado_nuevo}
                  </span>
                )}
              </div>
              <span className="text-[10.5px] font-mono text-slate-400 tabular-nums">
                {log.fecha_evento?.slice(0, 16).replace('T', ' ')}
              </span>
            </div>
            {log.detalle && <div className="text-slate-700 leading-relaxed">{log.detalle}</div>}
            <div className="text-[10.5px] text-slate-400">
              {log.usuario_nombre || 'Sistema'}
              {log.usuario_rol ? ` · ${log.usuario_rol}` : ''}
            </div>
          </div>
        ))}
      </div>
    )}
  </section>
);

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

  const { data: catalogoEstados = [] } = useQuery({
    queryKey: ['catalogo-estados', 'activos-completo'],
    queryFn: async () => {
      const { data: list } = await apiClient.get<CatalogoEstado[]>('/configuracion/estados', {
        params: { activos: 1 },
      });
      return Array.isArray(list) ? list : [];
    },
    enabled: Boolean(ticketId),
    staleTime: 5 * 60_000,
  });

  const ticket = data?.ticket;
  const cadena = data?.cadena_caso || [];
  const logs = data?.logs || [];

  const [tabActiva, setTabActiva] = useState<TabDrawerTicket>('GESTION');
  const [tipoDerivacion, setTipoDerivacion] = useState<TipoDerivacionOnt>('LOS_ROJO');
  const [obsArea, setObsArea] = useState('');
  const [solucion, setSolucion] = useState('');
  const [estadoVt, setEstadoVt] = useState('PENDIENTE');
  const [subEstadoVt, setSubEstadoVt] = useState('');
  const [partner, setPartner] = useState('');
  const [cuadrilla, setCuadrilla] = useState('');
  const [fechaProg, setFechaProg] = useState('');
  const [tramo, setTramo] = useState(TRAMOS_HORARIOS[0]);
  const [proximaFecha, setProximaFecha] = useState('');
  const [proximoTramo, setProximoTramo] = useState(TRAMOS_HORARIOS[0]);
  const [mostrarEscalado, setMostrarEscalado] = useState(false);
  const [motivoEscalamiento, setMotivoEscalamiento] = useState('');
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!ticket) return;
    const manana = new Date();
    manana.setDate(manana.getDate() + 1);

    setTabActiva('GESTION');
    setTipoDerivacion(ticket.tipo_derivacion || 'LOS_ROJO');
    setObsArea(ticket.obs_area || '');
    setSolucion(ticket.solucion || '');
    setEstadoVt(ticket.estado || 'PENDIENTE');
    setSubEstadoVt(ticket.subestado || '');
    setPartner(ticket.partner || '');
    setCuadrilla(ticket.cuadrilla || '');
    setFechaProg(ticket.fecha_programacion ? ticket.fecha_programacion.slice(0, 10) : '');
    setTramo(ticket.tramo || TRAMOS_HORARIOS[0]);
    setProximaFecha(manana.toISOString().slice(0, 10));
    setProximoTramo(ticket.tramo || TRAMOS_HORARIOS[0]);
    setMostrarEscalado(false);
    setMotivoEscalamiento('');
  }, [ticket]);

  if (!ticketId) return null;

  const cerrado = ticket ? ESTADOS_CERRADOS.has(ticket.estado.toUpperCase()) : false;
  const esVt = ticket?.area_actual === 'VT';

  const cuadrillasFiltradas = (catalogo?.cuadrillas || []).filter(
    (c) => !partner || c.partner.toUpperCase() === partner.toUpperCase()
  );
  const tecnicoDeCuadrilla = cuadrillasFiltradas.find((c) => c.cuadrilla === cuadrilla);

  const refrescar = async () => {
    await refetch();
    queryClient.invalidateQueries({ queryKey: ['tickets-resumen'] });
    queryClient.invalidateQueries({ queryKey: ['tickets'] });
    queryClient.invalidateQueries({ queryKey: ['planta-clientes'] });
    onActualizado();
  };

  const cambiarPartner = (nuevoPartner: string) => {
    setPartner(nuevoPartner);
    const primera = (catalogo?.cuadrillas || []).find(
      (c) => c.partner.toUpperCase() === nuevoPartner.toUpperCase()
    );
    const cuad = primera?.cuadrilla || '';
    setCuadrilla(cuad);
    if (nuevoPartner && cuad && ['PENDIENTE', 'EN_ATENCION'].includes(estadoVt.toUpperCase())) {
      setEstadoVt('PROGRAMADO');
      setSubEstadoVt('ASIGNADO A PARTNER');
    }
  };

  const cambiarCuadrilla = (nuevaCuadrilla: string) => {
    setCuadrilla(nuevaCuadrilla);
    if (
      partner &&
      nuevaCuadrilla &&
      ['PENDIENTE', 'EN_ATENCION'].includes(estadoVt.toUpperCase())
    ) {
      setEstadoVt('PROGRAMADO');
      setSubEstadoVt('ASIGNADO A PARTNER');
    }
  };

  const cambiarEstadoMesa = (nuevoEstado: string) => {
    setEstadoVt(nuevoEstado);
    const primerSub = catalogoEstados.find((c) => c.estado === nuevoEstado);
    setSubEstadoVt(primerSub?.subestado || '');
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
    if (!ticket || cerrado || guardando) return;
    const estadoFinal = estadoForzado || (esVt ? estadoVt : undefined);
    const esReprograma = esVt && (estadoFinal || '').toUpperCase() === 'REPROGRAMA';

    if (esVt && !esReprograma && partner && !cuadrilla) {
      alert('Selecciona la Cuadrilla correspondiente al Partner elegido.');
      return;
    }
    if (esReprograma && !proximaFecha) {
      alert('Indica la próxima fecha de reprogramación.');
      return;
    }

    setGuardando(true);
    try {
      await apiClient.patch(`/tickets/${ticket.id_ticket}`, {
        tipo_derivacion: tipoDerivacion,
        obs_area: obsArea,
        solucion,
        estado: estadoFinal,
        subestado: esVt ? subEstadoVt || null : undefined,
        partner: esVt ? partner || null : undefined,
        cuadrilla: esVt ? cuadrilla || null : undefined,
        id_tecnico: esVt ? tecnicoDeCuadrilla?.id_user || null : undefined,
        fecha_programacion: esVt
          ? esReprograma
            ? proximaFecha
            : fechaProg || null
          : undefined,
        tramo: esVt ? (esReprograma ? proximoTramo : tramo || null) : undefined,
      });
      queryClient.invalidateQueries({ queryKey: ['tickets-resumen'] });
      queryClient.invalidateQueries({ queryKey: ['tickets'] });
      queryClient.invalidateQueries({ queryKey: ['planta-clientes'] });
      queryClient.invalidateQueries({ queryKey: ['ticket-detalle', ticketId] });
      onActualizado();
      onClose();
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

  const dt = (ticket?.datos_tecnicos || {}) as Record<string, unknown>;
  const ctoUso = String(dt.cto_uso || dt.CTO || '').trim();
  const puertoUso = String(dt.puerto || dt.puerto_utilizado || '').trim();
  const rxCto = String(dt.rx_cto || '').trim();
  const rxRoseta = String(dt.rx_roseta || '').trim();
  const snOnt = String(dt.sn_ont || '').trim();
  const snMesh = String(dt.sn_mesh || '').trim();

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/40 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-[#F8F9FA] h-full shadow-2xl border-l border-slate-200/80 flex flex-col overflow-hidden sm:rounded-l-2xl pf-fade-in"
      >
        {/* Cabecera blanca SaaS con barra superior roja PeruFibra */}
        <div className="bg-white border-b border-slate-200/80 shrink-0">
          <div className="h-1 w-full bg-pf-red" />

          <div className="px-6 pt-4 pb-3 flex items-start justify-between gap-4">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-lg font-bold text-slate-900 font-mono tabular-nums tracking-tight">
                  {ticket?.codigo_ticket || 'Cargando...'}
                </span>
                {ticket && (
                  <>
                    <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
                      {ticket.codigo_caso}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${claseBadgeDerivacion(
                        ticket.tipo_derivacion
                      )}`}
                    >
                      {etiquetaDerivacionOnt(ticket.tipo_derivacion)}
                    </span>
                    {ticket.derivacion_detalle && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-700">
                        {ticket.derivacion_detalle}
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                        claseBadgeEstadoTicket(ticket.estado).pill
                      }`}
                    >
                      {cerrado && <Lock className="w-3 h-3" />}
                      {ticket.estado.replace('_', ' ')}
                    </span>
                  </>
                )}
              </div>

              {ticket && (
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="font-semibold text-slate-800 truncate">
                    {ticket.nom_cliente}
                  </span>
                  <span className="text-slate-300">·</span>
                  <span className="font-mono text-[11px] text-slate-400">
                    Pedido #{ticket.cod_pedido}
                  </span>
                  <span className="text-slate-300">·</span>
                  <span className="text-[11px] font-semibold text-slate-500">
                    Área {ticket.area_actual}
                  </span>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Pestañas espejo de Operaciones */}
          <div className="px-6 flex items-center gap-1">
            {(
              [
                { id: 'GESTION', label: 'Gestión', icon: ClipboardCheck },
                { id: 'TECNICO', label: 'Técnico', icon: Cpu },
                { id: 'HISTORIAL', label: 'Historial', icon: History, count: logs.length },
              ] as {
                id: TabDrawerTicket;
                label: string;
                icon: React.FC<{ className?: string }>;
                count?: number;
              }[]
            ).map((tab) => {
              const Icon = tab.icon;
              const activa = tabActiva === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTabActiva(tab.id)}
                  className={`relative inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold transition cursor-pointer ${
                    activa ? 'text-pf-red' : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                  {tab.count !== undefined && (
                    <span
                      className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full tabular-nums ${
                        activa ? 'bg-pf-red/10 text-pf-red' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                  {activa && (
                    <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-pf-red" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {isLoading || !ticket ? (
          <div className="flex-1 flex items-center justify-center">
            <Loader2 className="w-6 h-6 animate-spin text-pf-red" />
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-6 space-y-4 text-sm">
            {tabActiva === 'GESTION' && (
              <>
                {/* Cadena del caso (ATC -> AT -> VT) */}
                {cadena.length > 1 && (
                  <div className="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-2 text-xs">
                    <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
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
                                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300'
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

                {esVt ? (
                  <>
                    {/* Tarjeta Despacho (espejo de Operaciones) */}
                    <section className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5 text-pf-red" />
                          Despacho
                        </h3>
                        {!cerrado && (
                          <div className="flex items-center gap-1">
                            {(['LOS_ROJO', 'LOS_VERDE', 'OTRO'] as const).map((op) => (
                              <button
                                key={op}
                                type="button"
                                onClick={() => setTipoDerivacion(op)}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold cursor-pointer ${
                                  tipoDerivacion === op
                                    ? op === 'LOS_ROJO'
                                      ? 'bg-pf-red text-white border-pf-red'
                                      : op === 'LOS_VERDE'
                                      ? 'bg-emerald-600 text-white border-emerald-600'
                                      : 'bg-slate-800 text-white border-slate-800'
                                    : 'bg-white border-slate-200 text-slate-500'
                                }`}
                              >
                                {op === 'LOS_ROJO' && <Radio className="w-2.5 h-2.5" />}
                                {op === 'LOS_VERDE' && <Wifi className="w-2.5 h-2.5" />}
                                {etiquetaDerivacionOnt(op)}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      {cerrado ? (
                        <div className="grid grid-cols-3 gap-3 text-xs">
                          <div className="bg-slate-50 rounded-xl px-3 py-2.5 border border-slate-100">
                            <span className="text-[10px] font-bold uppercase text-slate-400 block">
                              Partner
                            </span>
                            <span className="font-bold text-slate-900 mt-0.5 block truncate">
                              {ticket.partner || 'Sin asignar'}
                            </span>
                          </div>
                          <div className="bg-slate-50 rounded-xl px-3 py-2.5 border border-slate-100">
                            <span className="text-[10px] font-bold uppercase text-slate-400 block">
                              Cuadrilla
                            </span>
                            <span className="font-bold text-slate-900 mt-0.5 block truncate">
                              {ticket.cuadrilla || 'Sin cuadrilla'}
                            </span>
                          </div>
                          <div className="bg-slate-50 rounded-xl px-3 py-2.5 border border-slate-100">
                            <span className="text-[10px] font-bold uppercase text-slate-400 block">
                              Técnico
                            </span>
                            <span className="font-bold text-slate-900 mt-0.5 block truncate">
                              {tecnicoDeCuadrilla?.nombre_tecnico || ticket.id_tecnico || '—'}
                            </span>
                          </div>
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-3 text-xs">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Partner
                            </label>
                            <select
                              value={partner}
                              onChange={(e) => cambiarPartner(e.target.value)}
                              className="pf-input w-full px-3 py-2 text-xs font-semibold text-slate-900"
                            >
                              <option value="">Sin asignar</option>
                              {(catalogo?.partners || []).map((p) => (
                                <option key={p} value={p}>
                                  {p}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Cuadrilla
                            </label>
                            <select
                              value={cuadrilla}
                              onChange={(e) => cambiarCuadrilla(e.target.value)}
                              disabled={!partner}
                              className="pf-input w-full px-3 py-2 text-xs font-semibold text-slate-900 disabled:bg-slate-50 disabled:text-slate-400"
                            >
                              <option value="">Sin cuadrilla</option>
                              {cuadrilla &&
                                !cuadrillasFiltradas.some((c) => c.cuadrilla === cuadrilla) && (
                                  <option value={cuadrilla}>{cuadrilla}</option>
                                )}
                              {cuadrillasFiltradas.map((c) => (
                                <option key={c.id_user} value={c.cuadrilla}>
                                  {c.cuadrilla} — {c.nombre_tecnico}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Fecha de visita
                            </label>
                            <input
                              type="date"
                              value={fechaProg}
                              onChange={(e) => setFechaProg(e.target.value)}
                              className="pf-input w-full px-3 py-2 text-xs font-mono text-slate-900"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Tramo horario
                            </label>
                            <select
                              value={tramo}
                              onChange={(e) => setTramo(e.target.value)}
                              className="pf-input w-full px-3 py-2 text-xs font-semibold text-slate-900"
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
                    </section>

                    {/* Seccion reutilizada de Estado en Mesa con catalogo oficial */}
                    <MesaEstadoSection
                      catalogo={catalogoEstados}
                      estado={estadoVt}
                      subEstado={subEstadoVt}
                      motivoMesa={obsArea}
                      proximaFecha={proximaFecha}
                      proximoTramo={proximoTramo}
                      bloqueado={cerrado}
                      onChangeEstado={cambiarEstadoMesa}
                      onChangeSubEstado={setSubEstadoVt}
                      onChangeMotivo={setObsArea}
                      onChangeProximaFecha={setProximaFecha}
                      onChangeProximoTramo={setProximoTramo}
                    />
                  </>
                ) : (
                  /* Gestion 1ra Linea AT con estetica de tarjetas blancas SaaS */
                  <section className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-3.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Gestión de 1.ª Línea (AT)
                      </h3>
                      {!cerrado && !ticket.asesor_area_nombre && (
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

                    {cerrado ? (
                      <div className="space-y-1.5 text-slate-600">
                        <div className="font-bold text-slate-900">
                          Ticket cerrado ({ticket.estado})
                        </div>
                        {ticket.solucion && <div>Solución: {ticket.solucion}</div>}
                        {ticket.obs_area && <div>Notas: {ticket.obs_area}</div>}
                      </div>
                    ) : (
                      <>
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

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Diagnóstico / Notas AT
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
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Solución / Cierre (opcional)
                          </label>
                          <input
                            type="text"
                            value={solucion}
                            onChange={(e) => setSolucion(e.target.value)}
                            placeholder="Ej: Reinicio remoto / configuración de router"
                            className="pf-input w-full px-3 py-2 text-xs"
                          />
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setMostrarEscalado((prev) => !prev)}
                            className="pf-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold cursor-pointer"
                          >
                            <ArrowUpRight className="w-3.5 h-3.5" />
                            Escalar a VT
                          </button>
                        </div>

                        {mostrarEscalado && (
                          <div className="p-3.5 rounded-xl bg-pf-red/[0.04] border border-pf-red/25 space-y-2.5">
                            <div className="font-bold text-pf-red">
                              Escalamiento a Visita Técnica (generará VT-XXXX)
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
                      </>
                    )}
                  </section>
                )}

                {/* Tarjeta bento Titular y Avería (espejo de OperacionFichaLectura) */}
                <section className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-3 text-xs">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-pf-red" />
                    Titular y Avería
                  </h3>

                  <div className="space-y-1">
                    <div className="font-bold text-sm text-slate-900">{ticket.nom_cliente}</div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-500 font-mono tabular-nums">
                      <span>DNI {ticket.dni_cliente || '—'}</span>
                      {ticket.telefono_contacto && (
                        <span className="inline-flex items-center gap-1 text-slate-700 font-semibold">
                          <Phone className="w-3 h-3 text-pf-red" />
                          {ticket.telefono_contacto}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="bg-slate-50 rounded-xl px-3.5 py-2.5 border border-slate-100">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">
                      Dirección · {ticket.distrito || '—'}
                      {ticket.zona ? ` · ${ticket.zona}` : ''}
                    </span>
                    <span className="font-semibold text-slate-800 mt-0.5 block leading-relaxed">
                      {ticket.direccion_cliente || 'Sin dirección registrada'}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="bg-slate-50 rounded-xl px-3 py-2 border border-slate-100">
                      <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
                        <Calendar className="w-3 h-3" /> Fecha
                      </span>
                      <span className="font-mono font-bold text-slate-900 mt-0.5 block tabular-nums">
                        {ticket.fecha_programacion ? ticket.fecha_programacion.slice(0, 10) : '—'}
                      </span>
                    </div>
                    <div className="bg-slate-50 rounded-xl px-3 py-2 border border-slate-100">
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">
                        Tramo
                      </span>
                      <span className="font-mono font-bold text-slate-900 mt-0.5 block tabular-nums">
                        {ticket.tramo || '—'}
                      </span>
                    </div>
                    <div className="bg-slate-50 rounded-xl px-3 py-2 border border-slate-100">
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">
                        Derivación
                      </span>
                      <span className="font-bold text-slate-900 mt-0.5 block truncate">
                        {ticket.derivacion_detalle || etiquetaDerivacionOnt(ticket.tipo_derivacion)}
                      </span>
                    </div>
                  </div>

                  {(ticket.tipo_averia || ticket.motivo) && (
                    <div className="bg-slate-50 rounded-xl px-3.5 py-2 border border-slate-100">
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">
                        Avería / Motivo
                      </span>
                      <span className="font-semibold text-slate-800 mt-0.5 block">
                        {[ticket.tipo_averia, ticket.motivo].filter(Boolean).join(' · ')}
                      </span>
                    </div>
                  )}

                  {ticket.obs_atc && (
                    <div className="bg-pf-yellow/10 rounded-xl px-3.5 py-2.5 border border-pf-yellow/30">
                      <span className="text-[10px] font-bold uppercase text-slate-600 block">
                        Observación ATC ({ticket.asesor_atc_nombre || 'ATC'})
                      </span>
                      <span className="font-semibold text-slate-900 mt-0.5 block whitespace-pre-wrap leading-relaxed">
                        {ticket.obs_atc}
                      </span>
                    </div>
                  )}
                </section>

                {/* Historial del Caso visible al pie de Gestion */}
                <BloqueHistorialCaso logs={logs} />
              </>
            )}

            {tabActiva === 'TECNICO' && (
              <div className="space-y-4 text-xs">
                <section className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-3">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Cpu className="w-3.5 h-3.5 text-pf-red" />
                    Parámetros Ópticos y Planta
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="col-span-2 bg-slate-50 rounded-xl p-3 border border-slate-100">
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">
                        CTO / Puerto
                      </span>
                      <span className="text-sm font-mono font-bold text-slate-900 mt-0.5 block">
                        {ctoUso || '—'}
                        {puertoUso ? (
                          <span className="ml-1.5 text-xs px-1.5 py-0.5 rounded bg-pf-red/10 text-pf-red">
                            P{puertoUso}
                          </span>
                        ) : null}
                      </span>
                    </div>
                    <div className="bg-slate-50 rounded-xl p-3 border border-slate-100">
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">
                        RX CTO
                      </span>
                      <span className="text-sm font-mono font-bold text-slate-900 mt-0.5 block tabular-nums">
                        {rxCto || '—'}
                      </span>
                    </div>
                    <div className="bg-slate-50 rounded-xl p-3 border border-slate-100">
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">
                        RX Roseta
                      </span>
                      <span className="text-sm font-mono font-bold text-slate-900 mt-0.5 block tabular-nums">
                        {rxRoseta || '—'}
                      </span>
                    </div>
                  </div>
                </section>

                <section className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-3">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Router className="w-3.5 h-3.5 text-pf-red" />
                    Equipos
                  </h3>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="bg-slate-50 rounded-xl p-3 border border-slate-100">
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">
                        S/N ONT
                      </span>
                      <span className="font-mono font-bold text-slate-900 mt-0.5 block break-all">
                        {snOnt || '—'}
                      </span>
                    </div>
                    <div className="bg-slate-50 rounded-xl p-3 border border-slate-100">
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">
                        S/N Mesh
                      </span>
                      <span className="font-mono font-bold text-slate-900 mt-0.5 block break-all">
                        {snMesh || '—'}
                      </span>
                    </div>
                  </div>
                </section>

                <section className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-3">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Tipificación / Avería
                  </h3>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="bg-slate-50 rounded-xl p-3 border border-slate-100">
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">
                        Medio
                      </span>
                      <span className="font-semibold text-slate-900 mt-0.5 block">
                        {ticket.medio || '—'}
                      </span>
                    </div>
                    <div className="bg-slate-50 rounded-xl p-3 border border-slate-100">
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">
                        Tipo
                      </span>
                      <span className="font-semibold text-slate-900 mt-0.5 block">
                        {ticket.tipo_averia || '—'}
                      </span>
                    </div>
                    <div className="col-span-2 bg-slate-50 rounded-xl p-3 border border-slate-100">
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">
                        Motivo
                      </span>
                      <span className="font-semibold text-slate-900 mt-0.5 block">
                        {ticket.motivo || '—'}
                      </span>
                    </div>
                    {ticket.solucion && (
                      <div className="col-span-2 bg-emerald-50/70 rounded-xl p-3 border border-emerald-200/70">
                        <span className="text-[10px] font-bold uppercase text-emerald-600 block">
                          Solución
                        </span>
                        <span className="font-semibold text-emerald-800 mt-0.5 block">
                          {ticket.solucion}
                        </span>
                      </div>
                    )}
                  </div>
                </section>
              </div>
            )}

            {tabActiva === 'HISTORIAL' && (
              <BloqueHistorialCaso logs={logs} titulo="Timeline Completo del Caso" />
            )}
          </div>
        )}

        {/* Footer fijo blanco espejo de Operaciones */}
        {ticket && (
          <div className="px-6 py-3.5 bg-white border-t border-slate-200/80 flex items-center justify-between gap-2 shrink-0">
            <span className="text-[11px] font-mono text-slate-400 tabular-nums">
              {ticket.closed_at
                ? `Cerrado ${ticket.closed_at.slice(0, 16).replace('T', ' ')}`
                : ticket.estado.replace('_', ' ')}
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="pf-btn-secondary px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Cerrar
              </button>
              {!cerrado && !esVt && (
                <button
                  type="button"
                  disabled={guardando}
                  onClick={() => guardarCambios('FINALIZADO')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Resolver y Cerrar
                </button>
              )}
              {!cerrado && (
                <button
                  type="button"
                  disabled={guardando}
                  onClick={() => guardarCambios()}
                  className="pf-btn-primary inline-flex items-center gap-1.5 text-xs font-semibold px-4 py-2 rounded-xl disabled:opacity-50 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  {guardando ? 'Guardando...' : 'Guardar Gestión'}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
