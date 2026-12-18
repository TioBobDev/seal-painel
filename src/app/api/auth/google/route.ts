import { NextResponse, connection } from 'next/server';
import { assinar, cookieSeguro, nomeCookieOAuth } from '@/lib/sessao';
import { googleConfigurado, novoAleatorio, urlDeEntrada } from '@/lib/google';
import { urlPublica } from '@/lib/url';

export async function GET() {
  await connection();   // sempre em tempo de pedido: state, nonce e o endereço vêm de cada visita, nunca do build
  if (!googleConfigurado()) return NextResponse.redirect(new URL('/entrar?erro=config', urlPublica()));
  const state = novoAleatorio(), nonce = novoAleatorio(), verificador = novoAleatorio(48);
  const r = NextResponse.redirect(urlDeEntrada({ state, nonce, verificador }));
  // guarda state, nonce e verificador por 10 minutos, assinados; só o retorno do Google lê isto
  r.cookies.set(nomeCookieOAuth(), assinar({ state, nonce, verificador, exp: Math.floor(Date.now() / 1000) + 600 }),
    { httpOnly: true, sameSite: 'lax', secure: cookieSeguro(), path: '/', maxAge: 600 });
  return r;
}
