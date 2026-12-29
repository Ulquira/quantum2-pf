import { Router } from 'express';
import type { ResultSetHeader } from 'mysql2';
import { dbPool } from '../../config/db';
import { esEstadoFinalOperacion } from '../../shared/operacionRules';
import {
  extraerActorRequest,
  registrarLogOperacion,
  type AccionLogOperacion,
} from '../../services/operacionLogService';
import { notificarOrdenAsignadaPush } from '../../services/pushNotificationService';
import { invalidarCacheClientes } from '../clientes/clientes.routes';
import { zonasRouter } from '../zonas/zonas.routes';

export const operacionesRouter = Router();

let cacheSidebarResumen: { expiraMs: number; payload: unknown } | null = null;
let cacheFiltrosOperaciones: {
  expiraMs: number;
  data: { distritos: string[]; cuadrillas: string[] };
} | null = null;

const invalidarCachesOperativos = () => {
  cacheSidebarResumen = null;
  cacheFiltrosOperaciones = null;
  invalidarCacheClientes();
};

const obtenerFiltrosOperaciones = async () => {
  const ahora = Date.now();
  if (cacheFiltrosOperaciones && cacheFiltrosOperaciones.expiraMs > ahora) {
    return cacheFiltrosOperaciones.data;
  }

  const [[distRows], [cuadRows]] = await Promise.all([
    dbPool.query(
      `SELECT DISTINCT c.Distrito
       FROM dev_OPERACION o
       INNER JOIN dev_CLIENTES c ON o.valida_cod_pedido = c.valida_cod_pedido
       WHERE c.Distrito IS NOT NULL AND TRIM(c.Distrito) <> ''
       ORDER BY c.Distrito ASC`
    ),
    dbPool.query(
      `SELECT DISTINCT Cuadrilla
       FROM dev_OPERACION
       WHERE Cuadrilla IS NOT NULL AND TRIM(Cuadrilla) <> ''
       ORDER BY Cuadrilla ASC`
    ),
  ]);

  const data = {
    distritos: (distRows as { Distrito: string }[]).map((r) => r.Distrito),
    cuadrillas: (cuadRows as { Cuadrilla: string }[]).map((r) => r.Cuadrilla),
  };
  cacheFiltrosOperaciones = { data, expiraMs: ahora + 60_000 };
  return data;
};

operacionesRouter.use('/zonas-control', zonasRouter);

interface FilaOperacionActual {
  valida_cod_pedido: string | null;
  Estado: string | null;
  SubEstado: string | null;
  Partner: string | null;
  Cuadrilla: string | null;
  id_tecnico: string | null;
  F_Asignacion: string | null;
  es_ultimo_cod: number;
  H_Fin: string | null;
}

// Etiqueta: Programacion masiva de multiples pedidos aprobados manteniendo cada validacion por pedido
operacionesRouter.post('/programar-lote', async (req, res) => {
  const pedidosRaw = Array.isArray(req.body?.pedidos)
    ? (req.body.pedidos as string[])
    : [];
  const fecha_gestion = String(req.body?.fecha_gestion || '').trim();
  const tramo_atencion = String(req.body?.tramo_atencion || '').trim();
  const telefono_adicional = req.body?.telefono_adicional;
  const comentario_programacion = req.body?.comentario_programacion;

  const pedidosUnicos = Array.from(
    new Set(pedidosRaw.map((p) => String(p || '').trim()).filter(Boolean))
  );

  if (pedidosUnicos.length === 0 || !fecha_gestion || !tramo_atencion) {
    return res.status(400).json({
      error: 'Seleccione pedidos y complete fecha y tramo horario.',
    });
  }

  const actor = await extraerActorRequest(req);
  const programados: string[] = [];
  const bloqueados: { pedido: string; motivo: string }[] = [];

  for (const codPedido of pedidosUnicos) {
    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();

      const [cliRows] = await conn.query(
        `SELECT
           valida_cod_pedido,
           UPPER(TRIM(COALESCE(JSON_UNQUOTE(JSON_EXTRACT(datos_comerciales_xls, '$.estado_validacion')), ''))) AS estado_val
         FROM dev_CLIENTES
         WHERE valida_cod_pedido = ?
         LIMIT 1`,
        [codPedido]
      );
      const cliente = (cliRows as { valida_cod_pedido: string; estado_val: string }[])[0];

      if (!cliente) {
        await conn.rollback();
        bloqueados.push({ pedido: codPedido, motivo: 'Pedido no encontrado' });
        continue;
      }

      if (!cliente.estado_val.includes('APROBADO')) {
        await conn.rollback();
        bloqueados.push({
          pedido: codPedido,
          motivo: `Sin validación APROBADO (${cliente.estado_val || 'SIN VALIDAR'})`,
        });
        continue;
      }

      const [activasRows] = await conn.query(
        `SELECT IDoperacion, Estado
         FROM dev_OPERACION
         WHERE valida_cod_pedido = ? AND es_ultimo_cod = 1
         ORDER BY Conteo_Operaciones DESC
         LIMIT 1`,
        [codPedido]
      );
      const ordenActiva = (activasRows as { IDoperacion: string; Estado: string | null }[])[0];
      const estadoActivo = (ordenActiva?.Estado || '').trim().toUpperCase();

      if (estadoActivo === 'EN CAMINO' || estadoActivo === 'EN PROCESO' || estadoActivo === 'FINALIZADO') {
        await conn.rollback();
        bloqueados.push({
          pedido: codPedido,
          motivo: `Estado actual: ${estadoActivo}`,
        });
        continue;
      }

      if (telefono_adicional !== undefined && String(telefono_adicional).trim() !== '') {
        await conn.query(
          'UPDATE dev_CLIENTES SET telefono_alternativo = ? WHERE valida_cod_pedido = ?',
          [String(telefono_adicional).trim(), codPedido]
        );
      }

      const [conteoRows] = await conn.query(
        'SELECT COALESCE(MAX(Conteo_Operaciones), 0) AS max_conteo FROM dev_OPERACION WHERE valida_cod_pedido = ?',
        [codPedido]
      );
      const siguienteConteo = Number((conteoRows as { max_conteo: number }[])[0]?.max_conteo || 0) + 1;

      await conn.query(
        'UPDATE dev_OPERACION SET es_ultimo_cod = 0 WHERE valida_cod_pedido = ?',
        [codPedido]
      );

      const idOperacion = `OP-${codPedido}-V${siguienteConteo}-${Date.now().toString().slice(-4)}`;

      await conn.query(
        `INSERT INTO dev_OPERACION (
          IDoperacion, IDclientes, valida_cod_pedido, Conteo_Operaciones, es_ultimo_cod,
          Estado, SubEstado, Partner, Cuadrilla, id_tecnico, F_Asignacion,
          Fecha_Gestion, Tramo_Atencio, H_Progra, Observaciones,
          datos_cto, datos_equipos, tokens
        )
        SELECT
          ?, c.IDclientes, c.valida_cod_pedido, ?, 1,
          'PENDIENTE', 'POR ASIGNAR CUADRILLA', NULL, NULL, NULL, NULL,
          ?, ?, NOW(), ?,
          JSON_OBJECT(
            'candidatas', c.ctos_candidatas,
            'cto_uso', JSON_UNQUOTE(JSON_EXTRACT(c.ctos_candidatas, '$[0].cto')),
            'puerto_utilizado', NULL,
            'rx_cto', NULL,
            'rx_roseta', NULL
          ),
          JSON_OBJECT('mesh_modo', c.Mesh_modo, 'sn_ont', NULL, 'sn_mesh', NULL, 'metraje_cable', NULL),
          JSON_OBJECT(
            'token_inicio', LPAD(FLOOR(RAND() * 10000), 4, '0'),
            'token_valida', LPAD(FLOOR(RAND() * 10000), 4, '0')
          )
        FROM dev_CLIENTES c
        WHERE c.valida_cod_pedido = ?
        LIMIT 1`,
        [
          idOperacion,
          siguienteConteo,
          fecha_gestion,
          tramo_atencion,
          comentario_programacion ? String(comentario_programacion).trim() : null,
          codPedido,
        ]
      );

      await conn.query(
        `UPDATE dev_CLIENTES
         SET fecha_programacion = ?,
             horario = COALESCE(NULLIF(TRIM(?), ''), horario)
         WHERE valida_cod_pedido = ?`,
        [fecha_gestion, tramo_atencion, codPedido]
      );

      await registrarLogOperacion({
        IDoperacion: idOperacion,
        valida_cod_pedido: codPedido,
        origen: 'WEB',
        accion: 'PROGRAMACION',
        estado_nuevo: 'PENDIENTE',
        subestado_nuevo: 'POR ASIGNAR CUADRILLA',
        detalle: `Visita V${siguienteConteo} agendada para ${fecha_gestion} (${tramo_atencion})`,
        cambios: {
          fecha_gestion,
          tramo_atencion,
          conteo_operaciones: siguienteConteo,
          ...(comentario_programacion ? { comentario: String(comentario_programacion).trim() } : {}),
        },
        actor,
      }, conn);

      await conn.commit();
      programados.push(codPedido);
    } catch (err) {
      await conn.rollback();
      bloqueados.push({ pedido: codPedido, motivo: (err as Error).message });
    } finally {
      conn.release();
    }
  }

  if (programados.length > 0) invalidarCachesOperativos();
  res.json({
    ok: true,
    total_programados: programados.length,
    total_bloqueados: bloqueados.length,
    programados,
    bloqueados,
  });
});

// Etiqueta: Asignacion de Partner/Cuadrilla o cambio de Estado en lote para ordenes abiertas
operacionesRouter.post('/asignar-lote', async (req, res) => {
  const ordenesRaw = Array.isArray(req.body?.ordenes) ? (req.body.ordenes as string[]) : [];
  const partnerLimpio = req.body?.Partner ? String(req.body.Partner).trim() : null;
  const cuadrillaLimpia = req.body?.Cuadrilla ? String(req.body.Cuadrilla).trim() : null;
  const idTecnicoManual = req.body?.id_tecnico ? String(req.body.id_tecnico).trim() : null;
  const estadoLimpio = req.body?.Estado ? String(req.body.Estado).trim().toUpperCase() : null;
  const subEstadoLimpio = req.body?.SubEstado ? String(req.body.SubEstado).trim().toUpperCase() : null;
  const motivoLimpio =
    req.body?.Motivo !== undefined && req.body?.Motivo !== null
      ? String(req.body.Motivo).trim()
      : null;

  const idsUnicos = Array.from(
    new Set(ordenesRaw.map((id) => String(id || '').trim()).filter(Boolean))
  );

  if (idsUnicos.length === 0 || (!partnerLimpio && !estadoLimpio)) {
    return res.status(400).json({
      error: 'Seleccione órdenes y elija Partner/Cuadrilla o Estado.',
    });
  }

  const actor = await extraerActorRequest(req);
  const actualizados: string[] = [];
  const omitidos: { orden: string; motivo: string }[] = [];

  for (const idOp of idsUnicos) {
    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();

      const [actualRows] = await conn.query(
        `SELECT valida_cod_pedido, Estado, SubEstado, Partner, Cuadrilla,
                id_tecnico, F_Asignacion, es_ultimo_cod, H_Fin
         FROM dev_OPERACION WHERE IDoperacion = ? LIMIT 1`,
        [idOp]
      );
      const actual = (actualRows as FilaOperacionActual[])[0];
      if (!actual) {
        await conn.rollback();
        omitidos.push({ orden: idOp, motivo: 'Orden no encontrada' });
        continue;
      }

      const estadoBd = (actual.Estado || '').trim().toUpperCase();
      const esFinalBd = await esEstadoFinalOperacion(conn, estadoBd, actual.SubEstado);

      if (Number(actual.es_ultimo_cod) === 0 || Boolean(actual.H_Fin) || esFinalBd) {
        await conn.rollback();
        omitidos.push({ orden: idOp, motivo: `Orden cerrada (${estadoBd})` });
        continue;
      }

      const partnerFinal = partnerLimpio ?? actual.Partner;
      const cuadrillaFinal = cuadrillaLimpia ?? actual.Cuadrilla;
      let tecnicoFinal = idTecnicoManual ?? actual.id_tecnico;

      if (partnerFinal && cuadrillaFinal && !idTecnicoManual) {
        const [tecRows] = await conn.query(
          `SELECT id_user FROM dev_USER
           WHERE rol = 'TECNICO' AND activo = 1 AND contrata = ? AND cuadrilla = ?
           LIMIT 1`,
          [partnerFinal, cuadrillaFinal]
        );
        tecnicoFinal = (tecRows as { id_user: string }[])[0]?.id_user || tecnicoFinal;
      }

      let estadoFinal = estadoLimpio || actual.Estado || 'PENDIENTE';
      let subEstadoFinal = subEstadoLimpio !== null ? subEstadoLimpio : actual.SubEstado;

      const eraSinDespacho = ['PENDIENTE', 'PROGRAMADA'].includes(estadoBd);
      const noCambioEstadoManual = !estadoLimpio || ['PENDIENTE', 'PROGRAMADA'].includes(estadoLimpio);

      if (partnerFinal && cuadrillaFinal && eraSinDespacho && noCambioEstadoManual) {
        estadoFinal = 'PROGRAMADO';
        subEstadoFinal = 'ASIGNADO A PARTNER';
      }

      const cierraVisitaAhora = await esEstadoFinalOperacion(conn, estadoFinal, subEstadoFinal);

      await conn.query(
        `UPDATE dev_OPERACION
         SET Estado = ?,
             SubEstado = ?,
             Partner = ?,
             Cuadrilla = ?,
             id_tecnico = ?,
             Motivo = COALESCE(?, Motivo),
             F_Asignacion = CASE WHEN ? IS NOT NULL THEN COALESCE(F_Asignacion, CURDATE()) ELSE F_Asignacion END,
             H_Fin = CASE WHEN ? = 1 THEN COALESCE(H_Fin, NOW()) ELSE H_Fin END,
             H_ultimo_movimiento = NOW()
         WHERE IDoperacion = ?`,
        [
          estadoFinal,
          subEstadoFinal,
          partnerFinal,
          cuadrillaFinal,
          tecnicoFinal,
          motivoLimpio,
          partnerFinal,
          cierraVisitaAhora ? 1 : 0,
          idOp,
        ]
      );

      if (actual.valida_cod_pedido) {
        await conn.query(
          `UPDATE dev_CLIENTES
           SET resumen_gestion = JSON_SET(
             COALESCE(resumen_gestion, JSON_OBJECT()),
             '$.estado_operaciones', ?,
             '$.ultimo_motivo', ?
           )
           WHERE valida_cod_pedido = ?`,
          [estadoFinal, motivoLimpio || subEstadoFinal || null, actual.valida_cod_pedido]
        );
      }

      const cambioDespacho =
        partnerFinal !== actual.Partner || cuadrillaFinal !== actual.Cuadrilla;

      await registrarLogOperacion(
        {
          IDoperacion: idOp,
          valida_cod_pedido: actual.valida_cod_pedido,
          origen: 'WEB',
          accion: cierraVisitaAhora ? 'CIERRE_ORDEN' : cambioDespacho ? 'ASIGNACION' : 'CAMBIO_ESTADO',
          estado_anterior: actual.Estado,
          estado_nuevo: estadoFinal,
          subestado_nuevo: subEstadoFinal,
          actor,
          detalle:
            motivoLimpio ||
            (cambioDespacho
              ? `Asignado en lote a ${partnerFinal || '-'} / ${cuadrillaFinal || '-'}`
              : subEstadoFinal),
        },
        conn
      );

      await conn.commit();
      actualizados.push(idOp);
    } catch (err) {
      await conn.rollback();
      omitidos.push({ orden: idOp, motivo: (err as Error).message });
    } finally {
      conn.release();
    }
  }

  if (actualizados.length > 0) invalidarCachesOperativos();
  res.json({
    ok: true,
    total_actualizados: actualizados.length,
    total_omitidos: omitidos.length,
    actualizados,
    omitidos,
  });
});

operacionesRouter.post('/programar', async (req, res) => {
  const {
    valida_cod_pedido,
    fecha_gestion,
    tramo_atencion,
    telefono_adicional,
    comentario_programacion,
  } = req.body;

  const conn = await dbPool.getConnection();
  try {
    await conn.beginTransaction();

    const [cliValRows] = await conn.query(
      `SELECT UPPER(TRIM(COALESCE(JSON_UNQUOTE(JSON_EXTRACT(datos_comerciales_xls, '$.estado_validacion')), ''))) AS estado_val
       FROM dev_CLIENTES
       WHERE valida_cod_pedido = ?
       LIMIT 1`,
      [valida_cod_pedido]
    );
    const clienteVal = (cliValRows as { estado_val: string }[])[0];
    if (!clienteVal) {
      await conn.rollback();
      return res.status(404).json({ error: 'El pedido no existe en la cartera.' });
    }
    if (!clienteVal.estado_val.includes('APROBADO')) {
      await conn.rollback();
      return res.status(403).json({
        error: `Pedido bloqueado: requiere validación APROBADO (actual: ${clienteVal.estado_val || 'SIN VALIDAR'}).`,
      });
    }

    const [activasRows] = await conn.query(
      `SELECT IDoperacion, Estado
       FROM dev_OPERACION
       WHERE valida_cod_pedido = ? AND es_ultimo_cod = 1
       ORDER BY Conteo_Operaciones DESC
       LIMIT 1`,
      [valida_cod_pedido]
    );
    const ordenActiva = (activasRows as { IDoperacion: string; Estado: string | null }[])[0];
    const estadoActivo = (ordenActiva?.Estado || '').trim().toUpperCase();

    if (estadoActivo === 'EN CAMINO' || estadoActivo === 'EN PROCESO') {
      await conn.rollback();
      return res.status(409).json({
        error: `No se puede reprogramar mientras la visita actual está ${estadoActivo} en campo.`,
      });
    }

    if (estadoActivo === 'FINALIZADO') {
      await conn.rollback();
      return res.status(409).json({
        error: 'Este pedido ya cuenta con instalación finalizada.',
      });
    }

    if (telefono_adicional !== undefined && String(telefono_adicional).trim() !== '') {
      await conn.query(
        'UPDATE dev_CLIENTES SET telefono_alternativo = ? WHERE valida_cod_pedido = ?',
        [String(telefono_adicional).trim(), valida_cod_pedido]
      );
    }

    const [conteoRows] = await conn.query(
      'SELECT COUNT(*) AS total FROM dev_OPERACION WHERE valida_cod_pedido = ?',
      [valida_cod_pedido]
    );
    const nroVisita = Number((conteoRows as { total: number }[])[0]?.total || 0) + 1;
    const idOperacion = `OP-${valida_cod_pedido}-V${nroVisita}-${Date.now().toString().slice(-4)}`;

    await conn.query(
      'UPDATE dev_OPERACION SET es_ultimo_cod = 0 WHERE valida_cod_pedido = ?',
      [valida_cod_pedido]
    );

    const [result] = await conn.query<ResultSetHeader>(
      `INSERT INTO dev_OPERACION (
        IDoperacion, IDclientes, valida_cod_pedido, Conteo_Operaciones, es_ultimo_cod,
        Estado, SubEstado, Partner, Cuadrilla, id_tecnico, F_Asignacion, Fecha_Gestion,
        Tramo_Atencio, H_Progra, Observaciones, datos_cto, datos_equipos, tokens
      )
      SELECT
        ?, c.IDclientes, c.valida_cod_pedido, ?, 1,
        'PENDIENTE', 'SIN ASIGNACIÓN DE PARTNER', NULL, NULL, NULL, NULL, ?, ?, NOW(), ?,
        JSON_OBJECT(
          'candidatas', c.ctos_candidatas,
          'cto_uso', JSON_UNQUOTE(JSON_EXTRACT(c.ctos_candidatas, '$[0].cto')),
          'puerto_utilizado', NULL,
          'rx_cto', NULL,
          'rx_roseta', NULL
        ),
        JSON_OBJECT('mesh_modo', c.Mesh_modo, 'sn_ont', NULL, 'sn_mesh', NULL, 'metraje_cable', NULL),
        JSON_OBJECT(
          'token_inicio', LPAD(FLOOR(RAND() * 10000), 4, '0'),
          'token_valida', LPAD(FLOOR(RAND() * 10000), 4, '0')
        )
      FROM dev_CLIENTES c
      WHERE c.valida_cod_pedido = ?
      LIMIT 1`,
      [
        idOperacion,
        nroVisita,
        fecha_gestion,
        tramo_atencion,
        comentario_programacion ? String(comentario_programacion).trim() : null,
        valida_cod_pedido,
      ]
    );

    await conn.query(
      `UPDATE dev_CLIENTES
       SET fecha_programacion = ?,
           horario = ?,
           resumen_gestion = JSON_SET(
             COALESCE(resumen_gestion, JSON_OBJECT()),
             '$.estado_operaciones', 'PROGRAMADO',
             '$.conteo_operaciones', ?,
             '$.ultima_fecha_gestion', ?
           )
       WHERE valida_cod_pedido = ?`,
      [fecha_gestion, tramo_atencion, nroVisita, fecha_gestion, valida_cod_pedido]
    );

    const actor = await extraerActorRequest(req);
    await registrarLogOperacion(
      {
        IDoperacion: idOperacion,
        valida_cod_pedido,
        origen: 'WEB',
        accion: 'PROGRAMACION',
        estado_anterior: null,
        estado_nuevo: 'PENDIENTE',
        subestado_nuevo: 'SIN ASIGNACIÓN DE PARTNER',
        actor,
        detalle: `Visita V${nroVisita} agendada para ${fecha_gestion} (${tramo_atencion})`,
        cambios: {
          fecha_gestion,
          tramo_atencion,
          ...(comentario_programacion ? { comentario: String(comentario_programacion).trim() } : {}),
        },
      },
      conn
    );

    await conn.commit();
    invalidarCachesOperativos();
    res.json({ ok: true, IDoperacion: idOperacion, visita: nroVisita, affectedRows: result.affectedRows });
  } catch (error) {
    await conn.rollback();
    res.status(500).json({ error: (error as Error).message });
  } finally {
    conn.release();
  }
});

// Etiqueta: Resumen consolidado para desplegables del Sidebar con cache de 15s y JOIN indexado
operacionesRouter.get('/resumen-sidebar', async (_req, res) => {
  const ahora = Date.now();
  if (cacheSidebarResumen && cacheSidebarResumen.expiraMs > ahora) {
    return res.json(cacheSidebarResumen.payload);
  }

  try {
    const [[progRows], [valRows], [opRows], [usrRows]] = await Promise.all([
      dbPool.query(
        `SELECT
          COALESCE(UPPER(TRIM(o.Estado)), 'SIN_PROGRAMAR') AS estado,
          COUNT(*) AS total
         FROM dev_CLIENTES c
         LEFT JOIN dev_OPERACION o
           ON o.valida_cod_pedido = c.valida_cod_pedido AND o.es_ultimo_cod = 1
         GROUP BY COALESCE(UPPER(TRIM(o.Estado)), 'SIN_PROGRAMAR')`
      ),
      dbPool.query(
        `SELECT
          SUM(CASE WHEN UPPER(TRIM(COALESCE(JSON_UNQUOTE(JSON_EXTRACT(datos_comerciales_xls, '$.estado_validacion')), ''))) LIKE '%APROBADO%' THEN 1 ELSE 0 END) AS aprobados,
          SUM(CASE WHEN UPPER(TRIM(COALESCE(JSON_UNQUOTE(JSON_EXTRACT(datos_comerciales_xls, '$.estado_validacion')), ''))) NOT LIKE '%APROBADO%' THEN 1 ELSE 0 END) AS no_aprobados
         FROM dev_CLIENTES`
      ),
      dbPool.query(
        `SELECT
          UPPER(TRIM(COALESCE(Estado, 'PENDIENTE'))) AS estado,
          COUNT(*) AS total
         FROM dev_OPERACION
         WHERE es_ultimo_cod = 1
         GROUP BY UPPER(TRIM(COALESCE(Estado, 'PENDIENTE')))`
      ),
      dbPool.query(
        `SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN UPPER(TRIM(COALESCE(rol, ''))) = 'TECNICO' THEN 1 ELSE 0 END) AS tecnicos,
          SUM(CASE WHEN UPPER(TRIM(COALESCE(rol, ''))) <> 'TECNICO' THEN 1 ELSE 0 END) AS otros
         FROM dev_USER`
      ),
    ]);

    const ORDEN_ESTADOS = [
      'PENDIENTE',
      'PROGRAMADO',
      'EN CAMINO',
      'EN PROCESO',
      'REGESTION',
      'FINALIZADO',
      'REPROGRAMA',
      'AUSENTE',
      'RESCATE',
      'SIN FACILIDADES TÉCNICAS',
      'INASISTENCIA',
      'CANCELADO',
    ];

    const ordenarEstados = (lista: { estado: string; total: number }[]) =>
      lista.sort((a, b) => {
        const ia = ORDEN_ESTADOS.indexOf(a.estado);
        const ib = ORDEN_ESTADOS.indexOf(b.estado);
        if (ia === -1 && ib === -1) return a.estado.localeCompare(b.estado);
        if (ia === -1) return 1;
        if (ib === -1) return -1;
        return ia - ib;
      });

    const progLista = progRows as { estado: string; total: number }[];
    const totalClientes = progLista.reduce((acc, r) => acc + Number(r.total || 0), 0);
    const sinProgramar = Number(
      progLista.find((r) => r.estado === 'SIN_PROGRAMAR')?.total || 0
    );
    const progEstados = ordenarEstados(
      progLista
        .filter((r) => r.estado !== 'SIN_PROGRAMAR' && r.estado !== '')
        .map((r) => ({ estado: r.estado, total: Number(r.total || 0) }))
    );

    const opLista = ordenarEstados(
      (opRows as { estado: string; total: number }[]).map((r) => ({
        estado: r.estado,
        total: Number(r.total || 0),
      }))
    );
    const totalOperaciones = opLista.reduce((acc, r) => acc + r.total, 0);

    const valResumen = (valRows as Record<string, number | null>[])[0] || {};
    const usrResumen = (usrRows as Record<string, number | null>[])[0] || {};

    const payload = {
      programacion: {
        total: totalClientes,
        aprobados: Number(valResumen.aprobados || 0),
        no_aprobados: Number(valResumen.no_aprobados || 0),
        sin_programar: sinProgramar,
        por_estado: progEstados,
      },
      operaciones: {
        total: totalOperaciones,
        por_estado: opLista,
      },
      usuarios: {
        total: Number(usrResumen.total || 0),
        tecnicos: Number(usrResumen.tecnicos || 0),
        otros: Number(usrResumen.otros || 0),
      },
    };

    cacheSidebarResumen = { payload, expiraMs: Date.now() + 15_000 };
    res.json(payload);
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

operacionesRouter.get('/', async (req, res) => {
  const pageRaw = req.query.page;
  const esPaginado = pageRaw !== undefined;
  const page = Math.max(1, Number(pageRaw || 1) || 1);
  const limit = Math.min(200, Math.max(1, Number(req.query.limit || (esPaginado ? 50 : 500)) || 50));
  const offset = (page - 1) * limit;

  const q = String(req.query.q || '').trim();
  const estado = String(req.query.estado || '').trim();
  const distrito = String(req.query.distrito || '').trim();
  const cuadrilla = String(req.query.cuadrilla || '').trim();
  const mesh = String(req.query.mesh || '').trim().toUpperCase();
  const soloUltima = req.query.solo_ultima === '1' || req.query.solo_ultima === 'true';
  const fechaDesde = String(req.query.fecha_desde || '').trim().slice(0, 10);
  const fechaHasta = String(req.query.fecha_hasta || '').trim().slice(0, 10);

  const whereBase: string[] = [];
  const paramsBase: unknown[] = [];

  if (soloUltima) {
    whereBase.push('o.es_ultimo_cod = 1');
  }

  if (q) {
    const like = `%${q}%`;
    whereBase.push(`(
      o.IDoperacion LIKE ?
      OR o.valida_cod_pedido LIKE ?
      OR c.nom_cliente LIKE ?
      OR c.dni_cliente LIKE ?
      OR o.Cuadrilla LIKE ?
      OR CONCAT_WS(' ', u.nombres, u.apellidos) LIKE ?
    )`);
    paramsBase.push(like, like, like, like, like, like);
  }

  if (distrito && distrito !== 'TODOS') {
    whereBase.push('c.Distrito = ?');
    paramsBase.push(distrito);
  }

  if (cuadrilla && cuadrilla !== 'TODOS') {
    if (cuadrilla === 'SIN_CUADRILLA') {
      whereBase.push("(o.Cuadrilla IS NULL OR TRIM(o.Cuadrilla) = '')");
    } else {
      whereBase.push('o.Cuadrilla = ?');
      paramsBase.push(cuadrilla);
    }
  }

  if (fechaDesde) {
    whereBase.push('DATE(o.Fecha_Gestion) >= ?');
    paramsBase.push(fechaDesde);
  }

  if (fechaHasta) {
    whereBase.push('DATE(o.Fecha_Gestion) <= ?');
    paramsBase.push(fechaHasta);
  }

  const where = [...whereBase];
  const params = [...paramsBase];

  if (estado && estado !== 'TODOS') {
    where.push('o.Estado = ?');
    params.push(estado);
  }

  const whereBaseSql = whereBase.length > 0 ? `WHERE ${whereBase.join(' AND ')}` : '';
  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const fromJoinSql = `
    FROM dev_OPERACION o
    LEFT JOIN dev_CLIENTES c ON o.valida_cod_pedido = c.valida_cod_pedido
    LEFT JOIN dev_USER u ON o.id_tecnico = u.id_user
  `;

  try {
    const [rows] = await dbPool.query(
      `SELECT
        o.*,
        c.nom_cliente,
        c.dni_cliente,
        c.telefono,
        c.telefono_alternativo,
        c.direccion_cliente,
        c.coordenadas_direccion,
        c.Distrito,
        c.Zona,
        c.Poligono,
        c.Paquete,
        c.Campaña,
        c.Mesh_modo,
        c.ctos_candidatas,
        JSON_REMOVE(c.datos_comerciales_xls, '$.fila_original_completa') AS datos_comerciales_xls,
        CONCAT_WS(' ', u.nombres, u.apellidos) AS nombre_tecnico
      ${fromJoinSql}
      ${whereSql}
      ORDER BY o.Fecha_Gestion DESC, o.IDoperacion DESC
      LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    if (!esPaginado) {
      return res.json(rows);
    }

    const [[countRows], [resumenRows], filtros] = await Promise.all([
      dbPool.query(`SELECT COUNT(*) AS total ${fromJoinSql} ${whereSql}`, params),
      dbPool.query(
        `SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN UPPER(COALESCE(o.Estado, '')) IN ('PENDIENTE', 'PROGRAMADA') THEN 1 ELSE 0 END) AS pendientes,
          SUM(CASE WHEN UPPER(COALESCE(o.Estado, '')) IN ('PROGRAMADO', 'EN CAMINO', 'EN PROCESO', 'REGESTION') THEN 1 ELSE 0 END) AS en_gestion,
          SUM(CASE WHEN UPPER(COALESCE(o.Estado, '')) = 'FINALIZADO' THEN 1 ELSE 0 END) AS finalizadas,
          SUM(CASE WHEN UPPER(COALESCE(o.Estado, '')) IN ('REPROGRAMA', 'CANCELADO', 'SIN FACILIDADES TÉCNICAS', 'INASISTENCIA', 'AUSENTE', 'RESCATE') THEN 1 ELSE 0 END) AS incidencias
         ${fromJoinSql}
         ${whereBaseSql}`,
        paramsBase
      ),
      obtenerFiltrosOperaciones(),
    ]);

    const total = Number((countRows as { total: number }[])[0]?.total || 0);
    const kpi = (resumenRows as Record<string, number | null>[])[0] || {};

    res.json({
      data: rows,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
      resumen: {
        total: Number(kpi.total || 0),
        pendientes: Number(kpi.pendientes || 0),
        en_gestion: Number(kpi.en_gestion || 0),
        finalizadas: Number(kpi.finalizadas || 0),
        incidencias: Number(kpi.incidencias || 0),
      },
      filtros,
    });
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

// Etiqueta: Historial cronologico de movimientos por orden o por codigo de pedido completo
operacionesRouter.get('/:id/logs', async (req, res) => {
  const idOperacion = req.params.id;
  const alcance = String(req.query.alcance || 'pedido').toLowerCase();

  try {
    let codPedido: string | null = null;
    if (alcance === 'pedido') {
      const [opRows] = await dbPool.query(
        'SELECT valida_cod_pedido FROM dev_OPERACION WHERE IDoperacion = ? LIMIT 1',
        [idOperacion]
      );
      codPedido = (opRows as { valida_cod_pedido?: string | null }[])[0]?.valida_cod_pedido ?? null;
    }

    const sql = codPedido
      ? `SELECT l.*, o.Conteo_Operaciones
         FROM dev_OPERACION_LOGS l
         LEFT JOIN dev_OPERACION o ON l.IDoperacion = o.IDoperacion
         WHERE (l.valida_cod_pedido = ? OR l.IDoperacion = ?)
           AND l.accion NOT IN ('EVIDENCIA_SUBIDA', 'EVIDENCIA_ELIMINADA')
         ORDER BY l.fecha_evento DESC, l.id_log DESC`
      : `SELECT l.*, o.Conteo_Operaciones
         FROM dev_OPERACION_LOGS l
         LEFT JOIN dev_OPERACION o ON l.IDoperacion = o.IDoperacion
         WHERE l.IDoperacion = ?
           AND l.accion NOT IN ('EVIDENCIA_SUBIDA', 'EVIDENCIA_ELIMINADA')
         ORDER BY l.fecha_evento DESC, l.id_log DESC`;

    const params = codPedido ? [codPedido, idOperacion] : [idOperacion];
    const [rows] = await dbPool.query(sql, params);
    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

operacionesRouter.patch('/:id', async (req, res) => {
  const idOperacion = req.params.id;
  const {
    Partner,
    Cuadrilla,
    id_tecnico,
    Estado,
    SubEstado,
    Motivo,
    proxima_fecha,
    proximo_tramo,
  } = req.body;

  const partnerLimpio = Partner ? String(Partner).trim() : null;
  const cuadrillaLimpia = Cuadrilla ? String(Cuadrilla).trim() : null;
  const estadoLimpio = Estado ? String(Estado).trim().toUpperCase() : null;
  const subEstadoLimpio = SubEstado ? String(SubEstado).trim().toUpperCase() : null;
  const motivoLimpio = Motivo !== undefined && Motivo !== null ? String(Motivo).trim() : null;
  const proximaFechaLimpia = proxima_fecha ? String(proxima_fecha).slice(0, 10) : null;
  const proximoTramoLimpio = proximo_tramo ? String(proximo_tramo).trim() : '08:00 - 12:00';

  if (!partnerLimpio && !estadoLimpio) {
    return res.status(400).json({ error: 'Seleccione Partner/Cuadrilla o un Estado a guardar' });
  }

  const conn = await dbPool.getConnection();
  try {
    await conn.beginTransaction();

    const [actualRows] = await conn.query(
      `SELECT valida_cod_pedido, Estado, SubEstado, Partner, Cuadrilla,
              id_tecnico, F_Asignacion, es_ultimo_cod, H_Fin
       FROM dev_OPERACION WHERE IDoperacion = ? LIMIT 1`,
      [idOperacion]
    );
    const actual = (actualRows as FilaOperacionActual[])[0];
    if (!actual) {
      await conn.rollback();
      return res.status(404).json({ error: 'Orden no encontrada' });
    }

    const estadoBd = (actual.Estado || '').trim().toUpperCase();
    const esFinalBd = await esEstadoFinalOperacion(conn, estadoBd, actual.SubEstado);

    if (Number(actual.es_ultimo_cod) === 0 || Boolean(actual.H_Fin) || esFinalBd) {
      await conn.rollback();
      return res.status(403).json({
        error: `La visita ya se encuentra cerrada (${estadoBd}) y no admite modificaciones.`,
      });
    }

    const codPedido = actual.valida_cod_pedido;
    const partnerFinal = partnerLimpio ?? actual.Partner;
    const cuadrillaFinal = cuadrillaLimpia ?? actual.Cuadrilla;
    let tecnicoFinal = id_tecnico !== undefined ? id_tecnico : actual.id_tecnico;

    if (partnerFinal && cuadrillaFinal && !id_tecnico) {
      const [tecRows] = await conn.query(
        `SELECT id_user FROM dev_USER
         WHERE rol = 'TECNICO' AND activo = 1 AND contrata = ? AND cuadrilla = ?
         LIMIT 1`,
        [partnerFinal, cuadrillaFinal]
      );
      tecnicoFinal = (tecRows as { id_user: string }[])[0]?.id_user || tecnicoFinal;
    }

    let estadoFinal = estadoLimpio || actual.Estado || 'PENDIENTE';
    let subEstadoFinal = subEstadoLimpio !== null ? subEstadoLimpio : actual.SubEstado;

    const eraSinDespacho = ['PENDIENTE', 'PROGRAMADA'].includes(estadoBd);
    const noCambioEstadoManual = !estadoLimpio || ['PENDIENTE', 'PROGRAMADA'].includes(estadoLimpio);

    if (partnerFinal && cuadrillaFinal && eraSinDespacho && noCambioEstadoManual) {
      estadoFinal = 'PROGRAMADO';
      subEstadoFinal = 'ASIGNADO A PARTNER';
    }

    const cierraVisitaAhora = await esEstadoFinalOperacion(conn, estadoFinal, subEstadoFinal);
    const esReprogramaConFecha = estadoFinal === 'REPROGRAMA' && Boolean(proximaFechaLimpia);

    await conn.query(
      `UPDATE dev_OPERACION
       SET Estado = ?,
           SubEstado = ?,
           Partner = ?,
           Cuadrilla = ?,
           id_tecnico = ?,
           Motivo = COALESCE(?, Motivo),
           es_ultimo_cod = CASE WHEN ? = 1 THEN 0 ELSE es_ultimo_cod END,
           F_Asignacion = CASE WHEN ? IS NOT NULL THEN COALESCE(F_Asignacion, CURDATE()) ELSE F_Asignacion END,
           H_Fin = CASE WHEN ? = 1 THEN COALESCE(H_Fin, NOW()) ELSE H_Fin END,
           H_ultimo_movimiento = NOW()
       WHERE IDoperacion = ?`,
      [
        estadoFinal,
        subEstadoFinal,
        partnerFinal,
        cuadrillaFinal,
        tecnicoFinal,
        motivoLimpio,
        esReprogramaConFecha ? 1 : 0,
        partnerFinal,
        cierraVisitaAhora ? 1 : 0,
        idOperacion,
      ]
    );

    if (esReprogramaConFecha && codPedido) {
      await conn.query(
        'UPDATE dev_OPERACION SET es_ultimo_cod = 0 WHERE valida_cod_pedido = ?',
        [codPedido]
      );

      const [conteoRows] = await conn.query(
        'SELECT COUNT(*) AS total FROM dev_OPERACION WHERE valida_cod_pedido = ?',
        [codPedido]
      );
      const nroVisita = Number((conteoRows as { total: number }[])[0]?.total || 0) + 1;
      const nuevaIdOp = `OP-${codPedido}-V${nroVisita}-${Date.now().toString().slice(-4)}`;

      await conn.query(
        `INSERT INTO dev_OPERACION (
          IDoperacion, IDclientes, valida_cod_pedido, Conteo_Operaciones, es_ultimo_cod,
          Estado, SubEstado, Partner, Cuadrilla, id_tecnico, F_Asignacion, Fecha_Gestion,
          Tramo_Atencio, H_Progra, Observaciones, datos_cto, datos_equipos, tokens
        )
        SELECT
          ?, c.IDclientes, c.valida_cod_pedido, ?, 1,
          'PENDIENTE', 'SIN ASIGNACIÓN DE PARTNER', NULL, NULL, NULL, NULL, ?, ?, NOW(), ?,
          JSON_OBJECT(
            'candidatas', c.ctos_candidatas,
            'cto_uso', JSON_UNQUOTE(JSON_EXTRACT(c.ctos_candidatas, '$[0].cto')),
            'puerto_utilizado', NULL,
            'rx_cto', NULL,
            'rx_roseta', NULL
          ),
          JSON_OBJECT('mesh_modo', c.Mesh_modo, 'sn_ont', NULL, 'sn_mesh', NULL, 'metraje_cable', NULL),
          JSON_OBJECT(
            'token_inicio', LPAD(FLOOR(RAND() * 10000), 4, '0'),
            'token_valida', LPAD(FLOOR(RAND() * 10000), 4, '0')
          )
        FROM dev_CLIENTES c
        WHERE c.valida_cod_pedido = ?
        LIMIT 1`,
        [
          nuevaIdOp,
          nroVisita,
          proximaFechaLimpia,
          proximoTramoLimpio,
          motivoLimpio ? `Reprog V${nroVisita - 1}: ${motivoLimpio}` : `Reprogramado desde V${nroVisita - 1}`,
          codPedido,
        ]
      );

      await conn.query(
        `UPDATE dev_CLIENTES
         SET fecha_programacion = ?,
             horario = ?,
             resumen_gestion = JSON_SET(
               COALESCE(resumen_gestion, JSON_OBJECT()),
               '$.estado_operaciones', 'PENDIENTE',
               '$.conteo_operaciones', ?,
               '$.ultima_fecha_gestion', ?,
               '$.ultimo_motivo', ?
             )
         WHERE valida_cod_pedido = ?`,
        [
          proximaFechaLimpia,
          proximoTramoLimpio,
          nroVisita,
          proximaFechaLimpia,
          subEstadoFinal || motivoLimpio || 'REPROGRAMA',
          codPedido,
        ]
      );
    } else {
      await conn.query(
        `UPDATE dev_CLIENTES c
         INNER JOIN dev_OPERACION o ON c.valida_cod_pedido = o.valida_cod_pedido
         SET c.resumen_gestion = JSON_SET(
           COALESCE(c.resumen_gestion, JSON_OBJECT()),
           '$.estado_operaciones', ?,
           '$.ultimo_motivo', ?
         )
         WHERE o.IDoperacion = ? AND o.es_ultimo_cod = 1`,
        [estadoFinal, motivoLimpio || subEstadoFinal || null, idOperacion]
      );
    }

    const actor = await extraerActorRequest(req);
    const cambioDespacho =
      partnerFinal !== actual.Partner || cuadrillaFinal !== actual.Cuadrilla;

    let accionLog: AccionLogOperacion = 'CAMBIO_ESTADO';
    if (esReprogramaConFecha) accionLog = 'REPROGRAMACION';
    else if (cierraVisitaAhora) accionLog = 'CIERRE_ORDEN';
    else if (cambioDespacho) accionLog = 'ASIGNACION';

    const cambiosMesa: Record<string, unknown> = {};
    if (partnerFinal !== actual.Partner) {
      cambiosMesa.Partner = `${actual.Partner || 'Sin asignar'} → ${partnerFinal || 'Sin asignar'}`;
    }
    if (cuadrillaFinal !== actual.Cuadrilla) {
      cambiosMesa.Cuadrilla = `${actual.Cuadrilla || 'Sin cuadrilla'} → ${cuadrillaFinal || 'Sin cuadrilla'}`;
    }
    if (esReprogramaConFecha) {
      cambiosMesa.Nueva_Agenda = `${proximaFechaLimpia} (${proximoTramoLimpio})`;
    }

    await registrarLogOperacion(
      {
        IDoperacion: idOperacion,
        valida_cod_pedido: codPedido,
        origen: 'WEB',
        accion: accionLog,
        estado_anterior: actual.Estado,
        estado_nuevo: estadoFinal,
        subestado_nuevo: subEstadoFinal,
        actor,
        detalle:
          motivoLimpio ||
          (cambioDespacho
            ? `Asignado a ${partnerFinal || '-'} / ${cuadrillaFinal || '-'}`
            : subEstadoFinal),
        cambios: Object.keys(cambiosMesa).length > 0 ? cambiosMesa : null,
      },
      conn
    );

    if (esReprogramaConFecha && codPedido) {
      const [ultimaOpRows] = await conn.query(
        'SELECT IDoperacion, Conteo_Operaciones FROM dev_OPERACION WHERE valida_cod_pedido = ? AND es_ultimo_cod = 1 LIMIT 1',
        [codPedido]
      );
      const nuevaOp = (ultimaOpRows as { IDoperacion: string; Conteo_Operaciones: number }[])[0];
      if (nuevaOp) {
        await registrarLogOperacion(
          {
            IDoperacion: nuevaOp.IDoperacion,
            valida_cod_pedido: codPedido,
            origen: 'SISTEMA',
            accion: 'PROGRAMACION',
            estado_anterior: estadoFinal,
            estado_nuevo: 'PENDIENTE',
            subestado_nuevo: 'SIN ASIGNACIÓN DE PARTNER',
            actor,
            detalle: `Visita V${nuevaOp.Conteo_Operaciones} generada por reprogramación para ${proximaFechaLimpia} (${proximoTramoLimpio})`,
          },
          conn
        );
      }
    }

    await conn.commit();
    invalidarCachesOperativos();

    // Etiqueta: Disparo asincrono de notificacion Push FCM al asignar o reasignar cuadrilla/tecnico
    const huboNuevaAsignacion =
      !cierraVisitaAhora &&
      !esReprogramaConFecha &&
      (cambioDespacho || (Boolean(tecnicoFinal) && tecnicoFinal !== actual.id_tecnico));

    if (huboNuevaAsignacion && (tecnicoFinal || (partnerFinal && cuadrillaFinal))) {
      void (async () => {
        const destinatarios = new Set<string>();
        if (tecnicoFinal && (!cambioDespacho || tecnicoFinal !== actual.id_tecnico)) {
          destinatarios.add(String(tecnicoFinal).trim());
        }

        if (partnerFinal && cuadrillaFinal) {
          const [tecsCuadrilla] = await dbPool.query(
            `SELECT id_user FROM dev_USER
             WHERE rol = 'TECNICO' AND activo = 1 AND contrata = ? AND cuadrilla = ?`,
            [partnerFinal, cuadrillaFinal]
          );
          for (const fila of tecsCuadrilla as { id_user?: string }[]) {
            if (fila.id_user) destinatarios.add(String(fila.id_user).trim());
          }
        }

        if (destinatarios.size === 0) return;

        let clienteNombre: string | null = null;
        let distritoCliente: string | null = null;
        let direccionCliente: string | null = null;

        if (codPedido) {
          const [cliPushRows] = await dbPool.query(
            `SELECT nom_cliente, Distrito, direccion_cliente
             FROM dev_CLIENTES
             WHERE valida_cod_pedido = ?
             LIMIT 1`,
            [codPedido]
          );
          const cliPush = (
            cliPushRows as {
              nom_cliente?: string | null;
              Distrito?: string | null;
              direccion_cliente?: string | null;
            }[]
          )[0];
          clienteNombre = cliPush?.nom_cliente ?? null;
          distritoCliente = cliPush?.Distrito ?? null;
          direccionCliente = cliPush?.direccion_cliente ?? null;
        }

        for (const idTecDestino of destinatarios) {
          notificarOrdenAsignadaPush(dbPool, {
            idOperacion,
            idTecnico: idTecDestino,
            tipoOrden: codPedido ? `Pedido ${codPedido}` : 'Instalación FTTH',
            cliente: clienteNombre,
            distrito: distritoCliente,
            direccion: direccionCliente,
          });
        }
      })().catch((err) => {
        console.error('[Push Operaciones] Error preparando alerta:', (err as Error).message);
      });
    }

    res.json({ ok: true, Estado: estadoFinal, SubEstado: subEstadoFinal });
  } catch (error) {
    await conn.rollback();
    res.status(500).json({ error: (error as Error).message });
  } finally {
    conn.release();
  }
});
