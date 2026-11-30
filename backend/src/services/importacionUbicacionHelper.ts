// Etiqueta: Normalizacion de Departamento, Provincia y tipo_vivienda para importacion de clientes
export interface DatosUbicacionImportacion {
  departamento: string | null;
  provincia: string | null;
  tipoVivienda: string | null;
}

const limpiarTextoCampo = (val: unknown): string | null => {
  if (val === undefined || val === null) return null;
  const txt = String(val).trim().replace(/\s+/g, ' ');
  if (!txt || ['NULL', 'UNDEFINED', 'N/A', '-'].includes(txt.toUpperCase())) {
    return null;
  }
  return txt.toUpperCase();
};

const buscarValorPorClaves = (
  fila: Record<string, unknown>,
  clavesObjetivo: string[]
): string | null => {
  for (const [claveRaw, valor] of Object.entries(fila)) {
    const claveNorm = claveRaw.trim().toLowerCase().replace(/\s+/g, '_');
    if (clavesObjetivo.includes(claveNorm)) {
      const limpio = limpiarTextoCampo(valor);
      if (limpio) return limpio;
    }
  }
  return null;
};

// Etiqueta: Extrae Departamento, Provincia y tipo_vivienda desde la fila del Excel o direccion_cliente
export const extraerDatosUbicacionFila = (
  fila: Record<string, unknown>,
  direccionCliente?: string | null
): DatosUbicacionImportacion => {
  const dir = String(direccionCliente || '');
  const matchDir = dir.match(/\(([^(),]+),\s*([^(),]+),\s*([^(),]+)\)/);

  const provincia =
    buscarValorPorClaves(fila, ['provincia']) ||
    (matchDir?.[2] ? limpiarTextoCampo(matchDir[2]) : null);

  const departamento =
    buscarValorPorClaves(fila, ['departamento']) ||
    (matchDir?.[3] ? limpiarTextoCampo(matchDir[3]) : null);

  const tipoVivienda = buscarValorPorClaves(fila, [
    'tipo_vivienda',
    'tipo de vivienda',
    'vivienda',
  ]);

  return {
    departamento,
    provincia,
    tipoVivienda,
  };
};