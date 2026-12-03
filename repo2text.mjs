import fs from 'node:fs';
import path from 'node:path';

const ROOT_DIR = process.cwd();
const OUT_DIR = path.join(ROOT_DIR, 'repo-partes');

const argMaxKb = process.argv.find((a) => a.startsWith('--max-kb='));
const maxKbNumero = argMaxKb ? Number(argMaxKb.split('=')[1]) : 0;
const MAX_BYTES_POR_PARTE = maxKbNumero > 0 ? maxKbNumero * 1024 : Infinity;

const argFormato = process.argv.find((a) => a.startsWith('--format='));
const usarXml =
  process.argv.includes('--xml') ||
  (argFormato && argFormato.split('=')[1]?.toLowerCase() === 'xml');
const EXTENSION_SALIDA = usarXml ? 'xml' : 'txt';

const CARPETAS_IGNORADAS = new Set([
  '.git',
  '.vscode',
  '.idea',
  '.gradle',
  '.kotlin',
  'node_modules',
  'dist',
  'build',
  'coverage',
  'uploads',
  'repo-partes',
  'capacitor-cordova-android-plugins',
  'odd',
]);

const ARCHIVOS_IGNORADOS = new Set([
  'package-lock.json',
  'yarn.lock',
  'pnpm-lock.yaml',
  'google-services.json',
  'local.properties',
  'gradle-error.txt',
  'capacitor.build.gradle',
  'capacitor.settings.gradle',
  'codigo-fuente.xml',
  'repo2text.mjs',
]);

const PREFIJOS_RUTA_IGNORADOS = [
  'frontend/android/app/src/main/assets/',
  'frontend/android/app/src/main/res/',
  'frontend/android/app/src/androidTest/java/com/getcapacitor/myapp/',
  'frontend/android/app/src/test/java/com/getcapacitor/myapp/',
  'frontend/android/gradle/',
  'frontend/public/useMonitoreoJornada.ts',
];

const EXTENSIONES_PERMITIDAS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.mjs',
  '.cjs',
  '.java',
  '.kt',
  '.json',
  '.css',
  '.html',
  '.sql',
  '.gradle',
  '.kts',
  '.xml',
  '.yaml',
  '.yml',
  '.md',
]);

const NOMBRES_EXACTOS_PERMITIDOS = new Set(['Dockerfile']);

const esArchivoPermitido = (relPath, fileName) => {
  const lower = fileName.toLowerCase();
  if (ARCHIVOS_IGNORADOS.has(fileName)) return false;
  if (lower === '.env' || lower.startsWith('.env.')) return false;
  if (/\.(exe|apk|aab|jks|keystore|pem)$/i.test(lower)) return false;
  if (PREFIJOS_RUTA_IGNORADOS.some((prefijo) => relPath.startsWith(prefijo))) return false;

  if (NOMBRES_EXACTOS_PERMITIDOS.has(fileName)) return true;
  const ext = path.extname(fileName).toLowerCase();
  return EXTENSIONES_PERMITIDAS.has(ext);
};

const DEFINICION_SEGMENTOS = [
  {
    id: '01-backend-core-servicios',
    capa: 'backend',
    descripcion:
      ' Punto de entrada Express (index.ts), conexion MySQL, migraciones, middlewares JWT, reglas de negocio y servicios (Push FCM, Storage GCS, Logs, Zonas, LocationStore).',
  },
  {
    id: '02-backend-rutas-operaciones-apk',
    capa: 'backend',
    descripcion:
      'Endpoints operativos principales: /api/operaciones, /api/apk (ordenes movil, evidencias, push tokens) y /api/rastreo (telemetria GPS y jornadas).',
  },
  {
    id: '03-backend-rutas-clientes-admin',
    capa: 'backend',
    descripcion:
      'Endpoints administrativos y de soporte: /api/clientes, /api/usuarios, /api/operaciones/zonas-control, /api/configuracion y /api/auth.',
  },
  {
    id: '04-frontend-base-y-admin',
    capa: 'frontend',
    descripcion:
      'Base React/Vite (App.tsx, apiClient, queryClient, Sidebar/Layout) y modulos web de autenticacion, usuarios y configuracion de estados/zonas.',
  },
  {
    id: '05-frontend-clientes',
    capa: 'frontend',
    descripcion:
      'Modulo web de Clientes: importacion Excel/XML, tabla, filtros, ficha de lectura y modales de programacion individual y por lote.',
  },
  {
    id: '06-frontend-operaciones',
    capa: 'frontend',
    descripcion:
      'Modulo web de Mesa de Operaciones: tablero KPI, filtros, asignacion de Partner/Cuadrilla, linea de tiempo, galeria de evidencias y mapa de CTOs.',
  },
  {
    id: '07-frontend-apk-vistas',
    capa: 'frontend',
    descripcion:
      'Componentes visuales de la APK movil (Capacitor): vista principal del tecnico, ejecucion de orden por fases, camara/evidencias, escaner, mapa y jornada.',
  },
  {
    id: '08-frontend-apk-servicios-android',
    capa: 'frontend',
    descripcion:
      'Logica interna de la APK movil y capa nativa Android: cola offline, registro Push FCM, monitoreo GPS/jornada, validadores de fase, Capacitor, plugins Java/Kotlin y AndroidManifest/Gradle.',
  },
];

const clasificarSegmento = (relPath) => {
  if (!relPath.startsWith('frontend/')) {
    if (relPath.startsWith('backend/src/modules/')) {
      if (
        relPath.startsWith('backend/src/modules/operaciones/') ||
        relPath.startsWith('backend/src/modules/apk/') ||
        relPath.startsWith('backend/src/modules/rastreo/')
      ) {
        return '02-backend-rutas-operaciones-apk';
      }
      return '03-backend-rutas-clientes-admin';
    }
    return '01-backend-core-servicios';
  }

  if (relPath.startsWith('frontend/src/features/clientes/')) {
    return '05-frontend-clientes';
  }
  if (relPath.startsWith('frontend/src/features/operaciones/')) {
    return '06-frontend-operaciones';
  }
  if (relPath.startsWith('frontend/src/features/tecnico-apk/components/')) {
    return '07-frontend-apk-vistas';
  }
  if (
    relPath.startsWith('frontend/src/features/tecnico-apk/') ||
    relPath.startsWith('frontend/android/') ||
    relPath === 'frontend/capacitor.config.ts'
  ) {
    return '08-frontend-apk-servicios-android';
  }
  return '04-frontend-base-y-admin';
};

const leerTextoArchivo = (absPath) => {
  const buf = fs.readFileSync(absPath);
  let texto;
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) {
    texto = buf.subarray(2).toString('utf16le');
  } else if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) {
    const swapped = Buffer.allocUnsafe(buf.length - 2);
    for (let i = 2; i + 1 < buf.length; i += 2) {
      swapped[i - 2] = buf[i + 1];
      swapped[i - 1] = buf[i];
    }
    texto = swapped.toString('utf16le');
  } else {
    texto = buf.toString('utf8').replace(/^\uFEFF/, '');
  }
  return texto.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '');
};

const compactarContenido = (texto) =>
  texto
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

const envolverCdata = (texto) => `<![CDATA[\n${texto.replace(/\]\]>/g, ']]]]><![CDATA[>')}\n]]>`;

const formatearBloqueArchivo = (relPath, contenidoCompacto) => {
  if (usarXml) {
    return `<file path="${relPath}">\n${envolverCdata(contenidoCompacto)}\n</file>`;
  }
  return `<file path="${relPath}">\n${contenidoCompacto}\n</file>`;
};

const escaparAtributoXml = (texto) =>
  String(texto)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

const construirDocumento = (metaSegmento, titulo, lote, totalLineas) => {
  const rutas = lote.map((f) => f.relPath);
  const cuerpoArchivos = lote.map((f) => f.bloque).join('\n\n');
  const descripcion = metaSegmento.descripcion.trim();

  if (usarXml) {
    const itemsIndice = rutas.map((r) => `    <path>${escaparAtributoXml(r)}</path>`).join('\n');
    return [
      '<?xml version="1.0" encoding="UTF-8"?>',
      `<repository segment="${escaparAtributoXml(titulo)}" layer="${metaSegmento.capa}" files="${lote.length}" lines="${totalLineas}">`,
      `  <description>${escaparAtributoXml(descripcion)}</description>`,
      '  <note>Acompana este archivo con 00-mapa-arquitectura.xml para ver el mapa completo del sistema.</note>',
      '  <index>',
      itemsIndice,
      '  </index>',
      '  <files>',
      cuerpoArchivos,
      '  </files>',
      '</repository>',
      '',
    ].join('\n');
  }

  return [
    `<segment name="${titulo}" layer="${metaSegmento.capa}" files="${lote.length}" lines="${totalLineas}">`,
    `<description>${descripcion}</description>`,
    '<note>Acompana este archivo con 00-mapa-arquitectura.txt para ver el mapa completo del sistema.</note>',
    '<index>',
    ...rutas,
    '</index>',
    '</segment>',
    '',
    cuerpoArchivos,
    '',
  ].join('\n');
};

const construirMapaArquitectura = (resumenPartes, totalArchivos, totalLineas) => {
  const nombreMapa = `00-mapa-arquitectura.${EXTENSION_SALIDA}`;
  const relaciones = [
    '/api/auth -> Backend: 03-backend-rutas-clientes-admin | Frontend: 04-frontend-base-y-admin',
    '/api/usuarios -> Backend: 03-backend-rutas-clientes-admin | Frontend: 04-frontend-base-y-admin',
    '/api/configuracion -> Backend: 03-backend-rutas-clientes-admin | Frontend: 04-frontend-base-y-admin',
    '/api/clientes -> Backend: 03-backend-rutas-clientes-admin | Frontend: 05-frontend-clientes',
    '/api/operaciones -> Backend: 02-backend-rutas-operaciones-apk | Frontend: 06-frontend-operaciones',
    '/api/operaciones/zonas-control -> Backend: 03-backend-rutas-clientes-admin | Frontend: 04-frontend-base-y-admin',
    '/api/apk -> Backend: 02-backend-rutas-operaciones-apk + 01-backend-core-servicios | Frontend: 07-frontend-apk-vistas + 08-frontend-apk-servicios-android',
    '/api/rastreo -> Backend: 02-backend-rutas-operaciones-apk + 01-backend-core-servicios | Frontend: 07-frontend-apk-vistas + 08-frontend-apk-servicios-android',
  ];

  if (usarXml) {
    const bloquesSegmentos = resumenPartes
      .map((p) => {
        const pathsXml = p.rutas.map((r) => `      <path>${escaparAtributoXml(r)}</path>`).join('\n');
        return [
          `    <segment file="${escaparAtributoXml(p.archivo)}" layer="${p.capa}" files="${p.cantidadArchivos}" lines="${p.lineas}" kb="${p.kb}">`,
          `      <description>${escaparAtributoXml(p.descripcion)}</description>`,
          ...p.rutas.length ? ['      <files>', pathsXml, '      </files>'] : [],
          '    </segment>',
        ].join('\n');
      })
      .join('\n');

    const rutasApiXml = relaciones
      .map((r) => `    <route>${escaparAtributoXml(r)}</route>`)
      .join('\n');

    return {
      nombreMapa,
      contenido: [
        '<?xml version="1.0" encoding="UTF-8"?>',
        `<architecture_map project="quantum_pf_react" total_files="${totalArchivos}" total_lines="${totalLineas}" segments="${resumenPartes.length}">`,
        '  <overview>Monorepo Quantum PeruFibra FTTH: Backend Node.js/Express + TypeScript + MySQL (Cloud Run, Cloud Storage, FCM HTTP v1) y Frontend React 19 + Vite + Tailwind + TanStack Query + Capacitor 8 Android APK.</overview>',
        '  <ai_instructions>Este archivo es el indice maestro del repositorio. Analiza los segmentos adjuntos citando rutas exactas. Si para validar un flujo necesitas revisar codigo de otro segmento listado abajo que no fue adjuntado, solicita especificamente el archivo correspondiente por su atributo file.</ai_instructions>',
        '  <api_flow_map>',
        rutasApiXml,
        '  </api_flow_map>',
        '  <segments>',
        bloquesSegmentos,
        '  </segments>',
        '</architecture_map>',
        '',
      ].join('\n'),
    };
  }

  const detalleSegmentos = resumenPartes
    .map((p) =>
      [
        `[${p.archivo}] (${p.capa} | ${p.cantidadArchivos} archivos | ${p.lineas} lineas | ${p.kb} KB)`,
        `Descripcion: ${p.descripcion}`,
        ...p.rutas.map((r) => `  - ${r}`),
      ].join('\n')
    )
    .join('\n\n');

  return {
    nombreMapa,
    contenido: [
      `<architecture_map project="quantum_pf_react" total_files="${totalArchivos}" total_lines="${totalLineas}" segments="${resumenPartes.length}">`,
      'Resumen: Monorepo Quantum PeruFibra FTTH. Backend Node.js/Express + TypeScript + MySQL (Cloud Run, GCS, FCM HTTP v1). Frontend React 19 + Vite + Tailwind + TanStack Query + Capacitor 8 Android APK.',
      'Instrucciones para IA: Este archivo es el mapa maestro del proyecto. Analiza los segmentos adjuntos citando rutas exactas. Si necesitas revisar otro bloque listado abajo que no fue adjuntado, solicita el nombre exacto del archivo de segmento.',
      '',
      '<api_flow_map>',
      ...relaciones,
      '</api_flow_map>',
      '',
      '<segments>',
      detalleSegmentos,
      '</segments>',
      '</architecture_map>',
      '',
    ].join('\n'),
  };
};

const recolectarArchivos = (dirActual, acumulador = []) => {
  const entradas = fs.readdirSync(dirActual, { withFileTypes: true });
  entradas.sort((a, b) => a.name.localeCompare(b.name));

  for (const entrada of entradas) {
    const absPath = path.join(dirActual, entrada.name);
    const relPath = path.relative(ROOT_DIR, absPath).split(path.sep).join('/');

    if (entrada.isDirectory()) {
      if (!CARPETAS_IGNORADAS.has(entrada.name)) {
        recolectarArchivos(absPath, acumulador);
      }
      continue;
    }

    if (entrada.isFile() && esArchivoPermitido(relPath, entrada.name)) {
      acumulador.push({ absPath, relPath, fileName: entrada.name });
    }
  }
  return acumulador;
};

const ejecutarExportacion = () => {
  if (fs.existsSync(OUT_DIR)) {
    fs.rmSync(OUT_DIR, { recursive: true, force: true });
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const archivos = recolectarArchivos(ROOT_DIR);
  const grupos = new Map(DEFINICION_SEGMENTOS.map((seg) => [seg.id, []]));

  for (const item of archivos) {
    const idSegmento = clasificarSegmento(item.relPath);
    grupos.get(idSegmento).push(item);
  }

  const resumenPartes = [];
  let totalLineasRepo = 0;

  for (const metaSegmento of DEFINICION_SEGMENTOS) {
    const lista = grupos.get(metaSegmento.id);
    if (!lista || lista.length === 0) continue;

    const subPartes = [];
    let loteActual = [];
    let bytesActuales = 0;

    for (const item of lista) {
      const contenido = compactarContenido(leerTextoArchivo(item.absPath));
      const lineas = contenido.split('\n').length;
      const bloque = formatearBloqueArchivo(item.relPath, contenido);
      const pesoBloque = Buffer.byteLength(bloque, 'utf8');

      if (loteActual.length > 0 && bytesActuales + pesoBloque > MAX_BYTES_POR_PARTE) {
        subPartes.push(loteActual);
        loteActual = [];
        bytesActuales = 0;
      }

      loteActual.push({ ...item, bloque, lineas });
      bytesActuales += pesoBloque;
      totalLineasRepo += lineas;
    }

    if (loteActual.length > 0) {
      subPartes.push(loteActual);
    }

    subPartes.forEach((lote, idx) => {
      const sufijo = subPartes.length > 1 ? `-p${idx + 1}` : '';
      const titulo = `${metaSegmento.id}${sufijo}`;
      const nombreSalida = `${titulo}.${EXTENSION_SALIDA}`;
      const rutaSalida = path.join(OUT_DIR, nombreSalida);
      const lineasSegmento = lote.reduce((acc, f) => acc + f.lineas, 0);
      const cuerpoFinal = construirDocumento(metaSegmento, titulo, lote, lineasSegmento);

      fs.writeFileSync(rutaSalida, cuerpoFinal, 'utf8');

      const kb = (Buffer.byteLength(cuerpoFinal, 'utf8') / 1024).toFixed(1);
      resumenPartes.push({
        archivo: nombreSalida,
        capa: metaSegmento.capa,
        descripcion: metaSegmento.descripcion.trim(),
        cantidadArchivos: lote.length,
        lineas: lineasSegmento,
        kb,
        rutas: lote.map((f) => f.relPath),
      });
    });
  }

  const mapa = construirMapaArquitectura(resumenPartes, archivos.length, totalLineasRepo);
  const rutaMapa = path.join(OUT_DIR, mapa.nombreMapa);
  fs.writeFileSync(rutaMapa, mapa.contenido, 'utf8');
  const kbMapa = (Buffer.byteLength(mapa.contenido, 'utf8') / 1024).toFixed(1);
  const lineasMapa = mapa.contenido.split('\n').length;

  console.log(`\nExportacion completada en: ${OUT_DIR}`);
  console.log(
    `  -> ${mapa.nombreMapa.padEnd(40)} | indice global | ${String(lineasMapa).padStart(5)} lineas | ${kbMapa} KB`
  );
  for (const p of resumenPartes) {
    console.log(
      `  -> ${p.archivo.padEnd(40)} | ${String(p.cantidadArchivos).padStart(3)} archivos | ${String(p.lineas).padStart(5)} lineas | ${p.kb} KB`
    );
  }
};

ejecutarExportacion();