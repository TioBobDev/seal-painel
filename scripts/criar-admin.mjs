// Cria (ou renova a senha de) um administrador. A senha provisória aparece UMA vez, só no seu terminal.
//   node --env-file=.env.local scripts/criar-admin.mjs seu.email@pge.mt.gov.br "Seu Nome"
import mysql from 'mysql2/promise';
import { TABELAS } from '../src/lib/esquema.ts';
import { gerarHash, gerarProvisoria } from '../src/lib/senha.ts';

const [email, nome = ''] = [process.argv[2]?.trim().toLowerCase(), process.argv[3] ?? ''];
if (!process.env.DATABASE_URL || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { console.error('Uso: node --env-file=.env.local scripts/criar-admin.mjs email@dominio "Nome"'); process.exit(1); }
const c = await mysql.createConnection({ uri: process.env.DATABASE_URL, timezone: 'Z' });
for (const sql of TABELAS) await c.query(sql);
const senha = gerarProvisoria(), agora = new Date(Math.floor(Date.now() / 1000) * 1000);
await c.query(
  `INSERT INTO usuarios (email, nome, senha_hash, ativo, admin, trocar_senha, criado_em, atualizado_em) VALUES (?, ?, ?, 1, 1, 1, ?, ?)
   ON DUPLICATE KEY UPDATE senha_hash = VALUES(senha_hash), ativo = 1, admin = 1, trocar_senha = 1, tentativas = 0, bloqueado_ate = NULL, sessao_desde = ?, atualizado_em = ?`,
  [email, nome.slice(0, 80), await gerarHash(senha), agora, agora, agora, agora]);
const [[u]] = await c.query('SELECT id FROM usuarios WHERE email = ?', [email]);
for (const a of ['bloqueometro', 'homecare', 'monitoro']) await c.query('INSERT IGNORE INTO usuario_areas (usuario_id, area) VALUES (?, ?)', [u.id, a]);
await c.query('INSERT INTO registro (quando, quem, acao, alvo) VALUES (?, ?, ?, ?)', [agora, 'script', 'criou administrador', email]);
console.log(`\nAdministrador: ${email}\nSenha provisória: ${senha}\n(a troca no primeiro acesso é obrigatória; guarde-a só até entrar)\n`);
await c.end();
