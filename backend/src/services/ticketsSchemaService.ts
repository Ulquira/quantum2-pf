// Etiqueta: Esquema DDL idempotente para modulo de tickets, planta total de clientes y correlativos por area
import { dbPool } from '../config/db';
import { SEMILLA_TIPIFICACIONES } from '../config/semillaTipificaciones';

const SEMILLA_SECUENCIAS_TICKETS: [string, string, number, number][] = [
  ['AT', 'Atención Tecnológica (1ra Línea)', 0, 4],
  ['VT', 'Visita Técnica (2da Línea)', 0, 4],
  ['CASO', 'Caso Unificado ATC', 0, 4],
];

export const ensureTablasTickets = async (): Promise<void> => {
  await dbPool.query(`
    CREATE TABLE IF NOT EXISTS dev_PLANTA_CLIENTES (
      cod_pedido VARCHAR(80) PRIMARY KEY,
      cod_pedido_win VARCHAR(80) NULL,
      dni_cliente VARCHAR(30) NULL,
      nom_cliente VARCHAR(220) NOT NULL,
      estado_servicio VARCHAR(30) NOT NULL DEFAULT 'VIGENTE',
      subestado_servicio VARCHAR(120) NULL,
      situacion VARCHAR(120) NULL,
      plan VARCHAR(150) NULL,
      telefono VARCHAR(50) NULL,
      telefono_alternativo VARCHAR(50) NULL,
      direccion TEXT NULL,
      departamento VARCHAR(100) NULL,
      provincia VARCHAR(100) NULL,
      distrito VARCHAR(120) NULL,
      zona VARCHAR(100) NULL,
      fecha_instalacion DATE NULL,
      fecha_activacion DATE NULL,
      fecha_baja DATE NULL,
      fecha_ultima_suspension DATE NULL,
      evento_masivo VARCHAR(120) NULL,
      datos_servicio JSON NULL,
      actualizado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_planta_dni (dni_cliente),
      INDEX idx_planta_nombre (nom_cliente),
      INDEX idx_planta_estado (estado_servicio),
      INDEX idx_planta_distrito (distrito)
    )
  `);

  await dbPool.query(`
    CREATE TABLE IF NOT EXISTS dev_TICKET_SECUENCIAS (
      codigo_area VARCHAR(16) PRIMARY KEY,
      nombre_area VARCHAR(80) NOT NULL,
      ultimo_numero INT NOT NULL DEFAULT 0,
      digitos TINYINT UNSIGNED NOT NULL DEFAULT 4,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )
  `);

  await dbPool.query(
    `INSERT IGNORE INTO dev_TICKET_SECUENCIAS (codigo_area, nombre_area, ultimo_numero, digitos)
     VALUES ?`,
    [SEMILLA_SECUENCIAS_TICKETS]
  );

  await dbPool.query(`
    CREATE TABLE IF NOT EXISTS dev_TICKETS (
      id_ticket INT AUTO_INCREMENT PRIMARY KEY,
      codigo_ticket VARCHAR(24) NOT NULL UNIQUE,
      codigo_caso VARCHAR(24) NOT NULL,
      ticket_origen_id INT NULL,
      cod_pedido VARCHAR(80) NOT NULL,
      dni_cliente VARCHAR(30) NOT NULL,
      nom_cliente VARCHAR(220) NOT NULL,
      estado_servicio_al_crear VARCHAR(30) NOT NULL DEFAULT 'VIGENTE',
      area_origen VARCHAR(20) NOT NULL DEFAULT 'ATC',
      area_actual VARCHAR(20) NOT NULL,
      tipo_derivacion VARCHAR(30) NOT NULL DEFAULT 'LOS_ROJO',
      medio VARCHAR(80) NULL,
      tipo_averia VARCHAR(120) NULL,
      motivo VARCHAR(200) NULL,
      estado VARCHAR(30) NOT NULL DEFAULT 'PENDIENTE',
      subestado VARCHAR(160) NULL,
      es_ultimo_del_caso TINYINT(1) NOT NULL DEFAULT 1,
      telefono_contacto VARCHAR(60) NULL,
      direccion_cliente TEXT NULL,
      distrito VARCHAR(120) NULL,
      zona VARCHAR(100) NULL,
      asesor_atc_id VARCHAR(64) NULL,
      asesor_atc_nombre VARCHAR(160) NULL,
      asesor_area_id VARCHAR(64) NULL,
      asesor_area_nombre VARCHAR(160) NULL,
      partner VARCHAR(120) NULL,
      cuadrilla VARCHAR(120) NULL,
      id_tecnico VARCHAR(64) NULL,
      fecha_programacion DATE NULL,
      tramo VARCHAR(40) NULL,
      obs_atc TEXT NULL,
      obs_area TEXT NULL,
      solucion VARCHAR(255) NULL,
      datos_tecnicos JSON NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      closed_at DATETIME NULL,
      INDEX idx_tkt_caso (codigo_caso),
      INDEX idx_tkt_origen (ticket_origen_id),
      INDEX idx_tkt_cod_pedido (cod_pedido),
      INDEX idx_tkt_dni (dni_cliente),
      INDEX idx_tkt_area_estado (area_actual, estado),
      INDEX idx_tkt_derivacion (tipo_derivacion),
      INDEX idx_tkt_distrito (distrito),
      INDEX idx_tkt_ultimo_caso (es_ultimo_del_caso),
      INDEX idx_tkt_created (created_at)
    )
  `);

  await dbPool.query(`
    CREATE TABLE IF NOT EXISTS dev_TICKET_LOGS (
      id_log INT AUTO_INCREMENT PRIMARY KEY,
      id_ticket INT NOT NULL,
      codigo_ticket VARCHAR(24) NOT NULL,
      codigo_caso VARCHAR(24) NOT NULL,
      accion VARCHAR(40) NOT NULL,
      area_anterior VARCHAR(20) NULL,
      area_nueva VARCHAR(20) NULL,
      estado_anterior VARCHAR(30) NULL,
      estado_nuevo VARCHAR(30) NULL,
      usuario_id VARCHAR(64) NULL,
      usuario_nombre VARCHAR(160) NULL,
      usuario_rol VARCHAR(30) NULL,
      detalle VARCHAR(500) NULL,
      cambios_json JSON NULL,
      fecha_evento DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_tlog_ticket (id_ticket),
      INDEX idx_tlog_caso (codigo_caso),
      INDEX idx_tlog_fecha (fecha_evento)
    )
  `);

  await dbPool.query(`
    CREATE TABLE IF NOT EXISTS dev_ATC_INTERACCIONES (
      id_interaccion INT AUTO_INCREMENT PRIMARY KEY,
      cod_pedido VARCHAR(80) NOT NULL,
      dni_cliente VARCHAR(30) NOT NULL,
      nom_cliente VARCHAR(220) NOT NULL,
      canal VARCHAR(40) NOT NULL DEFAULT 'LLAMADA_ENTRANTE',
      categoria VARCHAR(80) NOT NULL DEFAULT 'CONSULTA',
      resultado VARCHAR(80) NOT NULL DEFAULT 'REGISTRADO',
      telefono_contacto VARCHAR(60) NULL,
      resumen TEXT NOT NULL,
      id_ticket INT NULL,
      codigo_ticket VARCHAR(24) NULL,
      asesor_id VARCHAR(64) NULL,
      asesor_nombre VARCHAR(160) NULL,
      asesor_rol VARCHAR(30) NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_atc_int_dni (dni_cliente),
      INDEX idx_atc_int_pedido (cod_pedido),
      INDEX idx_atc_int_ticket (id_ticket),
      INDEX idx_atc_int_fecha (created_at)
    )
  `);

  await dbPool.query(`
    CREATE TABLE IF NOT EXISTS dev_TIPIFICACIONES (
      id_tipificacion INT AUTO_INCREMENT PRIMARY KEY,
      codigo_externo INT NULL,
      area_destino VARCHAR(20) NOT NULL DEFAULT 'AT',
      area_codigo VARCHAR(30) NOT NULL DEFAULT 'AT',
      medio VARCHAR(100) NOT NULL,
      tipo VARCHAR(120) NOT NULL,
      motivo VARCHAR(220) NOT NULL,
      derivacion VARCHAR(160) NOT NULL DEFAULT 'OTRO',
      tipo_derivacion_ont VARCHAR(20) NOT NULL DEFAULT 'OTRO',
      hashtags TEXT NULL,
      roles_permitidos JSON NULL,
      activo TINYINT(1) NOT NULL DEFAULT 1,
      orden INT NOT NULL DEFAULT 100,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uk_tipif_clave (area_destino, area_codigo, medio, tipo, motivo),
      INDEX idx_tipif_area_activo (area_destino, activo),
      INDEX idx_tipif_medio_tipo (medio, tipo)
    )
  `);

  const [conteoTipifRows] = await dbPool.query(
    'SELECT COUNT(*) AS total FROM dev_TIPIFICACIONES'
  );
  const totalTipif = Number(
    (conteoTipifRows as { total: number }[])[0]?.total || 0
  );
  if (totalTipif === 0 && SEMILLA_TIPIFICACIONES.length > 0) {
    const valores = SEMILLA_TIPIFICACIONES.map((item) => [
      item.codigo_externo,
      item.area_destino,
      item.area_codigo,
      item.medio,
      item.tipo,
      item.motivo,
      item.derivacion,
      item.tipo_derivacion_ont,
      item.hashtags,
      JSON.stringify(item.roles_permitidos),
      item.activo,
      item.orden,
    ]);
    await dbPool.query(
      `INSERT IGNORE INTO dev_TIPIFICACIONES (
         codigo_externo, area_destino, area_codigo,
         medio, tipo, motivo,
         derivacion, tipo_derivacion_ont, hashtags,
         roles_permitidos, activo, orden
       ) VALUES ?`,
      [valores]
    );
  }

  const [colTipifId] = await dbPool.query(
    "SHOW COLUMNS FROM dev_TICKETS LIKE 'id_tipificacion'"
  );
  if (Array.isArray(colTipifId) && colTipifId.length === 0) {
    await dbPool.query(
      'ALTER TABLE dev_TICKETS ADD COLUMN id_tipificacion INT NULL AFTER tipo_derivacion'
    );
  }

  const [colDerivDetalle] = await dbPool.query(
    "SHOW COLUMNS FROM dev_TICKETS LIKE 'derivacion_detalle'"
  );
  if (Array.isArray(colDerivDetalle) && colDerivDetalle.length === 0) {
    await dbPool.query(
      'ALTER TABLE dev_TICKETS ADD COLUMN derivacion_detalle VARCHAR(160) NULL AFTER id_tipificacion'
    );
  }
};
