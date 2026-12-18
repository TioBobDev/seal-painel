import { NextResponse, connection } from 'next/server';
import { cookieSeguro, criarSessao, DURACAO_SESSAO_S, nomeCookie } from '@/lib/sessao';
import { urlPublica } from '@/lib/url';

// Só para desenvolvimento local (AUTH_DEV=1): entra como um usuário de mentira, sem senha. Em produção não existe.
export async function GET() {
  await connection();
  if (process.env.AUTH_DEV !== '1' || process.env.NODE_ENV === 'production') return new NextResponse(null, { status: 404 });
  const r = NextResponse.redirect(new URL('/', urlPublica()));
  r.cookies.set(nomeCookie(), criarSessao('dev@exemplo.local'), { httpOnly: true, sameSite: 'lax', secure: cookieSeguro(), path: '/', maxAge: DURACAO_SESSAO_S });
  return r;
}
