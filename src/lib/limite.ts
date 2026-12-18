// Freio por endereço: no máximo MAX tentativas de entrada a cada JANELA_MS (memória do processo). O bloqueio por conta fica no banco.
const JANELA_MS = 15 * 60_000, MAX = 30;
const vistos = new Map<string, number[]>();

export function podeTentar(ip: string, agora = Date.now()): boolean {
  const l = (vistos.get(ip) ?? []).filter(t => agora - t < JANELA_MS);
  if (l.length >= MAX) { vistos.set(ip, l); return false; }
  l.push(agora); vistos.set(ip, l);
  if (vistos.size > 5000) for (const [k, v] of vistos) if (!v.some(t => agora - t < JANELA_MS)) vistos.delete(k);
  return true;
}
export const _zerarLimite = () => vistos.clear();
