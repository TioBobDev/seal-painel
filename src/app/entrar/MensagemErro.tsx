'use client';
import { useSearchParams } from 'next/navigation';

const TEXTOS: Record<string, string> = {
  credenciais: 'E-mail ou senha incorretos.',
  bloqueado: 'Muitas tentativas erradas. Esta conta ficou bloqueada por alguns minutos. Tente mais tarde ou peça ajuda ao administrador.',
  espera: 'Muitas tentativas deste aparelho. Espere alguns minutos.',
  indisponivel: 'O painel não conseguiu consultar o cadastro agora. Tente de novo em instantes.',
  'sem-acesso': 'Esta conta não está cadastrada, ou está desativada. Use o e-mail cadastrado ou fale com o administrador.',
  negado: 'A entrada com o Google foi cancelada.',
  expirou: 'A tentativa de entrada expirou. Tente de novo.',
  google: 'O Google não confirmou a entrada. Tente de novo.',
  config: 'A entrada com o Google ainda não foi configurada neste servidor.',
  encerrada: 'Sua sessão terminou. Entre de novo.',
};

export default function MensagemErro() {
  const erro = useSearchParams().get('erro');
  const texto = erro ? TEXTOS[erro] : null;
  return texto ? <div className="aviso" role="alert">{texto}</div> : null;
}
