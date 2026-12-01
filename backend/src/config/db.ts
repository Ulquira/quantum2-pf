// Etiqueta: Pool de conexion MySQL dimensionado para autoescalado en Cloud Run (socket Unix) y entorno local
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';

dotenv.config();

const dbSocket = process.env.DB_SOCKET?.trim();
const defaultPoolLimit = dbSocket ? 5 : 10;
const poolLimit = Number(process.env.DB_POOL_LIMIT || defaultPoolLimit);

export const dbPool = mysql.createPool({
  ...(dbSocket
    ? { socketPath: dbSocket }
    : {
        host: process.env.DB_HOST || '34.186.62.43',
        port: Number(process.env.DB_PORT || 3306),
      }),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASS || '',
  database: process.env.DB_NAME || 'BBDD_dev',
  waitForConnections: true,
  connectionLimit: poolLimit,
  maxIdle: poolLimit,
  idleTimeout: 60000,
  queueLimit: 0,
  connectTimeout: 20000,
  enableKeepAlive: true,
  keepAliveInitialDelay: 10000,
});