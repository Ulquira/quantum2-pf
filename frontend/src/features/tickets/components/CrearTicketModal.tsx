// Etiqueta: Modal para crear tickets AT o VT con derivacion Los.Rojo/Los.Verde y control de reiterativos
import React, { useState } from 'react';
import {
  AlertTriangle,
  Headphones,
  Radio,
  Save,
  Wifi,
  Wrench,
  X,
} from 'lucide-react';
import { apiClient } from '../../../lib/apiClient';
import {
  claseBadgeEstadoServicio,
  type AreaTicket,
  type PlantaCliente,
  type TipoDerivacionOnt,
} from '../types/ticket.types';

interface Props {
  cliente: PlantaCliente;
  onClose: () => void;
  onCreated: (res: { id_ticket: number; codigo_ticket: string; codigo_caso: string }) => void;
}

const TIPOS_AVERIA = [
  'Sin conexión',
  'Rotura de Fibra',
  'Lentitud / Intermitencia',
  'Problema WiFi / Mesh',
  'ONT con falla física',
  'Cambio de equipo / traslado',
  'Otro',
];

const TRAMOS_HORARIOS = ['08:00 - 12:00', '12:00 - 16:00', '16:00 - 20:00'];

export const CrearTicketModal: React.FC<Props> = ({
  cliente,
  onClose,
  onCreated,
}) => {
  const [areaDestino, setAreaDestino] = useState<AreaTicket>('AT');
  const [tipoDerivacion, setTipoDerivacion] = useState<TipoDerivacionOnt>('LOS_ROJO');
  const [medio, setMedio] = useState('Teléfono ATC');
  const [tipoAveria, setTipoAveria] = useState('Sin conexión');
  const [motivo, setMotivo] = useState('');
  const [telefonoContacto, setTelefonoContacto] = useState(
    cliente.telefono || cliente.telefono_alternativo || ''
  );
  const [obsAtc, setObsAtc] = useState('');
  const [fechaProgramacion, setFechaProgramacion] = useState('');
  const [tramo, setTramo] = useState(TRAMOS_HORARIOS[0]);
  const [forzarNoVigente, setForzarNoVigente] = useState(false);
  const [permitirReiterativo, setPermitirReiterativo] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [guardando, setGuardando] = useState(false);

  const esNoVigente = cliente.estado_servicio !== 'VIGENTE';
  const tieneTicketActivo = Number(cliente.tickets_activos_count || 0) > 0;

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (esNoVigente && !forzarNoVigente) {
      setErrorMsg(`El servicio está en ${cliente.estado_servicio}. Marque la confirmación para continuar.`);
      return;
    }
    if (tieneTicketActivo && !permitirReiterativo) {
      setErrorMsg('El cliente tiene un ticket activo. Confirme si desea registrar un ticket reiterativo.');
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
        area_destino: areaDestino,
        tipo_derivacion: tipoDerivacion,
        medio,
        tipo_averia: tipoAveria,
        motivo: motivo.trim() || tipoAveria,
        telefono_contacto: telefonoContacto.trim(),
        obs_atc: obsAtc.trim(),
        fecha_programacion: areaDestino === 'VT' ? fechaProgramacion || undefined : undefined,
        tramo: areaDestino === 'VT' && fechaProgramacion ? tramo : undefined,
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
        className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]"
      >
        <div className="px-6 py-4 bg-pf-red text-white flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-base font-bold">Crear Ticket de Avería</h2>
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
          {/* Ficha del cliente */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-slate-900 text-sm">{cliente.nom_cliente}</span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold ${claseBadgeEstadoServicio(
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
            <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <b>Evento masivo registrado:</b> {cliente.evento_masivo}
              </div>
            </div>
          )}

          {esNoVigente && (
            <label className="flex items-start gap-2 p-3 rounded-xl bg-pf-red/5 border border-pf-red/20 text-pf-red cursor-pointer">
              <input
                type="checkbox"
                checked={forzarNoVigente}
                onChange={(e) => setForzarNoVigente(e.target.checked)}
                className="accent-[#D80319] mt-0.5 cursor-pointer"
              />
              <span>
                El cliente figura en estado <b>{cliente.estado_servicio}</b>. Confirmo que deseo crear el ticket igualmente.
              </span>
            </label>
          )}

          {tieneTicketActivo && (
            <label className="flex items-start gap-2 p-3 rounded-xl bg-pf-yellow/15 border border-pf-yellow/40 text-slate-900 cursor-pointer">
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

          {/* Area destino */}
          <div className="space-y-1.5">
            <label className="block text-[11px] font-bold uppercase tracking-[0.04em] text-slate-500">
              Área destino (correlativo automático)
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setAreaDestino('AT')}
                className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                  areaDestino === 'AT'
                    ? 'border-pf-red bg-pf-red/[0.04] ring-1 ring-pf-red'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-2 font-bold text-slate-900">
                  <Headphones className={`w-4 h-4 ${areaDestino === 'AT' ? 'text-pf-red' : 'text-slate-400'}`} />
                  AT — 1.ª Línea
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Atención Tecnológica · genera <span className="font-mono font-semibold">AT-XXXX</span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setAreaDestino('VT')}
                className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                  areaDestino === 'VT'
                    ? 'border-pf-red bg-pf-red/[0.04] ring-1 ring-pf-red'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-2 font-bold text-slate-900">
                  <Wrench className={`w-4 h-4 ${areaDestino === 'VT' ? 'text-pf-red' : 'text-slate-400'}`} />
                  VT — 2.ª Línea
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Visita Técnica · genera <span className="font-mono font-semibold">VT-XXXX</span>
                </div>
              </button>
            </div>
          </div>

          {/* Derivacion ONT */}
          <div className="space-y-1.5">
            <label className="block text-[11px] font-bold uppercase tracking-[0.04em] text-slate-500">
              Derivación / Estado ONT
            </label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setTipoDerivacion('LOS_ROJO')}
                className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border font-semibold transition cursor-pointer ${
                  tipoDerivacion === 'LOS_ROJO'
                    ? 'border-pf-red bg-pf-red text-white'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Radio className="w-3.5 h-3.5" />
                Los.Rojo
              </button>
              <button
                type="button"
                onClick={() => setTipoDerivacion('LOS_VERDE')}
                className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border font-semibold transition cursor-pointer ${
                  tipoDerivacion === 'LOS_VERDE'
                    ? 'border-emerald-600 bg-emerald-600 text-white'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Wifi className="w-3.5 h-3.5" />
                Los.Verde
              </button>
              <button
                type="button"
                onClick={() => setTipoDerivacion('OTRO')}
                className={`py-2.5 px-3 rounded-xl border font-semibold transition cursor-pointer ${
                  tipoDerivacion === 'OTRO'
                    ? 'border-slate-800 bg-slate-800 text-white'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                Otro
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Tipo de avería</label>
              <select
                value={tipoAveria}
                onChange={(e) => setTipoAveria(e.target.value)}
                className="pf-input w-full px-3 py-2 text-xs text-slate-900"
              >
                {TIPOS_AVERIA.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-600 mb-1">Canal / Medio</label>
              <input
                type="text"
                value={medio}
                onChange={(e) => setMedio(e.target.value)}
                placeholder="Teléfono, WhatsApp, etc."
                className="pf-input w-full px-3 py-2 text-xs text-slate-900"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-600 mb-1">Motivo específico</label>
              <input
                type="text"
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                placeholder="Ej: Fibra cortada en poste exterior"
                className="pf-input w-full px-3 py-2 text-xs text-slate-900"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-600 mb-1">Teléfono de contacto</label>
              <input
                type="text"
                value={telefonoContacto}
                onChange={(e) => setTelefonoContacto(e.target.value)}
                placeholder="999999999"
                className="pf-input w-full px-3 py-2 text-xs font-mono text-slate-900"
              />
            </div>
          </div>

          {areaDestino === 'VT' && (
            <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200/80">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  Fecha sugerida VT (opcional)
                </label>
                <input
                  type="date"
                  value={fechaProgramacion}
                  onChange={(e) => setFechaProgramacion(e.target.value)}
                  className="pf-input w-full px-3 py-2 text-xs font-mono text-slate-900"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Tramo horario</label>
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
          )}

          <div>
            <label className="block font-semibold text-slate-600 mb-1">Observación ATC</label>
            <textarea
              rows={3}
              required
              value={obsAtc}
              onChange={(e) => setObsAtc(e.target.value)}
              placeholder="Describa las validaciones previas (luz LOS, reinicio de ONT, masivo, referencia del cliente)..."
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
            disabled={guardando}
            className="pf-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {guardando ? 'Generando...' : `Crear Ticket ${areaDestino}`}
          </button>
        </div>
      </form>
    </div>
  );
};
