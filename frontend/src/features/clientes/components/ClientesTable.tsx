// Etiqueta: Tabla de Programacion con seleccion multiple, filtros en cabeceras y bloqueo sin validacion
import React, { useMemo } from 'react';
import { CalendarPlus, CheckCircle2, ChevronRight, Lock } from 'lucide-react';
import type { ClienteUnico } from '../types/cliente.types';
import {
  obtenerComercialCliente,
  obtenerModoMeshCliente,
  obtenerResumenCliente,
} from '../utils/clienteJson';
import { ColumnaFiltroHeader } from './ColumnaFiltroHeader';
import { coincideFiltroMulti } from '../../../utils/filtroMulti';

interface Props {
  clientes: ClienteUnico[];
  filtroDistrito: string;
  onDistritoChange: (val: string) => void;
  distritos: string[];
  filtroZona: string;
  onZonaChange: (val: string) => void;
  zonas: string[];
  filtroMesh: string;
  onMeshChange: (val: string) => void;
  filtroEstado: string;
  onEstadoChange: (val: string) => void;
  estadosOperacion: string[];
  seleccionados: string[];
  onToggleSeleccion: (codPedido: string, shiftKey?: boolean, rangoCodigos?: string[]) => void;
  onToggleTodosSeleccion: (codPedidos: string[]) => void;
  onSelectDetalle: (cliente: ClienteUnico) => void;
  onProgramar: (cliente: ClienteUnico) => void;
}

const OPCIONES_MESH = [
  { value: 'SIN MESH', label: 'SIN MESH' },
  { value: 'MESH', label: 'MESH' },
  { value: 'MESH CABLEADO', label: 'MESH CABLEADO' },
];

const claseBadgeOperacion = (estado: string) => {
  const est = estado.toUpperCase();
  if (est === 'FINALIZADO') {
    return {
      pill: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80',
      dot: 'bg-emerald-500',
    };
  }
  if (est === 'CANCELADO' || est === 'SIN FACILIDADES TÉCNICAS' || est === 'INASISTENCIA') {
    return {
      pill: 'bg-pf-red/10 text-pf-red ring-1 ring-pf-red/20',
      dot: 'bg-pf-red',
    };
  }
  if (
    ['PROGRAMADO', 'EN CAMINO', 'EN PROCESO', 'REPROGRAMA', 'REGESTION', 'RESCATE', 'AUSENTE'].includes(
      est
    )
  ) {
    return {
      pill: 'bg-pf-yellow/20 text-slate-900 ring-1 ring-pf-yellow/40',
      dot: 'bg-pf-yellow',
    };
  }
  return {
    pill: 'bg-slate-100 text-slate-600 ring-1 ring-slate-200/80',
    dot: 'bg-slate-400',
  };
};

const limpiarHorario = (tramo?: string | null): string => {
  const t = (tramo || '').trim();
  return t === '00:00' || t === '00:00:00' ? '' : t;
};

export const ClientesTable: React.FC<Props> = ({
  clientes,
  filtroDistrito,
  onDistritoChange,
  distritos,
  filtroZona,
  onZonaChange,
  zonas,
  filtroMesh,
  onMeshChange,
  filtroEstado,
  onEstadoChange,
  estadosOperacion,
  seleccionados,
  onToggleSeleccion,
  onToggleTodosSeleccion,
  onSelectDetalle,
  onProgramar,
}) => {
  const opcionesDistrito = useMemo(
    () => distritos.map((d) => ({ value: d, label: d })),
    [distritos]
  );

  const opcionesZona = useMemo(() => {
    const unicas = new Set<string>(zonas);
    clientes.forEach((c) => {
      const z = (c.Zona || '').trim().toUpperCase();
      if (z) unicas.add(z);
    });
    return [
      { value: 'SIN_ZONA', label: 'SIN ZONA' },
      ...Array.from(unicas)
        .sort()
        .map((z) => ({ value: z, label: z })),
    ];
  }, [zonas, clientes]);

  const opcionesEstado = useMemo(
    () => [
      { value: 'SIN_PROGRAMAR', label: 'SIN PROGRAMAR' },
      { value: 'EN_GESTION', label: 'EN GESTIÓN ACTIVA' },
      ...estadosOperacion.map((est) => ({ value: est, label: est })),
    ],
    [estadosOperacion]
  );

  const clientesVisibles = useMemo(
    () =>
      clientes.filter((c) => {
        const okMesh = coincideFiltroMulti(filtroMesh, obtenerModoMeshCliente(c));
        const zonaCli = (c.Zona || '').trim().toUpperCase();
        const okZona = coincideFiltroMulti(filtroZona, zonaCli, 'SIN_ZONA');
        return okMesh && okZona;
      }),
    [clientes, filtroMesh, filtroZona]
  );

  const codigosProgramables = useMemo(
    () =>
      clientesVisibles
        .filter((c) => {
          const com = obtenerComercialCliente(c);
          const estVal = (com.estado_validacion || '-').trim().toUpperCase();
          const estOp = (c.ultimo_estado_op || '').trim().toUpperCase();
          return (
            estVal.includes('APROBADO') &&
            estOp !== 'FINALIZADO' &&
            estOp !== 'EN CAMINO' &&
            estOp !== 'EN PROCESO'
          );
        })
        .map((c) => c.valida_cod_pedido),
    [clientesVisibles]
  );

  const todosMarcados =
    codigosProgramables.length > 0 &&
    codigosProgramables.every((cod) => seleccionados.includes(cod));

  return (
    <div className="pf-card overflow-x-auto">
      <table className="w-full text-left border-collapse text-[13px]">
        <thead>
          <tr className="border-b border-slate-200/80 text-[11px] font-semibold uppercase tracking-[0.04em] text-slate-500 bg-slate-50/80">
            <th className="py-3.5 pl-4 pr-2 w-9 whitespace-nowrap">
              <input
                type="checkbox"
                checked={todosMarcados}
                onChange={(e) =>
                  onToggleTodosSeleccion(e.target.checked ? codigosProgramables : [])
                }
                className="accent-[#D80319] cursor-pointer"
              />
            </th>
            <th className="py-3.5 px-4 whitespace-nowrap">Pedido</th>
            <th className="py-3.5 px-4 whitespace-nowrap">Agenda</th>
            <th className="py-3.5 px-4 whitespace-nowrap">Cliente / DNI</th>
            <th className="py-3.5 px-4 whitespace-nowrap">
              <ColumnaFiltroHeader
                titulo="Distrito"
                valor={filtroDistrito}
                opciones={opcionesDistrito}
                onChange={onDistritoChange}
              />
            </th>
            <th className="py-3.5 px-4 whitespace-nowrap">
              <ColumnaFiltroHeader
                titulo="Zona"
                valor={filtroZona}
                opciones={opcionesZona}
                onChange={onZonaChange}
              />
            </th>
            <th className="py-3.5 px-4 whitespace-nowrap">
              <ColumnaFiltroHeader
                titulo="Plan / Mesh"
                valor={filtroMesh}
                opciones={OPCIONES_MESH}
                onChange={onMeshChange}
              />
            </th>
            <th className="py-3.5 px-4 whitespace-nowrap">Comentario / Validador</th>
            <th className="py-3.5 px-4 whitespace-nowrap">
              <ColumnaFiltroHeader
                titulo="Último Estado"
                valor={filtroEstado}
                opciones={opcionesEstado}
                onChange={onEstadoChange}
              />
            </th>
            <th className="py-3.5 px-4 text-right whitespace-nowrap">Acción</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {clientesVisibles.length === 0 && (
            <tr>
              <td colSpan={10} className="py-14 text-center text-xs font-medium text-slate-400">
                Sin resultados para los filtros seleccionados.
              </td>
            </tr>
          )}
          {clientesVisibles.map((c) => {
            const com = obtenerComercialCliente(c);
            const resumen = obtenerResumenCliente(c);
            const modoMesh = obtenerModoMeshCliente(c);
            const conteoVisitas = Number(c.total_visitas ?? resumen.conteo_operaciones ?? 0);
            const ultimoEstado = (c.ultimo_estado_op || '').trim().toUpperCase();
            const ultimoSubEstado = (c.ultimo_subestado_op || '').trim();
            const zonaActual = (c.Zona || '').trim().toUpperCase();

            const estadoVal = (com.estado_validacion || '-').trim().toUpperCase();
            const esAprobado = estadoVal.includes('APROBADO');
            const esFinalizado = ultimoEstado === 'FINALIZADO';
            const enCampo = ultimoEstado === 'EN CAMINO' || ultimoEstado === 'EN PROCESO';
            const enCurso = ['PENDIENTE', 'PROGRAMADO', 'REGESTION'].includes(ultimoEstado);

            const fechaMostrar =
              (c.ultima_fecha_gestion || c.fecha_programacion || '').slice(0, 10) || '-';
            const tramoMostrar = limpiarHorario(c.ultimo_tramo) || limpiarHorario(c.horario);
            const badgeOp = claseBadgeOperacion(ultimoEstado);

            return (
              <tr
                key={c.valida_cod_pedido}
                onClick={() => {
                  if (esAprobado) onSelectDetalle(c);
                }}
                className={`transition-colors ${
                  esAprobado
                    ? 'hover:bg-slate-50/90 cursor-pointer group'
                    : 'bg-slate-50/40 opacity-75 cursor-not-allowed'
                }`}
              >
                <td
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!esAprobado || esFinalizado || enCampo) return;
                    onToggleSeleccion(c.valida_cod_pedido, e.shiftKey, codigosProgramables);
                  }}
                  title={
                    esAprobado && !esFinalizado && !enCampo
                      ? 'Clic para marcar · Shift + clic para marcar rango'
                      : undefined
                  }
                  className={`py-4 px-3.5 w-12 select-none ${
                    esAprobado && !esFinalizado && !enCampo ? 'cursor-pointer' : 'cursor-not-allowed'
                  }`}
                >
                  {esAprobado && !esFinalizado && !enCampo ? (
                    <input
                      type="checkbox"
                      checked={seleccionados.includes(c.valida_cod_pedido)}
                      onChange={() => {}}
                      className="w-4 h-4 accent-[#D80319] cursor-pointer pointer-events-none rounded"
                    />
                  ) : (
                    <span className="inline-block w-4" />
                  )}
                </td>

                <td className="py-4 px-4 font-mono tabular-nums tracking-[0.02em] font-semibold text-slate-900 whitespace-nowrap">
                  {c.valida_cod_pedido}
                </td>

                <td className="py-4 px-4 whitespace-nowrap tabular-nums space-y-0.5">
                  <div className="font-mono font-semibold text-slate-800 text-xs tracking-[0.02em]">
                    {fechaMostrar}
                  </div>
                  {tramoMostrar && (
                    <div className="text-[11px] font-mono text-slate-400 tracking-[0.02em]">
                      {tramoMostrar}
                    </div>
                  )}
                </td>

                <td className="py-4 px-4 min-w-[210px] space-y-0.5">
                  <div className="text-[13.5px] font-semibold text-slate-900 leading-snug tracking-[0.01em]">
                    {c.nom_cliente}
                  </div>
                  <div className="text-xs text-slate-500 font-mono tabular-nums tracking-[0.025em]">
                    {c.dni_cliente}
                    {c.telefono ? ` · ${c.telefono}` : ''}
                  </div>
                </td>

                <td className="py-4 px-4 font-semibold text-slate-700 text-xs whitespace-nowrap tracking-[0.01em]">
                  {c.Distrito}
                </td>

                <td className="py-4 px-4 whitespace-nowrap">
                  {zonaActual ? (
                    <span className="inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-semibold tracking-[0.02em] leading-none bg-slate-900/6 text-slate-800 border border-slate-200/80">
                      {zonaActual}
                    </span>
                  ) : (
                    <span className="text-[11px] font-medium text-slate-400">Sin zona</span>
                  )}
                </td>

                <td className="py-4 px-4 min-w-[180px] space-y-1">
                  <div
                    className="text-xs font-medium text-slate-700 line-clamp-1 leading-snug"
                    title={c.Paquete || c.Campaña || ''}
                  >
                    {c.Paquete || c.Campaña || '-'}
                  </div>
                  <span
                    className={`inline-flex px-2.5 py-1 rounded-full text-[10px] font-semibold tracking-[0.02em] leading-none ${
                      modoMesh === 'MESH CABLEADO'
                        ? 'bg-pf-yellow/20 text-slate-900'
                        : modoMesh === 'MESH'
                        ? 'bg-pf-red/10 text-pf-red'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {modoMesh}
                  </span>
                </td>

                <td className="py-4 px-4 min-w-[240px] max-w-[380px] space-y-1 leading-snug">
                  {com.comentario_validador && (
                    <div
                      className="text-xs font-medium text-slate-800 line-clamp-1"
                      title={com.comentario_validador}
                    >
                      Val: {com.comentario_validador}
                    </div>
                  )}
                  {com.comentario && (
                    <div className="text-xs text-slate-500 line-clamp-1" title={com.comentario}>
                      Com: {com.comentario}
                    </div>
                  )}
                  {!com.comentario_validador && !com.comentario && (
                    <span className="text-xs text-slate-300">—</span>
                  )}
                </td>

                <td className="py-4 px-4 whitespace-nowrap">
                  {ultimoEstado ? (
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold tracking-[0.02em] leading-none ${badgeOp.pill}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${badgeOp.dot}`} />
                          {ultimoEstado}
                        </span>
                        {conteoVisitas > 0 && (
                          <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                            V{conteoVisitas}
                          </span>
                        )}
                      </div>
                      {(c.ultima_cuadrilla || ultimoSubEstado) && (
                        <div
                          className="text-[11px] text-slate-400 max-w-[280px] truncate"
                          title={[c.ultima_cuadrilla, ultimoSubEstado].filter(Boolean).join(' · ')}
                        >
                          {c.ultima_cuadrilla ? (
                            <span className="font-semibold text-slate-600">
                              {c.ultima_cuadrilla}
                              {ultimoSubEstado ? ' · ' : ''}
                            </span>
                          ) : null}
                          {ultimoSubEstado}
                        </div>
                      )}
                    </div>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium tracking-[0.02em] leading-none bg-slate-100 text-slate-500">
                      <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                      SIN PROGRAMAR
                    </span>
                  )}
                </td>

                <td
                  className="py-4 px-4 text-right whitespace-nowrap"
                  onClick={(e) => e.stopPropagation()}
                >
                  {!esAprobado ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200/80 select-none cursor-not-allowed">
                      <Lock className="w-3.5 h-3.5" />
                      Sin validar
                    </span>
                  ) : (
                    <div className="inline-flex items-center gap-1.5">
                      {esFinalizado ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1.5 rounded-lg border border-emerald-200/70">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Instalado
                        </span>
                      ) : enCampo ? (
                        <button
                          type="button"
                          onClick={() => onProgramar(c)}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 bg-pf-yellow/20 hover:bg-pf-yellow/30 px-3 py-1.5 rounded-lg border border-pf-yellow/40 transition cursor-pointer"
                        >
                          <Lock className="w-3.5 h-3.5 text-pf-red" />
                          En campo
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onProgramar(c)}
                          className={`${
                            enCurso ? 'pf-btn-secondary' : 'pf-btn-primary'
                          } inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg cursor-pointer`}
                        >
                          <CalendarPlus className="w-3.5 h-3.5" />
                          {conteoVisitas > 0 ? 'Reprogramar' : 'Programar'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onSelectDetalle(c)}
                        className="p-1.5 text-slate-400 group-hover:text-pf-red group-hover:translate-x-0.5 transition cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};