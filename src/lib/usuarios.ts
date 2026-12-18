// Cadastro de usuários e permissões no MySQL. Entra no painel só quem está AQUI, ativo, com e-mail e senha.
// O cadastro é conferido no banco a cada pedido (sem cache): desativar ou trocar a senha vale na hora.
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { banco } from './db.ts';
import { conferirSenha, gerarHash, gerarProvisoria, hashFalso, validarSenha } from './senha.ts';

export const AREAS = ['bloqueometro', 'homecare', 'monitoro', 'jurimetria'] as const;
export type Area = (typeof AREAS)[number];

export type Usuario = {
  id: number; email: string; nome: string; ativo: boolean; admin: boolean; trocarSenha: boolean; areas: Area[];
  bloqueadoAte: Date | null; ultimoAcesso: Date | null; criadoEm: Date;
};
export type Acesso = { ativo: boolean; admin: boolean; areas: Area[]; trocarSenha: boolean; sessaoDesde: number | null; fixo: boolean };
export type Registro = { quando: Date; quem: string; acao: string; alvo: string };
type Res<T = object> = ({ ok: true } & T) | { ok: false; erro: string };

export const MAX_TENTATIVAS = 5;
export const BLOQUEIO_MIN = 15;
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;

const seg = (d: Date) => new Date(Math.floor(d.getTime() / 1000) * 1000);   // o banco guarda em segundos: truncar evita derrubar a sessão nova
export const normalizar = (e: string) => e.trim().toLowerCase();
export const emailValido = (e: string) => normalizar(e).length <= 254 && EMAIL.test(normalizar(e));
const limparNome = (n: string) => n.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 80);
const limparAreas = (a: string[]): Area[] => AREAS.filter(x => a.includes(x));
// só em desenvolvimento local, com AUTH_DEV=1 (nunca em produção): um usuário de mentira para testar as telas
const eDev = (email: string) => process.env.AUTH_DEV === '1' && process.env.NODE_ENV !== 'production' && email === 'dev@exemplo.local';

type Linha = RowDataPacket & {
  id: number; email: string; nome: string; senha_hash: string; ativo: number; admin: number; trocar_senha: number; tentativas: number;
  bloqueado_ate: Date | null; sessao_desde: Date | null; ultimo_acesso: Date | null; criado_em: Date;
};

// -- o que cada pessoa pode (conferido em todo pedido) -------------------------------------------------------------------------
export async function acessoDe(email: string | null | undefined): Promise<Acesso | null> {
  if (!email) return null;
  const e = normalizar(email);
  if (eDev(e)) return { ativo: true, admin: true, areas: [...AREAS], trocarSenha: false, sessaoDesde: null, fixo: true };
  let v: Acesso | null = null;
  try {
    const [[u]] = await banco().query<Linha[]>('SELECT * FROM usuarios WHERE email = ?', [e]) as unknown as [Linha[]];
    if (u) {
      const [as] = await banco().query<RowDataPacket[]>('SELECT area FROM usuario_areas WHERE usuario_id = ?', [u.id]);
      const ativo = u.ativo === 1;
      v = {
        ativo, admin: ativo && u.admin === 1, trocarSenha: u.trocar_senha === 1, fixo: false,
        areas: ativo ? AREAS.filter(a => as.some(x => x.area === a)) : [],
        sessaoDesde: u.sessao_desde ? u.sessao_desde.getTime() : null,
      };
    }
  } catch { return null; }                       // banco fora do ar: ninguém entra
  return v;
}
export const podeVer = (a: Acesso | null, area: string) => !!a && a.ativo && (a.areas as string[]).includes(area);

// -- entrar ---------------------------------------------------------------------------------------------------------------------
export type Entrada = { ok: true; email: string; trocarSenha: boolean } | { ok: false; motivo: 'credenciais' | 'bloqueado' | 'indisponivel' };

export async function autenticar(email: string, senha: string, agora = new Date()): Promise<Entrada> {
  const e = normalizar(email);
  try {
    const [[u]] = await banco().query<Linha[]>('SELECT * FROM usuarios WHERE email = ?', [e]) as unknown as [Linha[]];
    if (!u) { await conferirSenha(senha.slice(0, 128), await hashFalso()); return { ok: false, motivo: 'credenciais' }; }   // mesmo tempo, mesma resposta
    if (u.bloqueado_ate && u.bloqueado_ate > agora) return { ok: false, motivo: 'bloqueado' };
    const certa = await conferirSenha(senha, u.senha_hash);
    if (!certa || u.ativo !== 1) {
      if (!certa) {
        const erradas = (u.bloqueado_ate ? 0 : u.tentativas) + 1;          // bloqueio vencido recomeça a conta
        const trava = erradas >= MAX_TENTATIVAS ? new Date(agora.getTime() + BLOQUEIO_MIN * 60_000) : null;
        await banco().query('UPDATE usuarios SET tentativas = ?, bloqueado_ate = ? WHERE id = ?', [trava ? 0 : erradas, trava, u.id]);
        if (trava) await anotar(e, 'bloqueou', `${e} por ${MAX_TENTATIVAS} senhas erradas`);
      }
      return { ok: false, motivo: 'credenciais' };                         // inativo responde igual a senha errada
    }
    await banco().query('UPDATE usuarios SET tentativas = 0, bloqueado_ate = NULL, ultimo_acesso = ? WHERE id = ?', [agora, u.id]);
    return { ok: true, email: e, trocarSenha: u.trocar_senha === 1 };
  } catch { return { ok: false, motivo: 'indisponivel' }; }
}

/** Entrada pelo Google: o e-mail (já confirmado pelo Google) precisa ser de um usuário cadastrado e ATIVO. Não mexe em senha nem em bloqueio. */
export async function entrarPeloGoogle(email: string, agora = new Date()): Promise<{ ok: true; email: string } | { ok: false; motivo: 'sem-acesso' | 'indisponivel' }> {
  const e = normalizar(email);
  try {
    const [[u]] = await banco().query<Linha[]>('SELECT id, ativo FROM usuarios WHERE email = ?', [e]) as unknown as [Linha[]];
    if (!u || u.ativo !== 1) return { ok: false, motivo: 'sem-acesso' };
    await banco().query('UPDATE usuarios SET ultimo_acesso = ? WHERE id = ?', [agora, u.id]);
    await anotar(e, 'entrou pelo Google', e);
    return { ok: true, email: e };
  } catch { return { ok: false, motivo: 'indisponivel' }; }
}

// -- cadastro (só administradores chamam; as telas conferem de novo) --------------------------------------------------------------------
async function anotar(quem: string, acao: string, alvo: string) {
  await banco().query('INSERT INTO registro (quando, quem, acao, alvo) VALUES (?, ?, ?, ?)', [new Date(), quem.slice(0, 254), acao, alvo.slice(0, 400)]);
}
const descreve = (e: string, ativo: boolean, admin: boolean, areas: string[]) => `${e} (${ativo ? 'ativo' : 'inativo'}${admin ? ', admin' : ''}; ${areas.join(',') || 'sem áreas'})`;

async function outrosAdmins(excetoId: number) {
  const [[r]] = await banco().query<RowDataPacket[]>('SELECT COUNT(*) n FROM usuarios WHERE admin = 1 AND ativo = 1 AND id <> ?', [excetoId]) as unknown as [RowDataPacket[]];
  return Number(r.n);
}

export type Dados = { email: string; nome: string; ativo: boolean; admin: boolean; areas: string[] };

/** Cadastra (devolve a senha provisória, para mostrar UMA vez) ou altera (sem mexer na senha). */
export async function salvar(quem: string, d: Dados): Promise<Res<{ provisoria?: string }>> {
  const email = normalizar(d.email);
  if (!emailValido(email)) return { ok: false, erro: 'E-mail inválido.' };
  const areas = limparAreas(d.areas), nome = limparNome(d.nome), agora = new Date();
  const [[u]] = await banco().query<Linha[]>('SELECT * FROM usuarios WHERE email = ?', [email]) as unknown as [Linha[]];
  if (!u) {
    const provisoria = gerarProvisoria();
    const [r] = await banco().query<ResultSetHeader>(
      'INSERT INTO usuarios (email, nome, senha_hash, ativo, admin, trocar_senha, criado_em, atualizado_em) VALUES (?, ?, ?, ?, ?, 1, ?, ?)',
      [email, nome, await gerarHash(provisoria), d.ativo ? 1 : 0, d.admin ? 1 : 0, agora, agora]);
    for (const a of areas) await banco().query('INSERT INTO usuario_areas (usuario_id, area) VALUES (?, ?)', [r.insertId, a]);
    await anotar(quem, 'cadastrou', descreve(email, d.ativo, d.admin, areas));
      return { ok: true, provisoria };
  }
  const eu = email === normalizar(quem);
  if (eu && (!d.ativo || !d.admin)) return { ok: false, erro: 'Você não pode desativar nem tirar o seu próprio acesso de administrador.' };
  if (u.admin === 1 && u.ativo === 1 && (!d.admin || !d.ativo) && (await outrosAdmins(u.id)) === 0) return { ok: false, erro: 'Precisa sobrar pelo menos um administrador ativo.' };
  await banco().query('UPDATE usuarios SET nome = ?, ativo = ?, admin = ?, atualizado_em = ?, sessao_desde = ? WHERE id = ?',
    [nome, d.ativo ? 1 : 0, d.admin ? 1 : 0, agora, d.ativo ? u.sessao_desde : seg(agora), u.id]);
  await banco().query('DELETE FROM usuario_areas WHERE usuario_id = ?', [u.id]);
  for (const a of areas) await banco().query('INSERT INTO usuario_areas (usuario_id, area) VALUES (?, ?)', [u.id, a]);
  await anotar(quem, 'alterou', descreve(email, d.ativo, d.admin, areas));
  return { ok: true };
}

/** Nova senha provisória: a pessoa é obrigada a trocar no próximo acesso, as sessões abertas caem e o bloqueio é desfeito. */
export async function redefinirSenha(quem: string, emailAlvo: string): Promise<Res<{ provisoria: string }>> {
  const email = normalizar(emailAlvo);
  const [[u]] = await banco().query<Linha[]>('SELECT id FROM usuarios WHERE email = ?', [email]) as unknown as [Linha[]];
  if (!u) return { ok: false, erro: 'Usuário não encontrado.' };
  const provisoria = gerarProvisoria(), agora = new Date();
  await banco().query('UPDATE usuarios SET senha_hash = ?, trocar_senha = 1, tentativas = 0, bloqueado_ate = NULL, sessao_desde = ?, atualizado_em = ? WHERE id = ?',
    [await gerarHash(provisoria), seg(agora), agora, u.id]);
  await anotar(quem, 'redefiniu a senha de', email);
  return { ok: true, provisoria };
}

export async function remover(quem: string, emailAlvo: string): Promise<Res> {
  const email = normalizar(emailAlvo);
  if (email === normalizar(quem)) return { ok: false, erro: 'Você não pode remover o seu próprio cadastro.' };
  const [[u]] = await banco().query<Linha[]>('SELECT * FROM usuarios WHERE email = ?', [email]) as unknown as [Linha[]];
  if (!u) return { ok: false, erro: 'Usuário não encontrado.' };
  if (u.admin === 1 && u.ativo === 1 && (await outrosAdmins(u.id)) === 0) return { ok: false, erro: 'Precisa sobrar pelo menos um administrador ativo.' };
  await banco().query('DELETE FROM usuarios WHERE id = ?', [u.id]);
  await anotar(quem, 'removeu', email);
  return { ok: true };
}

/** A própria pessoa troca a senha (confere a atual). Derruba as outras sessões. */
export async function trocarSenha(email: string, atual: string, nova: string): Promise<Res> {
  const e = normalizar(email);
  const [[u]] = await banco().query<Linha[]>('SELECT * FROM usuarios WHERE email = ?', [e]) as unknown as [Linha[]];
  if (!u || !(await conferirSenha(atual, u.senha_hash))) return { ok: false, erro: 'A senha atual não confere.' };
  const motivo = validarSenha(nova, e);
  if (motivo) return { ok: false, erro: motivo };
  if (await conferirSenha(nova, u.senha_hash)) return { ok: false, erro: 'A nova senha precisa ser diferente da atual.' };
  const agora = new Date();
  await banco().query('UPDATE usuarios SET senha_hash = ?, trocar_senha = 0, sessao_desde = ?, atualizado_em = ? WHERE id = ?', [await gerarHash(nova), seg(agora), agora, u.id]);
  await anotar(e, 'trocou a própria senha', e);
  return { ok: true };
}

export async function listar(): Promise<Usuario[]> {
  const [us] = await banco().query<Linha[]>('SELECT * FROM usuarios ORDER BY email');
  const [as] = await banco().query<RowDataPacket[]>('SELECT usuario_id, area FROM usuario_areas');
  return us.map(u => ({
    id: u.id, email: u.email, nome: u.nome, ativo: u.ativo === 1, admin: u.admin === 1, trocarSenha: u.trocar_senha === 1,
    areas: AREAS.filter(a => as.some(x => x.usuario_id === u.id && x.area === a)),
    bloqueadoAte: u.bloqueado_ate && u.bloqueado_ate > new Date() ? u.bloqueado_ate : null, ultimoAcesso: u.ultimo_acesso, criadoEm: u.criado_em,
  }));
}
export async function historico(n = 30): Promise<Registro[]> {
  const [r] = await banco().query<RowDataPacket[]>('SELECT quando, quem, acao, alvo FROM registro ORDER BY id DESC LIMIT ?', [n]);
  return r as unknown as Registro[];
}
