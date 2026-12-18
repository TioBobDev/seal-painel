import { Suspense } from 'react';
import { connection } from 'next/server';
import Image from 'next/image';
import MensagemErro from './MensagemErro';
import CampoSenha from '@/componentes/CampoSenha';
import { googleConfigurado } from '@/lib/google';

export const metadata = { title: 'Entrar · Painel SEAL' };

// lê a configuração a cada visita (não no build): o botão só aparece se o Google estiver configurado neste servidor
async function BotaoGoogle() {
  await connection();
  if (!googleConfigurado()) return null;
  return (
    <>
      <p className="nota" style={{ margin: '14px 0 8px' }}>ou</p>
      {/* link comum (não botão de formulário): o Google precisa de uma navegação inteira da página */}
      <a className="botao-google" href="/api/auth/google">Entrar com o Google</a>
      <p className="nota" style={{ margin: '8px 0 0' }}>Use o mesmo e-mail do seu cadastro.</p>
    </>
  );
}

export default function Entrar() {
  return (
    <main style={{ maxWidth: 420, margin: '0 auto', padding: '12vh 16px 24px' }}>
      <div className="cartao" style={{ textAlign: 'center', padding: 24 }}>
        <Image src="/icones/seal-simbolo.svg" alt="" width={56} height={56} priority />
        <h1 style={{ margin: '12px 0 4px', fontSize: 22 }}>Painel SEAL</h1>
        <p className="nota" style={{ margin: '0 0 18px' }}>Indicadores em modo leitura. Acesso só para quem foi cadastrado.</p>
        <Suspense fallback={null}><MensagemErro /></Suspense>
        <form className="entrada" action="/api/auth/entrar" method="post">
          <label>E-mail<input name="email" type="email" required autoComplete="username" maxLength={254} autoCapitalize="none" /></label>
          <CampoSenha name="senha" rotulo="Senha" autoComplete="current-password" />
          <button className="botao" type="submit">Entrar</button>
        </form>
        <Suspense fallback={null}><BotaoGoogle /></Suspense>
      </div>
    </main>
  );
}
