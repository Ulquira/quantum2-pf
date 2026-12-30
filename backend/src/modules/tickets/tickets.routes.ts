// Etiqueta: Endpoints del modulo interno de averias y tickets (Planta, AT, VT, escalamiento atomico y logs)
import { Router } from 'express';
import type { ResultSetHeader } from 'mysql2';
import { dbPool } from '../../config/db';
import { extraerActorRequest } from '../../services/operacionLogService';
import { plantaClientesProvider } from '../../services/plantaClientesProvider';
import {
  generarSiguienteCodigo,
  registrarLogTicket,
  type AccionLogTicket,
} from '../../services/ticketSecuenciaService';
import {
  actualizarTipificacion,
  crearTipificacion,
  eliminarTipificacion,
  importarTipificacionesLote,
  listarTipificaciones,
  obtenerTipificacionPorId,
} from '../../services/tipificacionesService';
import { requerirRoles } from '../../shared/authMiddleware';
import {
  ESTADOS_TICKET_ABIERTOS,
  ESTADOS_TICKET_FINALES,
  esAreaTicketValida,
  normalizarDerivacionOnt,
  validarEscalamientoTicket,
} from '../../shared/ticketRules';

export const ticketsRouter = Router();

const ESTADOS_ABIERTOS_LISTA = Array.from(ESTADOS_TICKET_ABIERTOS);
const ESTADOS_ABIERTOS_SQL = ESTADOS_ABIERTOS_LISTA.map((e) => `'${e}'`).join(', ');

const parsearParamMulti = (raw: unknown): string[] => {
  if (typeof raw !== 'string' && !Array.isArray(raw)) return [];
  const texto = Array.isArray(raw) ? raw.join(',') : raw;
  return Array.from(
    new Set(
      texto
        .split(',')
        .map((item) => item.trim())
        .filter((item) => Boolean(item) && item.toUpperCase() !== 'TODOS')
    )
  );
};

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

let cacheResumenTickets: { expiraMs: number; payload: unknown } | null = null;

export const invalidarCacheTickets = (): void => {
  cacheResumenTickets = null;
};

const obtenerTicketPorIdentificador = async (idRaw: string) => {
  const limpio = String(idRaw || '').trim();
  const esNumerico = /^\d+$/.test(limpio);
  const [rows] = await dbPool.query(
    esNumerico
      ? 'SELECT * FROM dev_TICKETS WHERE id_ticket = ? LIMIT 1'
      : 'SELECT * FROM dev_TICKETS WHERE UPPER(codigo_ticket) = UPPER(?) LIMIT 1',
    [esNumerico ? Number(limpio) : limpio]
  );
  return (rows as Record<string, unknown>[])[0] || null;
};

// Etiqueta: KPI y contadores para barra lateral de Averias / Tickets
ticketsRouter.get('/resumen', async (_req, res) => {
  const ahora = Date.now();
  if (cacheResumenTickets && cacheResumenTickets.expiraMs > ahora) {
    return res.json(cacheResumenTickets.payload);
  }

  try {
    const [[plantaRows], [ticketRows], [interRows]] = await Promise.all([
      dbPool.query(
        `SELECT
           COUNT(*) AS planta_total,
           SUM(CASE WHEN estado_servicio = 'VIGENTE' THEN 1 ELSE 0 END) AS planta_vigente
         FROM dev_PLANTA_CLIENTES`
      ),
      dbPool.query(
        `SELECT
           SUM(CASE WHEN area_actual = 'AT' THEN 1 ELSE 0 END) AS at_total,
           SUM(CASE WHEN area_actual = 'AT' AND estado IN (${ESTADOS_ABIERTOS_SQL}) THEN 1 ELSE 0 END) AS at_activos,
           SUM(CASE WHEN area_actual = 'AT' AND estado = 'PENDIENTE' THEN 1 ELSE 0 END) AS at_pendientes,
           SUM(CASE WHEN area_actual = 'AT' AND estado = 'EN_ATENCION' THEN 1 ELSE 0 END) AS at_en_atencion,
           SUM(CASE WHEN area_actual = 'AT' AND estado = 'ESCALADO' THEN 1 ELSE 0 END) AS at_escalados,
           SUM(CASE WHEN area_actual = 'AT' AND estado = 'FINALIZADO' THEN 1 ELSE 0 END) AS at_finalizados,
           SUM(CASE WHEN area_actual = 'AT' AND tipo_derivacion = 'LOS_ROJO' AND estado IN (${ESTADOS_ABIERTOS_SQL}) THEN 1 ELSE 0 END) AS at_los_rojo_activos,
           SUM(CASE WHEN area_actual = 'AT' AND tipo_derivacion = 'LOS_VERDE' AND estado IN (${ESTADOS_ABIERTOS_SQL}) THEN 1 ELSE 0 END) AS at_los_verde_activos,
           SUM(CASE WHEN area_actual = 'VT' THEN 1 ELSE 0 END) AS vt_total,
           SUM(CASE WHEN area_actual = 'VT' AND estado IN (${ESTADOS_ABIERTOS_SQL}) THEN 1 ELSE 0 END) AS vt_activos,
           SUM(CASE WHEN area_actual = 'VT' AND estado = 'PENDIENTE' THEN 1 ELSE 0 END) AS vt_pendientes,
           SUM(CASE WHEN area_actual = 'VT' AND estado = 'PROGRAMADO' THEN 1 ELSE 0 END) AS vt_programados,
           SUM(CASE WHEN area_actual = 'VT' AND estado = 'FINALIZADO' THEN 1 ELSE 0 END) AS vt_finalizados,
           SUM(CASE WHEN area_actual = 'VT' AND tipo_derivacion = 'LOS_ROJO' AND estado IN (${ESTADOS_ABIERTOS_SQL}) THEN 1 ELSE 0 END) AS vt_los_rojo_activos,
           SUM(CASE WHEN area_actual = 'VT' AND tipo_derivacion = 'LOS_VERDE' AND estado IN (${ESTADOS_ABIERTOS_SQL}) THEN 1 ELSE 0 END) AS vt_los_verde_activos,
           SUM(CASE WHEN tipo_derivacion = 'LOS_ROJO' AND estado IN (${ESTADOS_ABIERTOS_SQL}) THEN 1 ELSE 0 END) AS los_rojo_activos,
           SUM(CASE WHEN tipo_derivacion = 'LOS_VERDE' AND estado IN (${ESTADOS_ABIERTOS_SQL}) THEN 1 ELSE 0 END) AS los_verde_activos,
           SUM(CASE WHEN estado = 'FINALIZADO' AND DATE(closed_at) = CURDATE() THEN 1 ELSE 0 END) AS finalizados_hoy
         FROM dev_TICKETS`
      ),
      dbPool
        .query(
          `SELECT COUNT(*) AS interacciones_hoy
           FROM dev_ATC_INTERACCIONES
           WHERE DATE(created_at) = CURDATE()`
        )
        .catch(() => [[{ interacciones_hoy: 0 }]]),
    ]);

    const p = (plantaRows as Record<string, number | null>[])[0] || {};
    const t = (ticketRows as Record<string, number | null>[])[0] || {};
    const i = (interRows as Record<string, number | null>[])[0] || {};

    const payload = {
      planta_total: Number(p.planta_total || 0),
      planta_vigente: Number(p.planta_vigente || 0),
      interacciones_hoy: Number(i.interacciones_hoy || 0),
      at_total: Number(t.at_total || 0),
      at_activos: Number(t.at_activos || 0),
      at_pendientes: Number(t.at_pendientes || 0),
      at_en_atencion: Number(t.at_en_atencion || 0),
      at_escalados: Number(t.at_escalados || 0),
      at_finalizados: Number(t.at_finalizados || 0),
      at_los_rojo_activos: Number(t.at_los_rojo_activos || 0),
      at_los_verde_activos: Number(t.at_los_verde_activos || 0),
      vt_total: Number(t.vt_total || 0),
      vt_activos: Number(t.vt_activos || 0),
      vt_pendientes: Number(t.vt_pendientes || 0),
      vt_programados: Number(t.vt_programados || 0),
      vt_finalizados: Number(t.vt_finalizados || 0),
      vt_los_rojo_activos: Number(t.vt_los_rojo_activos || 0),
      vt_los_verde_activos: Number(t.vt_los_verde_activos || 0),
      los_rojo_activos: Number(t.los_rojo_activos || 0),
      los_verde_activos: Number(t.los_verde_activos || 0),
      finalizados_hoy: Number(t.finalizados_hoy || 0),
    };

    cacheResumenTickets = { payload, expiraMs: ahora + 10_000 };
    res.json(payload);
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

// Etiqueta: Buscador rapido ATC por Documento/DNI, Codigo de Pedido o Nombre
ticketsRouter.get('/atc/buscar', async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (q.length < 2) {
    return res.json({ data: [] });
  }

  const like = `%${q}%`;
  try {
    const [rows] = await dbPool.query(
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
         COALESCE(ta.activos, 0) AS tickets_activos_count,
         COALESCE(ic.total_int, 0) AS interacciones_count,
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
         SELECT cod_pedido, COUNT(*) AS total_int
         FROM dev_ATC_INTERACCIONES
         GROUP BY cod_pedido
       ) ic ON ic.cod_pedido = p.cod_pedido
       LEFT JOIN (
         SELECT t1.cod_pedido, t1.codigo_ticket, t1.estado
         FROM dev_TICKETS t1
         INNER JOIN (
           SELECT cod_pedido, MAX(id_ticket) AS max_id
           FROM dev_TICKETS
           GROUP BY cod_pedido
         ) t2 ON t1.id_ticket = t2.max_id
       ) ult ON ult.cod_pedido = p.cod_pedido
       WHERE p.dni_cliente = ?
          OR p.cod_pedido = ?
          OR p.cod_pedido_win = ?
          OR p.dni_cliente LIKE ?
          OR p.cod_pedido LIKE ?
          OR p.nom_cliente LIKE ?
          OR p.telefono LIKE ?
       ORDER BY
         CASE
           WHEN p.dni_cliente = ? OR p.cod_pedido = ? THEN 0
           ELSE 1
         END,
         CASE WHEN p.estado_servicio = 'VIGENTE' THEN 0 ELSE 1 END,
         p.actualizado_en DESC
       LIMIT 15`,
      [q, q, q, like, like, like, like, q, q]
    );

    const data = (rows as Record<string, unknown>[]).map((r) => ({
      ...r,
      datos_servicio: parsearJsonObjeto(r.datos_servicio),
      tickets_activos_count: Number(r.tickets_activos_count || 0),
      interacciones_count: Number(r.interacciones_count || 0),
    }));

    res.json({ data });
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

// Etiqueta: Expediente 360 del cliente (perfil, contratos por DNI, tickets e interacciones ATC)
ticketsRouter.get('/atc/cliente/:codPedido/expediente', async (req, res) => {
  const codPedido = String(req.params.codPedido || '').trim();
  if (!codPedido) {
    return res.status(400).json({ error: 'Código de pedido requerido.' });
  }

  try {
    const cliente = await plantaClientesProvider.obtenerPorCodPedido(codPedido);
    if (!cliente) {
      return res.status(404).json({ error: 'Cliente no encontrado en la planta.' });
    }

    const dni = (cliente.dni_cliente || '').trim();

    const [[contratosRows], [ticketsRows], [interaccionesRows]] = await Promise.all([
      dni
        ? dbPool.query(
            `SELECT cod_pedido, estado_servicio, plan, distrito, direccion
             FROM dev_PLANTA_CLIENTES
             WHERE dni_cliente = ?
             ORDER BY CASE WHEN estado_servicio = 'VIGENTE' THEN 0 ELSE 1 END, cod_pedido DESC`,
            [dni]
          )
        : Promise.resolve([[]]),
      dbPool.query(
        dni
          ? `SELECT * FROM dev_TICKETS
             WHERE cod_pedido = ? OR (dni_cliente <> '' AND dni_cliente = ?)
             ORDER BY id_ticket DESC`
          : `SELECT * FROM dev_TICKETS
             WHERE cod_pedido = ?
             ORDER BY id_ticket DESC`,
        dni ? [codPedido, dni] : [codPedido]
      ),
      dbPool.query(
        dni
          ? `SELECT * FROM dev_ATC_INTERACCIONES
             WHERE cod_pedido = ? OR (dni_cliente <> '' AND dni_cliente = ?)
             ORDER BY id_interaccion DESC`
          : `SELECT * FROM dev_ATC_INTERACCIONES
             WHERE cod_pedido = ?
             ORDER BY id_interaccion DESC`,
        dni ? [codPedido, dni] : [codPedido]
      ),
    ]);

    const tickets = (ticketsRows as Record<string, unknown>[]).map((t) => ({
      ...t,
      datos_tecnicos: parsearJsonObjeto(t.datos_tecnicos),
    }));
    const ticketIds = tickets
      .map((t) => Number((t as Record<string, unknown>).id_ticket))
      .filter((id) => Number.isFinite(id) && id > 0);
    const [ticketLogsRows] =
      ticketIds.length > 0
        ? await dbPool.query(
            `SELECT * FROM dev_TICKET_LOGS
             WHERE id_ticket IN (?)
             ORDER BY fecha_evento DESC, id_log DESC
             LIMIT 60`,
            [ticketIds]
          )
        : [[]];

    const ticketsActivos = tickets.filter((t) =>
      ESTADOS_TICKET_ABIERTOS.has(String((t as Record<string, unknown>).estado || '').toUpperCase())
    );
    const interacciones = interaccionesRows as Record<string, unknown>[];
    const ultimaInt = interacciones[0];

    res.json({
      cliente: {
        ...cliente,
        tickets_activos_count: ticketsActivos.length,
        interacciones_count: interacciones.length,
        ultimo_ticket_codigo: tickets[0] ? String((tickets[0] as Record<string, unknown>).codigo_ticket) : null,
        ultimo_ticket_estado: tickets[0] ? String((tickets[0] as Record<string, unknown>).estado) : null,
      },
      contratos_mismo_dni: contratosRows,
      tickets,
      tickets_activos: ticketsActivos,
      interacciones,
      ticket_logs: ticketLogsRows,
      resumen_cliente: {
        total_interacciones: interacciones.length,
        total_tickets: tickets.length,
        tickets_activos: ticketsActivos.length,
        ultima_interaccion_at: ultimaInt ? ultimaInt.created_at : null,
      },
    });
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

// Etiqueta: Registro de cada llamada/interaccion ATC (con o sin ticket AT/VT)
ticketsRouter.post('/atc/interacciones', async (req, res) => {
  const codPedido = String(req.body?.cod_pedido || '').trim();
  const canal = String(req.body?.canal || 'LLAMADA_ENTRANTE').trim().toUpperCase().slice(0, 40);
  const categoria = String(req.body?.categoria || 'CONSULTA').trim().toUpperCase().slice(0, 80);
  const resultado = String(req.body?.resultado || 'SEGUIMIENTO_REGISTRADO')
    .trim()
    .toUpperCase()
    .slice(0, 80);
  const telefonoContacto = req.body?.telefono_contacto
    ? String(req.body.telefono_contacto).trim().slice(0, 60)
    : null;
  const resumen = String(req.body?.resumen || '').trim();

  if (!codPedido || !resumen) {
    return res.status(400).json({ error: 'Código de pedido y resumen de la llamada son obligatorios.' });
  }

  try {
    const cliente = await plantaClientesProvider.obtenerPorCodPedido(codPedido);
    if (!cliente) {
      return res.status(404).json({ error: 'El cliente no existe en la planta.' });
    }

    const actor = await extraerActorRequest(req);
    const [result] = await dbPool.query<ResultSetHeader>(
      `INSERT INTO dev_ATC_INTERACCIONES (
         cod_pedido, dni_cliente, nom_cliente,
         canal, categoria, resultado,
         telefono_contacto, resumen,
         asesor_id, asesor_nombre, asesor_rol
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        cliente.cod_pedido,
        cliente.dni_cliente || '',
        cliente.nom_cliente,
        canal,
        categoria,
        resultado,
        telefonoContacto || cliente.telefono || cliente.telefono_alternativo,
        resumen,
        actor?.usuario_id ?? null,
        actor?.usuario_nombre ?? null,
        actor?.usuario_rol ?? null,
      ]
    );

    invalidarCacheTickets();
    res.status(201).json({ ok: true, id_interaccion: Number(result.insertId) });
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

// Etiqueta: Consulta de planta total de clientes via adaptador desacoplado
ticketsRouter.get('/planta', async (req, res) => {
  try {
    const page = Math.max(1, Number(req.query.page || 1) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 25) || 25));
    const q = String(req.query.q || '').trim();
    const estados = parsearParamMulti(req.query.estado);
    const distritos = parsearParamMulti(req.query.distrito);

    const resultado = await plantaClientesProvider.buscar({
      q,
      estados,
      distritos,
      page,
      limit,
    });
    res.json(resultado);
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

// Etiqueta: Importacion masiva por lotes de la base total de clientes (Excel/CSV)
ticketsRouter.post(
  '/planta/importar',
  requerirRoles('ADMIN', 'SUPERVISOR', 'ATC', 'ASESOR'),
  async (req, res) => {
    const registros: Record<string, unknown>[] = req.body?.registros || [];
    if (!Array.isArray(registros) || registros.length === 0) {
      return res.status(400).json({ error: 'El archivo no contiene registros válidos.' });
    }

    try {
      const { importados } = await plantaClientesProvider.importarLote(registros);
      if (importados === 0) {
        return res.status(400).json({
          error: 'No se encontraron filas con código de pedido válido (CodPedido / valida_cod_pedido).',
        });
      }
      invalidarCacheTickets();
      res.json({ ok: true, importados });
    } catch (error) {
      res.status(500).json({ error: (error as Error).message });
    }
  }
);

// Etiqueta: Historial de tickets de un cliente de planta por codigo de pedido o DNI
ticketsRouter.get('/planta/:codPedido/historial', async (req, res) => {
  try {
    const codPedido = String(req.params.codPedido || '').trim();
    const cliente = await plantaClientesProvider.obtenerPorCodPedido(codPedido);
    if (!cliente) {
      return res.status(404).json({ error: 'Cliente no encontrado en la planta.' });
    }

    const [rows] = await dbPool.query(
      cliente.dni_cliente
        ? `SELECT * FROM dev_TICKETS
           WHERE cod_pedido = ? OR dni_cliente = ?
           ORDER BY id_ticket DESC`
        : `SELECT * FROM dev_TICKETS
           WHERE cod_pedido = ?
           ORDER BY id_ticket DESC`,
      cliente.dni_cliente ? [codPedido, cliente.dni_cliente] : [codPedido]
    );

    const tickets = (rows as Record<string, unknown>[]).map((t) => ({
      ...t,
      datos_tecnicos: parsearJsonObjeto(t.datos_tecnicos),
    }));
    const ticketsActivos = tickets.filter((t) =>
      ESTADOS_TICKET_ABIERTOS.has(String((t as Record<string, unknown>).estado || '').toUpperCase())
    );

    res.json({
      cliente,
      tickets,
      tickets_activos: ticketsActivos,
    });
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

// Etiqueta: Bandeja paginada de tickets con filtros multiseleccion
ticketsRouter.get('/', async (req, res) => {
  const page = Math.max(1, Number(req.query.page || 1) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit || 25) || 25));
  const offset = (page - 1) * limit;

  const q = String(req.query.q || '').trim();
  const areas = parsearParamMulti(req.query.area).map((a) => a.toUpperCase());
  const derivaciones = parsearParamMulti(req.query.tipo_derivacion).map((d) => d.toUpperCase());
  const estados = parsearParamMulti(req.query.estado).map((e) => e.toUpperCase());
  const distritos = parsearParamMulti(req.query.distrito);
  const fechaDesde = String(req.query.fecha_desde || '').trim().slice(0, 10);
  const fechaHasta = String(req.query.fecha_hasta || '').trim().slice(0, 10);
  const soloUltimo = req.query.solo_ultimo === '1' || req.query.solo_ultimo === 'true';

  const where: string[] = [];
  const params: unknown[] = [];

  if (soloUltimo) {
    where.push('t.es_ultimo_del_caso = 1');
  }

  // Visibilidad acotada para rol PARTNER: solo sus VT asignados
  const rolAuth = (req.usuarioAuth?.rol || '').toUpperCase();
  if (rolAuth === 'PARTNER') {
    where.push("t.area_actual = 'VT'");
  }

  if (q) {
    const like = `%${q}%`;
    where.push(`(
      t.codigo_ticket LIKE ?
      OR t.codigo_caso LIKE ?
      OR t.cod_pedido LIKE ?
      OR t.dni_cliente LIKE ?
      OR t.nom_cliente LIKE ?
      OR t.cuadrilla LIKE ?
      OR t.motivo LIKE ?
    )`);
    params.push(like, like, like, like, like, like, like);
  }

  if (areas.length > 0) {
    where.push('t.area_actual IN (?)');
    params.push(areas);
  }

  if (derivaciones.length > 0) {
    where.push('t.tipo_derivacion IN (?)');
    params.push(derivaciones);
  }

  if (estados.length > 0) {
    where.push('t.estado IN (?)');
    params.push(estados);
  }

  if (distritos.length > 0) {
    where.push('t.distrito IN (?)');
    params.push(distritos);
  }

  if (fechaDesde) {
    where.push('t.created_at >= ?');
    params.push(`${fechaDesde} 00:00:00`);
  }

  if (fechaHasta) {
    where.push('t.created_at <= ?');
    params.push(`${fechaHasta} 23:59:59`);
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

  try {
    const [[rows], [countRows], [distRows]] = await Promise.all([
      dbPool.query(
        `SELECT t.*
         FROM dev_TICKETS t
         ${whereSql}
         ORDER BY
           FIELD(t.tipo_derivacion, 'LOS_ROJO', 'LOS_VERDE', 'OTRO'),
           t.id_ticket DESC
         LIMIT ? OFFSET ?`,
        [...params, limit, offset]
      ),
      dbPool.query(`SELECT COUNT(*) AS total FROM dev_TICKETS t ${whereSql}`, params),
      dbPool.query(
        `SELECT DISTINCT distrito
         FROM dev_TICKETS
         WHERE distrito IS NOT NULL AND TRIM(distrito) <> ''
         ORDER BY distrito ASC`
      ),
    ]);

    const total = Number((countRows as { total: number }[])[0]?.total || 0);
    const data = (rows as Record<string, unknown>[]).map((t) => ({
      ...t,
      datos_tecnicos: parsearJsonObjeto(t.datos_tecnicos),
    }));

    res.json({
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
      filtros: {
        distritos: (distRows as { distrito: string }[]).map((r) => r.distrito),
      },
    });
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

// Etiqueta: Creacion atomica de ticket (CASO-xxxx + AT-xxxx o VT-xxxx) con validacion de estado y reiterativo
ticketsRouter.post('/', async (req, res) => {
  const codPedido = String(req.body?.cod_pedido || '').trim();
  const idTipificacionRaw = req.body?.id_tipificacion;
  const idTipificacion =
    idTipificacionRaw !== undefined &&
    idTipificacionRaw !== null &&
    /^\d+$/.test(String(idTipificacionRaw).trim())
      ? Number(idTipificacionRaw)
      : null;

  let areaDestinoRaw = String(req.body?.area_destino || '').trim().toUpperCase();
  let tipoDerivacionRaw = req.body?.tipo_derivacion;
  let derivacionDetalle = req.body?.derivacion_detalle
    ? String(req.body.derivacion_detalle).trim().slice(0, 160)
    : null;
  let medio = req.body?.medio ? String(req.body.medio).trim().slice(0, 80) : null;
  let tipoAveria = req.body?.tipo_averia
    ? String(req.body.tipo_averia).trim().slice(0, 120)
    : null;
  let motivo = req.body?.motivo ? String(req.body.motivo).trim().slice(0, 200) : null;
  const canal = req.body?.canal
    ? String(req.body.canal).trim().toUpperCase().slice(0, 40)
    : 'LLAMADA_ENTRANTE';
  const telefonoContacto = req.body?.telefono_contacto
    ? String(req.body.telefono_contacto).trim().slice(0, 60)
    : null;
  const obsAtc = req.body?.obs_atc ? String(req.body.obs_atc).trim() : null;
  const fechaProgramacion = req.body?.fecha_programacion
    ? String(req.body.fecha_programacion).trim().slice(0, 10)
    : null;
  const tramo = req.body?.tramo ? String(req.body.tramo).trim().slice(0, 40) : null;
  const forzarEstadoNoVigente = Boolean(req.body?.forzar_estado_no_vigente);
  const permitirReiterativo = Boolean(req.body?.permitir_reiterativo);
  const datosTecnicosExtra = parsearJsonObjeto(req.body?.datos_tecnicos);

  if (!codPedido) {
    return res.status(400).json({ error: 'Código de pedido obligatorio.' });
  }

  try {
    let tipifResueltaId: number | null = null;
    if (idTipificacion) {
      const tipif = await obtenerTipificacionPorId(idTipificacion);
      if (tipif) {
        tipifResueltaId = tipif.id_tipificacion;
        if (!areaDestinoRaw && esAreaTicketValida(tipif.area_destino)) {
          areaDestinoRaw = tipif.area_destino;
        }
        if (!medio) medio = tipif.medio.slice(0, 80);
        if (!tipoAveria) tipoAveria = tipif.tipo.slice(0, 120);
        if (!motivo) motivo = tipif.motivo.slice(0, 200);
        if (!derivacionDetalle) derivacionDetalle = tipif.derivacion.slice(0, 160);
        if (!tipoDerivacionRaw) tipoDerivacionRaw = tipif.tipo_derivacion_ont;
      }
    }

    const tipoDerivacion = normalizarDerivacionOnt(tipoDerivacionRaw);

    if (!esAreaTicketValida(areaDestinoRaw)) {
      return res.status(400).json({ error: 'Área destino inválida. Seleccione AT o VT.' });
    }

    const cliente = await plantaClientesProvider.obtenerPorCodPedido(codPedido);
    if (!cliente) {
      return res.status(404).json({ error: 'El cliente no existe en la planta.' });
    }

    if (cliente.estado_servicio !== 'VIGENTE' && !forzarEstadoNoVigente) {
      return res.status(409).json({
        error: `El servicio se encuentra en estado ${cliente.estado_servicio}. Confirme para crear el ticket de todos modos.`,
        code: 'CLIENTE_NO_VIGENTE',
        estado_servicio: cliente.estado_servicio,
      });
    }

    const [activosRows] = await dbPool.query(
      `SELECT id_ticket, codigo_ticket, codigo_caso, area_actual, estado
       FROM dev_TICKETS
       WHERE cod_pedido = ? AND estado IN (${ESTADOS_ABIERTOS_SQL})
       ORDER BY id_ticket DESC
       LIMIT 1`,
      [codPedido]
    );
    const ticketActivo = (activosRows as Record<string, unknown>[])[0];

    if (ticketActivo && !permitirReiterativo) {
      return res.status(409).json({
        error: `El cliente ya tiene un ticket abierto (${ticketActivo.codigo_ticket} - ${ticketActivo.estado}).`,
        code: 'TICKET_ACTIVO_EXISTENTE',
        ticket_activo: ticketActivo,
      });
    }

    const actor = await extraerActorRequest(req);
    const areaOrigen = actor?.usuario_rol === 'AT' ? 'AT' : 'ATC';
    const datosTecnicos = {
      ...(cliente.datos_servicio || {}),
      ...(datosTecnicosExtra || {}),
    };

    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();

      const codigoCaso = await generarSiguienteCodigo(conn, 'CASO', 'Caso Unificado ATC');
      const codigoTicket = await generarSiguienteCodigo(
        conn,
        areaDestinoRaw,
        areaDestinoRaw === 'AT'
          ? 'Atención Tecnológica (1ra Línea)'
          : 'Visita Técnica (2da Línea)'
      );

      const [insertRes] = await conn.query<ResultSetHeader>(
        `INSERT INTO dev_TICKETS (
           codigo_ticket, codigo_caso, ticket_origen_id,
           cod_pedido, dni_cliente, nom_cliente, estado_servicio_al_crear,
           area_origen, area_actual, tipo_derivacion, id_tipificacion, derivacion_detalle,
           medio, tipo_averia, motivo, estado, subestado, es_ultimo_del_caso,
           telefono_contacto, direccion_cliente, distrito, zona,
           asesor_atc_id, asesor_atc_nombre,
           fecha_programacion, tramo, obs_atc, datos_tecnicos
         ) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDIENTE', NULL, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          codigoTicket,
          codigoCaso,
          cliente.cod_pedido,
          cliente.dni_cliente || '',
          cliente.nom_cliente,
          cliente.estado_servicio,
          areaOrigen,
          areaDestinoRaw,
          tipoDerivacion,
          tipifResueltaId,
          derivacionDetalle,
          medio,
          tipoAveria,
          motivo,
          telefonoContacto || cliente.telefono || cliente.telefono_alternativo,
          cliente.direccion,
          cliente.distrito,
          cliente.zona,
          actor?.usuario_id ?? null,
          actor?.usuario_nombre ?? null,
          fechaProgramacion || null,
          fechaProgramacion ? tramo : null,
          obsAtc,
          Object.keys(datosTecnicos).length > 0 ? JSON.stringify(datosTecnicos) : null,
        ]
      );

      const idTicket = Number(insertRes.insertId);
      await registrarLogTicket(conn, {
        id_ticket: idTicket,
        codigo_ticket: codigoTicket,
        codigo_caso: codigoCaso,
        accion: 'CREACION',
        area_anterior: areaOrigen,
        area_nueva: areaDestinoRaw,
        estado_anterior: null,
        estado_nuevo: 'PENDIENTE',
        usuario_id: actor?.usuario_id,
        usuario_nombre: actor?.usuario_nombre,
        usuario_rol: actor?.usuario_rol,
        detalle: `Ticket ${codigoTicket} creado para ${areaDestinoRaw} (${derivacionDetalle || tipoDerivacion})${tipoAveria ? ` · ${tipoAveria}` : ''}`,
        cambios: {
          tipo_derivacion: tipoDerivacion,
          derivacion_detalle: derivacionDetalle,
          id_tipificacion: tipifResueltaId,
          estado_servicio: cliente.estado_servicio,
          reiterativo: Boolean(ticketActivo),
        },
      });

      // Registro automatico de la interaccion ATC al generar un ticket (canal separado de medio/categoria)
      await conn.query(
        `INSERT INTO dev_ATC_INTERACCIONES (
           cod_pedido, dni_cliente, nom_cliente,
           canal, categoria, resultado,
           telefono_contacto, resumen,
           id_ticket, codigo_ticket,
           asesor_id, asesor_nombre, asesor_rol
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          cliente.cod_pedido,
          cliente.dni_cliente || '',
          cliente.nom_cliente,
          canal,
          (tipoAveria || 'AVERIA').slice(0, 80),
          `DERIVADO_${areaDestinoRaw}`,
          telefonoContacto || cliente.telefono || cliente.telefono_alternativo,
          obsAtc || motivo || `Ticket ${codigoTicket} generado para ${areaDestinoRaw}`,
          idTicket,
          codigoTicket,
          actor?.usuario_id ?? null,
          actor?.usuario_nombre ?? null,
          actor?.usuario_rol ?? null,
        ]
      );

      await conn.commit();
      invalidarCacheTickets();

      res.status(201).json({
        ok: true,
        id_ticket: idTicket,
        codigo_ticket: codigoTicket,
        codigo_caso: codigoCaso,
      });
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

// Etiqueta: ABM e importacion de la tabla maestra de tipificaciones (antes de /:id/detalle)
ticketsRouter.get('/tipificaciones', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    const area = String(req.query.area || '').trim();
    const medio = String(req.query.medio || '').trim();
    const incluirInactivas =
      req.query.incluir_inactivas === '1' || req.query.incluir_inactivas === 'true';
    const filtrarRol = req.query.filtrar_rol === '1' || req.query.filtrar_rol === 'true';

    const resultado = await listarTipificaciones({
      q,
      area,
      medio,
      incluirInactivas,
      rolFiltrar: filtrarRol ? req.usuarioAuth?.rol : undefined,
    });
    res.json(resultado);
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

ticketsRouter.post(
  '/tipificaciones/importar',
  requerirRoles('ADMIN', 'SUPERVISOR'),
  async (req, res) => {
    const registros: Record<string, unknown>[] = req.body?.registros || [];
    if (!Array.isArray(registros) || registros.length === 0) {
      return res.status(400).json({ error: 'El archivo no contiene registros válidos.' });
    }
    try {
      const resultado = await importarTipificacionesLote(registros);
      if (resultado.importados === 0) {
        return res.status(400).json({
          error: 'No se encontraron filas válidas con Medio, Tipo y Motivo.',
        });
      }
      res.json({ ok: true, ...resultado });
    } catch (error) {
      res.status(500).json({ error: (error as Error).message });
    }
  }
);

ticketsRouter.post(
  '/tipificaciones',
  requerirRoles('ADMIN', 'SUPERVISOR'),
  async (req, res) => {
    try {
      const creada = await crearTipificacion(req.body || {});
      res.status(201).json({ ok: true, data: creada });
    } catch (error) {
      const msg = (error as Error).message;
      const code = (error as { code?: string }).code;
      if (code === 'ER_DUP_ENTRY') {
        return res.status(409).json({
          error: 'Ya existe una tipificación idéntica (misma área, medio, tipo y motivo).',
        });
      }
      res.status(400).json({ error: msg });
    }
  }
);

ticketsRouter.patch(
  '/tipificaciones/:id',
  requerirRoles('ADMIN', 'SUPERVISOR'),
  async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'ID de tipificación inválido.' });
    }
    try {
      const actualizada = await actualizarTipificacion(id, req.body || {});
      if (!actualizada) {
        return res.status(404).json({ error: 'Tipificación no encontrada.' });
      }
      res.json({ ok: true, data: actualizada });
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code === 'ER_DUP_ENTRY') {
        return res.status(409).json({
          error: 'Ya existe otra tipificación con la misma combinación (área, medio, tipo y motivo).',
        });
      }
      res.status(400).json({ error: (error as Error).message });
    }
  }
);

ticketsRouter.delete(
  '/tipificaciones/:id',
  requerirRoles('ADMIN', 'SUPERVISOR'),
  async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'ID de tipificación inválido.' });
    }
    try {
      const resultado = await eliminarTipificacion(id);
      if (!resultado) {
        return res.status(404).json({ error: 'Tipificación no encontrada.' });
      }
      res.json(resultado);
    } catch (error) {
      res.status(500).json({ error: (error as Error).message });
    }
  }
);

// Etiqueta: Detalle completo del ticket, cadena de tickets del caso y timeline de auditoria
ticketsRouter.get('/:id/detalle', async (req, res) => {
  try {
    const ticket = await obtenerTicketPorIdentificador(req.params.id);
    if (!ticket) {
      return res.status(404).json({ error: 'Ticket no encontrado.' });
    }

    const codigoCaso = String(ticket.codigo_caso);
    const [[cadenaRows], [logsRows]] = await Promise.all([
      dbPool.query(
        `SELECT id_ticket, codigo_ticket, ticket_origen_id, area_origen, area_actual,
                tipo_derivacion, estado, subestado, es_ultimo_del_caso, created_at, closed_at
         FROM dev_TICKETS
         WHERE codigo_caso = ?
         ORDER BY id_ticket ASC`,
        [codigoCaso]
      ),
      dbPool.query(
        `SELECT *
         FROM dev_TICKET_LOGS
         WHERE codigo_caso = ?
         ORDER BY fecha_evento DESC, id_log DESC`,
        [codigoCaso]
      ),
    ]);

    res.json({
      ticket: {
        ...ticket,
        datos_tecnicos: parsearJsonObjeto(ticket.datos_tecnicos),
      },
      cadena_caso: cadenaRows,
      logs: logsRows,
    });
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

// Etiqueta: Actualizacion operativa del ticket (tomar caso, programar VT, asignar cuadrilla o cerrar)
ticketsRouter.patch('/:id', async (req, res) => {
  try {
    const actual = await obtenerTicketPorIdentificador(req.params.id);
    if (!actual) {
      return res.status(404).json({ error: 'Ticket no encontrado.' });
    }

    const estadoActual = String(actual.estado || '').toUpperCase();
    const idTicket = Number(actual.id_ticket);
    const actor = await extraerActorRequest(req);

    const tomarCaso = Boolean(req.body?.tomar_caso);
    const estadoReq = req.body?.estado ? String(req.body.estado).trim().toUpperCase() : null;
    const subestadoReq =
      req.body?.subestado !== undefined
        ? req.body.subestado
          ? String(req.body.subestado).trim().slice(0, 160)
          : null
        : undefined;
    const derivacionReq =
      req.body?.tipo_derivacion !== undefined
        ? normalizarDerivacionOnt(req.body.tipo_derivacion)
        : undefined;
    const obsAreaReq =
      req.body?.obs_area !== undefined
        ? req.body.obs_area
          ? String(req.body.obs_area).trim()
          : null
        : undefined;
    const solucionReq =
      req.body?.solucion !== undefined
        ? req.body.solucion
          ? String(req.body.solucion).trim().slice(0, 255)
          : null
        : undefined;
    const partnerReq =
      req.body?.partner !== undefined
        ? req.body.partner
          ? String(req.body.partner).trim().toUpperCase()
          : null
        : undefined;
    const cuadrillaReq =
      req.body?.cuadrilla !== undefined
        ? req.body.cuadrilla
          ? String(req.body.cuadrilla).trim().toUpperCase()
          : null
        : undefined;
    const idTecnicoReq =
      req.body?.id_tecnico !== undefined
        ? req.body.id_tecnico
          ? String(req.body.id_tecnico).trim()
          : null
        : undefined;
    const fechaProgReq =
      req.body?.fecha_programacion !== undefined
        ? req.body.fecha_programacion
          ? String(req.body.fecha_programacion).trim().slice(0, 10)
          : null
        : undefined;
    const tramoReq =
      req.body?.tramo !== undefined
        ? req.body.tramo
          ? String(req.body.tramo).trim().slice(0, 40)
          : null
        : undefined;

    if (estadoActual === 'ESCALADO') {
      return res.status(409).json({
        error: 'Este ticket ya fue escalado y no admite cambios. Gestione el ticket hijo.',
      });
    }

    const campos: string[] = [];
    const valores: unknown[] = [];
    let nuevoEstado = estadoReq || estadoActual;
    let accion: AccionLogTicket = 'ACTUALIZACION';

    if (tomarCaso) {
      campos.push('asesor_area_id = ?', 'asesor_area_nombre = ?');
      valores.push(actor?.usuario_id ?? null, actor?.usuario_nombre ?? null);
      if (estadoActual === 'PENDIENTE' && !estadoReq) {
        nuevoEstado = 'EN_ATENCION';
      }
      accion = 'TOMAR_CASO';
    }

    const partnerFinal = partnerReq !== undefined ? partnerReq : (actual.partner as string | null);
    const cuadrillaFinal =
      cuadrillaReq !== undefined ? cuadrillaReq : (actual.cuadrilla as string | null);

    if (partnerReq !== undefined) {
      campos.push('partner = ?');
      valores.push(partnerReq);
    }
    if (cuadrillaReq !== undefined) {
      campos.push('cuadrilla = ?');
      valores.push(cuadrillaReq);
    }

    if (idTecnicoReq !== undefined) {
      campos.push('id_tecnico = ?');
      valores.push(idTecnicoReq);
    } else if (partnerFinal && cuadrillaFinal && actual.area_actual === 'VT') {
      const [tecRows] = await dbPool.query(
        `SELECT id_user FROM dev_USER
         WHERE rol = 'TECNICO' AND activo = 1 AND UPPER(TRIM(contrata)) = ? AND UPPER(TRIM(cuadrilla)) = ?
         LIMIT 1`,
        [partnerFinal.trim().toUpperCase(), cuadrillaFinal.trim().toUpperCase()]
      );
      const idTecAuto = (tecRows as { id_user: string }[])[0]?.id_user || null;
      if (idTecAuto) {
        campos.push('id_tecnico = ?');
        valores.push(idTecAuto);
      }
    }

    if (
      actual.area_actual === 'VT' &&
      (partnerReq !== undefined || cuadrillaReq !== undefined) &&
      partnerFinal &&
      cuadrillaFinal
    ) {
      if (!estadoReq && (estadoActual === 'PENDIENTE' || estadoActual === 'EN_ATENCION')) {
        nuevoEstado = 'PROGRAMADO';
      }
      accion = 'ASIGNACION_VT';
    }

    if (derivacionReq !== undefined) {
      campos.push('tipo_derivacion = ?');
      valores.push(derivacionReq);
    }
    if (subestadoReq !== undefined) {
      campos.push('subestado = ?');
      valores.push(subestadoReq);
    }
    if (obsAreaReq !== undefined) {
      campos.push('obs_area = ?');
      valores.push(obsAreaReq);
    }
    if (solucionReq !== undefined) {
      campos.push('solucion = ?');
      valores.push(solucionReq);
    }
    if (fechaProgReq !== undefined) {
      campos.push('fecha_programacion = ?');
      valores.push(fechaProgReq);
    }
    if (tramoReq !== undefined) {
      campos.push('tramo = ?');
      valores.push(tramoReq);
    }

    if (nuevoEstado !== estadoActual || estadoReq !== null) {
      campos.push('estado = ?');
      valores.push(nuevoEstado);
      if (ESTADOS_TICKET_FINALES.has(nuevoEstado) && nuevoEstado !== 'ESCALADO') {
        campos.push('closed_at = COALESCE(closed_at, NOW())');
        accion = 'CIERRE';
      }
    }

    if (campos.length === 0) {
      return res.status(400).json({ error: 'No se enviaron cambios para guardar.' });
    }

    valores.push(idTicket);
    await dbPool.query(`UPDATE dev_TICKETS SET ${campos.join(', ')} WHERE id_ticket = ?`, valores);

    const subFinal = subestadoReq !== undefined ? subestadoReq : (actual.subestado as string | null);
    const sufijoSub = subFinal ? ` · ${subFinal}` : '';
    const detalle =
      accion === 'TOMAR_CASO'
        ? `Caso tomado por ${actor?.usuario_nombre || 'asesor'}`
        : accion === 'ASIGNACION_VT'
        ? `Asignado a ${partnerFinal || '-'} / ${cuadrillaFinal || '-'} (${nuevoEstado}${sufijoSub})`
        : accion === 'CIERRE'
        ? `Ticket cerrado como ${nuevoEstado}${sufijoSub}${solucionReq ? ` · ${solucionReq}` : ''}`
        : `Actualización de ticket (${nuevoEstado}${sufijoSub})`;

    await registrarLogTicket(dbPool, {
      id_ticket: idTicket,
      codigo_ticket: String(actual.codigo_ticket),
      codigo_caso: String(actual.codigo_caso),
      accion,
      area_anterior: String(actual.area_actual),
      area_nueva: String(actual.area_actual),
      estado_anterior: estadoActual,
      estado_nuevo: nuevoEstado,
      usuario_id: actor?.usuario_id,
      usuario_nombre: actor?.usuario_nombre,
      usuario_rol: actor?.usuario_rol,
      detalle,
    });

    invalidarCacheTickets();
    res.json({ ok: true, estado: nuevoEstado });
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

// Etiqueta: Escalamiento atomico entre areas (ej. AT-0001 -> ESCALADO + nace VT-0001 en mismo CASO)
ticketsRouter.post('/:id/escalar', async (req, res) => {
  const idRaw = String(req.params.id || '').trim();
  const esNumerico = /^\d+$/.test(idRaw);
  const areaDestino = String(req.body?.area_destino || 'VT').trim().toUpperCase();
  const motivoEscalamiento = req.body?.motivo_escalamiento
    ? String(req.body.motivo_escalamiento).trim().slice(0, 200)
    : null;
  const obsArea = req.body?.obs_area ? String(req.body.obs_area).trim() : null;
  const fechaProgramacion = req.body?.fecha_programacion
    ? String(req.body.fecha_programacion).trim().slice(0, 10)
    : null;
  const tramo = req.body?.tramo ? String(req.body.tramo).trim().slice(0, 40) : null;

  const actor = await extraerActorRequest(req);
  const conn = await dbPool.getConnection();

  try {
    await conn.beginTransaction();

    const [rows] = await conn.query(
      esNumerico
        ? 'SELECT * FROM dev_TICKETS WHERE id_ticket = ? FOR UPDATE'
        : 'SELECT * FROM dev_TICKETS WHERE UPPER(codigo_ticket) = UPPER(?) FOR UPDATE',
      [esNumerico ? Number(idRaw) : idRaw]
    );
    const origen = (rows as Record<string, unknown>[])[0];
    if (!origen) {
      await conn.rollback();
      return res.status(404).json({ error: 'Ticket origen no encontrado.' });
    }

    const validacion = validarEscalamientoTicket(
      String(origen.area_actual || ''),
      areaDestino,
      String(origen.estado || '')
    );
    if (!validacion.ok) {
      await conn.rollback();
      return res.status(409).json({ error: validacion.error });
    }

    const derivacionFinal =
      req.body?.tipo_derivacion !== undefined
        ? normalizarDerivacionOnt(req.body.tipo_derivacion)
        : normalizarDerivacionOnt(origen.tipo_derivacion);

    const idOrigen = Number(origen.id_ticket);
    const codigoOrigen = String(origen.codigo_ticket);
    const codigoCaso = String(origen.codigo_caso);
    const areaOrigen = String(origen.area_actual);

    const codigoNuevo = await generarSiguienteCodigo(
      conn,
      areaDestino,
      areaDestino === 'VT'
        ? 'Visita Técnica (2da Línea)'
        : 'Atención Tecnológica (1ra Línea)'
    );

    const obsAreaFinal = obsArea || (origen.obs_area ? String(origen.obs_area) : null);
    const obsAtcHeredada = [
      origen.obs_atc ? String(origen.obs_atc) : '',
      obsAreaFinal ? `[Diagnóstico ${areaOrigen} - ${codigoOrigen}]: ${obsAreaFinal}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    await conn.query(
      `UPDATE dev_TICKETS
       SET estado = 'ESCALADO',
           subestado = ?,
           es_ultimo_del_caso = 0,
           obs_area = COALESCE(?, obs_area),
           closed_at = NOW()
       WHERE id_ticket = ?`,
      [`ESCALADO A ${areaDestino} (${codigoNuevo})`, obsArea, idOrigen]
    );

    const [insertRes] = await conn.query<ResultSetHeader>(
      `INSERT INTO dev_TICKETS (
         codigo_ticket, codigo_caso, ticket_origen_id,
         cod_pedido, dni_cliente, nom_cliente, estado_servicio_al_crear,
         area_origen, area_actual, tipo_derivacion,
         medio, tipo_averia, motivo, estado, subestado, es_ultimo_del_caso,
         telefono_contacto, direccion_cliente, distrito, zona,
         asesor_atc_id, asesor_atc_nombre,
         fecha_programacion, tramo, obs_atc, datos_tecnicos
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDIENTE', NULL, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        codigoNuevo,
        codigoCaso,
        idOrigen,
        origen.cod_pedido,
        origen.dni_cliente,
        origen.nom_cliente,
        origen.estado_servicio_al_crear,
        areaOrigen,
        areaDestino,
        derivacionFinal,
        origen.medio,
        origen.tipo_averia,
        motivoEscalamiento || origen.motivo,
        origen.telefono_contacto,
        origen.direccion_cliente,
        origen.distrito,
        origen.zona,
        origen.asesor_atc_id,
        origen.asesor_atc_nombre,
        areaDestino === 'VT' ? fechaProgramacion : null,
        areaDestino === 'VT' ? tramo : null,
        obsAtcHeredada || null,
        origen.datos_tecnicos ? JSON.stringify(parsearJsonObjeto(origen.datos_tecnicos)) : null,
      ]
    );

    const idNuevo = Number(insertRes.insertId);

    await registrarLogTicket(conn, {
      id_ticket: idOrigen,
      codigo_ticket: codigoOrigen,
      codigo_caso: codigoCaso,
      accion: 'ESCALAMIENTO',
      area_anterior: areaOrigen,
      area_nueva: areaDestino,
      estado_anterior: String(origen.estado),
      estado_nuevo: 'ESCALADO',
      usuario_id: actor?.usuario_id,
      usuario_nombre: actor?.usuario_nombre,
      usuario_rol: actor?.usuario_rol,
      detalle: `Escalado a ${areaDestino} → generado ${codigoNuevo}${motivoEscalamiento ? ` · ${motivoEscalamiento}` : ''}`,
      cambios: {
        ticket_destino: codigoNuevo,
        tipo_derivacion: derivacionFinal,
      },
    });

    await registrarLogTicket(conn, {
      id_ticket: idNuevo,
      codigo_ticket: codigoNuevo,
      codigo_caso: codigoCaso,
      accion: 'CREACION',
      area_anterior: areaOrigen,
      area_nueva: areaDestino,
      estado_anterior: null,
      estado_nuevo: 'PENDIENTE',
      usuario_id: actor?.usuario_id,
      usuario_nombre: actor?.usuario_nombre,
      usuario_rol: actor?.usuario_rol,
      detalle: `Recibido por escalamiento desde ${codigoOrigen} (${derivacionFinal})`,
      cambios: {
        ticket_origen: codigoOrigen,
      },
    });

    await conn.commit();
    invalidarCacheTickets();

    res.status(201).json({
      ok: true,
      ticket_origen: codigoOrigen,
      id_ticket_nuevo: idNuevo,
      codigo_ticket_nuevo: codigoNuevo,
      codigo_caso: codigoCaso,
    });
  } catch (error) {
    await conn.rollback();
    res.status(500).json({ error: (error as Error).message });
  } finally {
    conn.release();
  }
});

// Etiqueta: Validar constante no usada para futuras reglas de cierre estricto
export const esEstadoTicketFinal = (estado: string): boolean =>
  ESTADOS_TICKET_FINALES.has(String(estado || '').trim().toUpperCase());
