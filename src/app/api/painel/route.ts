import { lerResumo } from '@/lib/resumo';
import { acessoAtual } from '@/lib/auth-servidor';

export async function GET() {
  const eu = await acessoAtual();
  if (!eu) return Response.json({ erro: 'Entre para ver o painel.' }, { status: 401, headers: { 'Cache-Control': 'no-store' } });
  try {
    const resumo = await lerResumo();
    // cada pessoa recebe só as telas das áreas que pode ver ("bloqueometro/graficos" → área "bloqueometro")
    const areas = eu.acesso.areas as string[];
    const telas = Object.fromEntries(Object.entries(resumo.telas).filter(([nome]) => areas.includes(nome.split('/')[0])));
    // o Início é de todos, mas cada seção dele (uma por área) só vai para quem tem a área
    const inicio = (resumo.telas as Record<string, unknown>).inicio;
    if (inicio && typeof inicio === 'object') {
      (telas as Record<string, unknown>).inicio = Object.fromEntries(Object.entries(inicio).filter(([k]) => k === 'hoje' || areas.includes(k)));
    }
    return Response.json({ ...resumo, telas }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return Response.json({ erro: 'O resumo do SEAL ainda não foi publicado.' }, { status: 503 });
  }
}
