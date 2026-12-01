// Etiqueta: Registro y recepcion de notificaciones push nativas (FCM) en la APK de Capacitor
import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import type { ActionPerformed, PushNotificationSchema, Token } from '@capacitor/push-notifications';
import { apiClient } from '../../../lib/apiClient';

let listenersRegistrados = false;

export const registrarTokenPushEnBackend = async (
  idUser: string,
  fcmToken: string
): Promise<void> => {
  if (!idUser.trim() || !fcmToken.trim()) return;
  await apiClient.post('/apk/push/registrar-token', {
    id_user: idUser.trim(),
    fcm_token: fcmToken.trim(),
    plataforma: Capacitor.getPlatform(),
  });
};

export const inicializarNotificacionesPushApk = async (
  idUser: string,
  onNotificacionRecibida?: (noti: PushNotificationSchema) => void,
  onNotificacionAbierta?: (accion: ActionPerformed) => void
): Promise<void> => {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') {
    return;
  }

  if (!listenersRegistrados) {
    listenersRegistrados = true;

    await PushNotifications.addListener('registration', (token: Token) => {
      void registrarTokenPushEnBackend(idUser, token.value).catch(() => {});
    });

    await PushNotifications.addListener('registrationError', () => {
      // Sin token disponible en este dispositivo o entorno
    });

    await PushNotifications.addListener(
      'pushNotificationReceived',
      (notification: PushNotificationSchema) => {
        onNotificacionRecibida?.(notification);
      }
    );

    await PushNotifications.addListener(
      'pushNotificationActionPerformed',
      (action: ActionPerformed) => {
        onNotificacionAbierta?.(action);
      }
    );
  }

  const permisoActual = await PushNotifications.checkPermissions();
  let estadoPermiso = permisoActual.receive;

  if (estadoPermiso !== 'granted') {
    const solicitado = await PushNotifications.requestPermissions();
    estadoPermiso = solicitado.receive;
  }

  if (estadoPermiso === 'granted') {
    await PushNotifications.register();
  }
};