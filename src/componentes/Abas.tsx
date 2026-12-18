'use client';
// A barra de abas de baixo (a mesma do SEAL no celular): uma aba por tela já portada, e o "Sair".
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

// A barra tem só Início, Usuários (admin) e Sair; as áreas abrem pelos ícones do Início.
const ABAS = [
  { id: 'inicio', nome: 'Início', img: '' },
];

type Eu = { admin: boolean; areas: string[] };

export default function Abas() {
  const caminho = usePathname();
  const [eu, setEu] = useState<Eu | null>(null);
  // mostra só as áreas que esta pessoa pode ver (o servidor confere de novo em cada pedido)
  useEffect(() => {
    if (caminho.startsWith('/entrar')) return;
    fetch('/api/eu', { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).then(setEu).catch(() => setEu(null));
  }, [caminho.startsWith('/entrar')]);  // eslint-disable-line react-hooks/exhaustive-deps
  if (caminho.startsWith('/entrar')) return null;
  const atual = caminho.split('/')[2];
  return (
    <nav className="abas" aria-label="Seções do painel">
      {ABAS.filter(a => a.id === 'inicio' || !eu || eu.areas.includes(a.id)).map(a => (
        <Link key={a.id} href={`/painel/${a.id}`} className={a.id === atual ? 'ativa' : ''} aria-current={a.id === atual ? 'page' : undefined}>
          <span className={`lad lad-${a.id}`} aria-hidden="true">{a.img ? <img src={a.img} alt="" /> : '🏠'}</span>
          <span>{a.nome}</span>
        </Link>
      ))}
      {eu?.admin && (
        <Link href="/admin" className={caminho.startsWith('/admin') ? 'ativa' : ''}>
          <span className="lad" aria-hidden="true">👥</span><span>Usuários</span>
        </Link>
      )}
      <form action="/api/auth/sair" method="post" style={{ display: 'contents' }}>
        <button type="submit" aria-label="Sair do painel"><span className="lad" aria-hidden="true">⎋</span><span>Sair</span></button>
      </form>
    </nav>
  );
}
