// Sessão do painel: um cookie assinado (HMAC-SHA256) com o e-mail e a validade. Sem banco, sem biblioteca.
import { createHmac, timingSafeEqual } from 'node:crypto';

export const DURACAO_SESSAO_S = 12 * 60 * 60;          // 12 horas
const producao = () => process.env.NODE_ENV === 'production';

// "__Host-" só vale com HTTPS (Secure, sem Domain, Path=/); em desenvolvimento (http) fica sem o prefixo
export const nomeCookie = () => (producao() ? '__Host-painel' : 'painel');
export const nomeCookieOAuth = () => (producao() ? '__Host-painel-oauth' : 'painel-oauth');
export const cookieSeguro = () => producao();

function segredo(): Buffer {
  const s = process.env.SESSAO_SEGREDO || '';
  if (s.length < 32) throw new Error('SESSAO_SEGREDO precisa ter pelo menos 32 caracteres');
  return Buffer.from(s, 'utf8');
}

const b64 = (b: Buffer | string) => Buffer.from(b).toString('base64url');
const assinatura = (corpo: string) => createHmac('sha256', segredo()).update(corpo).digest();

/** Assina um objeto com validade (exp, em segundos desde 1970). */
export function assinar<T extends { exp: number }>(dados: T): string {
  const corpo = b64(JSON.stringify(dados));
  return `${corpo}.${b64(assinatura(corpo))}`;
}

/** Devolve o objeto se a assinatura confere e não venceu; senão, null. Nunca lança por entrada ruim. */
export function verificar<T extends { exp: number }>(token: string | undefined | null, agora = Date.now() / 1000): T | null {
  if (!token || token.length > 4096) return null;
  const [corpo, sig, resto] = token.split('.');
  if (!corpo || !sig || resto !== undefined) return null;
  let esperado: Buffer, recebido: Buffer;
  try {
    esperado = assinatura(corpo);
    recebido = Buffer.from(sig, 'base64url');
  } catch { return null; }
  if (recebido.length !== esperado.length || !timingSafeEqual(recebido, esperado)) return null;
  try {
    const d = JSON.parse(Buffer.from(corpo, 'base64url').toString('utf8')) as T;
    return typeof d.exp === 'number' && d.exp > agora ? d : null;
  } catch { return null; }
}

/** via: como entrou. Quem entra pelo Google não precisa trocar a senha provisória (o Google já provou quem é). */
export type Sessao = { email: string; exp: number; iat: number; via?: 'senha' | 'google' };

export const criarSessao = (email: string, agora = Date.now() / 1000, via: 'senha' | 'google' = 'senha') =>
  assinar<Sessao>({ email: email.toLowerCase(), iat: Math.floor(agora), exp: Math.floor(agora) + DURACAO_SESSAO_S, via });

export const lerSessaoDoToken = (token: string | undefined | null) => verificar<Sessao>(token);

/** A sessão ainda vale? Cai quando a senha é trocada/redefinida ou o acesso desativado depois que ela foi criada. */
export const sessaoVigente = (s: Sessao, sessaoDesde: number | null) => sessaoDesde === null || (s.iat ?? 0) >= Math.floor(sessaoDesde / 1000);
