import { Suspense } from 'react';
import { connection } from 'next/server';
import { redirect } from 'next/navigation';
import { acessoAtual } from '@/lib/auth-servidor';
import { MIN_SENHA } from '@/lib/senha';
import CampoSenha from '@/componentes/CampoSenha';

export const metadata = { title: 'Trocar senha · Painel SEAL' };

async function Conteudo({ busca }: { busca: Promise<{ erro?: string }> }) {
  await connection();
  const eu = await acessoAtual();
  if (!eu) redirect('/entrar');
  const { erro } = await busca;
  return (
    <main style={{ maxWidth: 420, margin: '0 auto', padding: '8vh 16px 96px' }}>
      <div className="cartao" style={{ padding: 24 }}>
        <h1 style={{ margin: '0 0 4px', fontSize: 20 }}>{eu.acesso.trocarSenha ? 'Crie a sua senha' : 'Trocar senha'}</h1>
        <p className="nota">{eu.acesso.trocarSenha ? 'Sua senha atual é provisória. Escolha uma só sua para continuar.' : eu.email}</p>
        {erro && <div className="aviso" role="alert">{erro}</div>}
        <form className="entrada" action="/api/auth/trocar-senha" method="post">
          <CampoSenha name="atual" rotulo="Senha atual" autoComplete="current-password" />
          <CampoSenha name="nova" rotulo="Nova senha" autoComplete="new-password" minLength={MIN_SENHA} />
          <CampoSenha name="confirma" rotulo="Repita a nova senha" autoComplete="new-password" minLength={MIN_SENHA} />
          <p className="nota">Pelo menos {MIN_SENHA} caracteres, com 3 destes tipos: maiúscula, minúscula, número, símbolo.</p>
          <button className="botao" type="submit">Salvar senha</button>
        </form>
      </div>
    </main>
  );
}

export default function Trocar({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  return <Suspense fallback={null}><Conteudo busca={searchParams} /></Suspense>;
}
