// Leitura do resumo no Google Drive (o arquivo que o SEAL envia). Só leitura do próprio arquivo: escopo drive.file.
// Variáveis (só no Coolify, nunca no código): PAINEL_DRIVE_CLIENT_ID, PAINEL_DRIVE_CLIENT_SECRET,
// PAINEL_DRIVE_REFRESH_TOKEN, PAINEL_DRIVE_FILE_ID. Sem elas, o painel não lê nada (não há dado de exemplo).

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const ARQUIVO_URL = 'https://www.googleapis.com/drive/v3/files';
export const VALIDADE_S = 30; // não pergunta ao Drive mais de uma vez a cada 30 s
const TEMPO_MS = 15_000;

export type Credencial = { clientId: string; clientSecret: string; refreshToken: string; fileId: string };
type Busca = typeof fetch;

export function credencialDoAmbiente(env: NodeJS.ProcessEnv = process.env): Credencial | null {
  const c = {
    clientId: env.PAINEL_DRIVE_CLIENT_ID ?? '',
    clientSecret: env.PAINEL_DRIVE_CLIENT_SECRET ?? '',
    refreshToken: env.PAINEL_DRIVE_REFRESH_TOKEN ?? '',
    fileId: env.PAINEL_DRIVE_FILE_ID ?? '',
  };
  return c.clientId && c.clientSecret && c.refreshToken && c.fileId ? c : null;
}

let acesso: { token: string; ate: number } | null = null;
let guardado: { texto: string; em: number } | null = null;

export function _zerar() { acesso = null; guardado = null; }

async function tokenDeAcesso(c: Credencial, busca: Busca, agora: number): Promise<string> {
  if (acesso && acesso.ate > agora + 60_000) return acesso.token;
  const r = await busca(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: c.clientId, client_secret: c.clientSecret, refresh_token: c.refreshToken, grant_type: 'refresh_token' }),
    signal: AbortSignal.timeout(TEMPO_MS),
    cache: 'no-store',
  });
  if (!r.ok) throw new Error(`drive: token ${r.status}`);
  const j = (await r.json()) as { access_token?: string; expires_in?: number };
  if (!j.access_token) throw new Error('drive: sem access_token');
  acesso = { token: j.access_token, ate: agora + (j.expires_in ?? 3000) * 1000 };
  return acesso.token;
}

/** O texto do resumo no Drive. Se o Drive falhar, devolve a última cópia boa (e só falha se nunca houve uma). */
export async function lerDoDrive(c: Credencial, busca: Busca = fetch, agora: number = Date.now()): Promise<string> {
  if (guardado && agora - guardado.em < VALIDADE_S * 1000) return guardado.texto;
  try {
    const token = await tokenDeAcesso(c, busca, agora);
    const r = await busca(`${ARQUIVO_URL}/${encodeURIComponent(c.fileId)}?alt=media`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(TEMPO_MS),
      cache: 'no-store',
    });
    if (r.status === 401) acesso = null;
    if (!r.ok) throw new Error(`drive: arquivo ${r.status}`);
    const texto = await r.text();
    JSON.parse(texto); // só guarda se for um JSON inteiro
    guardado = { texto, em: agora };
    return texto;
  } catch (e) {
    if (guardado) return guardado.texto;
    throw e;
  }
}
