// Etiqueta: Rutas REST para Control de Zonas (crear, editar, eliminar) y asignacion por Distrito
import { Router } from 'express';
import type { RowDataPacket } from 'mysql2/promise';
import { dbPool } from '../../config/db';
import {
  ensureTablasZonas,
  normalizarClaveZona,
  sincronizarDistritosExistentes,
} from '../../services/zonaDistritoService';

export const zonasRouter = Router();

const consultarCatalogoYDistritos = () =>
  Promise.all([
    dbPool.query<RowDataPacket[]>(
      'SELECT id_zona, nombre FROM dev_ZONAS_CATALOGO ORDER BY nombre ASC'
    ),
    dbPool.query<RowDataPacket[]>(
      `SELECT id_zona_distrito, distrito, distrito_norm, provincia, zona
       FROM dev_ZONAS_DISTRITO
       ORDER BY distrito ASC`
    ),
  ]);

zonasRouter.get('/', async (_req, res) => {
  try {
    let resultadoLectura: Awaited<ReturnType<typeof consultarCatalogoYDistritos>>;
    try {
      resultadoLectura = await consultarCatalogoYDistritos();
    } catch (err) {
      if ((err as { code?: string })?.code === 'ER_NO_SUCH_TABLE') {
        await ensureTablasZonas();
        resultadoLectura = await consultarCatalogoYDistritos();
      } else {
        throw err;
      }
    }

    const [[catRows], [distRows]] = resultadoLectura;

    const conteoPorZona = new Map<string, number>();
    for (const d of distRows) {
      const z = normalizarClaveZona(String(d.zona || ''));
      if (z) conteoPorZona.set(z, (conteoPorZona.get(z) || 0) + 1);
    }

    const zonas = catRows.map((z) => {
      const nombre = normalizarClaveZona(String(z.nombre));
      return {
        id_zona: Number(z.id_zona),
        nombre,
        total_distritos: conteoPorZona.get(nombre) || 0,
      };
    });

    res.json({ zonas, distritos: distRows });
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

zonasRouter.post('/sincronizar', async (_req, res) => {
  try {
    await ensureTablasZonas();
    const sincronizados = await sincronizarDistritosExistentes();
    res.json({ ok: true, sincronizados });
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

// Etiqueta: Creacion de nueva Zona Operativa en el catalogo
zonasRouter.post('/catalogo', async (req, res) => {
  const nombre = normalizarClaveZona(req.body?.nombre);
  if (!nombre) return res.status(400).json({ error: 'Nombre de zona requerido' });

  try {
    const [existe] = await dbPool.query<RowDataPacket[]>(
      'SELECT id_zona FROM dev_ZONAS_CATALOGO WHERE UPPER(TRIM(nombre)) = ? LIMIT 1',
      [nombre]
    );
    if (existe.length > 0) {
      return res.status(409).json({ error: `La zona "${nombre}" ya existe` });
    }

    await dbPool.query('INSERT INTO dev_ZONAS_CATALOGO (nombre) VALUES (?)', [nombre]);
    res.json({ ok: true, nombre });
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

// Etiqueta: Edicion de nombre de Zona con actualizacion en cascada sobre distritos y clientes
zonasRouter.patch('/catalogo/:idZona', async (req, res) => {
  const idZona = Number(req.params.idZona);
  const nuevoNombre = normalizarClaveZona(req.body?.nombre);
  if (!Number.isFinite(idZona) || !nuevoNombre) {
    return res.status(400).json({ error: 'Datos de zona inválidos' });
  }

  const conn = await dbPool.getConnection();
  try {
    await conn.beginTransaction();

    const [actualRows] = await conn.query<RowDataPacket[]>(
      'SELECT nombre FROM dev_ZONAS_CATALOGO WHERE id_zona = ? LIMIT 1',
      [idZona]
    );
    if (actualRows.length === 0) {
      await conn.rollback();
      return res.status(404).json({ error: 'Zona no encontrada' });
    }

    const nombreAnterior = normalizarClaveZona(String(actualRows[0].nombre));
    if (nombreAnterior !== nuevoNombre) {
      const [dupRows] = await conn.query<RowDataPacket[]>(
        'SELECT id_zona FROM dev_ZONAS_CATALOGO WHERE UPPER(TRIM(nombre)) = ? AND id_zona <> ? LIMIT 1',
        [nuevoNombre, idZona]
      );
      if (dupRows.length > 0) {
        await conn.rollback();
        return res.status(409).json({ error: `Ya existe la zona "${nuevoNombre}"` });
      }

      await conn.query('UPDATE dev_ZONAS_CATALOGO SET nombre = ? WHERE id_zona = ?', [
        nuevoNombre,
        idZona,
      ]);
      await conn.query('UPDATE dev_ZONAS_DISTRITO SET zona = ? WHERE UPPER(TRIM(zona)) = ?', [
        nuevoNombre,
        nombreAnterior,
      ]);
      await conn.query('UPDATE dev_CLIENTES SET Zona = ? WHERE UPPER(TRIM(Zona)) = ?', [
        nuevoNombre,
        nombreAnterior,
      ]);
    }

    await conn.commit();
    res.json({ ok: true, nombreAnterior, nuevoNombre });
  } catch (error) {
    await conn.rollback();
    res.status(500).json({ error: (error as Error).message });
  } finally {
    conn.release();
  }
});

// Etiqueta: Eliminacion de Zona por ID limpiando distritos y clientes vinculados
zonasRouter.delete('/catalogo-id/:idZona', async (req, res) => {
  const idZona = Number(req.params.idZona);
  if (!Number.isFinite(idZona)) return res.status(400).json({ error: 'ID de zona inválido' });

  const conn = await dbPool.getConnection();
  try {
    await conn.beginTransaction();

    const [rows] = await conn.query<RowDataPacket[]>(
      'SELECT nombre FROM dev_ZONAS_CATALOGO WHERE id_zona = ? LIMIT 1',
      [idZona]
    );
    if (rows.length === 0) {
      await conn.rollback();
      return res.status(404).json({ error: 'Zona no encontrada' });
    }

    const nombre = normalizarClaveZona(String(rows[0].nombre));
    await conn.query('DELETE FROM dev_ZONAS_CATALOGO WHERE id_zona = ?', [idZona]);
    await conn.query("UPDATE dev_ZONAS_DISTRITO SET zona = '' WHERE UPPER(TRIM(zona)) = ?", [
      nombre,
    ]);
    await conn.query('UPDATE dev_CLIENTES SET Zona = NULL WHERE UPPER(TRIM(Zona)) = ?', [nombre]);

    await conn.commit();
    res.json({ ok: true, eliminada: nombre });
  } catch (error) {
    await conn.rollback();
    res.status(500).json({ error: (error as Error).message });
  } finally {
    conn.release();
  }
});

// Etiqueta: Asignacion individual y masiva de Zona por Distrito
zonasRouter.patch('/distrito', async (req, res) => {
  const distritoRaw = String(req.body?.distrito || '').trim();
  const distNorm = normalizarClaveZona(distritoRaw);
  const zona = normalizarClaveZona(req.body?.zona);

  if (!distNorm) return res.status(400).json({ error: 'Distrito requerido' });

  const conn = await dbPool.getConnection();
  try {
    await conn.beginTransaction();
    if (zona) {
      await conn.query('INSERT IGNORE INTO dev_ZONAS_CATALOGO (nombre) VALUES (?)', [zona]);
    }
    await conn.query(
      `INSERT INTO dev_ZONAS_DISTRITO (distrito, distrito_norm, zona)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE zona = VALUES(zona)`,
      [distritoRaw, distNorm, zona]
    );
    await conn.query('UPDATE dev_CLIENTES SET Zona = ? WHERE UPPER(TRIM(Distrito)) = ?', [
      zona || null,
      distNorm,
    ]);
    await conn.commit();
    res.json({ ok: true, distrito_norm: distNorm, zona });
  } catch (error) {
    await conn.rollback();
    res.status(500).json({ error: (error as Error).message });
  } finally {
    conn.release();
  }
});

zonasRouter.post('/asignar-masivo', async (req, res) => {
  const distritos = Array.isArray(req.body?.distritos) ? (req.body.distritos as string[]) : [];
  const zona = normalizarClaveZona(req.body?.zona);

  if (distritos.length === 0) {
    return res.status(400).json({ error: 'Seleccione al menos un distrito' });
  }

  const conn = await dbPool.getConnection();
  try {
    await conn.beginTransaction();
    if (zona) {
      await conn.query('INSERT IGNORE INTO dev_ZONAS_CATALOGO (nombre) VALUES (?)', [zona]);
    }
    for (const d of distritos) {
      const norm = normalizarClaveZona(d);
      if (!norm) continue;
      await conn.query('UPDATE dev_ZONAS_DISTRITO SET zona = ? WHERE distrito_norm = ?', [
        zona,
        norm,
      ]);
      await conn.query('UPDATE dev_CLIENTES SET Zona = ? WHERE UPPER(TRIM(Distrito)) = ?', [
        zona || null,
        norm,
      ]);
    }
    await conn.commit();
    res.json({ ok: true, actualizados: distritos.length });
  } catch (error) {
    await conn.rollback();
    res.status(500).json({ error: (error as Error).message });
  } finally {
    conn.release();
  }
});