export const urlPublica = () => (process.env.URL_PUBLICA || 'http://localhost:3000').replace(/\/+$/, '');

/** Os endereços de onde um formulário do painel pode vir: o oficial (URL_PUBLICA) e, SÓ PARA TESTE, os de ORIGENS_EXTRAS (ex.: o IP do computador para abrir no celular). Em produção, deixe ORIGENS_EXTRAS vazia. */
export const origensPermitidas = (): string[] => [
  new URL(urlPublica()).origin,
  ...(process.env.ORIGENS_EXTRAS || '').split(',').map(s => s.trim().replace(/\/+$/, '')).filter(Boolean),
];

/** A origem do formulário, se for permitida (devolve o endereço para onde voltar); null = recusar. Sem cabeçalho Origin, vale o endereço oficial. */
export function origemDoPedido(origem: string | null): string | null {
  if (!origem) return new URL(urlPublica()).origin;
  return origensPermitidas().includes(origem) ? origem : null;
}
