// Etiqueta: Modal SaaS para programar multiples pedidos aprobados en una sola accion
import React, { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Calendar, CalendarPlus, Clock, Layers, MessageSquare, X } from 'lucide-react';
import type { ClienteUnico } from '../types/cliente.types';
import { apiClient } from '../../../lib/apiClient';

interface Props {
  clientes: ClienteUnico[];
  onClose: () => void;
  onSuccess: () => void;
}

interface RespuestaLote {
  total_programados: number;
  total_bloqueados: number;
  bloqueados: { pedido: string; motivo: string }[];
}

const TRAMOS_HORARIOS = ['08:00 - 12:00', '12:00 - 16:00', '16:00 - 20:00'];

const obtenerHoyLocal = (): string => new Date().toLocaleDateString('en-CA');

export const ProgramarLoteModal: React.FC<Props> = ({ clientes, onClose, onSuccess }) => {
  const queryClient = useQueryClient();
  const hoy = obtenerHoyLocal();

  const [fechaGestion, setFechaGestion] = useState(hoy);
  const [tramo, setTramo] = useState('08:00 - 12:00');
  const [comentario, setComentario] = useState('');
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    setFechaGestion(hoy);
    setTramo('08:00 - 12:00');
    setComentario('');
  }, [clientes, hoy]);

  if (clientes.length === 0) return null;

  const confirmarLote = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnviando(true);
    try {
      const { data } = await apiClient.post<RespuestaLote>('/operaciones/programar-lote', {
        pedidos: clientes.map((c) => c.valida_cod_pedido),
        fecha_gestion: fechaGestion,
        tramo_atencion: tramo,
        comentario_programacion: comentario,
      });

      for (const c of clientes) {
        await queryClient.invalidateQueries({
          queryKey: ['cliente-historial', c.valida_cod_pedido],
        });
      }

      onSuccess();
      onClose();

      if (data.total_bloqueados > 0) {
        const detalle = data.bloqueados
          .map((b) => `#${b.pedido}: ${b.motivo}`)
          .join('\n');
        alert(
          `Programados: ${data.total_programados} · Omitidos: ${data.total_bloqueados}\n\n${detalle}`
        );
      }
    } catch (err) {
      alert((err as Error).message);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-slate-950/45 backdrop-blur-[2px] flex items-center justify-center z-50 p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl shadow-2xl border border-slate-200/80 w-full max-w-xl overflow-hidden flex flex-col pf-fade-in"
      >
        <div className="border-b border-slate-200/80">
          <div className="h-1.5 w-full bg-pf-red" />
          <div className="px-6 py-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="text-lg font-bold text-slate-900">Programar Lote</span>
              <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-full bg-pf-red/10 text-pf-red">
                {clientes.length} {clientes.length === 1 ? 'pedido' : 'pedidos'}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <form onSubmit={confirmarLote} className="p-6 space-y-4 text-sm">
          <div className="bg-slate-50 rounded-xl p-3 border border-slate-200/80 max-h-36 overflow-y-auto space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              <Layers className="w-3.5 h-3.5 text-pf-red" /> Pedidos seleccionados
            </div>
            <div className="flex flex-wrap gap-1.5">
              {clientes.map((c) => (
                <span
                  key={c.valida_cod_pedido}
                  className="inline-flex items-center gap-1.5 text-xs bg-white px-2.5 py-1 rounded-lg border border-slate-200"
                >
                  <b className="font-mono text-slate-900">#{c.valida_cod_pedido}</b>
                  <span className="text-slate-500 truncate max-w-[140px]">{c.nom_cliente}</span>
                </span>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5 flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-pf-red" /> Fecha de Visita *
              </label>
              <input
                type="date"
                required
                value={fechaGestion}
                onChange={(e) => setFechaGestion(e.target.value)}
                className="pf-input w-full px-3.5 py-2 text-xs font-mono font-semibold text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5 flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-pf-red" /> Tramo Horario *
              </label>
              <select
                value={tramo}
                onChange={(e) => setTramo(e.target.value)}
                className="pf-input w-full px-3 py-2 text-xs font-semibold text-slate-900"
              >
                {TRAMOS_HORARIOS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5 flex items-center gap-1.5">
              <MessageSquare className="w-4 h-4 text-pf-red" /> Nota para el lote
            </label>
            <textarea
              rows={3}
              placeholder="Indicación común para estos pedidos..."
              value={comentario}
              onChange={(e) => setComentario(e.target.value)}
              className="pf-input w-full px-3.5 py-2 text-xs text-slate-900"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="pf-btn-secondary px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={enviando}
              className="pf-btn-primary inline-flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-semibold disabled:opacity-50 cursor-pointer"
            >
              <CalendarPlus className="w-4 h-4" />
              {enviando ? 'Programando...' : `Programar ${clientes.length} pedidos`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};