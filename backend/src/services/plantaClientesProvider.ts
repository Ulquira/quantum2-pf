// Etiqueta: Adaptador PlantaClientesProvider desacoplado para importar Excel/CSV hoy y conectar API externa manana
import { dbPool } from '../config/db';
import {
  ESTADOS_TICKET_ABIERTOS,
  normalizarEstadoServicio,
  type EstadoServicioPlanta,
} from '../shared/ticketRules';
import {
  limpiarTextoXls,
  obtenerCampoXls,
  parsearFechaXls,
} from '../shared/xlsUtils';

export interface PlantaClienteRegistro {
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
  ultimo_ticket_codigo?: string | null;
  ultimo_ticket_estado?: string | null;
  actualizado_en?: string | null;
}

export interface ConsultaPlantaFiltros {
  q?: string;
  estados?: string[];
  distritos?: string[];
  page: number;
  limit: number;
}

export interface ConsultaPlantaResultado {
  data: PlantaClienteRegistro[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  filtros: {
    distritos: string[];
  };
}

export interface PlantaClientesProvider {
  buscar(filtros: ConsultaPlantaFiltros): Promise<ConsultaPlantaResultado>;
  obtenerPorCodPedido(codPedido: string): Promise<PlantaClienteRegistro | null>;
  importarLote(registros: Record<string, unknown>[]): Promise<{ importados: number }>;
}

const ESTADOS_ABIERTOS_SQL = Array.from(ESTADOS_TICKET_ABIERTOS)
  .map((e) => `'${e}'`)
  .join(', ');

const parsearJsonObjeto = (raw: unknown): Record<string, unknown> | null => {
  if (!raw) return null;
  if (typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }
  return null;
};

let cacheDistritosPlanta: { expiraMs: number; distritos: string[] } | null = null;

export const invalidarCachePlanta = (): void => {
  cacheDistritosPlanta = null;
};

const obtenerDistritosPlanta = async (): Promise<string[]> => {
  const ahora = Date.now();
  if (cacheDistritosPlanta && cacheDistritosPlanta.expiraMs > ahora) {
    return cacheDistritosPlanta.distritos;
  }
  const [rows] = await dbPool.query(
    `SELECT DISTINCT distrito
     FROM dev_PLANTA_CLIENTES
     WHERE distrito IS NOT NULL AND TRIM(distrito) <> ''
     ORDER BY distrito ASC`
  );
  const distritos = (rows as { distrito: string }[]).map((r) => r.distrito);
  cacheDistritosPlanta = { distritos, expiraMs: ahora + 60_000 };
  return distritos;
};

const leerCampoFlexible = (
  row: Record<string, unknown>,
  claves: string[]
): string | null => {
  const val = obtenerCampoXls(row, claves);
  if (val) return val;
  for (const key of Object.keys(row)) {
    const keyNorm = key.trim().toLowerCase().replace(/[\s_-]+/g, '');
    if (claves.some((c) => c.trim().toLowerCase().replace(/[\s_-]+/g, '') === keyNorm)) {
      const limpio = limpiarTextoXls(row[key]);
      if (limpio) return limpio;
    }
  }
  return null;
};

export class MysqlPlantaClientesProvider implements PlantaClientesProvider {
  async buscar(filtros: ConsultaPlantaFiltros): Promise<ConsultaPlantaResultado> {
    const page = Math.max(1, Number(filtros.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(filtros.limit) || 25));
    const offset = (page - 1) * limit;

    const where: string[] = [];
    const params: unknown[] = [];

    const q = (filtros.q || '').trim();
    if (q) {
      const like = `%${q}%`;
      where.push(`(
        p.cod_pedido LIKE ?
        OR p.cod_pedido_win LIKE ?
        OR p.dni_cliente LIKE ?
        OR p.nom_cliente LIKE ?
        OR p.telefono LIKE ?
        OR p.direccion LIKE ?
      )`);
      params.push(like, like, like, like, like, like);
    }

    if (filtros.estados && filtros.estados.length > 0) {
      where.push('p.estado_servicio IN (?)');
      params.push(filtros.estados.map((e) => normalizarEstadoServicio(e)));
    }

    if (filtros.distritos && filtros.distritos.length > 0) {
      where.push('p.distrito IN (?)');
      params.push(filtros.distritos);
    }

    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

    const [[rows], [countRows], distritos] = await Promise.all([
      dbPool.query(
        `SELECT
           p.cod_pedido,
           p.cod_pedido_win,
           p.dni_cliente,
           p.nom_cliente,
           p.estado_servicio,
           p.subestado_servicio,
           p.situacion,
           p.plan,
           p.telefono,
           p.telefono_alternativo,
           p.direccion,
           p.departamento,
           p.provincia,
           p.distrito,
           COALESCE(NULLIF(TRIM(zd.zona), ''), NULLIF(TRIM(p.zona), '')) AS zona,
           p.fecha_instalacion,
           p.fecha_activacion,
           p.fecha_baja,
           p.fecha_ultima_suspension,
           p.evento_masivo,
           p.datos_servicio,
           p.actualizado_en,
           COALESCE(ta.activos, 0) AS tickets_activos_count,
           ult.codigo_ticket AS ultimo_ticket_codigo,
           ult.estado AS ultimo_ticket_estado
         FROM dev_PLANTA_CLIENTES p
         LEFT JOIN dev_ZONAS_DISTRITO zd ON zd.distrito_norm = UPPER(TRIM(p.distrito))
         LEFT JOIN (
           SELECT cod_pedido, COUNT(*) AS activos
           FROM dev_TICKETS
           WHERE estado IN (${ESTADOS_ABIERTOS_SQL})
           GROUP BY cod_pedido
         ) ta ON ta.cod_pedido = p.cod_pedido
         LEFT JOIN (
           SELECT t1.cod_pedido, t1.codigo_ticket, t1.estado
           FROM dev_TICKETS t1
           INNER JOIN (
             SELECT cod_pedido, MAX(id_ticket) AS max_id
             FROM dev_TICKETS
             GROUP BY cod_pedido
           ) t2 ON t1.id_ticket = t2.max_id
         ) ult ON ult.cod_pedido = p.cod_pedido
         ${whereSql}
         ORDER BY p.actualizado_en DESC, p.cod_pedido DESC
         LIMIT ? OFFSET ?`,
        [...params, limit, offset]
      ),
      dbPool.query(`SELECT COUNT(*) AS total FROM dev_PLANTA_CLIENTES p ${whereSql}`, params),
      obtenerDistritosPlanta(),
    ]);

    const total = Number((countRows as { total: number }[])[0]?.total || 0);
    const data = (rows as Record<string, unknown>[]).map((r) => ({
      ...(r as unknown as PlantaClienteRegistro),
      datos_servicio: parsearJsonObjeto(r.datos_servicio),
      tickets_activos_count: Number(r.tickets_activos_count || 0),
    }));

    return {
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
      filtros: { distritos },
    };
  }

  async obtenerPorCodPedido(codPedido: string): Promise<PlantaClienteRegistro | null> {
    const clave = String(codPedido || '').trim();
    if (!clave) return null;

    const [rows] = await dbPool.query(
      `SELECT
         p.*,
         COALESCE(NULLIF(TRIM(zd.zona), ''), NULLIF(TRIM(p.zona), '')) AS zona_resuelta
       FROM dev_PLANTA_CLIENTES p
       LEFT JOIN dev_ZONAS_DISTRITO zd ON zd.distrito_norm = UPPER(TRIM(p.distrito))
       WHERE p.cod_pedido = ?
       LIMIT 1`,
      [clave]
    );

    const fila = (rows as Record<string, unknown>[])[0];
    if (!fila) return null;

    const datosServicio = parsearJsonObjeto(fila.datos_servicio) || {};

    // Enriquecer con ultima data tecnica de instalacion si existe en dev_OPERACION
    if (!datosServicio.sn_ont || !datosServicio.cto_uso) {
      const [opRows] = await dbPool
        .query(
          `SELECT datos_cto, datos_equipos
           FROM dev_OPERACION
           WHERE valida_cod_pedido = ? AND es_ultimo_cod = 1
           LIMIT 1`,
          [clave]
        )
        .catch(() => [[]]);
      const op = (opRows as Record<string, unknown>[])[0];
      if (op) {
        const cto = parsearJsonObjeto(op.datos_cto) || {};
        const eq = parsearJsonObjeto(op.datos_equipos) || {};
        if (!datosServicio.cto_uso && cto.cto_uso) datosServicio.cto_uso = cto.cto_uso;
        if (!datosServicio.puerto && cto.puerto_utilizado) datosServicio.puerto = cto.puerto_utilizado;
        if (!datosServicio.rx_cto && cto.rx_cto) datosServicio.rx_cto = cto.rx_cto;
        if (!datosServicio.rx_roseta && cto.rx_roseta) datosServicio.rx_roseta = cto.rx_roseta;
        if (!datosServicio.sn_ont && eq.sn_ont) datosServicio.sn_ont = eq.sn_ont;
        if (!datosServicio.sn_mesh && eq.sn_mesh) datosServicio.sn_mesh = eq.sn_mesh;
      }
    }

    return {
      cod_pedido: String(fila.cod_pedido),
      cod_pedido_win: fila.cod_pedido_win ? String(fila.cod_pedido_win) : null,
      dni_cliente: fila.dni_cliente ? String(fila.dni_cliente) : null,
      nom_cliente: String(fila.nom_cliente || 'SIN NOMBRE'),
      estado_servicio: normalizarEstadoServicio(fila.estado_servicio),
      subestado_servicio: fila.subestado_servicio ? String(fila.subestado_servicio) : null,
      situacion: fila.situacion ? String(fila.situacion) : null,
      plan: fila.plan ? String(fila.plan) : null,
      telefono: fila.telefono ? String(fila.telefono) : null,
      telefono_alternativo: fila.telefono_alternativo ? String(fila.telefono_alternativo) : null,
      direccion: fila.direccion ? String(fila.direccion) : null,
      departamento: fila.departamento ? String(fila.departamento) : null,
      provincia: fila.provincia ? String(fila.provincia) : null,
      distrito: fila.distrito ? String(fila.distrito) : null,
      zona: fila.zona_resuelta ? String(fila.zona_resuelta) : fila.zona ? String(fila.zona) : null,
      fecha_instalacion: fila.fecha_instalacion ? String(fila.fecha_instalacion) : null,
      fecha_activacion: fila.fecha_activacion ? String(fila.fecha_activacion) : null,
      fecha_baja: fila.fecha_baja ? String(fila.fecha_baja) : null,
      fecha_ultima_suspension: fila.fecha_ultima_suspension
        ? String(fila.fecha_ultima_suspension)
        : null,
      evento_masivo: fila.evento_masivo ? String(fila.evento_masivo) : null,
      datos_servicio: Object.keys(datosServicio).length > 0 ? datosServicio : null,
    };
  }

  async importarLote(registros: Record<string, unknown>[]): Promise<{ importados: number }> {
    const filasPreparadas: unknown[][] = [];

    for (const r of registros) {
      const codPedido = leerCampoFlexible(r, [
        'CodPedido',
        'valida_cod_pedido',
        'codigo_pedido',
        'cod_pedido',
        'IDclientes',
        'id_contrato',
      ]);
      if (!codPedido) continue;

      const codPedidoWin = leerCampoFlexible(r, ['CodPedidoWin', 'cod_pedido_win']);
      const dniCliente = leerCampoFlexible(r, [
        'NumeroDocumento',
        'dni_cliente',
        'nro_documento',
        'dni',
      ]);
      const nomCliente =
        leerCampoFlexible(r, ['NombreCliente', 'nom_cliente', 'cliente', 'nombre']) ||
        'SIN NOMBRE';
      const estadoRaw = leerCampoFlexible(r, ['Estado', 'estado_servicio', 'estado_cliente']);
      const estadoServicio = normalizarEstadoServicio(estadoRaw);
      const subestadoServicio = leerCampoFlexible(r, ['SubEstado', 'subestado_servicio']);
      const situacion = leerCampoFlexible(r, ['Situacion']);
      const plan = leerCampoFlexible(r, ['Plan', 'Paquete', 'Campaña', 'Campana']);
      const telefono = leerCampoFlexible(r, ['telefono', 'telefono1', 'celular', 'movil']);
      const telefonoAlt = leerCampoFlexible(r, [
        'telefono_alternativo',
        'telefono2',
        'telefono_atc',
      ]);
      const direccion = leerCampoFlexible(r, ['Direccion', 'direccion_cliente']);
      const departamento = leerCampoFlexible(r, ['Departamento']);
      const provincia = leerCampoFlexible(r, ['Provincia']);
      const distrito = leerCampoFlexible(r, ['Distrito']);
      const zona = leerCampoFlexible(r, ['Zona', 'Poligono']);
      const fechaInstalacion = parsearFechaXls(
        leerCampoFlexible(r, ['FechaInstalacion', 'F_Instalacion']),
        false
      );
      const fechaActivacion = parsearFechaXls(
        leerCampoFlexible(r, ['FechaActivacion']),
        false
      );
      const fechaBaja = parsearFechaXls(leerCampoFlexible(r, ['FechaBaja']), false);
      const fechaUltSusp = parsearFechaXls(
        leerCampoFlexible(r, ['FechaUltimaSuspension']),
        false
      );
      const eventoMasivo = leerCampoFlexible(r, ['Evento_Masivo', 'evento_masivo']);

      const datosServicio: Record<string, unknown> = {};
      const snOnt = leerCampoFlexible(r, ['SN', 'sn_ont', 'serial_ont']);
      const ctoUso = leerCampoFlexible(r, ['CTO_Uso', 'CTO', 'cto1']);
      const puerto = leerCampoFlexible(r, ['Puerto Utilizado', 'Puerto', 'puerto_utilizado']);
      const snMesh = leerCampoFlexible(r, ['SN_MESH', 'sn_mesh']);
      const plazo = leerCampoFlexible(r, ['Plazo']);
      const recurrente = leerCampoFlexible(r, ['Recurrente']);
      const condominio = leerCampoFlexible(r, ['condominio']);
      const torre = leerCampoFlexible(r, ['Torre', 'torre']);
      const dpto = leerCampoFlexible(r, ['Dpto', 'nro_departamento']);
      if (snOnt) datosServicio.sn_ont = snOnt;
      if (ctoUso) datosServicio.cto_uso = ctoUso;
      if (puerto) datosServicio.puerto = puerto;
      if (snMesh) datosServicio.sn_mesh = snMesh;
      if (plazo) datosServicio.plazo = plazo;
      if (recurrente) datosServicio.recurrente = recurrente;
      if (condominio) datosServicio.condominio = condominio;
      if (torre) datosServicio.torre = torre;
      if (dpto) datosServicio.dpto = dpto;

      filasPreparadas.push([
        codPedido,
        codPedidoWin,
        dniCliente,
        nomCliente,
        estadoServicio,
        subestadoServicio,
        situacion,
        plan,
        telefono,
        telefonoAlt,
        direccion,
        departamento,
        provincia,
        distrito,
        zona,
        fechaInstalacion,
        fechaActivacion,
        fechaBaja,
        fechaUltSusp,
        eventoMasivo,
        Object.keys(datosServicio).length > 0 ? JSON.stringify(datosServicio) : null,
      ]);
    }

    if (filasPreparadas.length === 0) {
      return { importados: 0 };
    }

    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();
      const BATCH_SIZE = 250;

      for (let i = 0; i < filasPreparadas.length; i += BATCH_SIZE) {
        const lote = filasPreparadas.slice(i, i + BATCH_SIZE);
        await conn.query(
          `INSERT INTO dev_PLANTA_CLIENTES (
             cod_pedido, cod_pedido_win, dni_cliente, nom_cliente,
             estado_servicio, subestado_servicio, situacion, plan,
             telefono, telefono_alternativo, direccion,
             departamento, provincia, distrito, zona,
             fecha_instalacion, fecha_activacion, fecha_baja,
             fecha_ultima_suspension, evento_masivo, datos_servicio
           ) VALUES ?
           ON DUPLICATE KEY UPDATE
             cod_pedido_win = COALESCE(VALUES(cod_pedido_win), cod_pedido_win),
             dni_cliente = COALESCE(VALUES(dni_cliente), dni_cliente),
             nom_cliente = VALUES(nom_cliente),
             estado_servicio = VALUES(estado_servicio),
             subestado_servicio = VALUES(subestado_servicio),
             situacion = COALESCE(VALUES(situacion), situacion),
             plan = COALESCE(VALUES(plan), plan),
             telefono = COALESCE(VALUES(telefono), telefono),
             telefono_alternativo = COALESCE(VALUES(telefono_alternativo), telefono_alternativo),
             direccion = COALESCE(VALUES(direccion), direccion),
             departamento = COALESCE(VALUES(departamento), departamento),
             provincia = COALESCE(VALUES(provincia), provincia),
             distrito = COALESCE(VALUES(distrito), distrito),
             zona = COALESCE(VALUES(zona), zona),
             fecha_instalacion = COALESCE(VALUES(fecha_instalacion), fecha_instalacion),
             fecha_activacion = COALESCE(VALUES(fecha_activacion), fecha_activacion),
             fecha_baja = VALUES(fecha_baja),
             fecha_ultima_suspension = COALESCE(VALUES(fecha_ultima_suspension), fecha_ultima_suspension),
             evento_masivo = VALUES(evento_masivo),
             datos_servicio = COALESCE(VALUES(datos_servicio), datos_servicio)`,
          [lote]
        );
      }

      await conn.commit();
      invalidarCachePlanta();
      return { importados: filasPreparadas.length };
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  }
}

export const plantaClientesProvider: PlantaClientesProvider = new MysqlPlantaClientesProvider();
