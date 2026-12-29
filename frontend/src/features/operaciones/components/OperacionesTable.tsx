// Etiqueta: Tabla homologada de Operaciones con seleccion multiple y filtros en cabeceras
import React, { useMemo } from 'react';
import { ChevronRight, Lock } from 'lucide-react';
import type { OrdenOperacion } from '../types/operacion.types';
import type { CatalogoEstado } from '../../configuracion/types/configuracion.types';
import { esOrdenCerrada, obtenerDatosCto, obtenerDatosEquipos } from '../utils/operacionJson';
import { ColumnaFiltroHeader } from '../../clientes/components/ColumnaFiltroHeader';
import { coincideFiltroMulti } from '../../../utils/filtroMulti';

const ui = { ColumnaFiltroHeader };

const OPCIONES_MESH_OP = [
  { value: 'SIN MESH', label: 'SIN MESH' },
  { value: 'MESH', label: 'MESH' },
  { value: 'MESH CABLEADO', label: 'MESH CABLEADO' },
];

interface Props {
  ordenes: OrdenOperacion[];
  catalogoEstados: CatalogoEstado[];
  filtroDistrito: string;
  onDistritoChange: (val: string) => void;
  distritos: string[];
  filtroCuadrilla: string;
  onCuadrillaChange: (val: string) => void;
  cuadrillas: string[];
  filtroMesh: string;
  onMeshChange: (val: string) => void;
  filtroEstado: string;
  onEstadoChange: (val: string) => void;
  estadosDisponibles: string[];
  seleccionados: string[];
  onToggleSeleccion: (idOp: string, shiftKey?: boolean, rangoIds?: string[]) => void;
  onToggleTodosSeleccion: (ids: string[]) => void;
  onSelectOrden: (orden: OrdenOperacion) => void;
}

const badgeEstadoClase = (estado: string) => {
  const est = (estado || '').toUpperCase();
  if (est === 'FINALIZADO') return 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80';
  if (
    est === 'PROGRAMADO' ||
    est === 'EN CAMINO' ||
    est === 'EN PROCESO' ||
    est === 'REPROGRAMA' ||
    est === 'REGESTION' ||
    est === 'RESCATE' ||
    est === 'AUSENTE'
  ) {
    return 'bg-pf-yellow/20 text-slate-900 ring-1 ring-pf-yellow/40';
  }
  if (
    est === 'CANCELADO' ||
    est === 'SIN FACILIDADES TÉCNICAS' ||
    est === 'INASISTENCIA'
  ) {
    return 'bg-pf-red/10 text-pf-red ring-1 ring-pf-red/20';
  }
  return 'bg-slate-100 text-slate-600';
};

export const OperacionesTable: React.FC<Props> = ({
  ordenes,
  catalogoEstados,
  filtroDistrito,
  onDistritoChange,
  distritos,
  filtroCuadrilla,
  onCuadrillaChange,
  cuadrillas,
  filtroMesh,
  onMeshChange,
  filtroEstado,
  onEstadoChange,
  estadosDisponibles,
  seleccionados,
  onToggleSeleccion,
  onToggleTodosSeleccion,
  onSelectOrden,
}) => {
  const opcionesDistrito = useMemo(
    () => distritos.map((d) => ({ value: d, label: d })),
    [distritos]
  );

  const opcionesCuadrilla = useMemo(
    () => [
      { value: 'SIN_CUADRILLA', label: 'SIN CUADRILLA' },
      ...cuadrillas.map((c) => ({ value: c, label: c })),
    ],
    [cuadrillas]
  );

  const opcionesEstado = useMemo(
    () => estadosDisponibles.map((e) => ({ value: e, label: e })),
    [estadosDisponibles]
  );

  const ordenesVisibles = useMemo(
    () =>
      ordenes.filter((o) => {
        const eq = obtenerDatosEquipos(o);
        const mesh = o.Mesh_modo || eq.mesh_modo || 'SIN MESH';
        return coincideFiltroMulti(filtroMesh, mesh);
      }),
    [ordenes, filtroMesh]
  );

  const idsEditables = useMemo(
    () =>
      ordenesVisibles
        .filter((o) => !esOrdenCerrada(o, catalogoEstados))
        .map((o) => o.IDoperacion),
    [ordenesVisibles, catalogoEstados]
  );

  const todosMarcados =
    idsEditables.length > 0 && idsEditables.every((id) => seleccionados.includes(id));

  return (
    <div className="pf-card overflow-x-auto">
      <table className="w-full text-left border-collapse text-[12.5px]">
        <thead>
          <tr className="border-b border-slate-200/80 text-[10.5px] font-semibold uppercase tracking-[0.04em] text-slate-500 bg-slate-50/80">
            <th className="py-3 pl-3 pr-1.5 w-9 whitespace-nowrap">
              <input
                type="checkbox"
                checked={todosMarcados}
                onChange={(e) =>
                  onToggleTodosSeleccion(e.target.checked ? idsEditables : [])
                }
                className="accent-[#D80319] cursor-pointer"
              />
            </th>
            <th className="py-3 px-2.5 xl:px-3 whitespace-nowrap">Pedido / Visita</th>
            <th className="py-3 px-2.5 xl:px-3 whitespace-nowrap">Fecha / Tramo</th>
            <th className="py-3 px-2.5 xl:px-3 whitespace-nowrap">Cliente / DNI</th>
            <th className="py-3 px-2.5 xl:px-3 whitespace-nowrap">
              <ui.ColumnaFiltroHeader
                titulo="Distrito"
                valor={filtroDistrito}
                opciones={opcionesDistrito}
                onChange={onDistritoChange}
              />
            </th>
            <th className="py-3 px-2.5 xl:px-3 whitespace-nowrap">
              <ui.ColumnaFiltroHeader
                titulo="Plan / Mesh"
                valor={filtroMesh}
                opciones={OPCIONES_MESH_OP}
                onChange={onMeshChange}
              />
            </th>
            <th className="py-3 px-2.5 xl:px-3 whitespace-nowrap">
              <ui.ColumnaFiltroHeader
                titulo="Cuadrilla / Técnico"
                valor={filtroCuadrilla}
                opciones={opcionesCuadrilla}
                onChange={onCuadrillaChange}
              />
            </th>
            <th className="py-3 px-2.5 xl:px-3 whitespace-nowrap">CTO</th>
            <th className="py-3 px-2.5 xl:px-3 whitespace-nowrap">
              <ui.ColumnaFiltroHeader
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
          {ordenesVisibles.length === 0 && (
            <tr>
              <td colSpan={10} className="py-14 text-center text-xs font-medium text-slate-400">
                No se encontraron órdenes con los filtros seleccionados.
              </td>
            </tr>
          )}
          {ordenesVisibles.map((o) => {
            const cto = obtenerDatosCto(o);
            const eq = obtenerDatosEquipos(o);
            const fechaGest = o.Fecha_Gestion ? o.Fecha_Gestion.slice(0, 10) : '-';
            const mesh = o.Mesh_modo || eq.mesh_modo || 'SIN MESH';
            const cerrada = esOrdenCerrada(o, catalogoEstados);

            return (
              <tr
                key={o.IDoperacion}
                onClick={() => onSelectOrden(o)}
                className="hover:bg-slate-50/90 transition-colors cursor-pointer group"
              >
                <td
                  onClick={(e) => {
                    e.stopPropagation();
                    if (cerrada) return;
                    onToggleSeleccion(o.IDoperacion, e.shiftKey, idsEditables);
                  }}
                  title={
                    !cerrada
                      ? 'Clic para marcar · Shift + clic para marcar rango'
                      : undefined
                  }
                  className={`py-3 pl-3 pr-1.5 w-9 select-none ${
                    !cerrada ? 'cursor-pointer' : 'cursor-not-allowed'
                  }`}
                >
                  {!cerrada ? (
                    <input
                      type="checkbox"
                      checked={seleccionados.includes(o.IDoperacion)}
                      onChange={() => {}}
                      className="w-4 h-4 accent-[#D80319] cursor-pointer pointer-events-none rounded"
                    />
                  ) : (
                    <span className="inline-block w-4" />
                  )}
                </td>

                <td className="py-3 px-2.5 xl:px-3 whitespace-nowrap space-y-0.5">
                  <div className="flex items-center gap-1">
                    <span className="font-mono tabular-nums tracking-[0.02em] font-semibold text-slate-900">
                      {o.valida_cod_pedido}
                    </span>
                    <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600">
                      V{o.Conteo_Operaciones}
                    </span>
                  </div>
                  <div className="text-[10.5px] font-mono text-slate-400 tracking-[0.02em]">
                    {o.IDoperacion}
                  </div>
                </td>

                <td className="py-3 px-2.5 xl:px-3 whitespace-nowrap tabular-nums space-y-0.5">
                  <div className="font-mono font-semibold text-slate-800 text-[11.5px] tracking-[0.02em]">
                    {fechaGest}
                  </div>
                  <div className="text-[10.5px] text-slate-400">{o.Tramo_Atencio || '-'}</div>
                </td>

                <td className="py-3 px-2.5 xl:px-3 min-w-[155px] max-w-[195px] space-y-0.5">
                  <div
                    className="text-[12.5px] font-semibold text-slate-900 leading-snug tracking-[0.01em] line-clamp-2"
                    title={o.nom_cliente || ''}
                  >
                    {o.nom_cliente || '-'}
                  </div>
                  <div className="text-[11px] text-slate-500 font-mono tabular-nums tracking-[0.02em] truncate">
                    {o.dni_cliente || '-'}
                    {o.telefono ? ` · ${o.telefono}` : ''}
                  </div>
                </td>

                <td
                  className="py-3 px-2.5 xl:px-3 font-semibold text-slate-700 text-xs max-w-[120px] truncate tracking-[0.01em]"
                  title={o.Distrito || ''}
                >
                  {o.Distrito || '-'}
                </td>

                <td className="py-3 px-2.5 xl:px-3 min-w-[115px] max-w-[150px] space-y-1">
                  <div
                    className="text-[11.5px] font-medium text-slate-700 line-clamp-1 leading-snug"
                    title={o.Paquete || o.Campaña || ''}
                  >
                    {o.Paquete || o.Campaña || '-'}
                  </div>
                  <span
                    className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold tracking-[0.02em] leading-none ${
                      mesh === 'MESH CABLEADO'
                        ? 'bg-pf-yellow/20 text-slate-900'
                        : mesh === 'MESH'
                        ? 'bg-pf-red/10 text-pf-red'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {mesh}
                  </span>
                </td>

                <td className="py-3 px-2.5 xl:px-3 max-w-[145px] space-y-0.5">
                  <div
                    className="font-semibold text-slate-800 text-[11.5px] truncate"
                    title={o.Cuadrilla || 'SIN CUADRILLA'}
                  >
                    {o.Cuadrilla || 'SIN CUADRILLA'}
                  </div>
                  <div
                    className="text-[11px] text-slate-500 truncate"
                    title={o.nombre_tecnico?.trim() || o.Partner || 'Sin técnico'}
                  >
                    {o.nombre_tecnico?.trim() || o.Partner || 'Sin técnico'}
                  </div>
                </td>

                <td className="py-3 px-2.5 xl:px-3 whitespace-nowrap text-[11.5px] font-mono font-semibold text-slate-700 tracking-[0.02em]">
                  {cto.cto_uso || '—'}
                  {cto.puerto_utilizado ? ` (P${cto.puerto_utilizado})` : ''}
                </td>

                <td className="py-3 px-2.5 xl:px-3 whitespace-nowrap max-w-[155px] space-y-1">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold tracking-[0.02em] leading-none ${badgeEstadoClase(
                      o.Estado
                    )}`}
                  >
                    {cerrada && <Lock className="w-3 h-3" />}
                    {o.Estado}
                  </span>
                  {o.SubEstado && (
                    <div
                      className="text-[10.5px] text-slate-400 max-w-[145px] truncate"
                      title={o.SubEstado}
                    >
                      {o.SubEstado}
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
};