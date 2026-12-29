// Etiqueta: Utilidades para serializar, alternar y evaluar filtros de seleccion multiple

export const parsearFiltroMulti = (valor: string): string[] => {
  if (!valor || valor.trim().toUpperCase() === 'TODOS') return [];
  return Array.from(
    new Set(
      valor
        .split(',')
        .map((item) => item.trim())
        .filter((item) => Boolean(item) && item.toUpperCase() !== 'TODOS')
    )
  );
};

export const serializarFiltroMulti = (valores: string[]): string => {
  const limpios = Array.from(
    new Set(
      valores
        .map((item) => item.trim())
        .filter((item) => Boolean(item) && item.toUpperCase() !== 'TODOS')
    )
  );
  return limpios.length === 0 ? 'TODOS' : limpios.join(',');
};

export const alternarValorFiltroMulti = (actual: string, item: string): string => {
  const lista = parsearFiltroMulti(actual);
  const existe = lista.includes(item);
  const siguiente = existe ? lista.filter((v) => v !== item) : [...lista, item];
  return serializarFiltroMulti(siguiente);
};

export const coincideFiltroMulti = (
  filtroRaw: string,
  candidato: string,
  tokenVacio?: string
): boolean => {
  const seleccionados = parsearFiltroMulti(filtroRaw);
  if (seleccionados.length === 0) return true;

  const seleccionadosNorm = new Set(seleccionados.map((s) => s.toUpperCase()));
  const candidatoNorm = candidato.trim().toUpperCase();

  if (!candidatoNorm && tokenVacio) {
    return seleccionadosNorm.has(tokenVacio.toUpperCase());
  }

  return seleccionadosNorm.has(candidatoNorm);
};
