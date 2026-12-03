import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  debeBloquearUsoTecnico,
  obtenerMotivoBloqueoUbicacion,
} from '../seguridadUbicacionApk';

test('bloquea toda la APK cuando la ubicacion no es segura', () => {
  assert.equal(debeBloquearUsoTecnico(true, false, 'GPS_DESACTIVADO'), true);
});

test('conserva el bloqueo web limitado a una orden activa', () => {
  assert.equal(debeBloquearUsoTecnico(false, false, 'GPS_DESACTIVADO'), false);
  assert.equal(debeBloquearUsoTecnico(false, true, 'GPS_DESACTIVADO'), true);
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
