'use client';
// Campo de senha com o botão "Mostrar/Ocultar", para a pessoa conferir o que digitou. Começa sempre oculto.
import { useState } from 'react';

type Props = { name: string; rotulo: string; autoComplete: string; minLength?: number };

export default function CampoSenha({ name, rotulo, autoComplete, minLength }: Props) {
  const [mostrar, setMostrar] = useState(false);
  return (
    <label>
      {rotulo}
      <span className="campo-senha">
        <input name={name} type={mostrar ? 'text' : 'password'} required autoComplete={autoComplete} minLength={minLength} maxLength={128}
          autoCapitalize="none" autoCorrect="off" spellCheck={false} />
        <button type="button" className="campo-senha-olho" onClick={() => setMostrar(m => !m)} aria-pressed={mostrar}
          aria-label={mostrar ? `Ocultar ${rotulo.toLowerCase()}` : `Mostrar ${rotulo.toLowerCase()}`}>
          {mostrar ? 'Ocultar' : 'Mostrar'}
        </button>
      </span>
    </label>
  );
}
