// Porteiro: sem sessão válida, e sem cadastro ATIVO, nada do painel abre. Cada área confere a permissão; as rotas de dados conferem de novo.
import { NextResponse, type NextRequest } from 'next/server';
import { lerSessaoDoToken, nomeCookie, sessaoVigente } from '@/lib/sessao';
import { acessoDe, AREAS } from '@/lib/usuarios';

const sair = (req: NextRequest, motivo: string) => {
  const r = NextResponse.redirect(new URL(`/entrar?erro=${motivo}`, req.url));
  r.cookies.delete(nomeCookie());   // cadastro desativado, removido ou senha trocada: a sessão de 12 h deixa de valer na hora
  return r;
};
const negar = (status: number, erro: string) => Response.json({ erro }, { status, headers: { 'Cache-Control': 'no-store' } });

export async function proxy(req: NextRequest) {
  let sessao = null;
  try { sessao = lerSessaoDoToken(req.cookies.get(nomeCookie())?.value); } catch { /* segredo ausente: ninguém entra */ }
  const caminho = req.nextUrl.pathname;
  const api = caminho.startsWith('/api/');
  if (!sessao) return api ? negar(401, 'Entre para ver o painel.') : NextResponse.redirect(new URL('/entrar', req.url));

  const a = await acessoDe(sessao.email);
  if (!a?.ativo) return api ? negar(401, 'Seu acesso foi desativado.') : sair(req, 'sem-acesso');
  if (!sessaoVigente(sessao, a.sessaoDesde)) return api ? negar(401, 'Sua sessão terminou. Entre de novo.') : sair(req, 'encerrada');

  // senha provisória (quem entrou com a senha): só a tela de troca (e o "sair") abrem até a pessoa criar a dela
  if (a.trocarSenha && sessao.via !== 'google' && !caminho.startsWith('/trocar-senha') && !caminho.startsWith('/api/auth/')) {
    return api ? negar(403, 'Troque a senha provisória para continuar.') : NextResponse.redirect(new URL('/trocar-senha', req.url));
  }
  if (caminho.startsWith('/admin') && !a.admin) return NextResponse.redirect(new URL('/', req.url));
  const area = caminho.match(/^\/painel\/([^/]+)/)?.[1];
  if (area && (AREAS as readonly string[]).includes(area) && !(a.areas as string[]).includes(area)) {
    const primeira = a.areas[0];
    return primeira ? NextResponse.redirect(new URL(`/painel/${primeira}`, req.url)) : a.admin ? NextResponse.redirect(new URL('/admin', req.url)) : sair(req, 'sem-acesso');
  }
  return NextResponse.next();
}

export const config = {
  // fora do porteiro: a página de entrada, o login (e o de desenvolvimento), os arquivos estáticos e o manifesto do PWA
  matcher: ['/((?!entrar|api/auth/entrar|api/auth/google|api/auth/retorno|api/auth/dev|_next/static|_next/image|legado|icones|icone-|favicon.ico|manifest.webmanifest|sw.js).*)'],
};
