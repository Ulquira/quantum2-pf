// Etiqueta: Reglas puras de dominio para tickets de averias (AT, VT, ONT Los.Rojo/Los.Verde y escalamiento)

export const AREAS_TICKET_VALIDAS = ['AT', 'VT'] as const;
export type AreaTicket = (typeof AREAS_TICKET_VALIDAS)[number];

export type TipoDerivacionOnt = 'LOS_ROJO' | 'LOS_VERDE' | 'OTRO';
export type EstadoServicioPlanta = 'VIGENTE' | 'SUSPENSION' | 'BAJA';

export type EstadoTicket =
  | 'PENDIENTE'
  | 'EN_ATENCION'
  | 'PROGRAMADO'
  | 'ESCALADO'
  | 'FINALIZADO'
  | 'REPROGRAMA'
  | 'AUSENTE'
  | 'CANCELADO';

export const ESTADOS_TICKET_ABIERTOS = new Set<string>([
  'PENDIENTE',
  'EN_ATENCION',
  'PROGRAMADO',
  'EN CAMINO',
  'EN PROCESO',
  'REPROGRAMA',
  'REGESTION',
  'RESCATE',
  'AUSENTE',
]);

export const ESTADOS_TICKET_FINALES = new Set<string>([
  'FINALIZADO',
  'ESCALADO',
  'CANCELADO',
  'SIN FACILIDADES TÉCNICAS',
  'INASISTENCIA',
]);

export const formatearCodigoTicket = (
  codigoArea: string,
  numero: number,
  digitos = 4
): string => {
  const prefijo = String(codigoArea || '').trim().toUpperCase();
  const numSeguro = Math.max(0, Math.floor(Number(numero) || 0));
  return `${prefijo}-${String(numSeguro).padStart(digitos, '0')}`;
};

export const normalizarEstadoServicio = (raw: unknown): EstadoServicioPlanta => {
  const texto = String(raw ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase();

  if (texto.includes('SUSP')) return 'SUSPENSION';
  if (texto.includes('BAJA') || texto.includes('CANCEL') || texto.includes('INACTIV')) {
    return 'BAJA';
  }
  return 'VIGENTE';
};

export const normalizarDerivacionOnt = (raw: unknown): TipoDerivacionOnt => {
  const texto = String(raw ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase();

  if (texto.includes('ROJO')) return 'LOS_ROJO';
  if (texto.includes('VERDE')) return 'LOS_VERDE';
  return 'OTRO';
};

export const esAreaTicketValida = (raw: unknown): raw is AreaTicket => {
  const norm = String(raw ?? '').trim().toUpperCase();
  return (AREAS_TICKET_VALIDAS as readonly string[]).includes(norm);
};

export const validarEscalamientoTicket = (
  areaActual: string,
  areaDestino: string,
  estadoActual: string
): { ok: boolean; error?: string } => {
  const actualNorm = String(areaActual || '').trim().toUpperCase();
  const destinoNorm = String(areaDestino || '').trim().toUpperCase();
  const estadoNorm = String(estadoActual || '').trim().toUpperCase();

  if (ESTADOS_TICKET_FINALES.has(estadoNorm)) {
    return {
      ok: false,
      error: 'No se puede escalar un ticket cerrado o ya escalado.',
    };
  }

  if (!esAreaTicketValida(destinoNorm)) {
    return {
      ok: false,
      error: `Área destino inválida: ${destinoNorm || 'vacía'}.`,
    };
  }

  if (actualNorm === destinoNorm) {
    return {
      ok: false,
      error: 'El área destino debe ser diferente al área actual.',
    };
  }

  return { ok: true };
};
