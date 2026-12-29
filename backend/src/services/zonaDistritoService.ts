// Etiqueta: Servicio de extraccion automatica de Distritos y Provincias en toda la BD
import type { Pool, PoolConnection, RowDataPacket } from 'mysql2/promise';
import { dbPool } from '../config/db';

const ZONAS_SEMILLA = [
  'LIMA NORTE',
  'LIMA SUR',
  'LIMA ESTE',
  'LIMA CENTRO',
  'CALLAO',
  'PROVINCIA',
];

export const normalizarClaveZona = (valor?: string | null): string =>
  (valor || '').trim().replace(/\s+/g, ' ').toUpperCase();

const quitarTildes = (valor: string): string =>
  valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const identificadorSeguro = (nombre: string): boolean => /^[a-zA-Z0-9_]+$/.test(nombre);

const limpiarProvincia = (valor?: string | null): string => {
  const limpio = normalizarClaveZona(valor);
  return limpio === 'NULL' || limpio === 'UNDEFINED' || limpio === '-' ? '' : limpio;
};

// Etiqueta: Extrae Provincia cuando la direccion incluye (DISTRITO, PROVINCIA, DEPARTAMENTO)
const extraerProvinciaDesdeDireccion = (direccion?: string | null): string => {
  if (!direccion) return '';
  const match = direccion.match(/\(([^(),]+),\s*([^(),]+),\s*([^(),]+)\)/);
  return match?.[2] ? limpiarProvincia(match[2]) : '';
};

// Etiqueta: Parsea de forma segura un campo JSON o string JSON desde la base de datos
const parsearJsonSeguro = (valor: unknown): Record<string, unknown> => {
  if (!valor) return {};
  if (typeof valor === 'string') {
    try {
      const parsed = JSON.parse(valor) as unknown;
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
  if (typeof valor === 'object') return valor as Record<string, unknown>;
  return {};
};

// Etiqueta: Normaliza texto sin tildes para comparaciones de claves en BD
const _normalizarSinTildes = (valor: string): string => quitarTildes(valor);

// Etiqueta: Creacion y migracion idempotente de tablas de Zonas y Provincia por Distrito
export const ensureTablasZonas = async (
  executor: Pool | PoolConnection = dbPool
): Promise<void> => {
  await executor.query(`
    CREATE TABLE IF NOT EXISTS dev_ZONAS_CATALOGO (
      id_zona INT AUTO_INCREMENT PRIMARY KEY,
      nombre VARCHAR(80) NOT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uk_nombre_zona (nombre)
    )
  `);

  await executor.query(`
    CREATE TABLE IF NOT EXISTS dev_ZONAS_DISTRITO (
      id_zona_distrito INT AUTO_INCREMENT PRIMARY KEY,
      distrito VARCHAR(120) NOT NULL,
      distrito_norm VARCHAR(120) NOT NULL,
      provincia VARCHAR(120) NOT NULL DEFAULT '',
      zona VARCHAR(80) NOT NULL DEFAULT '',
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uk_distrito_norm (distrito_norm),
      INDEX idx_zona_asignada (zona)
    )
  `);

  const [colProv] = await executor.query<RowDataPacket[]>(
    `SELECT COLUMN_NAME
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND LOWER(TABLE_NAME) = 'dev_zonas_distrito'
       AND LOWER(COLUMN_NAME) = 'provincia'
     LIMIT 1`
  );
  if (colProv.length === 0) {
    await executor.query(
      "ALTER TABLE dev_ZONAS_DISTRITO ADD COLUMN provincia VARCHAR(120) NOT NULL DEFAULT '' AFTER distrito_norm"
    );
  }

  // Etiqueta: Asegura columnas tipo_vivienda, Departamento y Provincia en dev_CLIENTES para reportes
  const [colsClientes] = await executor.query<RowDataPacket[]>(
    `SELECT LOWER(COLUMN_NAME) AS col
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND LOWER(TABLE_NAME) = 'dev_clientes'
       AND LOWER(COLUMN_NAME) IN ('tipo_vivienda', 'departamento', 'provincia')`
  );
  const existentesCli = new Set(colsClientes.map((r) => String(r.col || '')));

  if (!existentesCli.has('tipo_vivienda')) {
    await executor.query(
      'ALTER TABLE dev_CLIENTES ADD COLUMN tipo_vivienda VARCHAR(100) NULL AFTER direccion_cliente'
    );
  }
  if (!existentesCli.has('departamento')) {
    await executor.query(
      'ALTER TABLE dev_CLIENTES ADD COLUMN Departamento VARCHAR(120) NULL AFTER Distrito'
    );
  }
  if (!existentesCli.has('provincia')) {
    await executor.query(
      'ALTER TABLE dev_CLIENTES ADD COLUMN Provincia VARCHAR(120) NULL AFTER Departamento'
    );
  }

  const [countRows] = await executor.query<RowDataPacket[]>(
    'SELECT COUNT(*) AS total FROM dev_ZONAS_CATALOGO'
  );
  if (Number(countRows[0]?.total || 0) === 0) {
    for (const nombre of ZONAS_SEMILLA) {
      await executor.query('INSERT IGNORE INTO dev_ZONAS_CATALOGO (nombre) VALUES (?)', [nombre]);
    }
  }

  await sincronizarDistritosExistentes(executor);
};

// Etiqueta: Escanea tablas de la BD para extraer cada Distrito junto con su Provincia
export const sincronizarDistritosExistentes = async (
  executor: Pool | PoolConnection = dbPool
): Promise<number> => {
  const [colsRows] = await executor.query<RowDataPacket[]>(
    `SELECT TABLE_NAME AS tabla, COLUMN_NAME AS columna
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND LOWER(COLUMN_NAME) IN ('distrito', 'provincia')
       AND LOWER(TABLE_NAME) <> 'dev_zonas_distrito'`
  );

  const columnasPorTabla = new Map<string, { distrito?: string; provincia?: string }>();
  for (const fila of colsRows) {
    const tabla = String(fila.tabla || '');
    const col = String(fila.columna || '');
    if (!identificadorSeguro(tabla) || !identificadorSeguro(col)) continue;
    const actual = columnasPorTabla.get(tabla) || {};
    if (col.toLowerCase() === 'distrito') actual.distrito = col;
    if (col.toLowerCase() === 'provincia') actual.provincia = col;
    columnasPorTabla.set(tabla, actual);
  }

  const mapaDistritos = new Map<string, { display: string; provincia: string }>();

  for (const [tabla, cols] of columnasPorTabla.entries()) {
    if (!cols.distrito) continue;

    if (cols.provincia) {
      const [rows] = await executor.query<RowDataPacket[]>(
        `SELECT
           UPPER(TRIM(\`${cols.distrito}\`)) AS dist_norm,
           MAX(TRIM(\`${cols.distrito}\`)) AS distrito,
           MAX(UPPER(TRIM(COALESCE(\`${cols.provincia}\`, '')))) AS provincia
         FROM \`${tabla}\`
         WHERE \`${cols.distrito}\` IS NOT NULL AND TRIM(\`${cols.distrito}\`) <> ''
         GROUP BY UPPER(TRIM(\`${cols.distrito}\`))`
      );
      for (const r of rows) {
        const norm = normalizarClaveZona(String(r.distrito || ''));
        if (!norm) continue;
        const prev = mapaDistritos.get(norm);
        const prov = limpiarProvincia(String(r.provincia || '')) || prev?.provincia || '';
        mapaDistritos.set(norm, {
          display: prev?.display || String(r.distrito).trim(),
          provincia: prov,
        });
      }
    } else {
      const [rows] = await executor.query<RowDataPacket[]>(
        `SELECT
           UPPER(TRIM(\`${cols.distrito}\`)) AS dist_norm,
           MAX(TRIM(\`${cols.distrito}\`)) AS distrito
         FROM \`${cols.distrito ? tabla : ''}\`
         WHERE \`${cols.distrito}\` IS NOT NULL AND TRIM(\`${cols.distrito}\`) <> ''
         GROUP BY UPPER(TRIM(\`${cols.distrito}\`))`
      );
      for (const r of rows) {
        const norm = normalizarClaveZona(String(r.distrito || ''));
        if (norm && !mapaDistritos.has(norm)) {
          mapaDistritos.set(norm, { display: String(r.distrito).trim(), provincia: '' });
        }
      }
    }
  }

  // Etiqueta: Enriquecimiento de Provincia desde JSON o direccion_cliente en dev_CLIENTES
  try {
    const [cliRows] = await executor.query<RowDataPacket[]>(
      `SELECT
         UPPER(TRIM(Distrito)) AS dist_norm,
         MAX(TRIM(Distrito)) AS distrito,
         MAX(UPPER(TRIM(COALESCE(JSON_UNQUOTE(JSON_EXTRACT(detalle_predio, '$.provincia')), '')))) AS prov_predio,
         MAX(UPPER(TRIM(COALESCE(JSON_UNQUOTE(JSON_EXTRACT(datos_comerciales_xls, '$.provincia')), '')))) AS prov_xls,
         MAX(direccion_cliente) AS direccion_ejemplo
       FROM dev_CLIENTES
       WHERE Distrito IS NOT NULL AND TRIM(Distrito) <> ''
       GROUP BY UPPER(TRIM(Distrito))`
    );

    for (const r of cliRows) {
      const norm = normalizarClaveZona(String(r.dist_norm || ''));
      if (!norm) continue;
      const prev = mapaDistritos.get(norm);
      const provDetectada =
        limpiarProvincia(String(r.prov_predio || '')) ||
        limpiarProvincia(String(r.prov_xls || '')) ||
        extraerProvinciaDesdeDireccion(String(r.direccion_ejemplo || ''));

      mapaDistritos.set(norm, {
        display: prev?.display || String(r.distrito || '').trim(),
        provincia: prev?.provincia || provDetectada,
      });
    }
  } catch {
    // Continua si alguna columna JSON opcional no existe en el entorno actual
  }

  // Etiqueta: Completa Departamento, Provincia y tipo_vivienda en dev_CLIENTES desde JSON o direccion
  try {
    const [filasCli] = await executor.query<RowDataPacket[]>(
      `SELECT
         valida_cod_pedido,
         Distrito,
         direccion_cliente,
         tipo_vivienda,
         Departamento,
         Provincia,
         detalle_predio,
         datos_comerciales_xls
       FROM dev_CLIENTES
       WHERE Provincia IS NULL OR TRIM(Provincia) = ''
          OR Departamento IS NULL OR TRIM(Departamento) = ''
          OR tipo_vivienda IS NULL OR TRIM(tipo_vivienda) = ''`
    );

    for (const f of filasCli) {
      const cod = String(f.valida_cod_pedido || '');
      if (!cod) continue;

      const jsonCom = parsearJsonSeguro(f.datos_comerciales_xls);
      const jsonPred = parsearJsonSeguro(f.detalle_predio);
      const merged = {
        ...(parsearJsonSeguro(jsonCom.fila_original_completa)),
        ...jsonPred,
        ...jsonCom,
      };

      const buscarCampo = (claves: string[]): string => {
        for (const [k, v] of Object.entries(merged)) {
          const normKey = k.trim().toLowerCase().replace(/\s+/g, '_');
          if (claves.includes(normKey) && typeof v === 'string') {
            const limpia = limpiarProvincia(v);
            if (limpia) return limpia;
          }
        }
        return '';
      };

      const dir = String(f.direccion_cliente || '');
      const matchDir = dir.match(/\(([^(),]+),\s*([^(),]+),\s*([^(),]+)\)/);

      const provNueva =
        limpiarProvincia(String(f.Provincia || '')) ||
        buscarCampo(['provincia']) ||
        (matchDir?.[2] ? limpiarProvincia(matchDir[2]) : '');

      const depNuevo =
        limpiarProvincia(String(f.Departamento || '')) ||
        buscarCampo(['departamento']) ||
        (matchDir?.[3] ? limpiarProvincia(matchDir[3]) : '');

      const vivNueva =
        limpiarProvincia(String(f.tipo_vivienda || '')) ||
        buscarCampo(['tipo_vivienda', 'tipo de vivienda']);

      if (provNueva || depNuevo || vivNueva) {
        await executor.query(
          `UPDATE dev_CLIENTES
           SET
             Provincia = COALESCE(NULLIF(TRIM(Provincia), ''), ?),
             Departamento = COALESCE(NULLIF(TRIM(Departamento), ''), ?),
             tipo_vivienda = COALESCE(NULLIF(TRIM(tipo_vivienda), ''), ?)
           WHERE valida_cod_pedido = ?`,
          [provNueva || null, depNuevo || null, vivNueva || null, cod]
        );
      }
    }
  } catch {
    // Continua si alguna columna no existe en el entorno actual
  }

  void _normalizarSinTildes;
  let procesados = 0;
  for (const [distNorm, info] of mapaDistritos.entries()) {
    await executor.query(
      `INSERT INTO dev_ZONAS_DISTRITO (distrito, distrito_norm, provincia, zona)
       VALUES (?, ?, ?, '')
       ON DUPLICATE KEY UPDATE
         distrito = VALUES(distrito),
         provincia = IF(VALUES(provincia) <> '', VALUES(provincia), provincia)`,
      [info.display, distNorm, info.provincia]
    );
    procesados++;
  }

  return procesados;
};