// Etiqueta: Sidebar SaaS con acordeones de Programacion, Operaciones y Usuarios en tiempo real
import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  CalendarClock,
  ClipboardList,
  LifeBuoy,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  SlidersHorizontal,
  UserCog,
} from 'lucide-react';
import { PeruFibraLogo } from '../brand/PeruFibraLogo';
import { SidebarGroup } from './SidebarGroup';
import { apiClient } from '../../lib/apiClient';
import type { SesionUsuario } from '../../features/auth/types/auth.types';

export type ModuloSistema = 'CLIENTES' | 'OPERACIONES' | 'TICKETS' | 'USUARIOS' | 'CONFIGURACION';

interface ResumenTicketsSidebar {
  planta_total: number;
  at_activos: number;
  vt_activos: number;
}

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

export const Sidebar: React.FC<Props> = ({ usuario, onLogout }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const searchParams = new URLSearchParams(location.search);

  const [colapsado, setColapsado] = useState(false);
  const [abiertos, setAbiertos] = useState<Record<string, boolean>>({
    PROGRAMACION: location.pathname === '/clientes',
    OPERACIONES: location.pathname === '/operaciones',
    TICKETS: location.pathname === '/tickets',
    USUARIOS: location.pathname === '/usuarios',
    CONFIGURACION: location.pathname.startsWith('/configuracion'),
  });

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
      const { data } = await apiClient.get<ResumenTicketsSidebar>('/tickets/resumen');
      return data;
    },
    refetchInterval: 30_000,
  });

  // Etiqueta: Alterna apertura/cierre al hacer clic en cualquier punto y navega si el modulo estaba cerrado
  const manejarClickGrupo = (clave: string, ruta: string, activoActual: boolean) => {
    if (colapsado) {
      navigate(ruta);
      return;
    }
    const estabaAbierto = Boolean(abiertos[clave]);
    setAbiertos((prev) => ({ ...prev, [clave]: !estabaAbierto }));
    if (!estabaAbierto && !activoActual) {
      navigate(ruta);
    }
  };

  const puedeProgramacion = ['ADMIN', 'SUPERVISOR', 'ASESOR'].includes(usuario.rol);
  const puedeOperaciones = ['ADMIN', 'SUPERVISOR', 'PARTNER'].includes(usuario.rol);
  const puedeTickets = ['ADMIN', 'SUPERVISOR', 'ASESOR', 'ATC', 'AT', 'PARTNER'].includes(
    usuario.rol
  );
  const puedeUsuarios = ['ADMIN', 'SUPERVISOR'].includes(usuario.rol);
  const puedeConfig = ['ADMIN', 'SUPERVISOR'].includes(usuario.rol);

  const esClientes = location.pathname === '/clientes';
  const esOperaciones = location.pathname === '/operaciones';
  const esTickets = location.pathname === '/tickets';
  const esUsuarios = location.pathname === '/usuarios';
  const esConfig = location.pathname.startsWith('/configuracion');
  const estadoUrl = searchParams.get('estado') || 'TODOS';
  const validacionUrl = (searchParams.get('validacion') || 'APROBADOS').toUpperCase();
  const segmentoUrl = (searchParams.get('segmento') || 'TODOS').toUpperCase();
  const vistaTicketsUrl = (
    searchParams.get('vista') || (usuario.rol === 'PARTNER' ? 'VT' : 'PLANTA')
  ).toUpperCase();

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
                abierto={Boolean(abiertos.PROGRAMACION)}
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
                abierto={Boolean(abiertos.OPERACIONES)}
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

            {puedeTickets && (
              <SidebarGroup
                label="Averías / Tickets"
                icon={LifeBuoy}
                activoPadre={esTickets}
                abierto={Boolean(abiertos.TICKETS)}
                colapsado={colapsado}
                total={
                  resumenTickets
                    ? Number(resumenTickets.at_activos || 0) +
                      Number(resumenTickets.vt_activos || 0)
                    : undefined
                }
                onToggle={() =>
                  manejarClickGrupo(
                    'TICKETS',
                    usuario.rol === 'PARTNER'
                      ? '/tickets?vista=VT'
                      : usuario.rol === 'AT'
                      ? '/tickets?vista=AT'
                      : '/tickets?vista=PLANTA',
                    esTickets
                  )
                }
                subItems={[
                  ...(usuario.rol !== 'PARTNER'
                    ? [
                        {
                          id: 'tkt-planta',
                          label: 'Consulta Planta',
                          count: resumenTickets?.planta_total,
                          activo: esTickets && vistaTicketsUrl === 'PLANTA',
                          dotClass: 'bg-sky-400',
                          onClick: () => navigate('/tickets?vista=PLANTA'),
                        },
                        {
                          id: 'tkt-at',
                          label: 'Bandeja AT (1ra)',
                          count: resumenTickets?.at_activos,
                          activo: esTickets && vistaTicketsUrl === 'AT',
                          dotClass: 'bg-pf-yellow',
                          onClick: () => navigate('/tickets?vista=AT'),
                        },
                      ]
                    : []),
                  {
                    id: 'tkt-vt',
                    label: 'Bandeja VT (2da)',
                    count: resumenTickets?.vt_activos,
                    activo: esTickets && vistaTicketsUrl === 'VT',
                    dotClass: 'bg-pf-red',
                    onClick: () => navigate('/tickets?vista=VT'),
                  },
                  ...(usuario.rol !== 'PARTNER'
                    ? [
                        {
                          id: 'tkt-todos',
                          label: 'Todos los Tickets',
                          count: resumenTickets
                            ? Number(resumenTickets.at_activos || 0) +
                              Number(resumenTickets.vt_activos || 0)
                            : undefined,
                          activo: esTickets && vistaTicketsUrl === 'TODOS',
                          onClick: () => navigate('/tickets?vista=TODOS'),
                        },
                      ]
                    : []),
                ]}
              />
            )}

            {puedeUsuarios && (
              <SidebarGroup
                label="Usuarios"
                icon={UserCog}
                activoPadre={esUsuarios}
                abierto={Boolean(abiertos.USUARIOS)}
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
                abierto={Boolean(abiertos.CONFIGURACION)}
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