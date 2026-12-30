// Etiqueta: Modal simplificado de creacion de tickets (solo busca tipificacion -> autocompleta todo)
import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Save,
  Search,
  X,
} from 'lucide-react';
import { apiClient } from '../../../lib/apiClient';
import {
  claseBadgeDerivacion,
  claseBadgeEstadoServicio,
  etiquetaDerivacionOnt,
  type PlantaCliente,
  type TipificacionItem,
} from '../types/ticket.types';

interface Props {
  cliente: PlantaCliente;
  onClose: () => void;
  onCreated: (res: { id_ticket: number; codigo_ticket: string; codigo_caso: string }) => void;
}

const TRAMOS_HORARIOS = ['08:00 - 12:00', '12:00 - 16:00', '16:00 - 20:00'];

const limpiarTexto = (raw: string): string =>
  raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export const CrearTicketModal: React.FC<Props> = ({
  cliente,
  onClose,
  onCreated,
}) => {
  const [busquedaTipif, setBusquedaTipif] = useState('');
  const [filtroMedio, setFiltroMedio] = useState('TODOS');
  const [tipifSeleccionada, setTipifSeleccionada] = useState<TipificacionItem | null>(null);

  const [fechaProgramacion, setFechaProgramacion] = useState('');
  const [tramo, setTramo] = useState(TRAMOS_HORARIOS[0]);
  const [telefonoContacto, setTelefonoContacto] = useState(
    cliente.telefono || cliente.telefono_alternativo || ''
  );
  const [obsAtc, setObsAtc] = useState('');
  const [forzarNoVigente, setForzarNoVigente] = useState(false);
  const [permitirReiterativo, setPermitirReiterativo] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [guardando, setGuardando] = useState(false);

  const { data: respTipif, isLoading: cargandoTipif } = useQuery({
    queryKey: ['tipificaciones-activas'],
    queryFn: async () => {
      const { data } = await apiClient.get<{
        data: TipificacionItem[];
        filtros: { areas: string[]; medios: string[]; tipos: string[] };
      }>('/tickets/tipificaciones', {
        params: { filtrar_rol: '1' },
      });
      return data;
    },
    staleTime: 60_000,
  });

  const tipificaciones = useMemo(() => respTipif?.data || [], [respTipif?.data]);
  const mediosDisponibles = useMemo(() => {
    const set = new Set<string>();
    tipificaciones.forEach((t) => {
      if (t.medio) set.add(t.medio);
    });
    return Array.from(set).sort();
  }, [tipificaciones]);

  const tipificacionesFiltradas = useMemo(() => {
    const q = limpiarTexto(busquedaTipif.trim());
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
    return tipificaciones.filter((item) => {
      if (filtroMedio !== 'TODOS' && item.medio !== filtroMedio) return false;
      if (tokens.length === 0) return true;
      const hashSin = (item.hashtags || '').replace(/#/g, ' ');
      const haystack = limpiarTexto(
        [
          item.area_destino,
          item.area_codigo,
          item.medio,
          item.tipo,
          item.motivo,
          item.derivacion,
          item.hashtags,
          hashSin,
        ].join(' ')
      );
      return tokens.every((tok) => {
        const tokSin = tok.replace(/^#+/, '');
        return haystack.includes(tok) || (tokSin.length > 0 && haystack.includes(tokSin));
      });
    });
  }, [tipificaciones, busquedaTipif, filtroMedio]);

  const areaAuto = tipifSeleccionada
    ? tipifSeleccionada.area_destino === 'VT'
      ? 'VT'
      : 'AT'
    : null;
  const ontAuto = tipifSeleccionada
    ? tipifSeleccionada.tipo_derivacion_ont === 'LOS_ROJO' ||
      tipifSeleccionada.tipo_derivacion_ont === 'LOS_VERDE'
      ? tipifSeleccionada.tipo_derivacion_ont
      : 'OTRO'
    : null;

  const esNoVigente = cliente.estado_servicio !== 'VIGENTE';
  const tieneTicketActivo = Number(cliente.tickets_activos_count || 0) > 0;

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!tipifSeleccionada || !areaAuto || !ontAuto) {
      setErrorMsg('Seleccione una tipificación para continuar.');
      return;
    }
    if (esNoVigente && !forzarNoVigente) {
      setErrorMsg(
        `El servicio está en ${cliente.estado_servicio}. Marque la confirmación para continuar.`
      );
      return;
    }
    if (tieneTicketActivo && !permitirReiterativo) {
      setErrorMsg(
        'El cliente tiene un ticket activo. Confirme si desea registrar un ticket reiterativo.'
      );
      return;
    }

    setGuardando(true);
    try {
      const { data } = await apiClient.post<{
        ok: boolean;
        id_ticket: number;
        codigo_ticket: string;
        codigo_caso: string;
      }>('/tickets', {
        cod_pedido: cliente.cod_pedido,
        id_tipificacion: tipifSeleccionada.id_tipificacion,
        area_destino: areaAuto,
        tipo_derivacion: ontAuto,
        derivacion_detalle: tipifSeleccionada.derivacion,
        canal: 'LLAMADA_ENTRANTE',
        medio: tipifSeleccionada.medio,
        tipo_averia: tipifSeleccionada.tipo,
        motivo: tipifSeleccionada.motivo,
        telefono_contacto: telefonoContacto.trim() || undefined,
        obs_atc: obsAtc.trim(),
        fecha_programacion: fechaProgramacion || undefined,
        tramo: fechaProgramacion ? tramo : undefined,
        forzar_estado_no_vigente: forzarNoVigente,
        permitir_reiterativo: permitirReiterativo,
      });

      onCreated(data);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-[1px] p-4"
      onClick={onClose}
    >
      <form
        onSubmit={enviar}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]"
      >
        <div className="px-5 py-3.5 bg-pf-red text-white flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-base font-bold">Crear Ticket</h2>
            <p className="text-xs text-white/85 font-mono">
              Pedido {cliente.cod_pedido} · {cliente.dni_cliente || 'Sin DNI'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {/* Ficha compacta del cliente */}
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-slate-900 text-sm">{cliente.nom_cliente}</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${claseBadgeEstadoServicio(
                  cliente.estado_servicio
                )}`}
              >
                {cliente.estado_servicio}
              </span>
            </div>
            <div className="text-slate-600">{cliente.direccion || 'Sin dirección registrada'}</div>
            <div className="flex flex-wrap gap-3 text-[11px] text-slate-500">
              <span>Distrito: <b className="text-slate-700">{cliente.distrito || '—'}</b></span>
              <span>Zona: <b className="text-slate-700">{cliente.zona || '—'}</b></span>
              <span>Plan: <b className="text-slate-700">{cliente.plan || '—'}</b></span>
            </div>
          </div>

          {cliente.evento_masivo && (
            <div className="flex items-start gap-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <b>Evento masivo:</b> {cliente.evento_masivo}
              </div>
            </div>
          )}

          {esNoVigente && (
            <label className="flex items-start gap-2 p-2.5 rounded-xl bg-pf-red/5 border border-pf-red/20 text-pf-red cursor-pointer">
              <input
                type="checkbox"
                checked={forzarNoVigente}
                onChange={(e) => setForzarNoVigente(e.target.checked)}
                className="accent-[#D80319] mt-0.5 cursor-pointer"
              />
              <span>
                El cliente figura en estado <b>{cliente.estado_servicio}</b>. Confirmo crear el ticket igualmente.
              </span>
            </label>
          )}

          {tieneTicketActivo && (
            <label className="flex items-start gap-2 p-2.5 rounded-xl bg-pf-yellow/15 border border-pf-yellow/40 text-slate-900 cursor-pointer">
              <input
                type="checkbox"
                checked={permitirReiterativo}
                onChange={(e) => setPermitirReiterativo(e.target.checked)}
                className="accent-[#D80319] mt-0.5 cursor-pointer"
              />
              <span>
                Ya existe un ticket abierto (<b>{cliente.ultimo_ticket_codigo}</b> · {cliente.ultimo_ticket_estado}). Confirmo registrar un caso reiterativo.
              </span>
            </label>
          )}

          {/* Bloque principal: Solo buscar y seleccionar tipificación / motivo */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-[11px] font-bold uppercase tracking-[0.04em] text-slate-500">
                Motivo / Derivación
              </label>
              {tipifSeleccionada && (
                <button
                  type="button"
                  onClick={() => setTipifSeleccionada(null)}
                  className="text-[11px] font-semibold text-pf-red hover:underline cursor-pointer"
                >
                  Cambiar
                </button>
              )}
            </div>

            {tipifSeleccionada && areaAuto && ontAuto ? (
              <div className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-2.5">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-slate-900 leading-snug">
                      {tipifSeleccionada.tipo} | {tipifSeleccionada.motivo}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {tipifSeleccionada.medio}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-emerald-200/70 text-[11px]">
                  <div className="bg-white/80 rounded-lg px-2.5 py-1.5 border border-emerald-100">
                    <div className="text-[9.5px] font-bold uppercase tracking-[0.04em] text-slate-400">
                      Área destino
                    </div>
                    <div className="font-bold text-slate-900 font-mono">
                      {areaAuto} ({areaAuto}-XXXX)
                      {tipifSeleccionada.area_codigo !== areaAuto
                        ? ` · ${tipifSeleccionada.area_codigo}`
                        : ''}
                    </div>
                  </div>
                  <div className="bg-white/80 rounded-lg px-2.5 py-1.5 border border-emerald-100">
                    <div className="text-[9.5px] font-bold uppercase tracking-[0.04em] text-slate-400">
                      Derivación
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[9.5px] font-semibold leading-none ${claseBadgeDerivacion(
                          ontAuto
                        )}`}
                      >
                        {etiquetaDerivacionOnt(ontAuto)}
                      </span>
                      <span className="font-semibold text-slate-800 truncate">
                        {tipifSeleccionada.derivacion}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 overflow-hidden bg-white">
                <div className="p-2 border-b border-slate-100 flex flex-wrap items-center gap-2 bg-slate-50/60">
                  <div className="relative flex-1 min-w-[180px]">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      autoFocus
                      value={busquedaTipif}
                      onChange={(e) => setBusquedaTipif(e.target.value)}
                      placeholder="Buscar por motivo o #hashtag (ej: #losrojo, #wifi, traslado)..."
                      className="pf-input w-full pl-8 pr-7 py-1.5 text-xs bg-white"
                    />
                    {busquedaTipif && (
                      <button
                        type="button"
                        onClick={() => setBusquedaTipif('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                  <select
                    value={filtroMedio}
                    onChange={(e) => setFiltroMedio(e.target.value)}
                    className="pf-input px-2.5 py-1.5 text-xs bg-white max-w-[180px]"
                  >
                    <option value="TODOS">Todos los medios</option>
                    {mediosDisponibles.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
                  {cargandoTipif ? (
                    <div className="py-6 flex items-center justify-center gap-2 text-slate-400">
                      <Loader2 className="w-4 h-4 animate-spin text-pf-red" />
                      Cargando tipificaciones...
                    </div>
                  ) : tipificacionesFiltradas.length === 0 ? (
                    <div className="py-5 text-center text-slate-400">
                      Sin coincidencias para &quot;{busquedaTipif}&quot;.
                    </div>
                  ) : (
                    tipificacionesFiltradas.map((item) => (
                      <button
                        key={item.id_tipificacion}
                        type="button"
                        onClick={() => {
                          setTipifSeleccionada(item);
                          setErrorMsg('');
                        }}
                        className="w-full text-left px-3 py-2.5 hover:bg-slate-50 transition cursor-pointer space-y-0.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className={`shrink-0 px-1.5 py-0.5 rounded text-[9.5px] font-bold ${
                                item.area_destino === 'VT'
                                  ? 'bg-pf-red/10 text-pf-red'
                                  : 'bg-pf-yellow/30 text-slate-900'
                              }`}
                            >
                              {item.area_codigo}
                            </span>
                            <span className="font-semibold text-slate-900 truncate">
                              {item.tipo} | {item.motivo}
                            </span>
                          </div>
                          <span
                            className={`shrink-0 px-1.5 py-0.5 rounded-full text-[9.5px] font-semibold ${claseBadgeDerivacion(
                              item.tipo_derivacion_ont
                            )}`}
                          >
                            {etiquetaDerivacionOnt(item.tipo_derivacion_ont)}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-400">
                          <span>{item.medio}</span>
                          {item.derivacion && (
                            <span className="text-slate-500">· {item.derivacion}</span>
                          )}
                          {item.hashtags && (
                            <span className="font-mono truncate">{item.hashtags}</span>
                          )}
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* 4 campos operativos finales */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-600 mb-1">
                Fecha de programación
              </label>
              <input
                type="date"
                value={fechaProgramacion}
                onChange={(e) => setFechaProgramacion(e.target.value)}
                className="pf-input w-full px-3 py-2 text-xs font-mono text-slate-900"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-600 mb-1">Tramo</label>
              <select
                value={tramo}
                onChange={(e) => setTramo(e.target.value)}
                className="pf-input w-full px-3 py-2 text-xs text-slate-900"
              >
                {TRAMOS_HORARIOS.map((tr) => (
                  <option key={tr} value={tr}>
                    {tr}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-600 mb-1">
              Teléfono de contacto <span className="font-normal text-slate-400">(opcional)</span>
            </label>
            <input
              type="text"
              value={telefonoContacto}
              onChange={(e) => setTelefonoContacto(e.target.value)}
              placeholder="999999999"
              className="pf-input w-full px-3 py-2 text-xs font-mono text-slate-900"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-600 mb-1">Comentario</label>
            <textarea
              rows={3}
              required
              value={obsAtc}
              onChange={(e) => setObsAtc(e.target.value)}
              placeholder="Describa las validaciones previas, referencia o detalle del caso..."
              className="pf-input w-full px-3 py-2 text-xs text-slate-900 resize-none"
            />
          </div>

          {errorMsg && (
            <div className="p-2.5 rounded-lg bg-pf-red/10 text-pf-red text-xs font-semibold">
              {errorMsg}
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 flex items-center justify-end gap-2 bg-slate-50/50 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="pf-btn-secondary px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={guardando || !tipifSeleccionada}
            className="pf-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {guardando
              ? 'Generando...'
              : areaAuto
              ? `Crear Ticket ${areaAuto}`
              : 'Seleccione una tipificación'}
          </button>
        </div>
      </form>
    </div>
  );
};
