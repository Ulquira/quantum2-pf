// Etiqueta: Lector Excel/CSV para importacion de Planta Total de Clientes (ESTADO_CLIENTE o CLIENTES)
import type * as XLSXTypes from 'xlsx';
import { leerXlsxDesdeZipXml } from '../../clientes/utils/xlsxZipFallback';

type XLSXModule = typeof XLSXTypes;

const COLUMNAS_CLAVE_PLANTA = [
  'codpedido',
  'valida_cod_pedido',
  'numerodocumento',
  'dni_cliente',
  'nombrecliente',
  'nom_cliente',
];

const limpiarClave = (val: unknown): string =>
  String(val ?? '')
    .replace(/^\uFEFF/, '')
    .replace(/^["']|["']$/g, '')
    .trim();

const cargarModuloXlsx = async (): Promise<XLSXModule> => {
  const mod = await import('xlsx');
  return typeof mod.read === 'function'
    ? mod
    : (mod as unknown as { default: XLSXModule }).default;
};

const matrizAObjetos = (matriz: unknown[][]): Record<string, unknown>[] => {
  if (matriz.length < 2) return [];

  let idxCabecera = -1;
  for (let i = 0; i < Math.min(matriz.length, 20); i++) {
    const filaNorm = (matriz[i] || []).map((c) => limpiarClave(c).toLowerCase());
    if (COLUMNAS_CLAVE_PLANTA.some((clave) => filaNorm.includes(clave))) {
      idxCabecera = i;
      break;
    }
  }

  if (idxCabecera === -1) {
    idxCabecera = matriz.findIndex(
      (fila) => Array.isArray(fila) && fila.filter((c) => limpiarClave(c) !== '').length >= 4
    );
  }
  if (idxCabecera === -1) return [];

  const cabeceras = (matriz[idxCabecera] || []).map(
    (c, idx) => limpiarClave(c) || `col_${idx}`
  );

  const registros: Record<string, unknown>[] = [];
  for (let r = idxCabecera + 1; r < matriz.length; r++) {
    const fila = matriz[r] || [];
    const obj: Record<string, unknown> = {};
    let tieneDatos = false;

    cabeceras.forEach((colName, colIdx) => {
      const val = String(fila[colIdx] ?? '').trim();
      if (val !== '') tieneDatos = true;
      obj[colName] = val;
    });

    if (tieneDatos) registros.push(obj);
  }

  return registros;
};

const recalcularRangoHoja = (XLSX: XLSXModule, sheet: XLSXTypes.WorkSheet) => {
  if (Array.isArray(sheet['!data']) && sheet['!data'].length > 0) return;
  let minR = Infinity;
  let minC = Infinity;
  let maxR = -1;
  let maxC = -1;

  for (const key of Object.keys(sheet)) {
    if (key[0] === '!' || !/^[A-Za-z]+\d+$/.test(key)) continue;
    const cell = XLSX.utils.decode_cell(key);
    if (cell.r < minR) minR = cell.r;
    if (cell.c < minC) minC = cell.c;
    if (cell.r > maxR) maxR = cell.r;
    if (cell.c > maxC) maxC = cell.c;
  }

  if (maxR >= 0 && maxC >= 0) {
    sheet['!ref'] = XLSX.utils.encode_range({
      s: { r: minR, c: minC },
      e: { r: maxR, c: maxC },
    });
  }
};

export const leerArchivoExcelPlanta = async (
  file: File
): Promise<Record<string, unknown>[]> => {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  if (bytes.length === 0) return [];

  const esZipXlsx = bytes[0] === 0x50 && bytes[1] === 0x4b;
  const esOleXls = bytes[0] === 0xd0 && bytes[1] === 0xcf;

  if (esZipXlsx || esOleXls) {
    const XLSX = await cargarModuloXlsx();
    try {
      const wb = XLSX.read(bytes, { type: 'array' });
      for (const sheetName of wb.SheetNames) {
        const sheet = wb.Sheets[sheetName];
        if (!sheet) continue;
        recalcularRangoHoja(XLSX, sheet);
        const matriz = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
          header: 1,
          raw: false,
          defval: '',
        });
        const filas = matrizAObjetos(matriz);
        if (filas.length > 0) return filas;
      }
    } catch {
      // Continua al fallback ZIP/XML
    }

    if (esZipXlsx) {
      const matrizXml = await leerXlsxDesdeZipXml(buffer);
      const filasZip = matrizAObjetos(matrizXml);
      if (filasZip.length > 0) return filasZip;
    }
  }

  let texto = '';
  try {
    texto = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    texto = new TextDecoder('windows-1252').decode(bytes);
  }

  const XLSX = await cargarModuloXlsx();
  const wbTexto = XLSX.read(texto, { type: 'string', raw: false });
  for (const sheetName of wbTexto.SheetNames) {
    const sheet = wbTexto.Sheets[sheetName];
    if (!sheet) continue;
    recalcularRangoHoja(XLSX, sheet);
    const matriz = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      raw: false,
      defval: '',
    });
    const filas = matrizAObjetos(matriz);
    if (filas.length > 0) return filas;
  }

  return [];
};
