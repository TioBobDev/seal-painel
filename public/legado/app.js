// Camada das telas do SEAL no painel web (derivada de servico/iphone_web/app.js do SEAL): os mesmos formatos, ícones e catálogo.
// A diferença: os dados vêm do resumo publicado pelo SEAL (/api/painel), nunca do serviço; e aqui só há leitura.
export const NO_APP = false;
export class SessaoVencida extends Error {}
let RESUMO = null;
export async function api(rota) {
  if (!RESUMO) {
    let r;
    try { r = await fetch('/api/painel', { credentials: 'same-origin', cache: 'no-store' }); }
    catch { throw new Error('Sem contato com o painel. Confira a internet do aparelho.'); }
    if (r.status === 401) throw new SessaoVencida('sessão vencida');
    if (!r.ok) throw new Error('O painel respondeu ' + r.status + '.');
    RESUMO = await r.json();
    setTimeout(() => { RESUMO = null; }, 60000);
  }
  const d = RESUMO.telas && RESUMO.telas[rota];
  if (d == null) throw new Error('Este indicador ainda não foi publicado pelo SEAL.');
  return d;
}
export async function enviar() { throw new Error('O painel é só de leitura.'); }
export const resumoMeta = () => RESUMO;
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ESC[c]);
const N = new Intl.NumberFormat('pt-BR');
export const num = v => N.format(Number(v) || 0);
export const reais = v => 'R$ ' + new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(v) || 0);
export function reaisCurto(v) {
  v = Number(v) || 0;
  const f = (x, s) => `R$ ${x.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} ${s}`;
  if (v >= 1e9) return f(v / 1e9, 'bi');
  if (v >= 1e6) return f(v / 1e6, 'mi');
  if (v >= 1e3) return f(Math.round(v / 1e3), 'mil');
  return reais(v);
}
const ISO = /^(\d{4})-(\d{2})-(\d{2})/;
export const dataCurta = s => { const m = ISO.exec(String(s || '')); return m ? `${m[3]}/${m[2]}` : ''; };
export const dataLonga = s => { const m = ISO.exec(String(s || '')); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
export const hora = s => { const m = /T(\d{2}:\d{2})/.exec(String(s || '')) || /\s(\d{2}:\d{2})/.exec(String(s || '')); return m ? m[1] : ''; };
export function hojeISO() { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); }
export function diasAte(iso) {
  const m = ISO.exec(String(iso || '')); if (!m) return null;
  const a = new Date(hojeISO() + 'T12:00:00'), b = new Date(`${m[1]}-${m[2]}-${m[3]}T12:00:00`);
  return Math.round((b - a) / 864e5);
}
const SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
export function nomeDoDia(iso) {
  const d = diasAte(iso);
  if (d === 0) return 'Hoje'; if (d === -1) return 'Ontem'; if (d === 1) return 'Amanhã';
  const m = ISO.exec(String(iso || '')); if (!m) return '';
  return SEMANA[new Date(`${m[1]}-${m[2]}-${m[3]}T12:00:00`).getDay()].replace(/^./, c => c.toUpperCase());
}
export const plural = (n, um, varios) => `${num(n)} ${Number(n) === 1 ? um : varios}`;
// o nº CNJ com a máscara (NNNNNNN-DD.AAAA.J.TR.OOOO); o que não tem 20 dígitos volta como veio
export function cnj(v) {
  const d = String(v ?? '').replace(/\D/g, '');
  return d.length === 20 ? `${d.slice(0, 7)}-${d.slice(7, 9)}.${d.slice(9, 13)}.${d[13]}.${d.slice(14, 16)}.${d.slice(16)}` : String(v ?? '');
}

// -- ícones (traço, 24×24) --------------------------------------------------------------------------------------
const P = {
  casa: '<path d="M4 10.5 12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5H15v-6H9v6H5.5A1.5 1.5 0 0 1 4 19z"/>',
  radar: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><path d="M12 12 18 6"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
  cadeado: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/><path d="M12 14.5v2.5"/>',
  maleta: '<rect x="3.5" y="7.5" width="17" height="12" rx="2"/><path d="M9 7.5V5.8A1.3 1.3 0 0 1 10.3 4.5h3.4A1.3 1.3 0 0 1 15 5.8v1.7"/><path d="M3.5 12.5h17"/>',
  mais: '<circle cx="5.5" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="18.5" cy="12" r="1.3" fill="currentColor"/>',
  busca: '<circle cx="10.5" cy="10.5" r="6.25"/><path d="m15.2 15.2 4.8 4.8"/>',
  sino: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  martelo: '<path d="m14 5 5 5"/><path d="m12.5 6.5 5 5"/><path d="m11 8 5 5-3 3-5-5z"/><path d="M8.5 13.5 3.5 18.5"/><path d="M13 21h8"/>',
  pasta: '<path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>',
  relogio: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  grafico: '<path d="M4.5 19.5h15"/><rect x="6" y="11" width="3" height="6" rx=".6"/><rect x="10.5" y="7" width="3" height="10" rx=".6"/><rect x="15" y="13" width="3" height="4" rx=".6"/>',
  escudo: '<path d="M12 3.5 19 6v5.5c0 4.3-3 7.8-7 9-4-1.2-7-4.7-7-9V6z"/><path d="m9 12 2 2 4-4"/>',
  selo: '<path d="m12 3 2.2 1.6 2.7-.2.9 2.6 2.3 1.4-.8 2.6.8 2.6-2.3 1.4-.9 2.6-2.7-.2L12 19.4l-2.2-1.6-2.7.2-.9-2.6-2.3-1.4.8-2.6-.8-2.6 2.3-1.4.9-2.6 2.7.2z"/><path d="m9 11.5 2 2 4-4"/>',
  grade: '<rect x="4" y="4" width="7" height="7" rx="1.7"/><rect x="13" y="4" width="7" height="4.5" rx="1.7"/><rect x="13" y="10.5" width="7" height="9.5" rx="1.7"/><rect x="4" y="13" width="7" height="7" rx="1.7"/>',
  ia: '<path d="M12 3.5c.6 3.8 2.7 5.9 6.5 6.5-3.8.6-5.9 2.7-6.5 6.5-.6-3.8-2.7-5.9-6.5-6.5 3.8-.6 5.9-2.7 6.5-6.5z"/><path d="M18.5 15.5c.3 1.6 1 2.3 2.5 2.5-1.5.2-2.2.9-2.5 2.5-.3-1.6-1-2.3-2.5-2.5 1.5-.2 2.2-.9 2.5-2.5z"/>',
  pessoas: '<circle cx="9" cy="8.25" r="3"/><path d="M3.25 19.25c.55-3.35 2.75-5.25 5.75-5.25s5.2 1.9 5.75 5.25"/><circle cx="16.75" cy="9.25" r="2.4"/><path d="M15.6 14.1c2.75-.35 4.75 1.35 5.25 4.4"/>',
  livro: '<path d="M5 4.5h9.5a3 3 0 0 1 3 3V20H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h9.5"/>',
  aspas: '<path d="M5 16.5v-4.6a5 5 0 0 1 5-5h.6v2.7H10a2.3 2.3 0 0 0-2.3 2.3v.3H11v4.3H5z"/><path d="M13 16.5v-4.6a5 5 0 0 1 5-5h.6v2.7H18a2.3 2.3 0 0 0-2.3 2.3v.3H19v4.3h-6z"/>',
  balanca: '<path d="M12 4v16"/><path d="M7 20h10"/><path d="M5 7h14"/><path d="m5 7-2.5 6h5z"/><path d="m19 7-2.5 6h5z"/>',
  baixar: '<path d="M12 3.5v11"/><path d="m7.5 10 4.5 4.5 4.5-4.5"/><path d="M4.5 15.5v2.75a2.25 2.25 0 0 0 2.25 2.25h10.5a2.25 2.25 0 0 0 2.25-2.25V15.5"/>',
  carta: '<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="m4 7 8 6 8-6"/>',
  doc: '<path d="M7 3.5h7l4 4V19a1.5 1.5 0 0 1-1.5 1.5h-9.5A1.5 1.5 0 0 1 5.5 19V5A1.5 1.5 0 0 1 7 3.5z"/><path d="M14 3.5V8h4"/><path d="M8.5 12.5h7M8.5 15.5h5"/>',
  tabela: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M3.5 9.5h17M3.5 14.5h17M9.5 9.5v10"/>',
  nota: '<path d="M12 3.5 19.5 8v8L12 20.5 4.5 16V8z"/><path d="M12 12v8.5M12 12l7.5-4M12 12 4.5 8"/>',
  chave: '<circle cx="8" cy="15" r="3.5"/><path d="m10.5 12.5 8-8"/><path d="m16 7 2.5 2.5"/>',
  saida: '<path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/><path d="M9.5 13.5h7"/><path d="m14 11 2.5 2.5L14 16"/>',
  mapa: '<path d="m9 4.5-5 2v13l5-2 6 2 5-2v-13l-5 2z"/><path d="M9 4.5v13M15 6.5v13"/>',
  calendario: '<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
  iphone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
  bandeja: '<path d="M4 13.5 6.5 5.5h11l2.5 8v5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5z"/><path d="M4 13.5h4.5l1.5 2.5h4l1.5-2.5H20"/>',
};
export const ic = (nome, cls = '') => `<svg viewBox="0 0 24 24" aria-hidden="true"${cls ? ` class="${cls}"` : ''}>${P[nome] || P.doc}</svg>`;

// -- as subprocuradorias: o emblema do painel do Mac (símbolo e área); a cor de cada uma vem do app.css (.sub-<SIGLA>) ------
export const SUBS = [
  ['SGAC', '✒', 'Contratos'], ['SGACI', '◈', 'Controle'], ['SGS', '✚', 'Saúde'], ['SEMA', '❦', 'Meio ambiente'],
  ['SUBSEPLAG', '▦', 'Planejamento'], ['SGF', '¤', 'Fiscal'], ['SUBCONSENSO', '∞', 'Consensualidade'],
  ['SGJ', '⚖', 'Judicial'], ['CPPGE', '✦', 'Colégio'], ['Outras', '…', 'demais'],
];
export const SUB = Object.fromEntries(SUBS.map(([sigla, icone, area]) => [sigla, { sigla, icone, area }]));
export const subCls = s => `sub-${SUB[s] ? s : 'Outras'}`;
export const seloSub = s => `<span class="selo-sub ${subCls(s)}"><i>${(SUB[s] || SUB.Outras).icone}</i>${esc(s || 'Outras')}</span>`;

// -- o catálogo de áreas (Início e Mais) ------------------------------------------------------------------------
// pronto: a área já tem tela no iPhone. As outras aparecem esmaecidas, com "chega em breve".
// atalho: a área não tem tela própria no iPhone — o toque abre o app dela (o do Google, o Obsidian) pelo esquema do app.
export const AREAS = [
  { grupo: 'Prazos e processos', itens: [
    { id: 'monitoro', img: '/icones/monitoro.svg', nome: 'MONITORO', icone: 'radar', cls: 'forte', pronto: true },
    { id: 'pje', img: '/icones/pje.png', nome: 'PJe', icone: 'martelo', pronto: true },
    { id: 'sigadoc', img: '/icones/sigadoc.png', nome: 'SIGADoc', icone: 'mapa', pronto: true },
    { id: 'iomat', img: '/icones/iomat.png', nome: 'IOMAT', icone: 'doc', pronto: true },
    { id: 'contador', nome: 'Contador', icone: 'relogio', pronto: true },
    { id: 'jurimetria', nome: 'Jurimetria', icone: 'grafico', pronto: true },
  ] },
  { grupo: 'Saúde', itens: [
    { id: 'caixa', nome: 'Caixa da UNIJUR', icone: 'bandeja', cls: 'forte', pronto: true },   // (28/11/2026) 📥 a caixa do SIGADoc, triada
    { id: 'bloqueometro', img: '/icones/bloqueometro.png', nome: 'Bloqueômetro', icone: 'cadeado', cls: 'ambar', pronto: true },
    { id: 'homecare', img: '/icones/homecare.svg', nome: 'Home Care', icone: 'casa', pronto: true },
    { id: 'cdsp', img: '/icones/cdsp.svg', nome: 'CDSP', icone: 'grafico', pronto: true },
    { id: 'mapa', img: '/icones/mapa.svg', nome: 'Mapa', icone: 'mapa', pronto: true },
    { id: 'homologo', img: '/icones/homologo.svg', nome: 'Homologo', icone: 'selo', pronto: true },
    { id: 'assinados', nome: 'Assinados', icone: 'escudo', pronto: true },
  ] },
  { grupo: 'Trabalho', itens: [
    { id: 'work', img: '/icones/work-desk.svg', nome: 'Work Desk', icone: 'maleta', pronto: true },
    { id: 'ia', img: '/icones/ia-gesto-organico.svg', nome: 'AI Desk', icone: 'ia', cls: 'ia', pronto: true },
    { id: 'equipe', nome: 'Equipe', icone: 'pessoas', pronto: true },
  ] },
  { grupo: 'Pesquisa', itens: [
    { id: 'acervo', nome: 'Acervo', icone: 'busca', pronto: true },
    { id: 'trechos', nome: 'Trechos', icone: 'aspas', pronto: true },
    { id: 'normas', nome: 'Normas', icone: 'balanca', pronto: true },
    { id: 'buscar', nome: 'Buscar e baixar', icone: 'baixar', pronto: true },
  ] },
  { grupo: 'Google e notas', itens: [
    { id: 'gmail', img: '/icones/gmail.png', nome: 'Gmail', icone: 'carta', pronto: true, atalho: 'googlegmail://', app: 'Gmail',
      nota: 'No Mac, quem lê o Gmail é o Chrome, com a sua sessão Google: o serviço do SEAL não guarda e-mail, e a chave do leitor não vem ao iPhone. Aqui, o app Gmail abre a mesma caixa.' },
    { id: 'instagram', img: '/icones/instagram.svg', nome: 'Instagram', icone: 'carta', pronto: true, atalho: 'instagram://', app: 'Instagram',
      nota: 'No Mac, quem lê o Instagram é o serviço do Studio (aba Instagram), com a sessão no Chaves de lá: ela não vem ao iPhone. Aqui, o app Instagram abre a mesma caixa.' },
    { id: 'docs', img: '/icones/docs-google.png', nome: 'Docs', icone: 'doc', pronto: true, atalho: 'googledocs://', app: 'Google Docs' },
    { id: 'sheets', img: '/icones/sheets.png', nome: 'Sheets', icone: 'tabela', pronto: true, atalho: 'googlesheets://', app: 'Google Sheets' },
    { id: 'obsidian', img: '/icones/obsidian.png', nome: 'Obsidian', icone: 'nota', pronto: true, atalho: 'obsidian://', app: 'Obsidian' },
  ] },
];
export const AREA = Object.fromEntries(AREAS.flatMap(g => g.itens).map(a => [a.id, a]));
// (0.330.0) a identidade do dock do Mac: cada área no seu ladrilho (a cor em .lad-<id> no app.css), com o ícone do sistema
// quando ele existe (icones/, cópias de extensao/icones) e o traço branco nas outras
export const ladrilho = (a, cls = '') => `<span class="lad lad-${esc(a.id)}${cls ? ' ' + cls : ''}" aria-hidden="true">${a.img ? `<img src="${esc(a.img)}" alt="">` : ic(a.icone)}</span>`;
export const destinoArea = a => a.atalho || `#/${a.id}`;  // o ladrilho e a linha de cada área levam aqui
export function topoArea({ nome, icone, sub = '', voltar = '/painel', rotulo = 'Painel', extra = '' }) {
  return `<header class="topo"><div class="topo-linha"><a class="voltar escuro" href="${esc(voltar)}">${esc(rotulo)}</a></div>
    <div class="topo-linha"><h1>${ic(icone)}${esc(nome)}</h1></div>${sub ? `<div class="sub-topo"><span>${sub}</span></div>` : ''}${extra}</header>`;
}
export function carregando() { return '<div class="carregando" role="status"><i></i><span class="vh">Carregando…</span></div>'; }
export function falha(e) {
  if (e instanceof SessaoVencida) return '<div class="vazio"><b>Sessão vencida</b>Entre de novo.</div>';
  return `<div class="vazio"><b>Não deu para carregar</b>${esc(e?.message || e)}<br><br><button class="botao sec" data-acao="recarregar">Tentar de novo</button></div>`;
}
