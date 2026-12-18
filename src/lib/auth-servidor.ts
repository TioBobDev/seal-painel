import { cookies } from 'next/headers';
import { lerSessaoDoToken, nomeCookie, sessaoVigente, type Sessao } from './sessao';
import { acessoDe, type Acesso } from './usuarios';

/** A sessão de quem fez o pedido (ou null). Use nas páginas e rotas: o proxy sozinho não basta. */
export async function sessaoAtual(): Promise<Sessao | null> {
  const jar = await cookies();
  return lerSessaoDoToken(jar.get(nomeCookie())?.value);
}

/** Sessão válida E cadastro ativo E sessão posterior à última troca de senha/desativação (ou null). Confere a cada pedido. */
export async function acessoAtual(): Promise<{ email: string; acesso: Acesso } | null> {
  const s = await sessaoAtual();
  const acesso = s ? await acessoDe(s.email) : null;
  return s && acesso?.ativo && sessaoVigente(s, acesso.sessaoDesde) ? { email: s.email, acesso } : null;
}
