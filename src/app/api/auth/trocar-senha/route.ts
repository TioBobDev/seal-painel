import { NextResponse, type NextRequest } from 'next/server';
import { cookieSeguro, criarSessao, DURACAO_SESSAO_S, lerSessaoDoToken, nomeCookie } from '@/lib/sessao';
import { origemDoPedido } from '@/lib/url';
import { trocarSenha } from '@/lib/usuarios';
import { podeTentar } from '@/lib/limite';

export async function POST(req: NextRequest) {
  const base = origemDoPedido(req.headers.get('origin'));   // de onde veio o formulário (o oficial, ou um extra só de teste)
  if (!base) return new NextResponse('Pedido de outro endereço: recusado.', { status: 403, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  const volta = (erro: string) => NextResponse.redirect(new URL(`/trocar-senha?erro=${encodeURIComponent(erro)}`, base), 303);
  const s = lerSessaoDoToken(req.cookies.get(nomeCookie())?.value);
  if (!s) return NextResponse.redirect(new URL('/entrar', base), 303);
  const ip = (req.headers.get('x-forwarded-for') || '').split(',').pop()?.trim() || 'local';
  if (!podeTentar(ip)) return volta('Muitas tentativas. Espere alguns minutos.');
  const f = await req.formData();
  const atual = String(f.get('atual') ?? ''), nova = String(f.get('nova') ?? ''), conf = String(f.get('confirma') ?? '');
  if (nova !== conf) return volta('A confirmação não é igual à nova senha.');
  const r = await trocarSenha(s.email, atual, nova);
  if (!r.ok) return volta(r.erro);
  const res = NextResponse.redirect(new URL('/', base), 303);
  res.cookies.set(nomeCookie(), criarSessao(s.email), { httpOnly: true, sameSite: 'lax', secure: cookieSeguro(), path: '/', maxAge: DURACAO_SESSAO_S });
  return res;
}
