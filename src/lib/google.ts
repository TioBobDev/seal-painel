// Entrada com o Google (OpenID Connect, fluxo "código" com PKCE). Sem biblioteca: só fetch e crypto do Node.
// O Google só PROVA quem é a pessoa (e-mail confirmado). Quem decide se entra é o cadastro do painel (usuário existente e ativo).
import { createHash, randomBytes } from 'node:crypto';
import { urlPublica } from './url.ts';

export const urlRetorno = () => `${urlPublica()}/api/auth/retorno`;
export const googleConfigurado = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

export const novoAleatorio = (n = 32) => randomBytes(n).toString('base64url');
export const desafioPKCE = (verificador: string) => createHash('sha256').update(verificador).digest('base64url');

export function urlDeEntrada(p: { state: string; nonce: string; verificador: string }): string {
  const q = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID || '',
    redirect_uri: urlRetorno(),
    response_type: 'code',
    scope: 'openid email',
    state: p.state,
    nonce: p.nonce,
    code_challenge: desafioPKCE(p.verificador),
    code_challenge_method: 'S256',
    prompt: 'select_account',
  });
  const dominio = process.env.GOOGLE_DOMINIO;            // opcional: só sugere a conta do domínio; quem decide é o cadastro
  if (dominio) q.set('hd', dominio);
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

export type Identidade = { email: string; emailVerificado: boolean };

/** Troca o código pelo token (direto no Google, por TLS) e confere as declarações do id_token. Lança Error se algo não bate. */
export async function trocarCodigo(codigo: string, verificador: string, nonce: string): Promise<Identidade> {
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code: codigo,
      client_id: process.env.GOOGLE_CLIENT_ID || '',
      client_secret: process.env.GOOGLE_CLIENT_SECRET || '',
      redirect_uri: urlRetorno(),
      grant_type: 'authorization_code',
      code_verifier: verificador,
    }),
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000),
  });
  if (!r.ok) throw new Error(`token ${r.status}`);
  const { id_token } = (await r.json()) as { id_token?: string };
  if (!id_token) throw new Error('sem id_token');
  return declaracoes(id_token, nonce);
}

/** O id_token veio direto do endpoint do Google por TLS, então não se refaz a assinatura; confere-se quem, para quem, quando e o nonce. */
export function declaracoes(idToken: string, nonce: string, agora = Date.now() / 1000): Identidade {
  const partes = idToken.split('.');
  if (partes.length !== 3) throw new Error('id_token mal formado');
  const c = JSON.parse(Buffer.from(partes[1], 'base64url').toString('utf8')) as Record<string, unknown>;
  if (c.iss !== 'https://accounts.google.com' && c.iss !== 'accounts.google.com') throw new Error('emissor');
  if (!process.env.GOOGLE_CLIENT_ID || c.aud !== process.env.GOOGLE_CLIENT_ID) throw new Error('destinatário');
  if (typeof c.exp !== 'number' || c.exp < agora) throw new Error('vencido');
  if (c.nonce !== nonce) throw new Error('nonce');
  if (typeof c.email !== 'string') throw new Error('sem e-mail');
  return { email: c.email.trim().toLowerCase(), emailVerificado: c.email_verified === true || c.email_verified === 'true' };
}
