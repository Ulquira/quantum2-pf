import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { clientesRouter } from './modules/clientes/clientes.routes';
import { operacionesRouter } from './modules/operaciones/operaciones.routes';
import { usuariosRouter } from './modules/usuarios/usuarios.routes';
import { configuracionRouter } from './modules/configuracion/configuracion.routes';
import { authRouter } from './modules/auth/auth.routes';
import { apkRouter } from './modules/apk/apk.routes';
import { rastreoRouter } from './modules/rastreo/rastreo.routes';
import { ticketsRouter } from './modules/tickets/tickets.routes';
import { locationStore } from './services/locationStore';
import { ensureTablaOperacionLogs } from './services/operacionLogService';
import { ensureTablasZonas } from './services/zonaDistritoService';
import { ensureTablasTickets } from './services/ticketsSchemaService';
import { requerirRoles, verificarTokenApi } from './shared/authMiddleware';

const app = express();
app.set('trust proxy', 1);

const origenesPermitidos = (process.env.CORS_ORIGIN || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: origenesPermitidos.length > 0 ? origenesPermitidos : true,
    credentials: true,
  })
);

// Limite alto aislado solo para carga de evidencias en /api/apk e importacion masiva de planta en /api/tickets
app.use('/api/apk', express.json({ limit: '15mb' }));
app.use('/api/tickets', express.json({ limit: '10mb' }));
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ limit: '2mb', extended: true }));

// Proteccion JWT global para todos los modulos bajo /api
app.use('/api', verificarTokenApi);

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'perufibra-api' });
});

// Bloqueo RBAC para mutaciones administrativas en usuarios y configuracion
app.use('/api/usuarios', (req, res, next) => {
  if (req.method === 'GET' || req.method === 'OPTIONS') return next();
  return requerirRoles('ADMIN', 'SUPERVISOR')(req, res, next);
});
app.use('/api/configuracion', (req, res, next) => {
  if (req.method === 'GET' || req.method === 'OPTIONS') return next();
  return requerirRoles('ADMIN', 'SUPERVISOR')(req, res, next);
});

app.use('/api/clientes', clientesRouter);
app.use('/api/operaciones', operacionesRouter);
app.use('/api/usuarios', usuariosRouter);
app.use('/api/configuracion', configuracionRouter);
app.use('/api/auth', authRouter);
app.use('/api/apk', apkRouter);
app.use('/api/rastreo', rastreoRouter);
app.use('/api/tickets', ticketsRouter);

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
  console.log(`Backend PeruFibra modular activo en http://localhost:${PORT}`);
  locationStore.init().catch((err) => console.error('[LocationStore] Init error:', err));
  if (process.env.RUN_DB_INIT_ON_START === 'true') {
    ensureTablaOperacionLogs().catch((err) => console.error('[OperacionLogs] Init error:', err));
    ensureTablasZonas().catch((err) => console.error('[ZonasControl] Init error:', err));
    ensureTablasTickets().catch((err) => console.error('[Tickets] Init error:', err));
  }
});

const apagarLimpio = async () => {
  await locationStore.flushDirtyToDb().catch(() => {});
  process.exit(0);
};
process.on('SIGINT', apagarLimpio);
process.on('SIGTERM', apagarLimpio);