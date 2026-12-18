'use server';
// Ações do cadastro. Cada uma confere de novo, no servidor, que quem pede é administrador ativo.
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { acessoAtual } from '@/lib/auth-servidor';
import { cookieSeguro } from '@/lib/sessao';
import { redefinirSenha, remover, salvar } from '@/lib/usuarios';
import { COOKIE_SENHA } from './constantes';


async function admin() {
  const eu = await acessoAtual();
  if (!eu?.acesso.admin) redirect('/');
  return eu;
}
const fim = (msg: string, erro = false): never => {
  revalidatePath('/admin');
  redirect(`/admin?${erro ? 'erro' : 'ok'}=${encodeURIComponent(msg)}`);
};
// a senha provisória aparece UMA vez, na tela do administrador: vai num cookie de 30 s (só /admin, httpOnly), nunca na URL
async function mostrarUmaVez(email: string, senha: string) {
  (await cookies()).set(COOKIE_SENHA, JSON.stringify({ email, senha }), { httpOnly: true, sameSite: 'strict', secure: cookieSeguro(), path: '/admin', maxAge: 30 });
}

export async function salvarUsuario(f: FormData) {
  const eu = await admin();
  const r = await salvar(eu.email, {
    email: String(f.get('email') ?? ''), nome: String(f.get('nome') ?? ''),
    ativo: f.get('ativo') === 'on', admin: f.get('admin') === 'on', areas: f.getAll('areas').map(String),
  });
  if (!r.ok) return fim(r.erro, true);
  if (r.provisoria) { await mostrarUmaVez(String(f.get('email')).trim().toLowerCase(), r.provisoria); return fim('Cadastrado. Anote a senha provisória abaixo: ela não aparece de novo.'); }
  return fim('Salvo.');
}

export async function redefinirUsuario(f: FormData) {
  const eu = await admin();
  const email = String(f.get('email') ?? '');
  const r = await redefinirSenha(eu.email, email);
  if (!r.ok) return fim(r.erro, true);
  await mostrarUmaVez(email.trim().toLowerCase(), r.provisoria);
  return fim('Nova senha provisória gerada. Anote abaixo: ela não aparece de novo.');
}

export async function removerUsuario(f: FormData) {
  const eu = await admin();
  const r = await remover(eu.email, String(f.get('email') ?? ''));
  return r.ok ? fim('Removido.') : fim(r.erro, true);
}
