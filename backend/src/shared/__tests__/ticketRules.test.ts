import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatearCodigoTicket,
  normalizarDerivacionOnt,
  normalizarEstadoServicio,
  validarEscalamientoTicket,
} from '../ticketRules';

describe('ticketRules', () => {
  it('formatearCodigoTicket formats sequential codes with zero padding', () => {
    assert.equal(formatearCodigoTicket('AT', 1), 'AT-0001');
    assert.equal(formatearCodigoTicket('vt', 42), 'VT-0042');
    assert.equal(formatearCodigoTicket('AT', 10000), 'AT-10000');
  });

  it('normalizarEstadoServicio normalizes accents and case', () => {
    assert.equal(normalizarEstadoServicio('Vigente'), 'VIGENTE');
    assert.equal(normalizarEstadoServicio('Suspensión'), 'SUSPENSION');
    assert.equal(normalizarEstadoServicio('Baja'), 'BAJA');
    assert.equal(normalizarEstadoServicio('CANCELADO'), 'BAJA');
  });

  it('normalizarDerivacionOnt maps Los.Rojo, Los.Verde and fallback OTRO', () => {
    assert.equal(normalizarDerivacionOnt('Los.Rojo'), 'LOS_ROJO');
    assert.equal(normalizarDerivacionOnt('VT LOS VERDE'), 'LOS_VERDE');
    assert.equal(normalizarDerivacionOnt('otro'), 'OTRO');
    assert.equal(normalizarDerivacionOnt(''), 'OTRO');
  });

  it('validarEscalamientoTicket allows valid AT->VT and blocks closed, escalated, or same-area transitions', () => {
    assert.deepEqual(validarEscalamientoTicket('AT', 'VT', 'PENDIENTE'), { ok: true });
    assert.deepEqual(validarEscalamientoTicket('AT', 'VT', 'EN_ATENCION'), { ok: true });

    const cerrado = validarEscalamientoTicket('AT', 'VT', 'FINALIZADO');
    assert.equal(cerrado.ok, false);

    const escalado = validarEscalamientoTicket('AT', 'VT', 'ESCALADO');
    assert.equal(escalado.ok, false);

    const mismaArea = validarEscalamientoTicket('AT', 'AT', 'EN_ATENCION');
    assert.equal(mismaArea.ok, false);

    const destinoInvalido = validarEscalamientoTicket('AT', 'NOC', 'EN_ATENCION');
    assert.equal(destinoInvalido.ok, false);
  });
});
