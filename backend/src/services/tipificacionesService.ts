// Etiqueta: Servicio de control, ABM e importacion masiva de tipificaciones (dev_TIPIFICACIONES)
import type { ResultSetHeader } from 'mysql2';
import { dbPool } from '../config/db';
import { normalizarDerivacionOnt } from '../shared/ticketRules';
import {
  coincideBusquedaTipificacion,
  construirMotivoDerivacion,
  normalizarAreaTipificacion,
  normalizarHashtags,
  parsearRolesTipificacion,
  rolPuedeVerTipificacion,
} from '../shared/tipificacionRules';

export interface TipificacionDTO {
  id_tipificacion: number;
  codigo_externo: number | null;
  area_destino: string;
  area_codigo: string;
  medio: string;
  tipo: string;
  motivo: string;
  motivo_derivacion: string;
  derivacion: string;
  tipo_derivacion_ont: string;
  hashtags: string;
  roles_permitidos: string[];
  activo: number;
  orden: number;
  created_at?: string;
  updated_at?: string;
}

const parsearRolesJson = (raw: unknown): string[] => {
  if (Array.isArray(raw)) {
    return parsearRolesTipificacion(raw);
  }
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsearRolesTipificacion(parsed);
      }
    } catch {
      return parsearRolesTipificacion(raw);
    }
  }
  return ['ASESOR', 'ATC'];
};

const mapearFilaTipificacion = (row: Record<string, unknown>): TipificacionDTO => {
  const tipo = String(row.tipo ?? '').trim();
  const motivo = String(row.motivo ?? '').trim();
  return {
    id_tipificacion: Number(row.id_tipificacion),
    codigo_externo:
      row.codigo_externo !== null && row.codigo_externo !== undefined
        ? Number(row.codigo_externo)
        : null,
    area_destino: String(row.area_destino ?? 'AT').trim().toUpperCase(),
    area_codigo: String(row.area_codigo ?? 'AT').trim().toUpperCase(),
    medio: String(row.medio ?? '').trim(),
    tipo,
    motivo,
    motivo_derivacion: construirMotivoDerivacion(tipo, motivo),
    derivacion: String(row.derivacion ?? 'OTRO').trim(),
    tipo_derivacion_ont: String(row.tipo_derivacion_ont ?? 'OTRO').trim().toUpperCase(),
    hashtags: String(row.hashtags ?? '').trim(),
    roles_permitidos: parsearRolesJson(row.roles_permitidos),
    activo: Number(row.activo ?? 1) ? 1 : 0,
    orden: Number(row.orden ?? 100),
    created_at: row.created_at ? String(row.created_at) : undefined,
    updated_at: row.updated_at ? String(row.updated_at) : undefined,
  };
};

export interface FiltroListarTipificaciones {
  q?: string;
  area?: string;
  medio?: string;
  incluirInactivas?: boolean;
  rolFiltrar?: string;
}

export const listarTipificaciones = async (filtros: FiltroListarTipificaciones = {}) => {
  const [rows] = await dbPool.query(
    `SELECT * FROM dev_TIPIFICACIONES
     ORDER BY activo DESC, orden ASC, id_tipificacion ASC`
  );

  const todas = (rows as Record<string, unknown>[]).map(mapearFilaTipificacion);
  const areasSet = new Set<string>();
  const mediosSet = new Set<string>();
  const tiposSet = new Set<string>();

  for (const item of todas) {
    areasSet.add(item.area_destino);
    areasSet.add(item.area_codigo);
    if (item.medio) mediosSet.add(item.medio);
    if (item.tipo) tiposSet.add(item.tipo);
  }

  const areaFiltro = String(filtros.area || '').trim().toUpperCase();
  const medioFiltro = String(filtros.medio || '').trim().toUpperCase();
  const qFiltro = String(filtros.q || '').trim();

  const data = todas.filter((item) => {
    if (!filtros.incluirInactivas && item.activo !== 1) return false;
    if (filtros.rolFiltrar && !rolPuedeVerTipificacion(filtros.rolFiltrar, item.roles_permitidos)) {
      return false;
    }
    if (
      areaFiltro &&
      areaFiltro !== 'TODOS' &&
      item.area_destino !== areaFiltro &&
      item.area_codigo !== areaFiltro
    ) {
      return false;
    }
    if (medioFiltro && medioFiltro !== 'TODOS' && item.medio.toUpperCase() !== medioFiltro) {
      return false;
    }
    if (qFiltro && !coincideBusquedaTipificacion(item, qFiltro)) {
      return false;
    }
    return true;
  });

  return {
    data,
    filtros: {
      areas: Array.from(areasSet).sort(),
      medios: Array.from(mediosSet).sort(),
      tipos: Array.from(tiposSet).sort(),
    },
  };
};

export const obtenerTipificacionPorId = async (id: number): Promise<TipificacionDTO | null> => {
  const [rows] = await dbPool.query(
    'SELECT * FROM dev_TIPIFICACIONES WHERE id_tipificacion = ? LIMIT 1',
    [id]
  );
  const row = (rows as Record<string, unknown>[])[0];
  return row ? mapearFilaTipificacion(row) : null;
};

export interface PayloadTipificacion {
  codigo_externo?: number | null;
  area_destino?: string;
  area_codigo?: string;
  medio?: string;
  tipo?: string;
  motivo?: string;
  derivacion?: string;
  tipo_derivacion_ont?: string;
  hashtags?: string;
  roles_permitidos?: string[] | string;
  activo?: number | boolean;
  orden?: number;
}

export const crearTipificacion = async (payload: PayloadTipificacion): Promise<TipificacionDTO> => {
  const medio = String(payload.medio ?? '').trim().slice(0, 100);
  const tipo = String(payload.tipo ?? '').trim().slice(0, 120);
  const motivo = String(payload.motivo ?? '').trim().slice(0, 220);

  if (!medio || !tipo || !motivo) {
    throw new Error('Medio, Tipo y Motivo son obligatorios.');
  }

  const { area_destino, area_codigo } = normalizarAreaTipificacion(
    payload.area_destino || payload.area_codigo || 'AT',
    payload.area_codigo
  );
  const derivacion = String(payload.derivacion ?? 'OTRO').trim().slice(0, 160) || 'OTRO';
  const tipoDerivacionOnt = payload.tipo_derivacion_ont
    ? normalizarDerivacionOnt(payload.tipo_derivacion_ont)
    : normalizarDerivacionOnt(derivacion);
  const hashtags = normalizarHashtags(payload.hashtags);
  const roles = parsearRolesTipificacion(payload.roles_permitidos);
  const activo = payload.activo === undefined ? 1 : payload.activo ? 1 : 0;
  const orden = Number.isFinite(Number(payload.orden)) ? Number(payload.orden) : 100;
  const codigoExterno =
    payload.codigo_externo !== undefined &&
    payload.codigo_externo !== null &&
    String(payload.codigo_externo).trim() !== ''
      ? Number(payload.codigo_externo)
      : null;

  const [result] = await dbPool.query<ResultSetHeader>(
    `INSERT INTO dev_TIPIFICACIONES (
       codigo_externo, area_destino, area_codigo,
       medio, tipo, motivo,
       derivacion, tipo_derivacion_ont, hashtags,
       roles_permitidos, activo, orden
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      Number.isFinite(codigoExterno) ? codigoExterno : null,
      area_destino,
      area_codigo,
      medio,
      tipo,
      motivo,
      derivacion,
      tipoDerivacionOnt,
      hashtags || null,
      JSON.stringify(roles),
      activo,
      orden,
    ]
  );

  const creada = await obtenerTipificacionPorId(Number(result.insertId));
  if (!creada) {
    throw new Error('No se pudo recuperar la tipificación recién creada.');
  }
  return creada;
};

export const actualizarTipificacion = async (
  id: number,
  payload: PayloadTipificacion
): Promise<TipificacionDTO | null> => {
  const actual = await obtenerTipificacionPorId(id);
  if (!actual) return null;

  const medio =
    payload.medio !== undefined ? String(payload.medio).trim().slice(0, 100) : actual.medio;
  const tipo =
    payload.tipo !== undefined ? String(payload.tipo).trim().slice(0, 120) : actual.tipo;
  const motivo =
    payload.motivo !== undefined ? String(payload.motivo).trim().slice(0, 220) : actual.motivo;

  if (!medio || !tipo || !motivo) {
    throw new Error('Medio, Tipo y Motivo no pueden quedar vacíos.');
  }

  const areaNorm =
    payload.area_destino !== undefined || payload.area_codigo !== undefined
      ? normalizarAreaTipificacion(
          payload.area_destino ?? actual.area_destino,
          payload.area_codigo ?? actual.area_codigo
        )
      : { area_destino: actual.area_destino, area_codigo: actual.area_codigo };

  const derivacion =
    payload.derivacion !== undefined
      ? String(payload.derivacion).trim().slice(0, 160) || 'OTRO'
      : actual.derivacion;

  const tipoDerivacionOnt =
    payload.tipo_derivacion_ont !== undefined
      ? normalizarDerivacionOnt(payload.tipo_derivacion_ont)
      : payload.derivacion !== undefined
      ? normalizarDerivacionOnt(derivacion)
      : actual.tipo_derivacion_ont;

  const hashtags =
    payload.hashtags !== undefined ? normalizarHashtags(payload.hashtags) : actual.hashtags;

  const roles =
    payload.roles_permitidos !== undefined
      ? parsearRolesTipificacion(payload.roles_permitidos)
      : actual.roles_permitidos;

  const activo =
    payload.activo !== undefined ? (payload.activo ? 1 : 0) : actual.activo;

  const orden =
    payload.orden !== undefined && Number.isFinite(Number(payload.orden))
      ? Number(payload.orden)
      : actual.orden;

  const codigoExterno =
    payload.codigo_externo !== undefined
      ? payload.codigo_externo === null || String(payload.codigo_externo).trim() === ''
        ? null
        : Number(payload.codigo_externo)
      : actual.codigo_externo;

  await dbPool.query(
    `UPDATE dev_TIPIFICACIONES
     SET codigo_externo = ?,
         area_destino = ?,
         area_codigo = ?,
         medio = ?,
         tipo = ?,
         motivo = ?,
         derivacion = ?,
         tipo_derivacion_ont = ?,
         hashtags = ?,
         roles_permitidos = ?,
         activo = ?,
         orden = ?
     WHERE id_tipificacion = ?`,
    [
      codigoExterno !== null && Number.isFinite(codigoExterno) ? codigoExterno : null,
      areaNorm.area_destino,
      areaNorm.area_codigo,
      medio,
      tipo,
      motivo,
      derivacion,
      tipoDerivacionOnt,
      hashtags || null,
      JSON.stringify(roles),
      activo,
      orden,
      id,
    ]
  );

  return obtenerTipificacionPorId(id);
};

export const eliminarTipificacion = async (
  id: number
): Promise<{ ok: boolean; modo: 'ELIMINADA' | 'DESACTIVADA' } | null> => {
  const actual = await obtenerTipificacionPorId(id);
  if (!actual) return null;

  const [usoRows] = await dbPool.query(
    'SELECT COUNT(*) AS total FROM dev_TICKETS WHERE id_tipificacion = ?',
    [id]
  );
  const enUso = Number((usoRows as { total: number }[])[0]?.total || 0);

  if (enUso > 0) {
    await dbPool.query(
      'UPDATE dev_TIPIFICACIONES SET activo = 0 WHERE id_tipificacion = ?',
      [id]
    );
    return { ok: true, modo: 'DESACTIVADA' };
  }

  await dbPool.query('DELETE FROM dev_TIPIFICACIONES WHERE id_tipificacion = ?', [id]);
  return { ok: true, modo: 'ELIMINADA' };
};

const normalizarClaveCol = (clave: string): string =>
  clave
    .replace(/^\uFEFF/, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[\s_-]+/g, '');

const obtenerCampo = (obj: Record<string, unknown>, candidatos: string[]): string => {
  const mapa = new Map<string, unknown>();
  for (const [k, v] of Object.entries(obj)) {
    mapa.set(normalizarClaveCol(k), v);
  }
  for (const cand of candidatos) {
    const norm = normalizarClaveCol(cand);
    if (mapa.has(norm)) {
      const val = String(mapa.get(norm) ?? '').trim();
      if (val !== '') return val;
    }
  }
  return '';
};

export const importarTipificacionesLote = async (
  registros: Record<string, unknown>[]
): Promise<{ importados: number; deduplicados: number }> => {
  const mapaDedup = new Map<
    string,
    {
      codigo_externo: number | null;
      area_destino: string;
      area_codigo: string;
      medio: string;
      tipo: string;
      motivo: string;
      derivacion: string;
      tipo_derivacion_ont: string;
      hashtags: string;
      roles: Set<string>;
      activo: number;
      orden: number;
    }
  >();

  registros.forEach((raw, idx) => {
    const medio = obtenerCampo(raw, ['medio', 'categoria']).slice(0, 100);
    const tipo = obtenerCampo(raw, ['tipo', 'tipoaveria']).slice(0, 120);
    const motivo = obtenerCampo(raw, ['motivo']).slice(0, 220);
    if (!medio || !tipo || !motivo) return;

    const areaOrigen = obtenerCampo(raw, ['areaorigen', 'areadestino']);
    const areaCodigoRaw = obtenerCampo(raw, ['area', 'areacodigo', 'subarea']);
    const { area_destino, area_codigo } = normalizarAreaTipificacion(
      areaOrigen || areaCodigoRaw || 'AT',
      areaCodigoRaw
    );

    const derivacion = obtenerCampo(raw, ['derivacion', 'derivaciondetalle']).slice(0, 160) || 'OTRO';
    const tipoOnt = normalizarDerivacionOnt(derivacion);
    const hashtags = normalizarHashtags(
      obtenerCampo(raw, ['hashtagsbusqueda', 'hashtags', 'tags'])
    );
    const rolesArr = parsearRolesTipificacion(
      obtenerCampo(raw, ['areasemilla', 'rolespermitidos', 'roles'])
    );
    const idRaw = obtenerCampo(raw, ['id', 'codigoexterno']);
    const idNum = /^\d+$/.test(idRaw) ? Number(idRaw) : null;
    const activoRaw = obtenerCampo(raw, ['activo']).toUpperCase();
    const activo =
      activoRaw === '0' || activoRaw === 'NO' || activoRaw === 'FALSE'
        ? 0
        : area_destino === 'MDA' || area_destino === 'NOC'
        ? 0
        : 1;

    const clave = [area_destino, area_codigo, medio, tipo, motivo]
      .map((s) => s.toUpperCase().trim())
      .join('||');

    const existente = mapaDedup.get(clave);
    if (existente) {
      rolesArr.forEach((r) => existente.roles.add(r));
      if (!existente.hashtags && hashtags) {
        existente.hashtags = hashtags;
      }
      if (existente.codigo_externo === null && idNum !== null) {
        existente.codigo_externo = idNum;
      }
      return;
    }

    mapaDedup.set(clave, {
      codigo_externo: idNum,
      area_destino,
      area_codigo,
      medio,
      tipo,
      motivo,
      derivacion,
      tipo_derivacion_ont: tipoOnt,
      hashtags,
      roles: new Set(rolesArr),
      activo,
      orden: idNum ?? idx + 1,
    });
  });

  const filas = Array.from(mapaDedup.values());
  if (filas.length === 0) {
    return { importados: 0, deduplicados: 0 };
  }

  const LOTE = 200;
  for (let i = 0; i < filas.length; i += LOTE) {
    const chunk = filas.slice(i, i + LOTE);
    const valores = chunk.map((f) => [
      f.codigo_externo,
      f.area_destino,
      f.area_codigo,
      f.medio,
      f.tipo,
      f.motivo,
      f.derivacion,
      f.tipo_derivacion_ont,
      f.hashtags || null,
      JSON.stringify(Array.from(f.roles).sort()),
      f.activo,
      f.orden,
    ]);

    await dbPool.query(
      `INSERT INTO dev_TIPIFICACIONES (
         codigo_externo, area_destino, area_codigo,
         medio, tipo, motivo,
         derivacion, tipo_derivacion_ont, hashtags,
         roles_permitidos, activo, orden
       ) VALUES ?
       ON DUPLICATE KEY UPDATE
         codigo_externo = COALESCE(VALUES(codigo_externo), codigo_externo),
         derivacion = VALUES(derivacion),
         tipo_derivacion_ont = VALUES(tipo_derivacion_ont),
         hashtags = COALESCE(NULLIF(VALUES(hashtags), ''), hashtags),
         roles_permitidos = VALUES(roles_permitidos),
         activo = VALUES(activo),
         orden = VALUES(orden)`,
      [valores]
    );
  }

  return {
    importados: filas.length,
    deduplicados: Math.max(0, registros.length - filas.length),
  };
};
