// Etiqueta: Tabla de tickets AT/VT/ATC homologando el layout de Operaciones para VT
import React, { useMemo } from 'react';
import { ChevronRight, Lock } from 'lucide-react';
import { ColumnaFiltroHeader } from '../../clientes/components/ColumnaFiltroHeader';
import {
  claseBadgeDerivacion,
  claseBadgeEstadoTicket,
  etiquetaDerivacionOnt,
  type TicketItem,
} from '../types/ticket.types';

interface Props {
  modo?: 'ATC' | 'AT' | 'VT';
  tickets: TicketItem[];
  mostrarFiltroArea: boolean;
  filtroArea: string;
  onAreaChange: (val: string) => void;
  filtroDerivacion: string;
  onDerivacionChange: (val: string) => void;
  filtroDistrito: string;
  onDistritoChange: (val: string) => void;
  distritos: string[];
  filtroEstado: string;
  onEstadoChange: (val: string) => void;
  estadosDisponibles?: string[];
  onSelectTicket: (ticket: TicketItem) => void;
}

const OPCIONES_AREA = [
  { value: 'AT', label: 'AT (1ra Línea)' },
  { value: 'VT', label: 'VT (2da Línea)' },
];

const OPCIONES_DERIVACION = [
  { value: 'LOS_ROJO', label: 'Los.Rojo' },
  { value: 'LOS_VERDE', label: 'Los.Verde' },
  { value: 'OTRO', label: 'Otro' },
];

const ESTADOS_BASE = [
  'PENDIENTE',
  'EN_ATENCION',
  'PROGRAMADO',
  'REPROGRAMA',
  'ESCALADO',
  'AUSENTE',
  'FINALIZADO',
  'CANCELADO',
];

const ESTADOS_CERRADOS = new Set([
  'FINALIZADO',
  'ESCALADO',
  'CANCELADO',
  'SIN FACILIDADES TÉCNICAS',
  'INASISTENCIA',
]);

export const TicketsTable: React.FC<Props> = ({
  modo,
  tickets,
  mostrarFiltroArea,
  filtroArea,
  onAreaChange,
  filtroDerivacion,
  onDerivacionChange,
  filtroDistrito,
  onDistritoChange,
  distritos,
  filtroEstado,
  onEstadoChange,
  estadosDisponibles,
  onSelectTicket,
}) => {
  const esVt = modo === 'VT';

  const opcionesDistrito = useMemo(
    () => distritos.map((d) => ({ value: d, label: d })),
    [distritos]
  );

  const opcionesEstado = useMemo(() => {
    const lista =
      estadosDisponibles && estadosDisponibles.length > 0
        ? Array.from(new Set(['PENDIENTE', ...estadosDisponibles]))
        : ESTADOS_BASE;
    return lista.map((e) => ({ value: e, label: e.replace(/_/g, ' ') }));
  }, [estadosDisponibles]);

  if (esVt) {
    return (
      <div className="pf-card overflow-x-auto">
        <table className="w-full text-left border-collapse text-[12.5px]">
          <thead>
            <tr className="border-b border-slate-200/80 text-[10.5px] font-semibold uppercase tracking-[0.04em] text-slate-500 bg-slate-50/80">
              <th className="py-3 px-2.5 xl:px-3 whitespace-nowrap">Ticket / Pedido</th>
              <th className="py-3 px-2.5 xl:px-3 whitespace-nowrap">Fecha / Tramo</th>
              <th className="py-3 px-2.5 xl:px-3 whitespace-nowrap">Cliente / DNI</th>
              <th className="py-3 px-2.5 xl:px-3 whitespace-nowrap">
                <ColumnaFiltroHeader
                  titulo="Distrito"
                  valor={filtroDistrito}
                  opciones={opcionesDistrito}
                  onChange={onDistritoChange}
                />
              </th>
              <th className="py-3 px-2.5 xl:px-3 whitespace-nowrap">
                <ColumnaFiltroHeader
                  titulo="Avería / ONT"
                  valor={filtroDerivacion}
                  opciones={OPCIONES_DERIVACION}
                  onChange={onDerivacionChange}
                />
              </th>
              <th className="py-3 px-2.5 xl:px-3 whitespace-nowrap">Cuadrilla / Partner</th>
              <th className="py-3 px-2.5 xl:px-3 whitespace-nowrap">CTO</th>
              <th className="py-3 px-2.5 xl:px-3 whitespace-nowrap">
                <ColumnaFiltroHeader
                  titulo="Estado"
                  valor={filtroEstado}
                  opciones={opcionesEstado}
                  onChange={onEstadoChange}
                />
              </th>
              <th className="py-3 pl-2 pr-3 text-right whitespace-nowrap">Detalle</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {tickets.length === 0 && (
              <tr>
                <td colSpan={9} className="py-14 text-center text-xs text-slate-400">
                  No hay visitas técnicas registradas para los filtros seleccionados.
                </td>
              </tr>
            )}
            {tickets.map((t) => {
              const badgeEst = claseBadgeEstadoTicket(t.estado);
              const cerrada = ESTADOS_CERRADOS.has((t.estado || '').toUpperCase());
              const dt = (t.datos_tecnicos || {}) as Record<string, unknown>;
              const ctoUso = String(dt.cto_uso || dt.CTO || '').trim();
              const puerto = String(dt.puerto || dt.puerto_utilizado || '').trim();

              return (
                <tr
                  key={t.id_ticket}
                  onClick={() => onSelectTicket(t)}
                  className="hover:bg-slate-50/90 transition-colors cursor-pointer group"
                >
                  <td className="py-3 px-2.5 xl:px-3 whitespace-nowrap space-y-0.5">
                    <div className="font-mono font-bold text-slate-900 tracking-[0.02em]">
                      {t.codigo_ticket}
                    </div>
                    <div className="text-[10.5px] font-mono text-slate-400">
                      {t.codigo_caso} · #{t.cod_pedido}
                    </div>
                  </td>

                  <td className="py-3 px-2.5 xl:px-3 whitespace-nowrap tabular-nums space-y-0.5">
                    <div className="font-mono font-semibold text-slate-800 text-[11.5px] tracking-[0.02em]">
                      {t.fecha_programacion ? t.fecha_programacion.slice(0, 10) : '—'}
                    </div>
                    <div className="text-[10.5px] text-slate-400">{t.tramo || 'Sin tramo'}</div>
                  </td>

                  <td className="py-3 px-2.5 xl:px-3 min-w-[155px] max-w-[195px] space-y-0.5">
                    <div
                      className="text-[12.5px] font-semibold text-slate-900 leading-snug line-clamp-2"
                      title={t.nom_cliente}
                    >
                      {t.nom_cliente}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 truncate">
                      {t.dni_cliente || '—'}
                      {t.telefono_contacto ? ` · ${t.telefono_contacto}` : ''}
                    </div>
                  </td>

                  <td className="py-3 px-2.5 xl:px-3 max-w-[130px] space-y-0.5">
                    <div
                      className="text-xs font-semibold text-slate-700 truncate"
                      title={t.distrito || ''}
                    >
                      {t.distrito || '—'}
                    </div>
                    {t.zona && (
                      <div className="text-[10px] font-semibold text-slate-400 truncate">
                        {t.zona}
                      </div>
                    )}
                  </td>

                  <td className="py-3 px-2.5 xl:px-3 min-w-[135px] max-w-[190px] space-y-1">
                    <div
                      className="text-[11.5px] font-medium text-slate-800 truncate"
                      title={[t.tipo_averia, t.motivo].filter(Boolean).join(' · ')}
                    >
                      {t.tipo_averia || t.motivo || '—'}
                    </div>
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold leading-none ${claseBadgeDerivacion(
                        t.tipo_derivacion
                      )}`}
                    >
                      {etiquetaDerivacionOnt(t.tipo_derivacion)}
                    </span>
                  </td>

                  <td className="py-3 px-2.5 xl:px-3 max-w-[145px] space-y-0.5">
                    <div
                      className="font-semibold text-slate-800 text-[11.5px] truncate"
                      title={t.cuadrilla || 'SIN CUADRILLA'}
                    >
                      {t.cuadrilla || 'SIN CUADRILLA'}
                    </div>
                    <div
                      className="text-[11px] text-slate-500 truncate"
                      title={t.partner || 'Sin partner'}
                    >
                      {t.partner || 'Sin partner'}
                    </div>
                  </td>

                  <td className="py-3 px-2.5 xl:px-3 whitespace-nowrap text-[11.5px] font-mono font-semibold text-slate-700 tracking-[0.02em]">
                    {ctoUso || '—'}
                    {puerto ? ` (P${puerto})` : ''}
                  </td>

                  <td className="py-3 px-2.5 xl:px-3 whitespace-nowrap max-w-[155px] space-y-1">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold leading-none ${badgeEst.pill}`}
                    >
                      {cerrada && <Lock className="w-3 h-3" />}
                      {t.estado.replace('_', ' ')}
                    </span>
                    {t.subestado && (
                      <div
                        className="text-[10.5px] text-slate-400 max-w-[145px] truncate"
                        title={t.subestado}
                      >
                        {t.subestado}
                      </div>
                    )}
                  </td>

                  <td className="py-3 pl-2 pr-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      className="p-1.5 text-slate-400 group-hover:text-pf-red group-hover:translate-x-0.5 transition cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div className="pf-card overflow-x-auto">
      <table className="w-full text-left border-collapse text-[12.5px]">
        <thead>
          <tr className="border-b border-slate-200/80 text-[10.5px] font-semibold uppercase tracking-[0.04em] text-slate-500 bg-slate-50/80">
            <th className="py-3 px-2.5 xl:px-3 whitespace-nowrap">Ticket / Caso</th>
            {mostrarFiltroArea && (
              <th className="py-3 px-2.5 xl:px-3 whitespace-nowrap">
                <ColumnaFiltroHeader
                  titulo="Área"
                  valor={filtroArea}
                  opciones={OPCIONES_AREA}
                  onChange={onAreaChange}
                />
              </th>
            )}
            <th className="py-3 px-2.5 xl:px-3 whitespace-nowrap">Cliente / DNI</th>
            <th className="py-3 px-2.5 xl:px-3 whitespace-nowrap">
              <ColumnaFiltroHeader
                titulo="Distrito"
                valor={filtroDistrito}
                opciones={opcionesDistrito}
                onChange={onDistritoChange}
              />
            </th>
            <th className="py-3 px-2.5 xl:px-3 whitespace-nowrap">
              <ColumnaFiltroHeader
                titulo="ONT"
                valor={filtroDerivacion}
                opciones={OPCIONES_DERIVACION}
                onChange={onDerivacionChange}
              />
            </th>
            <th className="py-3 px-2.5 xl:px-3 whitespace-nowrap">Avería / Motivo</th>
            <th className="py-3 px-2.5 xl:px-3 whitespace-nowrap">
              <ColumnaFiltroHeader
                titulo="Estado"
                valor={filtroEstado}
                opciones={opcionesEstado}
                onChange={onEstadoChange}
              />
            </th>
            <th className="py-3 px-2.5 xl:px-3 whitespace-nowrap">Responsable</th>
            <th className="py-3 pl-2 pr-3 text-right whitespace-nowrap">Acción</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {tickets.length === 0 && (
            <tr>
              <td
                colSpan={mostrarFiltroArea ? 9 : 8}
                className="py-14 text-center text-xs text-slate-400"
              >
                No hay tickets registrados para los filtros seleccionados.
              </td>
            </tr>
          )}
          {tickets.map((t) => {
            const badgeEst = claseBadgeEstadoTicket(t.estado);
            const responsablePrincipal =
              t.area_actual === 'VT'
                ? t.cuadrilla || t.partner || 'Sin cuadrilla'
                : t.asesor_area_nombre || 'Sin asignar';
            const responsableSec =
              t.area_actual === 'VT' && t.fecha_programacion
                ? `${t.fecha_programacion.slice(0, 10)}${t.tramo ? ` · ${t.tramo}` : ''}`
                : t.created_at?.slice(0, 16).replace('T', ' ');

            return (
              <tr
                key={t.id_ticket}
                onClick={() => onSelectTicket(t)}
                className="hover:bg-slate-50/90 transition-colors cursor-pointer group"
              >
                <td className="py-3 px-2.5 xl:px-3 whitespace-nowrap space-y-0.5">
                  <div className="font-mono font-bold text-slate-900 tracking-[0.02em]">
                    {t.codigo_ticket}
                  </div>
                  <div className="text-[10.5px] font-mono text-slate-400">
                    {t.codigo_caso} · #{t.cod_pedido}
                  </div>
                </td>

                {mostrarFiltroArea && (
                  <td className="py-3 px-2.5 xl:px-3 whitespace-nowrap">
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-md text-[10.5px] font-bold ${
                        t.area_actual === 'VT'
                          ? 'bg-pf-red/10 text-pf-red'
                          : 'bg-pf-yellow/25 text-slate-900'
                      }`}
                    >
                      {t.area_actual}
                    </span>
                  </td>
                )}

                <td className="py-3 px-2.5 xl:px-3 min-w-[155px] max-w-[195px] space-y-0.5">
                  <div
                    className="font-semibold text-slate-900 leading-snug line-clamp-1"
                    title={t.nom_cliente}
                  >
                    {t.nom_cliente}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 truncate">
                    {t.dni_cliente || '—'}
                    {t.telefono_contacto ? ` · ${t.telefono_contacto}` : ''}
                  </div>
                </td>

                <td className="py-3 px-2.5 xl:px-3 max-w-[130px] space-y-0.5">
                  <div className="text-xs font-semibold text-slate-700 truncate" title={t.distrito || ''}>
                    {t.distrito || '—'}
                  </div>
                  {t.zona && (
                    <div className="text-[10px] font-semibold text-slate-400 truncate">{t.zona}</div>
                  )}
                </td>

                <td className="py-3 px-2.5 xl:px-3 whitespace-nowrap">
                  <span
                    className={`inline-flex px-2 py-0.5 rounded-full text-[10.5px] font-semibold leading-none ${claseBadgeDerivacion(
                      t.tipo_derivacion
                    )}`}
                  >
                    {etiquetaDerivacionOnt(t.tipo_derivacion)}
                  </span>
                </td>

                <td className="py-3 px-2.5 xl:px-3 min-w-[135px] max-w-[190px] space-y-0.5">
                  <div
                    className="text-xs font-medium text-slate-800 truncate"
                    title={t.tipo_averia || ''}
                  >
                    {t.tipo_averia || '—'}
                  </div>
                  {t.motivo && (
                    <div className="text-[10.5px] text-slate-400 truncate" title={t.motivo}>
                      {t.motivo}
                    </div>
                  )}
                </td>

                <td className="py-3 px-2.5 xl:px-3 whitespace-nowrap space-y-0.5">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold leading-none ${badgeEst.pill}`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${badgeEst.dot}`} />
                    {t.estado.replace('_', ' ')}
                  </span>
                  {t.subestado && (
                    <div className="text-[10px] text-slate-400 max-w-[140px] truncate" title={t.subestado}>
                      {t.subestado}
                    </div>
                  )}
                </td>

                <td className="py-3 px-2.5 xl:px-3 max-w-[155px] space-y-0.5">
                  <div className="text-xs font-semibold text-slate-700 truncate" title={responsablePrincipal}>
                    {responsablePrincipal}
                  </div>
                  <div className="text-[10.5px] font-mono text-slate-400 truncate">
                    {responsableSec}
                  </div>
                </td>

                <td className="py-3 pl-2 pr-3 text-right whitespace-nowrap">
                  <span className="inline-flex items-center gap-0.5 text-[11.5px] font-semibold text-slate-500 group-hover:text-pf-red transition">
                    Gestionar
                    <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition" />
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};
