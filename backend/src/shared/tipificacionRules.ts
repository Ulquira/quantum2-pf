// Etiqueta: Reglas puras de dominio para normalizacion, roles, hashtags y busqueda de tipificaciones

export const ROLES_TIPIFICACION_VALIDOS = [
  'ADMIN',
  'SUPERVISOR',
  'ASESOR',
  'ATC',
  'AT',
  'PARTNER',
] as const;

export type RolTipificacion = (typeof ROLES_TIPIFICACION_VALIDOS)[number];

const ROLES_SET = new Set<string>(ROLES_TIPIFICACION_VALIDOS);

const limpiarTextoPlano = (raw: unknown): string =>
  String(raw ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

export const normalizarAreaTipificacion = (
  areaOrigenRaw: unknown,
  areaCodigoRaw?: unknown
): { area_destino: string; area_codigo: string } => {
  const origen = limpiarTextoPlano(areaOrigenRaw).toUpperCase();
  const codigo = limpiarTextoPlano(areaCodigoRaw).toUpperCase();

  // Regla confirmada: SOA y AT son lo mismo -> siempre AT
  if (
    origen.includes('ATENCION') ||
    origen.includes('TECNOLOG') ||
    origen === 'AT' ||
    origen === 'SOA'
  ) {
    return { area_destino: 'AT', area_codigo: 'AT' };
  }

  if (origen.includes('VISITA') || origen === 'VT') {
    if (codigo.includes('POSTVENTA')) {
      return { area_destino: 'VT', area_codigo: 'POSTVENTA' };
    }
    return { area_destino: 'VT', area_codigo: 'VT' };
  }

  if (origen.includes('POSTVENTA') || codigo.includes('POSTVENTA')) {
    return { area_destino: 'VT', area_codigo: 'POSTVENTA' };
  }

  if (origen === 'MDA' || codigo === 'MDA') {
    return { area_destino: 'MDA', area_codigo: 'MDA' };
  }

  if (origen === 'NOC' || codigo === 'NOC') {
    return { area_destino: 'NOC', area_codigo: 'NOC' };
  }

  if (codigo === 'AT' || codigo === 'SOA') {
    return { area_destino: 'AT', area_codigo: 'AT' };
  }

  if (codigo === 'VT') {
    return { area_destino: 'VT', area_codigo: 'VT' };
  }

  return { area_destino: 'AT', area_codigo: 'AT' };
};

export const parsearRolesTipificacion = (raw: unknown): string[] => {
  const resultado = new Set<string>();

  const agregarToken = (tokenRaw: string) => {
    const token = limpiarTextoPlano(tokenRaw).toUpperCase();
    if (!token) return;

    if (token === 'SOA' || token === 'NOC' || token === 'AT') {
      resultado.add('AT');
      return;
    }
    if (token === 'ASESOR ATC' || token === 'ASESOR NTP') {
      resultado.add('ATC');
      resultado.add('ASESOR');
      return;
    }
    if (ROLES_SET.has(token)) {
      resultado.add(token);
    }
  };

  if (Array.isArray(raw)) {
    for (const item of raw) {
      agregarToken(String(item ?? ''));
    }
  } else if (typeof raw === 'string' && raw.trim()) {
    let texto = limpiarTextoPlano(raw).toUpperCase();

    // Reemplazar comas/barras/punto y coma por espacios
    texto = texto.replace(/[,;|/]+/g, ' ');

    // Detectar frases multi-palabra primero y removerlas para evitar dobles lecturas
    if (/\bASESOR\s+ATC\b/.test(texto)) {
      resultado.add('ATC');
      resultado.add('ASESOR');
      texto = texto.replace(/\bASESOR\s+ATC\b/g, ' ');
    }
    if (/\bASESOR\s+NTP\b/.test(texto)) {
      resultado.add('ATC');
      resultado.add('ASESOR');
      texto = texto.replace(/\bASESOR\s+NTP\b/g, ' ');
    }

    const tokens = texto.split(/\s+/).filter(Boolean);
    for (const t of tokens) {
      agregarToken(t);
    }
  }

  if (resultado.size === 0) {
    return ['ATC', 'ASESOR'];
  }

  return Array.from(resultado).sort();
};

export const construirMotivoDerivacion = (tipo: string, motivo: string): string => {
  const tipoLimpio = String(tipo ?? '').trim();
  const motivoLimpio = String(motivo ?? '').trim();
  if (!tipoLimpio) return motivoLimpio;
  if (!motivoLimpio) return tipoLimpio;
  return `${tipoLimpio} | ${motivoLimpio}`;
};

export const normalizarHashtags = (raw: unknown): string => {
  const base = String(raw ?? '').trim();
  if (!base) return '';

  // Separar etiquetas pegadas tipo "#tag1#tag2" -> "#tag1 #tag2"
  const separado = base.replace(/([^\s#])(#)/g, '$1 $2').replace(/\s+/g, ' ').trim();
  const vistos = new Set<string>();
  const salida: string[] = [];

  for (const parte of separado.split(' ')) {
    const limpio = parte.trim();
    if (!limpio) continue;
    const clave = limpiarTextoPlano(limpio).toLowerCase();
    if (!vistos.has(clave)) {
      vistos.add(clave);
      salida.push(limpio);
    }
  }

  return salida.join(' ');
};

export const coincideBusquedaTipificacion = (
  item: {
    area_destino: string;
    area_codigo: string;
    medio: string;
    tipo: string;
    motivo: string;
    derivacion: string;
    hashtags?: string | null;
  },
  query: string
): boolean => {
  const qNorm = limpiarTextoPlano(query).toLowerCase();
  if (!qNorm) return true;

  const hashtags = String(item.hashtags ?? '');
  const hashtagsSinNumeral = hashtags.replace(/#/g, ' ');
  const haystack = limpiarTextoPlano(
    [
      item.area_destino,
      item.area_codigo,
      item.medio,
      item.tipo,
      item.motivo,
      item.derivacion,
      hashtags,
      hashtagsSinNumeral,
    ].join(' ')
  ).toLowerCase();

  const tokens = qNorm.split(/\s+/).filter(Boolean);
  return tokens.every((tok) => {
    const tokSinNumeral = tok.replace(/^#+/, '');
    return haystack.includes(tok) || (tokSinNumeral.length > 0 && haystack.includes(tokSinNumeral));
  });
};

export const rolPuedeVerTipificacion = (
  rolUsuario: string | undefined,
  rolesPermitidos: string[]
): boolean => {
  const rolNorm = limpiarTextoPlano(rolUsuario).toUpperCase();
  if (rolNorm === 'ADMIN' || rolNorm === 'SUPERVISOR') {
    return true;
  }
  if (!rolesPermitidos || rolesPermitidos.length === 0) {
    return true;
  }
  if (!rolNorm) {
    return false;
  }
  return rolesPermitidos.map((r) => limpiarTextoPlano(r).toUpperCase()).includes(rolNorm);
};
