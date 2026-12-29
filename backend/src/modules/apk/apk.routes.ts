import { enviarPushATokens } from '../../services/pushNotificationService';
import { Router } from 'express';
import type { ResultSetHeader } from 'mysql2';
import { dbPool } from '../../config/db';
import {
  createEvidenceUploadSession,
  deleteEvidenceImage,
  resolvePublicEvidenceUrl,
  streamEvidenceImage,
  uploadEvidenceImage,
  verifyDirectUploadedEvidence,
} from '../../services/storageService';
import { esEstadoFinalOperacion } from '../../shared/operacionRules';
import {
  extraerActorRequest,
  registrarLogOperacion,
} from '../../services/operacionLogService';

export const apkRouter = Router();

const parsearJsonColumna = (val: unknown): Record<string, unknown> => {
  if (!val) return {};
  if (typeof val === 'string') {
    try {
      return JSON.parse(val) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  return val as Record<string, unknown>;
};

let tablaPushVerificada = false;

apkRouter.get('/ordenes', async (req, res) => {
  const idTecnico = String(req.query.id_tecnico || '').trim();
  const cuadrilla = String(req.query.cuadrilla || '').trim();
  const partner = String(req.query.partner || '').trim();
  const diasHistorial = Math.min(180, Math.max(7, Number(req.query.dias_historial || 30) || 30));

  if (!idTecnico && !cuadrilla) {
    return res.json([]);
  }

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
        c.Paquete,
        c.Campaña,
        c.Mesh_modo,
        c.ctos_candidatas
      FROM dev_OPERACION o
      LEFT JOIN dev_CLIENTES c ON o.valida_cod_pedido = c.valida_cod_pedido
      WHERE o.es_ultimo_cod = 1
        AND (
          (? <> '' AND o.id_tecnico = ?)
          OR (? <> '' AND o.Cuadrilla = ? AND (? = '' OR o.Partner = ?))
        )
        AND (
          o.H_Fin IS NULL
          OR o.Fecha_Gestion >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
        )
      ORDER BY o.Fecha_Gestion DESC, o.IDoperacion DESC
      LIMIT 300`,
      [idTecnico, idTecnico, cuadrilla, cuadrilla, partner, partner, diasHistorial]
    );
    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

apkRouter.get('/ordenes/:id/evidencias', async (req, res) => {
  try {
    const [rows] = await dbPool.query(
      `SELECT id_evidencia, seccion, tipo_foto, url_archivo, fecha_subida
       FROM dev_EVIDENCIAS
       WHERE IDoperacion = ?
       ORDER BY fecha_subida ASC, id_evidencia ASC`,
      [req.params.id]
    );
    const lista = rows as {
      id_evidencia: number;
      seccion: string;
      tipo_foto: string;
      url_archivo: string;
      fecha_subida: string;
    }[];

    const evidencias = await Promise.all(
      lista.map(async (row) => ({
        ...row,
        url_archivo: await resolvePublicEvidenceUrl(req, row.id_evidencia, row.url_archivo),
      }))
    );
    res.json(evidencias);
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

apkRouter.get('/evidencias/:idEvidencia/archivo', async (req, res) => {
  try {
    const [rows] = await dbPool.query(
      'SELECT url_archivo FROM dev_EVIDENCIAS WHERE id_evidencia = ? LIMIT 1',
      [req.params.idEvidencia]
    );
    const row = (rows as { url_archivo: string }[])[0];
    if (!row?.url_archivo) {
      return res.status(404).json({ error: 'Evidencia no encontrada' });
    }
    await streamEvidenceImage(row.url_archivo, res);
  } catch (error) {
    if (!res.headersSent) {
      res.status(500).json({ error: (error as Error).message });
    }
  }
});

// Etiqueta: Paso 1 - Solicitar Signed URL v4 PUT para subir binario directo a GCS
apkRouter.post('/ordenes/:id/evidencia/firmar-subida', async (req, res) => {
  const idOperacion = req.params.id;
  const { seccion, tipo_foto, content_type } = req.body || {};

  if (!seccion || !tipo_foto) {
    return res.status(400).json({ error: 'Sección y tipo de foto son obligatorios' });
  }

  try {
    const sesion = await createEvidenceUploadSession(
      idOperacion,
      String(seccion),
      content_type ? String(content_type) : 'image/jpeg'
    );
    res.json(sesion);
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

// Etiqueta: Paso 2 - Confirmar en MySQL el objeto ya cargado directamente en GCS
apkRouter.post('/ordenes/:id/evidencia/confirmar-subida', async (req, res) => {
  const idOperacion = req.params.id;
  const { seccion, tipo_foto, storage_ref, id_tecnico } = req.body || {};

  if (!seccion || !tipo_foto || !storage_ref) {
    return res.status(400).json({ error: 'Faltan datos para confirmar la evidencia' });
  }

  try {
    const existe = await verifyDirectUploadedEvidence(idOperacion, String(storage_ref));
    if (!existe) {
      return res.status(400).json({ error: 'El archivo no se encontró en Cloud Storage' });
    }

    const [result] = await dbPool.query<ResultSetHeader>(
      `INSERT INTO dev_EVIDENCIAS (IDoperacion, seccion, tipo_foto, url_archivo, id_tecnico, fecha_subida)
       VALUES (?, ?, ?, ?, ?, NOW())`,
      [idOperacion, String(seccion), String(tipo_foto), String(storage_ref), id_tecnico || null]
    );

    const urlFirmada = await resolvePublicEvidenceUrl(req, result.insertId, String(storage_ref));
    res.json({
      ok: true,
      id_evidencia: result.insertId,
      storage: 'gcs',
      url_archivo: urlFirmada,
    });
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

apkRouter.post('/ordenes/:id/evidencia', async (req, res) => {
  const idOperacion = req.params.id;
  const { seccion, tipo_foto, data_url, id_tecnico } = req.body;

  if (!seccion || !tipo_foto || !data_url) {
    return res.status(400).json({ error: 'Sección, tipo de foto e imagen son obligatorios' });
  }

  try {
    const uploaded = await uploadEvidenceImage(idOperacion, seccion, data_url);
    const [result] = await dbPool.query<ResultSetHeader>(
      `INSERT INTO dev_EVIDENCIAS (IDoperacion, seccion, tipo_foto, url_archivo, id_tecnico, fecha_subida)
       VALUES (?, ?, ?, ?, ?, NOW())`,
      [idOperacion, seccion, tipo_foto, uploaded.storageRef, id_tecnico || null]
    );

    const urlFirmada = await resolvePublicEvidenceUrl(req, result.insertId, uploaded.storageRef);

    res.json({
      ok: true,
      id_evidencia: result.insertId,
      storage: uploaded.driver,
      url_archivo: urlFirmada,
    });
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

apkRouter.delete('/evidencias/:idEvidencia', async (req, res) => {
  try {
    const [rows] = await dbPool.query(
      'SELECT IDoperacion, seccion, tipo_foto, id_tecnico, url_archivo FROM dev_EVIDENCIAS WHERE id_evidencia = ? LIMIT 1',
      [req.params.idEvidencia]
    );
    const row = (
      rows as {
        IDoperacion: string;
        seccion: string;
        tipo_foto: string;
        id_tecnico: string | null;
        url_archivo: string;
      }[]
    )[0];

    await dbPool.query('DELETE FROM dev_EVIDENCIAS WHERE id_evidencia = ?', [
      req.params.idEvidencia,
    ]);

    if (row?.url_archivo) {
      await deleteEvidenceImage(row.url_archivo);
    }

    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

apkRouter.patch('/ordenes/:id/gestionar', async (req, res) => {
  const idOperacion = req.params.id;
  const {
    accion,
    at_titular,
    cto_uso,
    puerto_utilizado,
    rx_cto,
    rx_roseta,
    sn_ont,
    sn_mesh,
    metraje_cable,
    Estado,
    SubEstado,
    Motivo,
    token_ingresado,
  } = req.body;

  const conn = await dbPool.getConnection();
  try {
    await conn.beginTransaction();

    const [actualRows] = await conn.query(
      `SELECT valida_cod_pedido, Estado, SubEstado, H_Inicio, H_Fin,
              id_tecnico, datos_cto, datos_equipos, tokens
       FROM dev_OPERACION WHERE IDoperacion = ? LIMIT 1`,
      [idOperacion]
    );
    const actual = (actualRows as Record<string, unknown>[])[0];
    if (!actual) {
      await conn.rollback();
      return res.status(404).json({ error: 'Orden no existe' });
    }
    if (actual.H_Fin) {
      await conn.rollback();
      return res.status(403).json({ error: 'Esta orden ya se encuentra cerrada.' });
    }

    const actor = await extraerActorRequest(req, actual.id_tecnico ? String(actual.id_tecnico) : null);

    if (accion === 'INICIAR') {
      await conn.query(
        'UPDATE dev_OPERACION SET H_Inicio = COALESCE(H_Inicio, NOW()), H_ultimo_movimiento = NOW() WHERE IDoperacion = ?',
        [idOperacion]
      );
      if (!actual.H_Inicio) {
        await registrarLogOperacion(
          {
            IDoperacion: idOperacion,
            valida_cod_pedido: actual.valida_cod_pedido ? String(actual.valida_cod_pedido) : null,
            origen: 'APK',
            accion: 'INICIO_ATENCION',
            estado_anterior: actual.Estado ? String(actual.Estado) : null,
            estado_nuevo: actual.Estado ? String(actual.Estado) : null,
            actor,
            detalle: 'Inicio de gestión técnica en campo',
          },
          conn
        );
      }
      await conn.commit();
      return res.json({ ok: true });
    }

    const estadoDestino = Estado ? String(Estado).trim().toUpperCase() : null;
    const subEstadoDestino = SubEstado ? String(SubEstado).trim().toUpperCase() : null;

    if (estadoDestino === 'FINALIZADO' && token_ingresado !== undefined) {
      const tkObj =
        typeof actual.tokens === 'string' ? JSON.parse(actual.tokens) : actual.tokens || {};
      if (tkObj.token_valida && String(token_ingresado).trim() !== String(tkObj.token_valida)) {
        await conn.rollback();
        return res.status(400).json({ error: 'Token de validación incorrecto' });
      }
    }

    const cierraOrden = estadoDestino
      ? await esEstadoFinalOperacion(conn, estadoDestino, subEstadoDestino)
      : false;

    await conn.query(
      `UPDATE dev_OPERACION
       SET Estado = COALESCE(?, Estado),
           SubEstado = COALESCE(?, SubEstado),
           Motivo = COALESCE(?, Motivo),
           H_Inicio = COALESCE(H_Inicio, NOW()),
           H_Fin = CASE WHEN ? = 1 THEN NOW() ELSE H_Fin END,
           H_ultimo_movimiento = NOW(),
           datos_cto = JSON_SET(
             COALESCE(datos_cto, JSON_OBJECT()),
             '$.cto_uso', COALESCE(?, JSON_UNQUOTE(JSON_EXTRACT(datos_cto, '$.cto_uso'))),
             '$.puerto_utilizado', COALESCE(?, JSON_UNQUOTE(JSON_EXTRACT(datos_cto, '$.puerto_utilizado'))),
             '$.rx_cto', COALESCE(?, JSON_UNQUOTE(JSON_EXTRACT(datos_cto, '$.rx_cto'))),
             '$.rx_roseta', COALESCE(?, JSON_UNQUOTE(JSON_EXTRACT(datos_cto, '$.rx_roseta')))
           ),
           datos_equipos = JSON_SET(
             COALESCE(datos_equipos, JSON_OBJECT()),
             '$.at_titular', COALESCE(?, JSON_UNQUOTE(JSON_EXTRACT(datos_equipos, '$.at_titular'))),
             '$.sn_ont', COALESCE(?, JSON_UNQUOTE(JSON_EXTRACT(datos_equipos, '$.sn_ont'))),
             '$.sn_mesh', COALESCE(?, JSON_UNQUOTE(JSON_EXTRACT(datos_equipos, '$.sn_mesh'))),
             '$.metraje_cable', COALESCE(?, JSON_UNQUOTE(JSON_EXTRACT(datos_equipos, '$.metraje_cable')))
           )
       WHERE IDoperacion = ?`,
      [
        estadoDestino,
        subEstadoDestino,
        Motivo ?? null,
        cierraOrden ? 1 : 0,
        cto_uso ?? null,
        puerto_utilizado ?? null,
        rx_cto ?? null,
        rx_roseta ?? null,
        at_titular ?? null,
        sn_ont ?? null,
        sn_mesh ?? null,
        metraje_cable ?? null,
        idOperacion,
      ]
    );

    if (estadoDestino && actual.valida_cod_pedido) {
      await conn.query(
        `UPDATE dev_CLIENTES
         SET resumen_gestion = JSON_SET(
           COALESCE(resumen_gestion, JSON_OBJECT()),
           '$.estado_operaciones', ?,
           '$.ultimo_motivo', ?
         )
         WHERE valida_cod_pedido = ?`,
        [estadoDestino, Motivo || subEstadoDestino || null, actual.valida_cod_pedido]
      );
    }

    const ctoPrev = parsearJsonColumna(actual.datos_cto);
    const eqPrev = parsearJsonColumna(actual.datos_equipos);
    const cambiosCampo: Record<string, string> = {};

    const registrarDiff = (etiqueta: string, nuevoVal: unknown, prevVal: unknown) => {
      if (nuevoVal === undefined || nuevoVal === null) return;
      const limpioNuevo = String(nuevoVal).trim();
      const limpioPrev = String(prevVal ?? '').trim();
      if (limpioNuevo !== limpioPrev && limpioNuevo !== '') {
        cambiosCampo[etiqueta] = limpioPrev ? `${limpioPrev} → ${limpioNuevo}` : limpioNuevo;
      }
    };

    registrarDiff('CTO', cto_uso, ctoPrev.cto_uso);
    registrarDiff('Puerto', puerto_utilizado, ctoPrev.puerto_utilizado);
    registrarDiff('RX_CTO', rx_cto, ctoPrev.rx_cto);
    registrarDiff('RX_Roseta', rx_roseta, ctoPrev.rx_roseta);
    registrarDiff('Atencion', at_titular, eqPrev.at_titular);
    registrarDiff('SN_ONT', sn_ont, eqPrev.sn_ont);
    registrarDiff('SN_Mesh', sn_mesh, eqPrev.sn_mesh);
    registrarDiff('Metraje', metraje_cable, eqPrev.metraje_cable);

    const estadoPrevio = String(actual.Estado || '').trim().toUpperCase();
    const huboCambioEstado = Boolean(estadoDestino && estadoDestino !== estadoPrevio);
    const huboCambiosTecnicos = Object.keys(cambiosCampo).length > 0;

    if (huboCambioEstado || cierraOrden || huboCambiosTecnicos) {
      await registrarLogOperacion(
        {
          IDoperacion: idOperacion,
          valida_cod_pedido: actual.valida_cod_pedido ? String(actual.valida_cod_pedido) : null,
          origen: 'APK',
          accion: cierraOrden
            ? 'CIERRE_ORDEN'
            : huboCambioEstado
            ? 'CAMBIO_ESTADO'
            : 'DATOS_TECNICOS',
          estado_anterior: estadoPrevio || null,
          estado_nuevo: estadoDestino || estadoPrevio || null,
          subestado_nuevo:
            subEstadoDestino || (actual.SubEstado ? String(actual.SubEstado) : null),
          actor,
          detalle:
            Motivo ||
            (huboCambioEstado
              ? subEstadoDestino || `Paso a ${estadoDestino}`
              : 'Actualización de parámetros técnicos'),
          cambios: huboCambiosTecnicos ? cambiosCampo : null,
        },
        conn
      );
    }

    await conn.commit();
    res.json({ ok: true });
  } catch (error) {
    await conn.rollback();
    res.status(500).json({ error: (error as Error).message });
  } finally {
    conn.release();
  }
});

// Etiqueta: Registro de token FCM del dispositivo del tecnico para notificaciones push
apkRouter.post('/push/registrar-token', async (req, res) => {
  const idUser = String(req.usuarioAuth?.sub || req.body?.id_user || '').trim();
  const fcmToken = String(req.body?.fcm_token || '').trim();
  const plataforma = String(req.body?.plataforma || 'android').trim().slice(0, 24);

  if (!idUser || !fcmToken) {
    return res.status(400).json({ error: 'id_user y fcm_token son obligatorios' });
  }

  try {
    if (!tablaPushVerificada) {
      await dbPool.query(
        `CREATE TABLE IF NOT EXISTS dev_USER_PUSH_TOKENS (
           id INT AUTO_INCREMENT PRIMARY KEY,
           id_user VARCHAR(64) NOT NULL,
           fcm_token VARCHAR(512) NOT NULL,
           plataforma VARCHAR(24) NOT NULL DEFAULT 'android',
           actualizado_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
           UNIQUE KEY uq_user_token (id_user, fcm_token(255)),
           KEY idx_user (id_user)
         )`
      );
      tablaPushVerificada = true;
    }

    await dbPool.query(
      `INSERT INTO dev_USER_PUSH_TOKENS (id_user, fcm_token, plataforma)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE plataforma = VALUES(plataforma), actualizado_at = CURRENT_TIMESTAMP`,
      [idUser, fcmToken, plataforma]
    );

    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

// Etiqueta: Disparo de notificacion push a los dispositivos registrados de un usuario y depuracion de tokens
apkRouter.post('/push/enviar', async (req, res) => {
  const idUserDestino = String(req.body?.id_user || req.usuarioAuth?.sub || '').trim();
  const titulo = String(req.body?.titulo || 'PeruFibra Operaciones').trim();
  const cuerpo = String(req.body?.cuerpo || '').trim();
  const dataExtra =
    req.body?.data && typeof req.body.data === 'object'
      ? Object.fromEntries(
          Object.entries(req.body.data as Record<string, unknown>).map(([k, v]) => [
            k,
            String(v ?? ''),
          ])
        )
      : {};

  if (!idUserDestino || !cuerpo) {
    return res.status(400).json({ error: 'id_user y cuerpo son obligatorios' });
  }

  try {
    const [filas] = await dbPool.query(
      'SELECT fcm_token FROM dev_USER_PUSH_TOKENS WHERE id_user = ?',
      [idUserDestino]
    );

    const listaFilas = Array.isArray(filas)
      ? (filas as Array<{ fcm_token?: unknown }>)
      : [];
    const tokens = listaFilas.map((f) => String(f.fcm_token || '')).filter(Boolean);

    if (tokens.length === 0) {
      return res.status(404).json({
        ok: false,
        error: 'El usuario aún no tiene dispositivos registrados para Push',
      });
    }

    const resultado = await enviarPushATokens(tokens, {
      titulo,
      cuerpo,
      data: dataExtra,
    });

    if (resultado.tokensInvalidos.length > 0) {
      const placeholders = resultado.tokensInvalidos.map(() => '?').join(', ');
      await dbPool.query(
        `DELETE FROM dev_USER_PUSH_TOKENS WHERE id_user = ? AND fcm_token IN (${placeholders})`,
        [idUserDestino, ...resultado.tokensInvalidos]
      );
    }

    res.json({ ok: true, ...resultado });
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});