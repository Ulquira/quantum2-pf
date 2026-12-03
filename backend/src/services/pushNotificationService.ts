// Etiqueta: Servicio ligero de notificaciones push FCM HTTP v1 usando Metadata Server nativo de Cloud Run
export interface PayloadNotificacionPush {
  titulo: string;
  cuerpo: string;
  data?: Record<string, string>;
}

export interface ResultadoEnvioPush {
  enviados: number;
  fallidos: number;
  tokensInvalidos: string[];
}

export interface QueryExecutorMin {
  query: (sql: string, values?: unknown[]) => Promise<[unknown, unknown]>;
}

export interface DatosOrdenAsignadaPush {
  idOperacion: string | number;
  idTecnico: string;
  tipoOrden?: string | null;
  cliente?: string | null;
  distrito?: string | null;
  direccion?: string | null;
}

interface CacheTokenGcp {
  token: string;
  expiraMs: number;
}

let cacheToken: CacheTokenGcp | null = null;

// Etiqueta: Obtencion y cache en memoria del token OAuth2 desde el Metadata Server de Cloud Run
const obtenerAccessTokenGcp = async (): Promise<string> => {
  const ahora = Date.now();
  if (cacheToken && cacheToken.expiraMs > ahora + 60_000) {
    return cacheToken.token;
  }

  if (process.env.FCM_ACCESS_TOKEN) {
    return process.env.FCM_ACCESS_TOKEN;
  }

  const urlMetadata =
    'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token?scopes=https://www.googleapis.com/auth/firebase.messaging';

  const res = await fetch(urlMetadata, {
    headers: { 'Metadata-Flavor': 'Google' },
  });

  if (!res.ok) {
    const detalle = await res.text();
    throw new Error(`No se pudo obtener token GCP para FCM (${res.status}): ${detalle}`);
  }

  const json = (await res.json()) as { access_token: string; expires_in: number };
  cacheToken = {
    token: json.access_token,
    expiraMs: ahora + Math.max(60, json.expires_in - 60) * 1000,
  };

  return cacheToken.token;
};

// Etiqueta: Envio paralelo a todos los dispositivos registrados de un tecnico y deteccion de tokens vencidos
export const enviarPushATokens = async (
  tokens: string[],
  payload: PayloadNotificacionPush
): Promise<ResultadoEnvioPush> => {
  const tokensUnicos = Array.from(new Set(tokens.map((t) => t.trim()).filter(Boolean)));
  if (tokensUnicos.length === 0) {
    return { enviados: 0, fallidos: 0, tokensInvalidos: [] };
  }

  const projectId = process.env.GCP_PROJECT_ID || 'dynamic-radar-470920-g9';
  const accessToken = await obtenerAccessTokenGcp();
  const endpoint = `https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`;

  let enviados = 0;
  let fallidos = 0;
  const tokensInvalidos: string[] = [];

  await Promise.all(
    tokensUnicos.map(async (fcmToken) => {
      const bodyMensaje: Record<string, unknown> = {
        token: fcmToken,
        notification: {
          title: payload.titulo,
          body: payload.cuerpo,
        },
        android: {
          priority: 'HIGH',
          notification: {
            sound: 'default',
            defaultSound: true,
            defaultVibrateTimings: true,
          },
        },
      };

      if (payload.data && Object.keys(payload.data).length > 0) {
        bodyMensaje.data = payload.data;
      }

      const respuesta = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ message: bodyMensaje }),
      });

      if (respuesta.ok) {
        enviados += 1;
        return;
      }

      fallidos += 1;
      const textoError = await respuesta.text();
      if (
        respuesta.status === 404 ||
        textoError.includes('UNREGISTERED') ||
        textoError.includes('not a valid FCM registration token')
      ) {
        tokensInvalidos.push(fcmToken);
      }
    })
  );

  return { enviados, fallidos, tokensInvalidos };
};

// Etiqueta: Consulta de dispositivos del usuario en MySQL, despacho Push y limpieza automatica
export const notificarUsuarioPush = async (
  db: QueryExecutorMin,
  idUserDestino: string,
  payload: PayloadNotificacionPush
): Promise<ResultadoEnvioPush> => {
  const idLimpio = String(idUserDestino || '').trim();
  if (!idLimpio || idLimpio.toUpperCase() === 'SIN ASIGNAR') {
    return { enviados: 0, fallidos: 0, tokensInvalidos: [] };
  }

  const [filas] = await db.query(
    'SELECT fcm_token FROM dev_USER_PUSH_TOKENS WHERE id_user = ?',
    [idLimpio]
  );

  const listaFilas = Array.isArray(filas) ? (filas as Array<{ fcm_token?: unknown }>) : [];
  const tokens = listaFilas.map((f) => String(f.fcm_token || '')).filter(Boolean);

  if (tokens.length === 0) {
    return { enviados: 0, fallidos: 0, tokensInvalidos: [] };
  }

  const resultado = await enviarPushATokens(tokens, payload);

  if (resultado.tokensInvalidos.length > 0) {
    const placeholders = resultado.tokensInvalidos.map(() => '?').join(', ');
    await db.query(
      `DELETE FROM dev_USER_PUSH_TOKENS WHERE id_user = ? AND fcm_token IN (${placeholders})`,
      [idLimpio, ...resultado.tokensInvalidos]
    );
  }

  return resultado;
};

// Etiqueta: Notificacion silenciosa no bloqueante al asignar o reasignar una orden operativa
export const notificarOrdenAsignadaPush = (
  db: QueryExecutorMin,
  datos: DatosOrdenAsignadaPush
): void => {
  const idTecnico = String(datos.idTecnico || '').trim();
  const idOperacion = String(datos.idOperacion || '').trim();
  if (!idTecnico || !idOperacion) return;

  const tipo = String(datos.tipoOrden || 'Orden FTTH').trim();
  const ubicacion = [datos.distrito, datos.direccion]
    .map((v) => String(v || '').trim())
    .filter(Boolean)
    .join(' - ');
  const detalleCliente = String(datos.cliente || '').trim();

  const partesCuerpo = [`#${idOperacion} (${tipo})`];
  if (detalleCliente) partesCuerpo.push(detalleCliente);
  if (ubicacion) partesCuerpo.push(ubicacion);

  void notificarUsuarioPush(db, idTecnico, {
    titulo: 'Nueva orden asignada',
    cuerpo: partesCuerpo.join(' • '),
    data: {
      tipo_evento: 'ORDEN_ASIGNADA',
      id_operacion: idOperacion,
    },
  }).catch((err) => {
    console.error('[Push] Error al notificar orden asignada:', (err as Error).message);
  });
};