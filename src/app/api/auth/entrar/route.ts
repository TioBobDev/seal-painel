import { NextResponse, type NextRequest } from 'next/server';
import { cookieSeguro, criarSessao, DURACAO_SESSAO_S, nomeCookie } from '@/lib/sessao';
import { origemDoPedido } from '@/lib/url';
import { autenticar } from '@/lib/usuarios';
import { podeTentar } from '@/lib/limite';

export async function POST(req: NextRequest) {
  const base = origemDoPedido(req.headers.get('origin'));   // de onde veio o formulário (o oficial, ou um extra só de teste)
  if (!base) return new NextResponse('Pedido de outro endereço: recusado.', { status: 403, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  const volta = (erro: string) => NextResponse.redirect(new URL(`/entrar?erro=${erro}`, base), 303);
  const ip = (req.headers.get('x-forwarded-for') || '').split(',').pop()?.trim() || 'local';   // o último é o que o proxy do Coolify anotou
  if (!podeTentar(ip)) return volta('espera');
  const f = await req.formData();
  const email = String(f.get('email') ?? ''), senha = String(f.get('senha') ?? '');
  if (!email || !senha || email.length > 254 || senha.length > 128) return volta('credenciais');
  const r = await autenticar(email, senha);
  if (!r.ok) return volta(r.motivo);
  const res = NextResponse.redirect(new URL(r.trocarSenha ? '/trocar-senha' : '/', base), 303);
  res.cookies.set(nomeCookie(), criarSessao(r.email), { httpOnly: true, sameSite: 'lax', secure: cookieSeguro(), path: '/', maxAge: DURACAO_SESSAO_S });
  return res;
}
