import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  debeBloquearUsoTecnico,
  evaluarEstadoRapidoNativo,
  obtenerMotivoPosicionNativa,
  obtenerMotivoBloqueoUbicacion,
  resolverTransicionFaseRapida,
} from '../seguridadUbicacionApk';

test('bloquea toda la APK cuando la ubicacion no es segura', () => {
  assert.equal(debeBloquearUsoTecnico(true, false, 'GPS_DESACTIVADO'), true);
});

test('conserva el bloqueo web limitado a una orden activa', () => {
  assert.equal(debeBloquearUsoTecnico(false, false, 'GPS_DESACTIVADO'), false);
  assert.equal(debeBloquearUsoTecnico(false, true, 'GPS_DESACTIVADO'), true);
});

test('permite la APK sin posicion actual, pero bloquea ubicacion simulada o error de verificacion', () => {
  assert.equal(debeBloquearUsoTecnico(true, false, 'SIN_SENAL'), false);
  assert.equal(debeBloquearUsoTecnico(true, false, 'FAKE_GPS'), true);
  assert.equal(debeBloquearUsoTecnico(true, false, 'ERROR_VERIFICACION'), true);
  assert.equal(debeBloquearUsoTecnico(false, true, 'SIN_SENAL'), true);
});

test('solo acepta sin senal cuando Android confirma que no hay posicion actual', () => {
  assert.equal(obtenerMotivoPosicionNativa({ positionAvailable: false }), 'SIN_SENAL');
  assert.equal(
    obtenerMotivoPosicionNativa({
      positionAvailable: true,
      latitude: -12.04,
      longitude: -77.03,
    }),
    'ERROR_VERIFICACION'
  );
  assert.equal(
    obtenerMotivoPosicionNativa({
      positionAvailable: true,
      isMock: true,
      latitude: -12.04,
      longitude: -77.03,
    }),
    'FAKE_GPS'
  );
});

test('solicita permisos antes de evaluar el estado de ubicacion', () => {
  assert.equal(
    obtenerMotivoBloqueoUbicacion({
      permisoConcedido: false,
      ubicacionActiva: true,
      posicionSimulada: false,
    }),
    'SIN_PERMISO'
  );
});

test('bloquea cuando Android informa que la ubicacion esta apagada', () => {
  assert.equal(
    obtenerMotivoBloqueoUbicacion({
      permisoConcedido: true,
      ubicacionActiva: false,
      posicionSimulada: false,
    }),
    'GPS_DESACTIVADO'
  );
});

test('bloquea cuando Android marca la posicion como simulada', () => {
  assert.equal(
    obtenerMotivoBloqueoUbicacion({
      permisoConcedido: true,
      ubicacionActiva: true,
      posicionSimulada: true,
    }),
    'FAKE_GPS'
  );
});

test('permite continuar solo cuando permiso, ubicacion y posicion son validos', () => {
  assert.equal(
    obtenerMotivoBloqueoUbicacion({
      permisoConcedido: true,
      ubicacionActiva: true,
      posicionSimulada: false,
    }),
    null
  );
});

test('evaluarEstadoRapidoNativo detecta bloqueo inmediato y rechaza respuestas malformadas', () => {
  assert.equal(
    evaluarEstadoRapidoNativo(true, {
      locationEnabled: false,
      permissionGranted: true,
      positionAvailable: false,
    }),
    'GPS_DESACTIVADO'
  );
  assert.equal(
    evaluarEstadoRapidoNativo(true, {
      locationEnabled: true,
      permissionGranted: true,
      positionAvailable: true,
      isMock: true,
      latitude: -12.0464,
      longitude: -77.0428,
    }),
    'FAKE_GPS'
  );
  assert.equal(
    evaluarEstadoRapidoNativo(true, {
      locationEnabled: true,
      permissionGranted: true,
      positionAvailable: false,
    }),
    'SIN_SENAL'
  );
  assert.equal(
    evaluarEstadoRapidoNativo(
      true,
      { positionAvailable: false } as unknown as Parameters<typeof evaluarEstadoRapidoNativo>[1]
    ),
    'ERROR_VERIFICACION'
  );
});

test('resolverTransicionFaseRapida entra sin bloqueo inicial, desbloquea rapido tras activar GPS y retiene FAKE_GPS hasta fase completa', () => {
  assert.deepEqual(resolverTransicionFaseRapida(null, 'SIN_SENAL'), {
    siguienteMotivo: 'SIN_SENAL',
    requiereFaseCompleta: true,
  });
  assert.deepEqual(resolverTransicionFaseRapida(null, 'GPS_DESACTIVADO'), {
    siguienteMotivo: 'GPS_DESACTIVADO',
    requiereFaseCompleta: false,
  });
  assert.deepEqual(resolverTransicionFaseRapida('GPS_DESACTIVADO', 'SIN_SENAL'), {
    siguienteMotivo: 'SIN_SENAL',
    requiereFaseCompleta: true,
  });
  assert.deepEqual(resolverTransicionFaseRapida('FAKE_GPS', null), {
    siguienteMotivo: 'FAKE_GPS',
    requiereFaseCompleta: true,
  });
});
