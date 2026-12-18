'use client';
// Instalar o Painel SEAL no celular, do jeito mais simples possível:
//  - uma faixa avisa assim que a página abre (Android e iPhone); "Instalar" abre o pop-up oficial quando o aparelho oferece,
//    ou o passo a passo ilustrado quando não oferece (iPhone nunca oferece; Android só oferece em https);
//  - o botão "Instalar no celular" do Início reabre o mesmo passo a passo a qualquer hora (evento 'painel:instalar');
//  - se a pessoa dispensar a faixa, ela só volta depois de 3 dias; se o app já está instalado, nada aparece.
import { useEffect, useState } from 'react';

type EventoInstalar = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };
type Plataforma = 'ios' | 'android' | 'outra';
const CHAVE = 'painel-instalar-dispensado';
const TRES_DIAS = 3 * 24 * 60 * 60 * 1000;

const jaInstalado = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
const dispensado = () => {
  try { return Date.now() - Number(localStorage.getItem(CHAVE) || 0) < TRES_DIAS; } catch { return false; }
};
function plataforma(): Plataforma {
  const ua = navigator.userAgent;
  if (/iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';   // iPad novo se apresenta como Mac
  if (/android/i.test(ua)) return 'android';
  return 'outra';
}

const Compartilhar = () => (
  <svg className="instalar-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3.5M8 7l4-4 4 4M6 11H5.5A1.5 1.5 0 0 0 4 12.5v6A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5v-6a1.5 1.5 0 0 0-1.5-1.5H18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
const Mais = () => (
  <svg className="instalar-ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M12 8v8M8 12h8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
);
const Pontos = () => (
  <svg className="instalar-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5.5" r="1.8" fill="currentColor" /><circle cx="12" cy="12" r="1.8" fill="currentColor" /><circle cx="12" cy="18.5" r="1.8" fill="currentColor" /></svg>
);

function Passos({ plat }: { plat: Plataforma }) {
  if (plat === 'ios') return (
    <ol className="instalar-passos">
      <li><Compartilhar /><span>Toque no botão <b>Compartilhar</b> (o quadrado com uma seta para cima), na barra do Safari. Se não o vir, toque em <b>⋯</b> primeiro.</span></li>
      <li><Mais /><span>Role a lista e toque em <b>Adicionar à Tela de Início</b>.</span></li>
      <li><span className="instalar-n">3</span><span>Toque em <b>Adicionar</b>, no canto de cima. O ícone do <b>SEAL</b> aparece na sua tela.</span></li>
    </ol>
  );
  if (plat === 'android') return (
    <ol className="instalar-passos">
      <li><Pontos /><span>Toque nos <b>três pontinhos</b> do Chrome, no canto de cima.</span></li>
      <li><Mais /><span>Toque em <b>Instalar aplicativo</b> (ou <b>Adicionar à tela inicial</b>).</span></li>
      <li><span className="instalar-n">3</span><span>Toque em <b>Instalar</b>. O ícone do <b>SEAL</b> aparece na sua tela.</span></li>
    </ol>
  );
  return (
    <p className="instalar-outra">No computador, procure o ícone de <b>instalar</b> no fim da barra de endereço do navegador, ou o menu <b>⋮</b> → <b>Instalar Painel SEAL</b>. No celular, abra este endereço pelo próprio celular.</p>
  );
}

export default function InstalarPwa() {
  const [evento, setEvento] = useState<EventoInstalar | null>(null);
  const [plat, setPlat] = useState<Plataforma>('outra');
  const [faixa, setFaixa] = useState(false);
  const [passos, setPassos] = useState(false);

  useEffect(() => {
    if (jaInstalado()) return;
    const p = plataforma();
    const t0 = setTimeout(() => setPlat(p), 0);
    if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('/sw.js').catch(() => { /* sem service worker, sem instalação */ });
    const aoOferecer = (e: Event) => { e.preventDefault(); setEvento(e as EventoInstalar); };
    const aoInstalar = () => { setFaixa(false); setPassos(false); };
    const aoPedir = () => { if (!jaInstalado()) setPassos(true); };   // o botão "Instalar no celular" do Início
    window.addEventListener('beforeinstallprompt', aoOferecer);
    window.addEventListener('appinstalled', aoInstalar);
    window.addEventListener('painel:instalar', aoPedir);
    // no celular a faixa aparece um instante depois de a página abrir
    const t = p !== 'outra' && !dispensado() ? setTimeout(() => setFaixa(true), 1500) : undefined;
    return () => {
      clearTimeout(t0); clearTimeout(t);
      window.removeEventListener('beforeinstallprompt', aoOferecer);
      window.removeEventListener('appinstalled', aoInstalar);
      window.removeEventListener('painel:instalar', aoPedir);
    };
  }, []);

  const dispensar = () => { try { localStorage.setItem(CHAVE, String(Date.now())); } catch { /* sem armazenamento */ } setFaixa(false); };
  // com o pop-up oficial disponível, abre ele; senão, mostra o passo a passo
  const instalar = async () => {
    if (evento) {
      setFaixa(false); setPassos(false);
      await evento.prompt();
      await evento.userChoice.catch(() => null);
      setEvento(null);
    } else { setFaixa(false); setPassos(true); }
  };

  return (
    <>
      {faixa && !passos && (
        <div className="instalar" role="dialog" aria-label="Instalar o Painel SEAL">
          <div className="instalar-texto">
            <strong>Instalar o Painel SEAL?</strong>
            <span>Abre direto da tela do celular, como um aplicativo.</span>
          </div>
          <div className="instalar-botoes">
            <button type="button" className="instalar-sim" onClick={instalar}>{evento ? 'Instalar' : 'Como instalar'}</button>
            <button type="button" className="instalar-nao" onClick={dispensar}>Agora não</button>
          </div>
        </div>
      )}
      {passos && (
        <div className="instalar-fundo" onClick={() => setPassos(false)}>
          <div className="instalar-folha" role="dialog" aria-modal="true" aria-label="Como instalar o Painel SEAL" onClick={e => e.stopPropagation()}>
            <strong>Instalar o Painel SEAL</strong>
            {evento && <button type="button" className="instalar-sim grande" onClick={instalar}>Instalar agora</button>}
            {!evento && <Passos plat={plat} />}
            <button type="button" className="instalar-fechar" onClick={() => setPassos(false)}>Entendi</button>
          </div>
        </div>
      )}
    </>
  );
}
