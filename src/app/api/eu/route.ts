import { acessoAtual } from '@/lib/auth-servidor';

// Quem sou eu e o que posso ver (a barra de abas usa isto para mostrar só as áreas permitidas).
export async function GET() {
  const eu = await acessoAtual();
  if (!eu) return Response.json({ erro: 'Entre para ver o painel.' }, { status: 401, headers: { 'Cache-Control': 'no-store' } });
  return Response.json({ email: eu.email, admin: eu.acesso.admin, areas: eu.acesso.areas, trocarSenha: eu.acesso.trocarSenha }, { headers: { 'Cache-Control': 'no-store' } });
}
