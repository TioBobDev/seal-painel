import { NextResponse, type NextRequest } from 'next/server';
import { nomeCookie } from '@/lib/sessao';
import { origemDoPedido } from '@/lib/url';

export async function POST(req: NextRequest) {
  // só aceita o botão do próprio painel (mesma origem)
  const base = origemDoPedido(req.headers.get('origin'));   // de onde veio o formulário (o oficial, ou um extra só de teste)
  if (!base) return new NextResponse('Pedido de outro endereço: recusado.', { status: 403, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  const r = NextResponse.redirect(new URL('/entrar', base), 303);
  r.cookies.delete(nomeCookie());
  return r;
}
