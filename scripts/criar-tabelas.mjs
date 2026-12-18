// Cria as tabelas do painel no MySQL (pode rodar de novo sem estragar nada).
//   node --env-file=.env.local scripts/criar-tabelas.mjs
import mysql from 'mysql2/promise';
import { TABELAS } from '../src/lib/esquema.ts';

if (!process.env.DATABASE_URL) { console.error('Falta DATABASE_URL.'); process.exit(1); }
const c = await mysql.createConnection(process.env.DATABASE_URL);
for (const sql of TABELAS) await c.query(sql);
console.log('Tabelas prontas:', (await c.query('SHOW TABLES'))[0].map(r => Object.values(r)[0]).join(', '));
await c.end();
