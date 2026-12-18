// Conexão com o MySQL (DATABASE_URL, só em variável de ambiente). Um pool por processo.
import mysql, { type Pool } from 'mysql2/promise';

let pool: Pool | null = null;
export function banco(): Pool {
  if (pool) return pool;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL não configurada');
  pool = mysql.createPool({ uri: url, connectionLimit: 8, waitForConnections: true, timezone: 'Z', charset: 'utf8mb4', connectTimeout: 8000 });
  return pool;
}
export async function fecharBanco() { await pool?.end(); pool = null; }
