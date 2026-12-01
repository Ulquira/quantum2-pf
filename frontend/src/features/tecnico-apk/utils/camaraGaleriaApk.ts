// Etiqueta: Controlador nativo Capacitor + Web para permisos de GPS, Camara y Galeria con compresion JPEG
import { Capacitor } from '@capacitor/core';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { Geolocation } from '@capacitor/geolocation';
import { comprimirImagenCamara } from './fasesApk';

let permisosInicialesSolicitados = false;

const esCancelacionUsuario = (err: unknown): boolean => {
  const msg = err instanceof Error ? err.message : String(err || '');
  return /cancel|no image|dismiss|user denied/i.test(msg);
};

const convertirWebPathADataUrl = async (webPath: string): Promise<string> => {
  const res = await fetch(webPath);
  const blob = await res.blob();
  const archivo = new File([blob], `evidencia_${Date.now()}.jpg`, {
    type: blob.type || 'image/jpeg',
  });
  return comprimirImagenCamara(archivo);
};

const seleccionarArchivosWeb = (usarCamara: boolean, multiple: boolean): Promise<string[]> =>
  new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    if (usarCamara) {
      input.setAttribute('capture', 'environment');
    } else if (multiple) {
      input.multiple = true;
    }

    input.onchange = async () => {
      try {
        const archivos = Array.from(input.files || []);
        const comprimidas: string[] = [];
        for (const file of archivos) {
          comprimidas.push(await comprimirImagenCamara(file));
        }
        resolve(comprimidas);
      } catch (err) {
        reject(err);
      }
    };

    input.click();
  });

// Etiqueta: Solicita secuencialmente permisos de Ubicacion, Camara y Fotos al abrir la APK en Android
export const solicitarPermisosInicialesApk = async (): Promise<void> => {
  if (!Capacitor.isNativePlatform() || permisosInicialesSolicitados) return;
  permisosInicialesSolicitados = true;

  try {
    const geoPerm = await Geolocation.checkPermissions();
    if (geoPerm.location !== 'granted' && geoPerm.coarseLocation !== 'granted') {
      await Geolocation.requestPermissions({ permissions: ['location', 'coarseLocation'] });
    }
  } catch {
    // Continua al siguiente permiso si el usuario pospone GPS
  }

  try {
    const camPerm = await Camera.checkPermissions();
    if (camPerm.camera !== 'granted' || camPerm.photos !== 'granted') {
      await Camera.requestPermissions({ permissions: ['camera', 'photos'] });
    }
  } catch {
    // Se volvera a solicitar al abrir camara o galeria
  }
};

// Etiqueta: Captura directa desde camara trasera comprimida a max 1280px JPEG
export const capturarFotoCamara = async (): Promise<string | null> => {
  if (!Capacitor.isNativePlatform()) {
    const fotos = await seleccionarArchivosWeb(true, false);
    return fotos[0] || null;
  }

  try {
    const perm = await Camera.checkPermissions();
    if (perm.camera !== 'granted') {
      await Camera.requestPermissions({ permissions: ['camera'] });
    }

    const foto = await Camera.getPhoto({
      quality: 72,
      width: 1280,
      height: 1280,
      correctOrientation: true,
      source: CameraSource.Camera,
      resultType: CameraResultType.DataUrl,
    });

    return foto.dataUrl || null;
  } catch (err) {
    if (esCancelacionUsuario(err)) return null;
    throw err;
  }
};

// Etiqueta: Seleccion de una o multiples imagenes desde la Galeria del celular
export const seleccionarFotosGaleria = async (multiple = true): Promise<string[]> => {
  if (!Capacitor.isNativePlatform()) {
    return seleccionarArchivosWeb(false, multiple);
  }

  try {
    const perm = await Camera.checkPermissions();
    if (perm.photos !== 'granted' && perm.photos !== 'limited') {
      await Camera.requestPermissions({ permissions: ['photos'] });
    }

    const seleccion = await Camera.pickImages({
      quality: 72,
      width: 1280,
      height: 1280,
      correctOrientation: true,
      limit: multiple ? 10 : 1,
    });

    const items = multiple ? seleccion.photos : seleccion.photos.slice(0, 1);
    const resultado: string[] = [];
    for (const item of items) {
      if (item.webPath) {
        resultado.push(await convertirWebPathADataUrl(item.webPath));
      }
    }
    return resultado;
  } catch (err) {
    if (esCancelacionUsuario(err)) return [];
    throw err;
  }
};