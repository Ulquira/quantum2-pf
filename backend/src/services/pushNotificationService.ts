// Etiqueta: Servicio de envio de notificaciones push FCM HTTP v1 con carga diferida para Cloud Run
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

interface SendResponseMin {
  success: boolean;
  error?: { code?: string; message?: string };
}

interface BatchResponseMin {
  responses: SendResponseMin[];
  successCount: number;
  failureCount: number;
}

interface FirebaseAdminMin {
  apps: unknown[];
  credential: { applicationDefault: () => unknown };
  initializeApp: (options: { credential: unknown; projectId: string }) => unknown;
  messaging: () => {
    sendEachForMulticast: (message: unknown) => Promise<BatchResponseMin>;
  };
}

// Etiqueta: Carga bajo demanda de firebase-admin para no bloquear el arranque en el puerto 8080
const obtenerAdminFirebase = (): FirebaseAdminMin => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const admin = require('firebase-admin') as FirebaseAdminMin;
  if (admin.apps.length === 0) {
    admin.initializeApp({
      credential: admin.credential.applicationDefault(),
      projectId: process.env.GCP_PROJECT_ID || 'dynamic-radar-470920-g9',
    });
  }
  return admin;
};

// Etiqueta: Envio multicast a todos los dispositivos activos de un tecnico
export const enviarPushATokens = async (
  tokens: string[],
  payload: PayloadNotificacionPush
): Promise<ResultadoEnvioPush> => {
  const tokensUnicos = Array.from(new Set(tokens.map((t) => t.trim()).filter(Boolean)));
  if (tokensUnicos.length === 0) {
    return { enviados: 0, fallidos: 0, tokensInvalidos: [] };
  }

  const admin = obtenerAdminFirebase();

  const mensaje = {
    tokens: tokensUnicos,
    notification: {
      title: payload.titulo,
      body: payload.cuerpo,
    },
    data: payload.data || {},
    android: {
      priority: 'high',
      notification: {
        sound: 'default',
        defaultSound: true,
        defaultVibrateTimings: true,
      },
    },
  };

  const respuesta = await admin.messaging().sendEachForMulticast(mensaje);
  const tokensInvalidos: string[] = [];

  respuesta.responses.forEach((item: SendResponseMin, idx: number) => {
    if (!item.success && item.error?.code) {
      const code = item.error.code;
      if (
        code === 'messaging/registration-token-not-registered' ||
        code === 'messaging/invalid-registration-token'
      ) {
        tokensInvalidos.push(tokensUnicos[idx]);
      }
    }
  });

  return {
    enviados: respuesta.successCount,
    fallidos: respuesta.failureCount,
    tokensInvalidos,
  };
};