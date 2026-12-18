import { NextResponse, type NextRequest } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { cookieSeguro, criarSessao, DURACAO_SESSAO_S, nomeCookie, nomeCookieOAuth, verificar } from '@/lib/sessao';
import { trocarCodigo } from '@/lib/google';
import { urlPublica } from '@/lib/url';
import { entrarPeloGoogle } from '@/lib/usuarios';

type Temp = { state: string; nonce: string; verificador: string; exp: number };
const igual = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export async function GET(req: NextRequest) {
  const volta = (erro: string) => {
    const r = NextResponse.redirect(new URL(`/entrar?erro=${erro}`, urlPublica()));
    r.cookies.delete(nomeCookieOAuth());
    return r;
  };
  const q = req.nextUrl.searchParams;
  if (q.get('error')) return volta('negado');
  const codigo = q.get('code'), state = q.get('state') || '';
  const temp = verificar<Temp>(req.cookies.get(nomeCookieOAuth())?.value);
  if (!codigo || !temp || !igual(temp.state, state)) return volta('expirou');
  let id;
  try { id = await trocarCodigo(codigo, temp.verificador, temp.nonce); } catch (e) { const c = e instanceof Error ? (e.cause as { code?: string; message?: string } | undefined) : undefined;
    console.error('[login Google] recusado:', e instanceof Error ? e.message : 'erro', c?.code ?? c?.message ?? ''); return volta('google'); }   // só o motivo (ex.: "token 401", "nonce"), nunca o token
  // e-mail confirmado pelo Google E o MESMO e-mail cadastrado como usuário ATIVO: qualquer outra conta é recusada
  if (!id.emailVerificado) { console.error('[login Google] e-mail não confirmado pelo Google'); return volta('google'); }
  const e = await entrarPeloGoogle(id.email);
  if (!e.ok) return volta(e.motivo === 'indisponivel' ? 'indisponivel' : 'sem-acesso');
  const r = NextResponse.redirect(new URL('/', urlPublica()));
  r.cookies.delete(nomeCookieOAuth());
  r.cookies.set(nomeCookie(), criarSessao(e.email, undefined, 'google'), { httpOnly: true, sameSite: 'lax', secure: cookieSeguro(), path: '/', maxAge: DURACAO_SESSAO_S });
  return r;
}
