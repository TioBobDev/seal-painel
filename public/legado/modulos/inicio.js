// Início no painel web: SÓ OS NÚMEROS DO DIA, uma seção por área (o servidor entrega a seção só a quem tem a área).
// Nada de placar de assinados, equipe ou lista: o painel não recebe nome de pessoa nem número de processo.
// Dados: api('inicio'), o resumo que o SEAL publica.
import { api, esc, num, reaisCurto, carregando, falha, plural, ladrilho, AREA } from '../app.js';

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const DIAS = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];

function topo(online) {
  const d = new Date();
  return `<header class="topo"><div class="topo-linha"><span class="marca">SEAL</span>
    <span class="pilula-mac"><i class="ponto${online ? '' : ' off'}"></i>${online ? 'dados do SEAL' : 'sem dados'}</span></div>
    <div class="sub-topo"><span>${DIAS[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]}</span><span class="mono" id="hora-ini"></span></div></header>`;
}

function kpi({ rot, cor, n, unidade, pe, href, medio }) {
  return `<a class="cartao toque kpi ${cor}" href="${href}"><div class="rot"><span>${rot}</span><i class="ponto"></i></div>
    <div class="num${medio ? ' medio' : ''}">${n}${unidade ? `<small>${unidade}</small>` : ''}</div><div class="pe">${pe || ''}</div></a>`;
}

const sem = (rot, cor, href) => kpi({ rot, cor, href, n: '—', unidade: 'sem dados', pe: '<span class="etq">ainda não publicado</span>' });

function cartaoMonitoro(m) {
  if (!m) return sem('Prazos', 'c-coral', '/painel/monitoro');
  return kpi({ rot: 'Prazos', cor: 'c-coral', href: '/painel/monitoro', n: num(m.intimacoes_vencem_hoje || 0), unidade: 'vencem hoje',
    pe: `<span class="etq coral">${plural(m.intimacoes_vencidas || 0, 'vencida', 'vencidas')}</span> <span class="etq">${num(m.intimacoes_pendentes || 0)} na fila</span>` });
}
function cartaoBloqueios(b) {
  if (!b) return sem('Bloqueios', 'c-ambar', '/painel/bloqueometro');
  const q = b.hoje_qtd || 0;
  return kpi({ rot: 'Bloqueios', cor: 'c-ambar', href: '/painel/bloqueometro', medio: true, n: q ? esc(reaisCurto((b.hoje_valor || 0) / 100)) : '0',
    unidade: q ? 'hoje' : 'hoje · nenhum',
    pe: `<span class="etq ambar">${plural(q, 'ordem', 'ordens')}</span>${b.alertas_altos ? ` <span class="etq coral">${plural(b.alertas_altos, 'alerta', 'alertas')}</span>` : ''}` });
}
function cartaoHomecare(h) {
  if (!h) return sem('Home Care', 'c-agua', '/painel/homecare');
  return kpi({ rot: 'Home Care', cor: 'c-agua', href: '/painel/homecare', n: num(h.agora || 0), unidade: 'pedem providência',
    pe: `<span class="etq agua">${plural(h.ativos || 0, 'ativo', 'ativos')}</span>` });
}

// Por enquanto os cartões de números ficam ocultos: o Início mostra só os ícones das áreas. Para voltar, troque para true.
const MOSTRAR_CARTOES = false;

const CARTOES = [['monitoro', cartaoMonitoro], ['bloqueometro', cartaoBloqueios], ['homecare', cartaoHomecare]];
const ATALHOS = ['bloqueometro', 'homecare', 'monitoro', 'jurimetria'];

// "Instalar no celular": só em celular/tablet e só se o app ainda não está instalado; o componente InstalarPwa abre o passo a passo
function botaoInstalar() {
  const instalado = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const celular = /iphone|ipad|ipod|android/i.test(navigator.userAgent) || (/macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  return celular && !instalado ? '<button type="button" class="instalar-aviso" data-acao="instalar-app">Instalar no celular</button>' : '';
}

export async function abrir(tela, _partes, vivo) {
  tela.innerHTML = topo(true) + `<main>${carregando()}</main>`;
  // as áreas que esta pessoa pode ver (o servidor confere de novo em cada pedido); os cartões de números são opcionais
  let eu;
  try { const r = await fetch('/api/eu', { credentials: 'same-origin', cache: 'no-store' }); if (!r.ok) throw new Error('O painel respondeu ' + r.status + '.'); eu = await r.json(); }
  catch (e) { if (vivo()) tela.innerHTML = topo(false) + `<main>${falha(e)}</main>`; return; }
  const permitidas = new Set(eu.areas || []);
  let d = {};
  if (MOSTRAR_CARTOES) { try { d = await api('inicio'); } catch { d = {}; } }
  if (!vivo()) return;
  // a seção de uma área só vem para quem tem a área: "sem a chave" = sem permissão (some); "null" = a área ainda não publicou
  const cartoes = !MOSTRAR_CARTOES ? [] : CARTOES.filter(([area]) => area in d).map(([area, f]) => f(d[area]));
  const atalhos = ATALHOS.filter(a => permitidas.has(a) && AREA[a]).map(a =>
    `<a class="modulo" href="/painel/${a}">${ladrilho(AREA[a], 'ic')}${esc(AREA[a].nome)}</a>`).join('');
  tela.innerHTML = topo(true) + `<main>
    ${cartoes.length ? `<div class="secao"><h2>Hoje</h2></div><div class="grade2">${cartoes.join('')}</div>` : ''}
    ${atalhos ? `<div class="secao"><h2 class="grande">Áreas</h2></div><div class="modulos">${atalhos}</div>${botaoInstalar()}`
      : '<div class="vazio"><b>Nada para mostrar</b>Você ainda não tem acesso a nenhuma área.</div>'}</main>`;
  tela.querySelector('[data-acao="instalar-app"]')?.addEventListener('click', () => window.dispatchEvent(new Event('painel:instalar')));
  const h = tela.querySelector('#hora-ini');
  if (h) h.textContent = 'atualizado ' + new Date().toTimeString().slice(0, 5);
}
