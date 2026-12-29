// Etiqueta: Servicio transaccional de correlativos atomicos por area y logs auditables de tickets
import type { Pool, PoolConnection } from 'mysql2/promise';
import { formatearCodigoTicket } from '../shared/ticketRules';

export type AccionLogTicket =
  | 'CREACION'
  | 'TOMAR_CASO'
  | 'ACTUALIZACION'
  | 'ASIGNACION_VT'
  | 'ESCALAMIENTO'
  | 'CIERRE';

export interface EntradaLogTicket {
  id_ticket: number;
  codigo_ticket: string;
  codigo_caso: string;
  accion: AccionLogTicket;
  area_anterior?: string | null;
  area_nueva?: string | null;
  estado_anterior?: string | null;
  estado_nuevo?: string | null;
  usuario_id?: string | null;
  usuario_nombre?: string | null;
  usuario_rol?: string | null;
  detalle?: string | null;
  cambios?: Record<string, unknown> | null;
}

export const generarSiguienteCodigo = async (
  conn: PoolConnection,
  codigoArea: string,
  nombreAreaFallback?: string
): Promise<string> => {
  const clave = String(codigoArea || '').trim().toUpperCase();
  const nombre = nombreAreaFallback || clave;

  await conn.query(
    `INSERT IGNORE INTO dev_TICKET_SECUENCIAS (codigo_area, nombre_area, ultimo_numero, digitos)
     VALUES (?, ?, 0, 4)`,
    [clave, nombre]
  );

  const [rows] = await conn.query(
    `SELECT ultimo_numero, digitos
     FROM dev_TICKET_SECUENCIAS
     WHERE codigo_area = ?
     FOR UPDATE`,
    [clave]
  );

  const actual = (rows as { ultimo_numero: number; digitos: number }[])[0];
  const siguiente = Number(actual?.ultimo_numero || 0) + 1;
  const digitos = Number(actual?.digitos || 4);

  await conn.query(
    `UPDATE dev_TICKET_SECUENCIAS
     SET ultimo_numero = ?
     WHERE codigo_area = ?`,
    [siguiente, clave]
  );

  return formatearCodigoTicket(clave, siguiente, digitos);
};

export const registrarLogTicket = async (
  executor: PoolConnection | Pool,
  entry: EntradaLogTicket
): Promise<void> => {
  await executor.query(
    `INSERT INTO dev_TICKET_LOGS (
      id_ticket, codigo_ticket, codigo_caso, accion,
      area_anterior, area_nueva, estado_anterior, estado_nuevo,
      usuario_id, usuario_nombre, usuario_rol, detalle, cambios_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      entry.id_ticket,
      entry.codigo_ticket,
      entry.codigo_caso,
      entry.accion,
      entry.area_anterior ?? null,
      entry.area_nueva ?? null,
      entry.estado_anterior ?? null,
      entry.estado_nuevo ?? null,
      entry.usuario_id ?? null,
      entry.usuario_nombre ?? null,
      entry.usuario_rol ?? null,
      entry.detalle ? String(entry.detalle).slice(0, 500) : null,
      entry.cambios ? JSON.stringify(entry.cambios) : null,
    ]
  );
};
