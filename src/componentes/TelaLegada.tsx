'use client';
// Monta uma tela de indicadores do SEAL (public/legado/modulos/<área>.js): o mesmo desenho do SEAL, sem mexer no layout.
import { useEffect, useRef } from 'react';

export default function TelaLegada({ area }: { area: string }) {
  const alvo = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = alvo.current;
    if (!el) return;
    let vivo = true;
    const url = `/legado/modulos/${area}.js`;
    (async () => {
      try {
        const modulo = await import(/* webpackIgnore: true */ url);
        if (vivo) await modulo.abrir(el, [], () => vivo);
      } catch (e) {
        if (vivo) el.innerHTML = `<main><div class="vazio"><b>Não deu para carregar</b>${String((e as Error)?.message || e)}</div></main>`;
      }
    })();
    return () => { vivo = false; el.innerHTML = ''; };
  }, [area]);

  return <div id="tela" ref={alvo} aria-live="polite" />;
}
