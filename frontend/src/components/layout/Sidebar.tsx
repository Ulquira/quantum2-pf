// Etiqueta: Sidebar SaaS con acordeones de Programacion, Operaciones y Usuarios en tiempo real
import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  CalendarClock,
  ClipboardList,
  Headphones,
  Headset,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  SlidersHorizontal,
  UserCog,
  Wrench,
} from 'lucide-react';
import { PeruFibraLogo } from '../brand/PeruFibraLogo';
import { SidebarGroup } from './SidebarGroup';
import { apiClient } from '../../lib/apiClient';
import type { SesionUsuario } from '../../features/auth/types/auth.types';
import type { ResumenTickets } from '../../features/tickets/types/ticket.types';

export type ModuloSistema =
  | 'CLIENTES'
  | 'OPERACIONES'
  | 'ATC'
  | 'AT'
  | 'VT'
  | 'USUARIOS'
  | 'CONFIGURACION';

interface ResumenSidebarData {
    programacion: {
      total: number;
      aprobados?: number;
      no_aprobados?: number;
      sin_programar: number;
      por_estado: { estado: string; total: number }[];
    };
  operaciones: {
    total: number;
    por_estado: { estado: string; total: number }[];
  };
  usuarios: {
    total: number;
    tecnicos: number;
    otros: number;
  };
}

interface Props {
  usuario: SesionUsuario;
  onLogout: () => void;
}

const colorDotEstado = (estado: string): string => {
  const est = estado.toUpperCase();
  if (est === 'FINALIZADO') return 'bg-emerald-400';
  if (est === 'CANCELADO' || est === 'SIN FACILIDADES TÉCNICAS' || est === 'INASISTENCIA') {
    return 'bg-pf-red';
  }
  if (est === 'PENDIENTE') return 'bg-slate-400';
  return 'bg-pf-yellow';
};

type ClaveGrupoSidebar =
  | 'PROGRAMACION'
  | 'OPERACIONES'
  | 'ATC'
  | 'AT'
  | 'VT'
  | 'USUARIOS'
  | 'CONFIGURACION';

const resolverGrupoPorRuta = (pathname: string): ClaveGrupoSidebar | null => {
  if (pathname === '/clientes') return 'PROGRAMACION';
  if (pathname === '/operaciones') return 'OPERACIONES';
  if (pathname === '/atc') return 'ATC';
  if (pathname === '/at') return 'AT';
  if (pathname === '/vt') return 'VT';
  if (pathname === '/usuarios') return 'USUARIOS';
  if (pathname.startsWith('/configuracion')) return 'CONFIGURACION';
  return null;
};

export const Sidebar: React.FC<Props> = ({ usuario, onLogout }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const searchParams = new URLSearchParams(location.search);

  const [colapsado, setColapsado] = useState(false);
  const [grupoAbierto, setGrupoAbierto] = useState<ClaveGrupoSidebar | null>(() =>
    resolverGrupoPorRuta(location.pathname)
  );

  useEffect(() => {
    const grupoRuta = resolverGrupoPorRuta(location.pathname);
    if (grupoRuta) {
      setGrupoAbierto(grupoRuta);
    }
  }, [location.pathname]);

  const { data: resumen } = useQuery({
    queryKey: ['sidebar-resumen'],
    queryFn: async () => {
      const { data } = await apiClient.get<ResumenSidebarData>('/operaciones/resumen-sidebar');
      return data;
    },
    refetchInterval: 30_000,
  });

  const { data: resumenTickets } = useQuery({
    queryKey: ['tickets-resumen'],
    queryFn: async () => {
      const { data } = await apiClient.get<ResumenTickets>('/tickets/resumen');
      return data;
    },
    refetchInterval: 30_000,
  });

  // Etiqueta: Acordeon exclusivo que abre solo el grupo seleccionado y retrae los demas
  const manejarClickGrupo = (
    clave: ClaveGrupoSidebar,
    ruta: string,
    activoActual: boolean
  ) => {
    if (colapsado) {
      navigate(ruta);
      return;
    }
    const estabaAbierto = grupoAbierto === clave;
    setGrupoAbierto(estabaAbierto ? null : clave);
    if (!estabaAbierto && !activoActual) {
      navigate(ruta);
    }
  };

  const puedeProgramacion = ['ADMIN', 'SUPERVISOR', 'ASESOR'].includes(usuario.rol);
  const puedeOperaciones = ['ADMIN', 'SUPERVISOR', 'PARTNER'].includes(usuario.rol);
  const puedeAtc = ['ADMIN', 'SUPERVISOR', 'ASESOR', 'ATC'].includes(usuario.rol);
  const puedeAt = ['ADMIN', 'SUPERVISOR', 'AT'].includes(usuario.rol);
  const puedeVt = ['ADMIN', 'SUPERVISOR', 'PARTNER'].includes(usuario.rol);
  const puedeAlgunAreaAverias = puedeAtc || puedeAt || puedeVt;
  const puedeUsuarios = ['ADMIN', 'SUPERVISOR'].includes(usuario.rol);
  const puedeConfig = ['ADMIN', 'SUPERVISOR'].includes(usuario.rol);

  const esClientes = location.pathname === '/clientes';
  const esOperaciones = location.pathname === '/operaciones';
  const esAtc = location.pathname === '/atc';
  const esAt = location.pathname === '/at';
  const esVt = location.pathname === '/vt';
  const esUsuarios = location.pathname === '/usuarios';
  const esConfig = location.pathname.startsWith('/configuracion');
  const estadoUrl = searchParams.get('estado') || 'TODOS';
  const derivacionUrl = (searchParams.get('derivacion') || 'TODOS').toUpperCase();
  const validacionUrl = (searchParams.get('validacion') || 'APROBADOS').toUpperCase();
  const segmentoUrl = (searchParams.get('segmento') || 'TODOS').toUpperCase();
  const subAtc = (searchParams.get('sub') || 'BUSCADOR').toUpperCase();

  const iniciales =
    `${usuario.nombres?.[0] || ''}${usuario.apellidos?.[0] || ''}`.toUpperCase() || 'U';

  return (
    <aside
      className={`${
        colapsado ? 'w-[76px]' : 'w-[228px]'
      } shrink-0 bg-[#0F1117] text-white flex flex-col justify-between min-h-screen sticky top-0 h-screen border-r border-white/[0.06] transition-all duration-200`}
    >
      <div className="flex-1 min-h-0 flex flex-col">
        {/* Etiqueta: Cabecera oficial PeruFibra sin abreviaturas prohibidas */}
        <div className="h-16 px-4 flex items-center justify-between border-b border-white/[0.07] shrink-0">
          {!colapsado ? (
            <>
              <PeruFibraLogo variant="on-red" className="h-7" />
              <button
                type="button"
                onClick={() => setColapsado(true)}
                title="Colapsar menú"
                className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/[0.07] transition cursor-pointer"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setColapsado(false)}
              title="Expandir menú"
              className="mx-auto p-2 rounded-xl bg-white/[0.05] text-neutral-300 hover:text-white hover:bg-pf-red transition cursor-pointer"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Etiqueta: Navegacion scrolleable con desplegables dinamicos */}
        <div className="flex-1 overflow-y-auto px-3 pt-5 pb-4 no-scrollbar">
          {!colapsado && (
            <div className="px-3 pb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-neutral-500">
              Gestión Operativa
            </div>
          )}

          <nav className="space-y-1.5">
            {puedeProgramacion && (
              <SidebarGroup
                label="Programación"
                icon={CalendarClock}
                activoPadre={esClientes}
                abierto={grupoAbierto === 'PROGRAMACION'}
                colapsado={colapsado}
                total={resumen?.programacion.total}
                onToggle={() => manejarClickGrupo('PROGRAMACION', '/clientes', esClientes)}
                subItems={[
                  {
                    id: 'prog-aprobados',
                    label: 'Aprobados',
                    count: resumen?.programacion.aprobados,
                    activo: esClientes && validacionUrl === 'APROBADOS' && estadoUrl === 'TODOS',
                    dotClass: 'bg-emerald-400',
                    onClick: () => navigate('/clientes?validacion=APROBADOS'),
                  },
                  {
                    id: 'prog-sin',
                    label: 'SIN PROGRAMAR',
                    count: resumen?.programacion.sin_programar,
                    activo: esClientes && estadoUrl === 'SIN_PROGRAMAR',
                    dotClass: 'bg-slate-500',
                    onClick: () => navigate('/clientes?estado=SIN_PROGRAMAR'),
                  },
                  ...(resumen?.programacion.por_estado || []).map((item) => ({
                    id: `prog-${item.estado}`,
                    label: item.estado,
                    count: item.total,
                    activo: esClientes && estadoUrl === item.estado,
                    dotClass: colorDotEstado(item.estado),
                    onClick: () =>
                      navigate(`/clientes?estado=${encodeURIComponent(item.estado)}`),
                  })),
                  {
                    id: 'prog-no-aprobados',
                    label: 'No aprobados',
                    count: resumen?.programacion.no_aprobados,
                    activo: esClientes && validacionUrl === 'NO_APROBADOS',
                    dotClass: 'bg-pf-red',
                    separadorArriba: true,
                    segmento: true,
                    onClick: () => navigate('/clientes?validacion=NO_APROBADOS'),
                  },
                ]}
              />
            )}

            {puedeOperaciones && (
              <SidebarGroup
                label="Operaciones"
                icon={ClipboardList}
                activoPadre={esOperaciones}
                abierto={grupoAbierto === 'OPERACIONES'}
                colapsado={colapsado}
                total={resumen?.operaciones.total}
                onToggle={() => manejarClickGrupo('OPERACIONES', '/operaciones', esOperaciones)}
                subItems={[
                  {
                    id: 'op-todos',
                    label: 'Todas (Últ. estado)',
                    count: resumen?.operaciones.total,
                    activo: esOperaciones && estadoUrl === 'TODOS',
                    onClick: () => navigate('/operaciones'),
                  },
                  ...(resumen?.operaciones.por_estado || []).map((item) => ({
                    id: `op-${item.estado}`,
                    label: item.estado,
                    count: item.total,
                    activo: esOperaciones && estadoUrl === item.estado,
                    dotClass: colorDotEstado(item.estado),
                    onClick: () =>
                      navigate(`/operaciones?estado=${encodeURIComponent(item.estado)}`),
                  })),
                ]}
              />
            )}

            {puedeAlgunAreaAverias && !colapsado && (
              <div className="px-3 pt-4 pb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-neutral-500">
                Atención y Averías
              </div>
            )}

            {puedeAtc && (
              <SidebarGroup
                label="ATC"
                icon={Headset}
                activoPadre={esAtc}
                abierto={grupoAbierto === 'ATC'}
                colapsado={colapsado}
                total={resumenTickets?.interacciones_hoy}
                onToggle={() => manejarClickGrupo('ATC', '/atc', esAtc)}
                subItems={[
                  {
                    id: 'atc-buscador',
                    label: 'Buscador Cliente',
                    activo: esAtc && subAtc === 'BUSCADOR',
                    dotClass: 'bg-sky-400',
                    onClick: () => navigate('/atc'),
                  },
                  {
                    id: 'atc-casos',
                    label: 'Seguimiento Casos',
                    count: resumenTickets
                      ? Number(resumenTickets.at_activos || 0) +
                        Number(resumenTickets.vt_activos || 0)
                      : undefined,
                    activo: esAtc && subAtc === 'CASOS',
                    dotClass: 'bg-pf-yellow',
                    onClick: () => navigate('/atc?sub=CASOS'),
                  },
                  {
                    id: 'atc-planta',
                    label: 'Planta',
                    count: resumenTickets?.planta_total,
                    activo: esAtc && subAtc === 'PLANTA',
                    dotClass: 'bg-emerald-400',
                    onClick: () => navigate('/atc?sub=PLANTA'),
                  },
                ]}
              />
            )}

            {puedeAt && (
              <SidebarGroup
                label="AT"
                icon={Headphones}
                activoPadre={esAt}
                abierto={grupoAbierto === 'AT'}
                colapsado={colapsado}
                total={resumenTickets?.at_activos}
                onToggle={() => manejarClickGrupo('AT', '/at', esAt)}
                subItems={[
                  {
                    id: 'at-todos',
                    label: 'Todos AT',
                    count: resumenTickets?.at_total,
                    activo: esAt && estadoUrl === 'TODOS' && derivacionUrl === 'TODOS',
                    onClick: () => navigate('/at'),
                  },
                  {
                    id: 'at-pendiente',
                    label: 'Pendientes',
                    count: resumenTickets?.at_pendientes,
                    activo: esAt && estadoUrl === 'PENDIENTE',
                    dotClass: 'bg-slate-400',
                    onClick: () => navigate('/at?estado=PENDIENTE'),
                  },
                  {
                    id: 'at-en-atencion',
                    label: 'En Atención',
                    count: resumenTickets?.at_en_atencion,
                    activo: esAt && estadoUrl === 'EN_ATENCION',
                    dotClass: 'bg-pf-yellow',
                    onClick: () => navigate('/at?estado=EN_ATENCION'),
                  },
                  {
                    id: 'at-los-rojo',
                    label: 'Los.Rojo',
                    count: resumenTickets?.at_los_rojo_activos,
                    activo: esAt && derivacionUrl === 'LOS_ROJO',
                    dotClass: 'bg-pf-red',
                    onClick: () => navigate('/at?derivacion=LOS_ROJO'),
                  },
                  {
                    id: 'at-escalados',
                    label: 'Escalados a VT',
                    count: resumenTickets?.at_escalados,
                    activo: esAt && estadoUrl === 'ESCALADO',
                    dotClass: 'bg-violet-400',
                    onClick: () => navigate('/at?estado=ESCALADO'),
                  },
                  {
                    id: 'at-finalizados',
                    label: 'Finalizados',
                    count: resumenTickets?.at_finalizados,
                    activo: esAt && estadoUrl === 'FINALIZADO',
                    dotClass: 'bg-emerald-400',
                    onClick: () => navigate('/at?estado=FINALIZADO'),
                  },
                ]}
              />
            )}

            {puedeVt && (
              <SidebarGroup
                label="VT"
                icon={Wrench}
                activoPadre={esVt}
                abierto={grupoAbierto === 'VT'}
                colapsado={colapsado}
                total={resumenTickets?.vt_activos}
                onToggle={() => manejarClickGrupo('VT', '/vt', esVt)}
                subItems={[
                  {
                    id: 'vt-todos',
                    label: 'Todos VT',
                    count: resumenTickets?.vt_total,
                    activo: esVt && estadoUrl === 'TODOS' && derivacionUrl === 'TODOS',
                    onClick: () => navigate('/vt'),
                  },
                  {
                    id: 'vt-pendiente',
                    label: 'Pendientes',
                    count: resumenTickets?.vt_pendientes,
                    activo: esVt && estadoUrl === 'PENDIENTE',
                    dotClass: 'bg-slate-400',
                    onClick: () => navigate('/vt?estado=PENDIENTE'),
                  },
                  {
                    id: 'vt-programado',
                    label: 'Programados',
                    count: resumenTickets?.vt_programados,
                    activo: esVt && estadoUrl === 'PROGRAMADO',
                    dotClass: 'bg-pf-yellow',
                    onClick: () => navigate('/vt?estado=PROGRAMADO'),
                  },
                  {
                    id: 'vt-los-rojo',
                    label: 'Los.Rojo',
                    count: resumenTickets?.vt_los_rojo_activos,
                    activo: esVt && derivacionUrl === 'LOS_ROJO',
                    dotClass: 'bg-pf-red',
                    onClick: () => navigate('/vt?derivacion=LOS_ROJO'),
                  },
                  {
                    id: 'vt-los-verde',
                    label: 'Los.Verde',
                    count: resumenTickets?.vt_los_verde_activos,
                    activo: esVt && derivacionUrl === 'LOS_VERDE',
                    dotClass: 'bg-emerald-400',
                    onClick: () => navigate('/vt?derivacion=LOS_VERDE'),
                  },
                  {
                    id: 'vt-finalizados',
                    label: 'Finalizados',
                    count: resumenTickets?.vt_finalizados,
                    activo: esVt && estadoUrl === 'FINALIZADO',
                    dotClass: 'bg-emerald-400',
                    onClick: () => navigate('/vt?estado=FINALIZADO'),
                  },
                ]}
              />
            )}

            {(puedeUsuarios || puedeConfig) && !colapsado && (
              <div className="px-3 pt-4 pb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-neutral-500">
                Administración
              </div>
            )}

            {puedeUsuarios && (
              <SidebarGroup
                label="Usuarios"
                icon={UserCog}
                activoPadre={esUsuarios}
                abierto={grupoAbierto === 'USUARIOS'}
                colapsado={colapsado}
                total={resumen?.usuarios.total}
                onToggle={() => manejarClickGrupo('USUARIOS', '/usuarios', esUsuarios)}
                subItems={[
                  {
                    id: 'usr-todos',
                    label: 'Todos',
                    count: resumen?.usuarios.total,
                    activo: esUsuarios && segmentoUrl === 'TODOS',
                    onClick: () => navigate('/usuarios'),
                  },
                  {
                    id: 'usr-tecnicos',
                    label: 'Técnicos',
                    count: resumen?.usuarios.tecnicos,
                    activo: esUsuarios && segmentoUrl === 'TECNICOS',
                    dotClass: 'bg-emerald-400',
                    onClick: () => navigate('/usuarios?segmento=TECNICOS'),
                  },
                  {
                    id: 'usr-otros',
                    label: 'Gestión y Otros',
                    count: resumen?.usuarios.otros,
                    activo: esUsuarios && segmentoUrl === 'OTROS',
                    dotClass: 'bg-pf-yellow',
                    onClick: () => navigate('/usuarios?segmento=OTROS'),
                  },
                ]}
              />
            )}

            {puedeConfig && (
              <SidebarGroup
                label="Configuración"
                icon={SlidersHorizontal}
                activoPadre={esConfig}
                abierto={grupoAbierto === 'CONFIGURACION'}
                colapsado={colapsado}
                onToggle={() => manejarClickGrupo('CONFIGURACION', '/configuracion', esConfig)}
                subItems={[
                  {
                    id: 'cfg-estados',
                    label: 'Estados y Motivos',
                    activo: location.pathname === '/configuracion',
                    dotClass: 'bg-pf-red',
                    onClick: () => navigate('/configuracion'),
                  },
                  {
                    id: 'cfg-zonas',
                    label: 'Zonas Operativas',
                    activo: location.pathname === '/configuracion/zonas',
                    dotClass: 'bg-pf-yellow',
                    onClick: () => navigate('/configuracion/zonas'),
                  },
                  {
                    id: 'cfg-tipificaciones',
                    label: 'Tipificaciones',
                    activo: location.pathname === '/configuracion/tipificaciones',
                    dotClass: 'bg-sky-400',
                    onClick: () => navigate('/configuracion/tipificaciones'),
                  },
                ]}
              />
            )}
          </nav>
        </div>
      </div>

      {/* Etiqueta: Footer de sesion activa */}
      <div className="p-3 border-t border-white/[0.07] shrink-0">
        <div
          className={`flex items-center ${
            colapsado ? 'flex-col gap-2' : 'justify-between gap-2.5'
          } p-2 rounded-xl bg-white/[0.04] border border-white/[0.06]`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-pf-red to-[#9E0212] text-white text-xs font-bold flex items-center justify-center shrink-0 ring-1 ring-white/15">
              {iniciales}
            </div>
            {!colapsado && (
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate">{usuario.nombres}</div>
                <div className="text-[10px] text-neutral-400 truncate flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-pf-yellow inline-block shrink-0" />
                  {usuario.rol}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onLogout}
            title="Cerrar sesión"
            className="p-1.5 rounded-lg text-neutral-400 hover:text-pf-yellow hover:bg-white/[0.08] transition cursor-pointer shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </aside>
  );
};