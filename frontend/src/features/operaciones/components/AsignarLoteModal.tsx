// Etiqueta: Modal SaaS para asignar Partner/Cuadrilla o actualizar Estado en lote en Operaciones
import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Layers, Save, Users, X } from 'lucide-react';
import type { OrdenOperacion } from '../types/operacion.types';
import type { CatalogoEstado } from '../../configuracion/types/configuracion.types';
import { apiClient } from '../../../lib/apiClient';

interface CuadrillaItem {
  cuadrilla: string;
  partner: string;
  id_user: string;
  nombre_tecnico: string;
}

interface RespuestaAsignarLote {
  total_actualizados: number;
  total_omitidos: number;
  omitidos: { orden: string; motivo: string }[];
}

interface Props {
  idsSeleccionados: string[];
  ordenesVisibles: OrdenOperacion[];
  catalogoEstados: CatalogoEstado[];
  onClose: () => void;
  onSuccess: () => void;
}

export const AsignarLoteModal: React.FC<Props> = ({
  idsSeleccionados,
  ordenesVisibles,
  catalogoEstados,
  onClose,
  onSuccess,
}) => {
  const queryClient = useQueryClient();
  const [partner, setPartner] = useState('');
  const [cuadrilla, setCuadrilla] = useState('');
  const [estado, setEstado] = useState('');
  const [subEstado, setSubEstado] = useState('');
  const [motivo, setMotivo] = useState('');
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    setPartner('');
    setCuadrilla('');
    setEstado('');
    setSubEstado('');
    setMotivo('');
  }, [idsSeleccionados]);

  const { data: catalogoDespacho } = useQuery({
    queryKey: ['catalogo-despacho-lote'],
    queryFn: async () => {
      const { data } = await apiClient.get<{
        partners?: string[];
        cuadrillas?: CuadrillaItem[];
      }>('/usuarios/catalogo');
      return {
        partners: data.partners || [],
        cuadrillas: data.cuadrillas || [],
      };
    },
    staleTime: 5 * 60_000,
  });

  if (idsSeleccionados.length === 0) return null;

  const partners = catalogoDespacho?.partners || [];
  const cuadrillasFiltradas = (catalogoDespacho?.cuadrillas || []).filter(
    (c) => c.partner.toUpperCase() === partner.toUpperCase()
  );

  const estadosPadre = Array.from(new Set(catalogoEstados.map((c) => c.estado)));
  const subEstadosDisponibles = catalogoEstados.filter((c) => c.estado === estado);

  const mapaOrdenes = new Map(ordenesVisibles.map((o) => [o.IDoperacion, o]));

  const confirmarLote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partner && !estado) {
      alert('Selecciona un Partner/Cuadrilla o un Estado para aplicar al lote.');
      return;
    }
    if (partner && !cuadrilla) {
      alert('Selecciona la Cuadrilla correspondiente al Partner elegido.');
      return;
    }

    setEnviando(true);
    try {
      const tecnicoMatch = cuadrillasFiltradas.find((c) => c.cuadrilla === cuadrilla);
      const { data } = await apiClient.post<RespuestaAsignarLote>('/operaciones/asignar-lote', {
        ordenes: idsSeleccionados,
        Partner: partner || null,
        Cuadrilla: cuadrilla || null,
        id_tecnico: tecnicoMatch?.id_user || null,
        Estado: estado || null,
        SubEstado: estado ? subEstado || null : null,
        Motivo: motivo || null,
      });

      await queryClient.invalidateQueries({ queryKey: ['sidebar-resumen'] });
      onSuccess();
      onClose();

      if (data.total_omitidos > 0) {
        const detalle = data.omitidos.map((b) => `${b.orden}: ${b.motivo}`).join('\n');
        alert(
          `Actualizadas: ${data.total_actualizados} · Omitidas: ${data.total_omitidos}\n\n${detalle}`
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
              <Users className="w-4 h-4 text-pf-red"/>
              <span className="text-lg font-bold text-slate-900">Gestionar Lote</span>
              <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-full bg-pf-red/10 text-pf-red">
                {idsSeleccionados.length}{' '}
                {idsSeleccionados.length === 1 ? 'orden' : 'órdenes'}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
            >
              <X className="w-4 h-4"/>
            </button>
          </div>
        </div>

        <form onSubmit={confirmarLote} className="p-6 space-y-4 text-xs">
          <div className="bg-slate-50 rounded-xl p-3 border border-slate-200/80 max-h-32 overflow-y-auto space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              <Layers className="w-3.5 h-3.5 text-pf-red"/> Órdenes seleccionadas
            </div>
            <div className="flex flex-wrap gap-1.5">
              {idsSeleccionados.map((idOp) => {
                const ord = mapaOrdenes.get(idOp);
                return (
                  <span
                    key={idOp}
                    className="inline-flex items-center gap-1.5 text-xs bg-white px-2.5 py-1 rounded-lg border border-slate-200"
                  >
                    <b className="font-mono text-slate-900">
                      #{ord?.valida_cod_pedido || idOp}
                    </b>
                    {ord?.nom_cliente && (
                      <span className="text-slate-500 truncate max-w-[130px]">
                        {ord.nom_cliente}
                      </span>
                    )}
                  </span>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Partner
              </label>
              <select
                value={partner}
                onChange={(e) => {
                  const nuevoPartner = e.target.value;
                  setPartner(nuevoPartner);
                  const prim = (catalogoDespacho?.cuadrillas || []).find(
                    (c) => c.partner.toUpperCase() === nuevoPartner.toUpperCase()
                  );
                  setCuadrilla(prim?.cuadrilla || '');
                }}
                className="pf-input w-full px-3 py-2 text-xs font-semibold text-slate-900"
              >
                <option value="">Sin cambios</option>
                {partners.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Cuadrilla
              </label>
              <select
                value={cuadrilla}
                disabled={!partner}
                onChange={(e) => setCuadrilla(e.target.value)}
                className="pf-input w-full px-3 py-2 text-xs font-semibold text-slate-900 disabled:bg-slate-50 disabled:text-slate-400"
              >
                <option value="">Seleccionar cuadrilla...</option>
                {cuadrillasFiltradas.map((c) => (
                  <option key={`${c.partner}-${c.cuadrilla}`} value={c.cuadrilla}>
                    {c.cuadrilla} — {c.nombre_tecnico}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Estado
              </label>
              <select
                value={estado}
                onChange={(e) => {
                  const est = e.target.value;
                  setEstado(est);
                  const primerSub = catalogoEstados.find((c) => c.estado === est);
                  setSubEstado(primerSub?.subestado || '');
                }}
                className="pf-input w-full px-3 py-2 text-xs font-semibold text-slate-900"
              >
                <option value="">Automático / Sin cambio</option>
                {estadosPadre.map((est) => (
                  <option key={est} value={est}>
                    {est}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                SubEstado
              </label>
              <select
                value={subEstado}
                disabled={!estado}
                onChange={(e) => setSubEstado(e.target.value)}
                className="pf-input w-full px-3 py-2 text-xs font-medium text-slate-800 disabled:bg-slate-50 disabled:text-slate-400"
              >
                <option value="">Automático</option>
                {subEstadosDisponibles.map((item) => (
                  <option key={item.id_catalogo} value={item.subestado}>
                    {item.subestado}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Nota / Motivo
            </label>
            <textarea
              rows={2}
              placeholder="Sustento común opcional..."
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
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
              <Save className="w-3.5 h-3.5"/>
              {enviando ? 'Aplicando...' : `Aplicar a ${idsSeleccionados.length} órdenes`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};