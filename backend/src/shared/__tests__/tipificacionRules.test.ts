import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  coincideBusquedaTipificacion,
  construirMotivoDerivacion,
  normalizarAreaTipificacion,
  normalizarHashtags,
  parsearRolesTipificacion,
  rolPuedeVerTipificacion,
} from '../tipificacionRules';

describe('tipificacionRules', () => {
  it('mapea SOA y ATENCIÓN TECNOLÓGICA siempre a AT', () => {
    assert.deepEqual(normalizarAreaTipificacion('ATENCIÓN TECNOLÓGICA', 'SOA'), {
      area_destino: 'AT',
      area_codigo: 'AT',
    });
    // Caso ID 28: origen ATENCIÓN TECNOLÓGICA con abreviacion VT -> prevalece AT
    assert.deepEqual(normalizarAreaTipificacion('ATENCIÓN TECNOLÓGICA', 'VT'), {
      area_destino: 'AT',
      area_codigo: 'AT',
    });
    assert.deepEqual(normalizarAreaTipificacion('SOA', ''), {
      area_destino: 'AT',
      area_codigo: 'AT',
    });
  });

  it('mapea VISITA TÉCNICA + POSTVENTA a VT / POSTVENTA y VISITA TÉCNICA + SOA a VT / VT', () => {
    assert.deepEqual(normalizarAreaTipificacion('VISITA TÉCNICA', 'POSTVENTA'), {
      area_destino: 'VT',
      area_codigo: 'POSTVENTA',
    });
    // Caso IDs 36-38: VISITA TÉCNICA con SOA -> VT / VT
    assert.deepEqual(normalizarAreaTipificacion('VISITA TÉCNICA', 'SOA'), {
      area_destino: 'VT',
      area_codigo: 'VT',
    });
  });

  it('mapea MDA y NOC conservando su codigo', () => {
    assert.deepEqual(normalizarAreaTipificacion('MDA', 'MDA'), {
      area_destino: 'MDA',
      area_codigo: 'MDA',
    });
    assert.deepEqual(normalizarAreaTipificacion('NOC', 'NOC'), {
      area_destino: 'NOC',
      area_codigo: 'NOC',
    });
  });

  it('parsea AREA_SEMILLA con frases multi-palabra y aliases sin duplicados', () => {
    assert.deepEqual(parsearRolesTipificacion('ASESOR ATC ATC ASESOR NTP'), ['ASESOR', 'ATC']);
    assert.deepEqual(parsearRolesTipificacion('SOA NOC ATC'), ['AT', 'ATC']);
    assert.deepEqual(parsearRolesTipificacion('ATC '), ['ATC']);
    assert.deepEqual(parsearRolesTipificacion(''), ['ATC', 'ASESOR']);
    assert.deepEqual(parsearRolesTipificacion(['SOA', 'ATC', 'ATC']), ['AT', 'ATC']);
  });

  it('normaliza hashtags pegados y elimina duplicados', () => {
    assert.equal(
      normalizarHashtags('#wifi #sinred#conectividad #wifi  #at'),
      '#wifi #sinred #conectividad #at'
    );
    assert.equal(normalizarHashtags(''), '');
  });

  it('construye Motivo_Derivacion con formato TIPO | MOTIVO', () => {
    assert.equal(
      construirMotivoDerivacion('Internet con cable', 'Reinicio de ONT'),
      'Internet con cable | Reinicio de ONT'
    );
  });

  it('busca tipificaciones por hashtag, texto y acentos insensibles', () => {
    const item = {
      area_destino: 'VT',
      area_codigo: 'VT',
      medio: 'Problemas con servicio',
      tipo: 'Sin conexión',
      motivo: 'LOS rojo en ONT',
      derivacion: 'VT LOS ROJO',
      hashtags: '#sinconexion #losrojo #luzroja #vt',
    };
    assert.equal(coincideBusquedaTipificacion(item, '#losrojo'), true);
    assert.equal(coincideBusquedaTipificacion(item, 'conexion luzroja'), true);
    assert.equal(coincideBusquedaTipificacion(item, 'wifi 5.0'), false);

    const wifi = {
      area_destino: 'AT',
      area_codigo: 'AT',
      medio: 'Problemas con servicio',
      tipo: 'Conectividad WiFi',
      motivo: 'No aparece red - 5.0 Ghz',
      derivacion: 'VT LOS VERDE',
      hashtags: '#wifi #noaparecered #red5g',
    };
    assert.equal(coincideBusquedaTipificacion(wifi, 'wifi 5.0'), true);
  });

  it('controla visibilidad por rol respetando acceso total a ADMIN y SUPERVISOR', () => {
    assert.equal(rolPuedeVerTipificacion('ADMIN', ['ATC']), true);
    assert.equal(rolPuedeVerTipificacion('SUPERVISOR', ['AT']), true);
    assert.equal(rolPuedeVerTipificacion('ATC', ['ATC', 'ASESOR']), true);
    assert.equal(rolPuedeVerTipificacion('AT', ['ATC', 'ASESOR']), false);
    assert.equal(rolPuedeVerTipificacion('AT', []), true);
  });
});
