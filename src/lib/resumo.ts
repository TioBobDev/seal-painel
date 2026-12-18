// O resumo que o SEAL publica (um JSON só). Vem SEMPRE do Google Drive: precisa das 4 variáveis PAINEL_DRIVE_*.
import { credencialDoAmbiente, lerDoDrive } from './drive';

export type Resumo = {
  meta: { versao: number; gerado_em: string; fonte?: string };
  telas: Record<string, unknown>;
};

export async function lerResumo(): Promise<Resumo> {
  const drive = credencialDoAmbiente();
  if (!drive) throw new Error('Faltam as variáveis PAINEL_DRIVE_* (o painel só lê o resumo do Google Drive).');
  return JSON.parse(await lerDoDrive(drive)) as Resumo;
}
