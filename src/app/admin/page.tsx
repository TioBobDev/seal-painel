import { Suspense } from 'react';
import { connection } from 'next/server';
import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { acessoAtual } from '@/lib/auth-servidor';
import { AREAS, historico, listar } from '@/lib/usuarios';
import { redefinirUsuario, removerUsuario, salvarUsuario } from './acoes';
import { COOKIE_SENHA } from './constantes';

export const metadata = { title: 'Usuários · Painel SEAL' };
const NOMES: Record<string, string> = { bloqueometro: 'Bloqueômetro', homecare: 'Home Care', monitoro: 'MONITORO', jurimetria: 'Jurimetria' };

function Campos({ u }: { u?: { email: string; nome: string; ativo: boolean; admin: boolean; areas: string[] } }) {
  return (
    <>
      <input name="nome" defaultValue={u?.nome ?? ''} placeholder="Nome" maxLength={80} aria-label="Nome" />
      <div className="admin-marcas">
        <label><input type="checkbox" name="ativo" defaultChecked={u ? u.ativo : true} /> Ativo</label>
        <label><input type="checkbox" name="admin" defaultChecked={u?.admin ?? false} /> Administrador</label>
        {AREAS.map(a => <label key={a}><input type="checkbox" name="areas" value={a} defaultChecked={u?.areas.includes(a) ?? false} /> {NOMES[a]}</label>)}
      </div>
    </>
  );
}

async function Conteudo({ busca }: { busca: Promise<{ ok?: string; erro?: string }> }) {
  await connection();   // sempre em tempo de pedido: quem é, o cadastro e a hora vêm de cada visita
  const eu = await acessoAtual();
  if (!eu?.acesso.admin) redirect('/');
  const { ok, erro } = await busca;
  const lista = await listar(), hist = await historico();
  let nova: { email: string; senha: string } | null = null;
  try { nova = JSON.parse((await cookies()).get(COOKIE_SENHA)?.value ?? 'null'); } catch { /* sem senha para mostrar */ }
  return (
    <main className="admin">
      <h1>Usuários e permissões</h1>
      <p className="nota">Só entra no painel quem está aqui, com “Ativo” ligado. Desativar vale na hora, mesmo para quem já está logado. Cada pessoa entra com e-mail e senha; a senha provisória que você gera é trocada por ela no primeiro acesso.</p>
      {ok && <div className="aviso" role="status">{ok}</div>}
      {erro && <div className="aviso" role="alert">{erro}</div>}
      {nova && <div className="aviso" role="status">Senha provisória de <b>{nova.email}</b>: <code className="admin-senha">{nova.senha}</code><br />Entregue só para ela. Ela precisa trocá-la no primeiro acesso.</div>}

      <section className="cartao">
        <h2>Cadastrar</h2>
        <form action={salvarUsuario}>
          <input name="email" type="email" required placeholder="e-mail da pessoa" maxLength={254} aria-label="E-mail" />
          <Campos />
          <button className="botao" type="submit">Cadastrar e gerar senha provisória</button>
        </form>
      </section>

      {lista.map(u => (
        <section className="cartao" key={u.email}>
          <h2>{u.email} {!u.ativo && <span className="admin-inativo">inativo</span>}</h2>
          <p className="nota">Último acesso: {u.ultimoAcesso ? u.ultimoAcesso.toLocaleString('pt-BR', { timeZone: 'America/Cuiaba' }) : 'nunca'}{u.trocarSenha ? ' · ainda com senha provisória' : ''}{u.bloqueadoAte ? ' · bloqueado por tentativas erradas' : ''}</p>
          <form action={salvarUsuario}>
            <input type="hidden" name="email" value={u.email} />
            <Campos u={u} />
            <button className="botao" type="submit">Salvar</button>
          </form>
          <form action={redefinirUsuario}>
            <input type="hidden" name="email" value={u.email} />
            <button className="admin-remover" type="submit">Gerar nova senha provisória</button>
          </form>
          <form action={removerUsuario}>
            <input type="hidden" name="email" value={u.email} />
            <button className="admin-remover" type="submit">Remover</button>
          </form>
        </section>
      ))}

      <section className="cartao">
        <h2>Últimas mudanças</h2>
        <ul className="admin-hist">
          {hist.map((h, i) => <li key={i}>{h.quando.toLocaleString('pt-BR', { timeZone: 'America/Cuiaba' })} · {h.quem} {h.acao} {h.alvo}</li>)}
          {hist.length === 0 && <li>Nada ainda.</li>}
        </ul>
      </section>
    </main>
  );
}

export default function Admin({ searchParams }: { searchParams: Promise<{ ok?: string; erro?: string }> }) {
  return <Suspense fallback={null}><Conteudo busca={searchParams} /></Suspense>;
}
