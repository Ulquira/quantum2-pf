// Etiqueta: Tipos TypeScript para modulo interno de averias, planta total y tickets AT/VT

export type AreaTicket = 'AT' | 'VT';
export type TipoDerivacionOnt = 'LOS_ROJO' | 'LOS_VERDE' | 'OTRO';
export type EstadoServicioPlanta = 'VIGENTE' | 'SUSPENSION' | 'BAJA';

export interface TipificacionItem {
  id_tipificacion: number;
  codigo_externo: number | null;
  area_destino: string;
  area_codigo: string;
  medio: string;
  tipo: string;
  motivo: string;
  motivo_derivacion: string;
  derivacion: string;
  tipo_derivacion_ont: TipoDerivacionOnt | string;
  hashtags: string;
  roles_permitidos: string[];
  activo: number;
  orden: number;
}

export type EstadoTicket =
  | 'PENDIENTE'
  | 'EN_ATENCION'
  | 'PROGRAMADO'
  | 'ESCALADO'
  | 'FINALIZADO'
  | 'REPROGRAMA'
  | 'AUSENTE'
  | 'CANCELADO';

export interface PlantaCliente {
  cod_pedido: string;
  cod_pedido_win: string | null;
  dni_cliente: string | null;
  nom_cliente: string;
  estado_servicio: EstadoServicioPlanta;
  subestado_servicio: string | null;
  situacion: string | null;
  plan: string | null;
  telefono: string | null;
  telefono_alternativo: string | null;
  direccion: string | null;
  departamento: string | null;
  provincia: string | null;
  distrito: string | null;
  zona: string | null;
  fecha_instalacion: string | null;
  fecha_activacion: string | null;
  fecha_baja: string | null;
  fecha_ultima_suspension: string | null;
  evento_masivo: string | null;
  datos_servicio: Record<string, unknown> | null;
  tickets_activos_count?: number;
  interacciones_count?: number;
  ultimo_ticket_codigo?: string | null;
  ultimo_ticket_estado?: string | null;
  actualizado_en?: string | null;
}

export interface AtcInteraccionItem {
  id_interaccion: number;
  cod_pedido: string;
  dni_cliente: string;
  nom_cliente: string;
  canal: string;
  categoria: string;
  resultado: string;
  telefono_contacto: string | null;
  resumen: string;
  id_ticket: number | null;
  codigo_ticket: string | null;
  asesor_id: string | null;
  asesor_nombre: string | null;
  asesor_rol: string | null;
  created_at: string;
}

export interface ContratoResumenDni {
  cod_pedido: string;
  estado_servicio: EstadoServicioPlanta;
  plan: string | null;
  distrito: string | null;
  direccion: string | null;
}

export interface AtcExpedienteResponse {
  cliente: PlantaCliente;
  contratos_mismo_dni: ContratoResumenDni[];
  tickets: TicketItem[];
  tickets_activos: TicketItem[];
  interacciones: AtcInteraccionItem[];
  ticket_logs?: TicketLogItem[];
  resumen_cliente: {
    total_interacciones: number;
    total_tickets: number;
    tickets_activos: number;
    ultima_interaccion_at: string | null;
  };
}

export interface TicketItem {
  id_ticket: number;
  codigo_ticket: string;
  codigo_caso: string;
  ticket_origen_id: number | null;
  cod_pedido: string;
  dni_cliente: string;
  nom_cliente: string;
  estado_servicio_al_crear: EstadoServicioPlanta;
  area_origen: string;
  area_actual: AreaTicket;
  tipo_derivacion: TipoDerivacionOnt;
  id_tipificacion?: number | null;
  derivacion_detalle?: string | null;
  medio: string | null;
  tipo_averia: string | null;
  motivo: string | null;
  estado: EstadoTicket;
  subestado: string | null;
  es_ultimo_del_caso: number;
  telefono_contacto: string | null;
  direccion_cliente: string | null;
  distrito: string | null;
  zona: string | null;
  asesor_atc_id: string | null;
  asesor_atc_nombre: string | null;
  asesor_area_id: string | null;
  asesor_area_nombre: string | null;
  partner: string | null;
  cuadrilla: string | null;
  id_tecnico: string | null;
  fecha_programacion: string | null;
  tramo: string | null;
  obs_atc: string | null;
  obs_area: string | null;
  solucion: string | null;
  datos_tecnicos: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
  closed_at: string | null;
}

export interface TicketCadenaItem {
  id_ticket: number;
  codigo_ticket: string;
  ticket_origen_id: number | null;
  area_origen: string;
  area_actual: string;
  tipo_derivacion: TipoDerivacionOnt;
  estado: EstadoTicket;
  subestado: string | null;
  es_ultimo_del_caso: number;
  created_at: string;
  closed_at: string | null;
}

export interface TicketLogItem {
  id_log: number;
  id_ticket: number;
  codigo_ticket: string;
  codigo_caso: string;
  accion: string;
  area_anterior: string | null;
  area_nueva: string | null;
  estado_anterior: string | null;
  estado_nuevo: string | null;
  usuario_id: string | null;
  usuario_nombre: string | null;
  usuario_rol: string | null;
  detalle: string | null;
  cambios_json: Record<string, unknown> | null;
  fecha_evento: string;
}

export interface TicketDetalleResponse {
  ticket: TicketItem;
  cadena_caso: TicketCadenaItem[];
  logs: TicketLogItem[];
}

export interface ResumenTickets {
  planta_total: number;
  planta_vigente: number;
  interacciones_hoy: number;
  at_total: number;
  at_activos: number;
  at_pendientes: number;
  at_en_atencion: number;
  at_escalados: number;
  at_finalizados: number;
  at_los_rojo_activos: number;
  at_los_verde_activos: number;
  vt_total: number;
  vt_activos: number;
  vt_pendientes: number;
  vt_programados: number;
  vt_finalizados: number;
  vt_los_rojo_activos: number;
  vt_los_verde_activos: number;
  los_rojo_activos: number;
  los_verde_activos: number;
  finalizados_hoy: number;
}

export const etiquetaDerivacionOnt = (tipo: string): string => {
  const norm = (tipo || '').toUpperCase();
  if (norm === 'LOS_ROJO') return 'Los.Rojo';
  if (norm === 'LOS_VERDE') return 'Los.Verde';
  return 'Otro';
};

export const claseBadgeDerivacion = (tipo: string): string => {
  const norm = (tipo || '').toUpperCase();
  if (norm === 'LOS_ROJO') return 'bg-pf-red/10 text-pf-red ring-1 ring-pf-red/25';
  if (norm === 'LOS_VERDE') return 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80';
  return 'bg-slate-100 text-slate-600 ring-1 ring-slate-200/80';
};

export const claseBadgeEstadoTicket = (estado: string): { pill: string; dot: string } => {
  const norm = (estado || '').toUpperCase();
  if (norm === 'FINALIZADO') {
    return {
      pill: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80',
      dot: 'bg-emerald-500',
    };
  }
  if (norm === 'ESCALADO') {
    return {
      pill: 'bg-violet-50 text-violet-700 ring-1 ring-violet-200/80',
      dot: 'bg-violet-500',
    };
  }
  if (norm === 'CANCELADO' || norm === 'AUSENTE') {
    return {
      pill: 'bg-pf-red/10 text-pf-red ring-1 ring-pf-red/20',
      dot: 'bg-pf-red',
    };
  }
  if (norm === 'EN_ATENCION' || norm === 'PROGRAMADO' || norm === 'REPROGRAMA') {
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

export const claseBadgeEstadoServicio = (estado: string): string => {
  const norm = (estado || '').toUpperCase();
  if (norm === 'VIGENTE') return 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80';
  if (norm === 'SUSPENSION') return 'bg-pf-yellow/20 text-slate-900 ring-1 ring-pf-yellow/40';
  return 'bg-pf-red/10 text-pf-red ring-1 ring-pf-red/25';
};
