// Home Care no iPhone: o painel do Mac (aba 🏠) em versão de celular, como o Bloqueômetro, em três abas:
//   Visão — o custo por dia (o contador do painel), os números, o mapa de MT com uma bolha por município de residência
//           (pacientes, custo por dia, a baixa em 5 anos ou os bloqueios), o custo por ano, de quem é a conta e as empresas;
//   Atenção — as três faixas do painel (Agora, Esta semana, Acompanhar); cada item abre a Lista já filtrada;
//   Lista — os processos, com os filtros rápidos e a busca pelo nº; o toque abre a ficha (#/homecare/processo/<nº>): os
//           registros da planilha, os prazos do MONITORO, a linha do tempo, os bloqueios e a Consulta Processual do TJMT.
// O desenho de MT é o do Bloqueômetro (bloqueometro-mt.js, 142 municípios do IBGE), pedido ao Mac uma vez: nada é redesenhado
// aqui. Valores em REAIS (o Home Care não usa centavos). A página não aceita estilo escrito no HTML: o que depende do dado vai
// em atributo do SVG ou pelo CSSOM. Nome, CPF e cartão SUS nunca chegam: o paciente é o processo.
import { api, esc, num, dataCurta, dataLonga, diasAte, carregando, falha, plural, ladrilho, AREA, ic, cnj } from '../app.js';

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const reais = v => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const curto = v => {
  const a = Math.abs(Number(v) || 0), s = v < 0 ? '−' : '';
  if (a >= 1e9) return `${s}R$ ${(a / 1e9).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} bi`;
  if (a >= 1e6) return `${s}R$ ${(a / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi`;
  if (a >= 1e3) return `${s}R$ ${(a / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 0 })} mil`;
  return `${s}R$ ${a.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}`;
};
const inteiro = v => `R$ ${Math.round(Number(v) || 0).toLocaleString('pt-BR')}`;  // a diária de um paciente: sem centavos, sem arredondar a mil
const f1 = x => Math.round(x * 10) / 10;

// PAINEL WEB: só os totais (nada de lista de processos nem ficha de paciente); por isso não há a aba Lista
const ABAS = [['visao', 'Visão'], ['atencao', 'Atenção']];
const FAIXAS = [['agora', 'Agora', 'coral'], ['semana', 'Esta semana', 'ambar'], ['acompanhar', 'Acompanhar', '']];
// as cores das bolhas são as do Bloqueômetro (bq-bolha, bq-bolha.m-qtd, bq-bolha.sobe): o valor em teal, a baixa em âmbar, os bloqueios em vermelho
const COR_BOLHA = { pacientes: '', dia: '', baixa: 'm-qtd', bloqueios: 'sobe' };
const MODOS = { pacientes: ['Pacientes', x => x.pacientes, x => plural(x.pacientes, 'paciente', 'pacientes')],
  dia: ['Custo por dia', x => x.dia, x => `${curto(x.dia)} por dia`],
  baixa: ['Baixa (5 anos)', x => x.baixa5, x => `${curto(x.baixa5)} de baixa complexidade em 5 anos`],
  bloqueios: ['Bloqueios', x => x.bloqueios_valor, x => `${plural(x.bloqueios, 'bloqueio', 'bloqueios')} · ${curto(x.bloqueios_valor)}`] };
// os filtros rápidos da Lista (as mesmas marcas da lista do painel)
const RAPIDOS = [['', 'Todos'], ['prazo', 'Prazo no MONITORO'], ['alta', 'Alta indicada'], ['bloqueio', 'Com bloqueio'],
  ['acima', 'Acima do preço'], ['obito', 'Óbito']];
const ORDENS = [['dia', 'maior diária'], ['prazo', 'prazo mais próximo'], ['espera', 'maior espera da alta'], ['bloqueios', 'maior valor bloqueado']];

const E = { aba: 'visao', modo: 'pacientes', mun: '', filtro: {}, rapido: '', rotulo: '', q: '', ordem: 'dia', pagina: 1 };
let D = null, MAPA = null, L = null;

const cartao = (tit, corpo, { sub = '', extra = '', id = '' } = {}) =>
  `<section class="cartao bq-cartao"${id ? ` id="${id}"` : ''}><div class="bq-cab"><h3>${tit}</h3>${sub ? `<small>${sub}</small>` : ''}</div>${extra}${corpo}</section>`;
const pilulas = (nome, atual, opcoes) => `<div class="bq-pilulas" role="group">${opcoes.map(([v, rot]) =>
  `<button type="button" class="bq-pil${v === atual ? ' ativa' : ''}" data-hc-${nome}="${esc(v)}" aria-pressed="${v === atual}">${esc(rot)}</button>`).join('')}</div>`;
const rotLeitura = d => {
  const q = d?.leitura?.quando || '';
  return q ? `SES · lida em ${dataCurta(q)}${/T\d{2}:\d{2}/.test(q) ? `, ${q.slice(11, 13)}h${q.slice(14, 16)}` : ''}` : 'planilha da SES ainda não lida';
};
const fonte = d => `<p class="bq-fonte">Fonte: ${esc(rotLeitura(d))} · custo pela diária vigente × dias de atendimento (estimativa)</p>`;

// -- Visão ---------------------------------------------------------------------------------------------------------------
function heroi(d) {
  // o impacto do dia em destaque, num cartão escuro: o número que decide primeiro (os dados são os do painel)
  const n = d.numeros || {};
  const valor = (n.dia || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `<section class="hc-hero" aria-label="Impacto orçamentário diário">
    <div class="hc-hero-rot"><span>impacto orçamentário diário</span></div>
    <div class="hc-hero-valor"><span class="hc-hero-cur">R$</span>${valor}<span class="hc-hero-un">/dia</span></div>
    <div class="hc-hero-linha"><span><b>${num(n.ativos || 0)}</b> pacientes</span><span><b>${num(n.municipios || 0)}</b> municípios</span><span><b>${esc(curto(n.ano))}</b> por ano</span></div>
  </section>`;
}
function mapaSvg(d) {
  if (!MAPA) return '<div class="bq-mapa-espera">Carregando o mapa de MT…</div>';
  const [, medida, texto] = MODOS[E.modo];
  const sede = Object.fromEntries((MAPA.municipios || []).map(m => [m.c, m]));
  const pontos = (d.mapa || []).filter(x => sede[x.c] && medida(x) > 0).map(x => ({ ...x, m: sede[x.c] }));
  const max = Math.max(1, ...pontos.map(medida)), raio = x => 2.5 + 20 * Math.sqrt(medida(x) / max);
  const com = new Set(pontos.map(p => p.c));
  const base = MAPA.municipios.map(m => `<path d="${m.d}" class="bq-mun${com.has(m.c) ? ' sede' : ''}"/>`).join('');
  const ord = [...pontos].sort((a, b) => medida(b) - medida(a));
  const bolhas = ord.slice().reverse().map(p => `<circle cx="${p.m.x}" cy="${p.m.y}" r="${f1(raio(p))}" class="bq-bolha ${COR_BOLHA[E.modo]}${p.c === E.mun ? ' sel' : ''}" data-hc-mun="${esc(p.c)}"/>`).join('');
  const postos = [];  // os nomes dos maiores, sem encavalar
  const nomes = ord.slice(0, 5).map(p => {
    const x = p.m.x + raio(p) + 3, w = p.n.length * 6.2;
    let y = p.m.y + 4;
    while (postos.some(q => Math.abs(q.y - y) < 12 && x < q.x + q.w && q.x < x + w)) y += 12;
    postos.push({ x, y, w });
    return `<text x="${f1(x)}" y="${f1(y)}" class="bq-mapa-n">${esc(p.n)}</text>`;
  }).join('');
  const sel = pontos.find(p => p.c === E.mun);
  return `<svg viewBox="0 0 ${MAPA.w} ${MAPA.h}" class="bq-mapa" role="img" aria-label="Mapa de Mato Grosso: home care por município de residência (${esc(MODOS[E.modo][0])})">${base}${bolhas}${nomes}</svg>
    <div class="bq-dica" aria-live="polite">${sel ? `<b>${esc(sel.n)}</b>: ${esc(texto(sel))}${E.modo !== 'pacientes' ? ` · ${plural(sel.pacientes, 'paciente', 'pacientes')}` : ''}` : `Toque numa bolha. ${plural(pontos.length, 'município', 'municípios')} no mapa.`}</div>`;
}
function providencia(d) {
  // o que pede providência agora: os itens "Agora" da Atenção, com os mesmos números; "Ver" leva à Lista já filtrada
  const ag = (d.atencao || []).filter(i => i.faixa === 'agora');
  const cabeca = `<div class="secao"><h2>Pede providência</h2><small>${ag.length ? plural(ag.length, 'item', 'itens') : 'nada agora'}</small></div>`;
  if (!ag.length) return `${cabeca}<div class="cartao hc-vazio">Nenhum prazo, óbito ou bloqueio novo pedindo providência agora.</div>`;
  return `${cabeca}<div class="lista">${ag.map(i => `<div class="linha hc-acao">
    <span class="tx"><b>${esc(i.titulo)}</b><small>${esc(i.detalhe || '')}</small></span>
    <span class="hc-acao-dir"><span class="etq coral">${num(i.qtd)} ${esc(i.unidade || '')}</span></span></div>`).join('')}</div>`;
}

function baixaRanking(d) {
  // a baixa por município em barras, pelo valor de 5 anos (o mesmo número da conta, sem recalcular)
  const c = d.conta || {}, top = (c.municipios || []).slice(0, 5);
  if (!top.length) return '';
  const max = Math.max(1, ...top.map(x => x.v5 || 0));
  const soma = top.reduce((s, x) => s + (x.v5 || 0), 0);
  const resto = Math.max(0, (c.baixa?.v5 || 0) - soma);
  const demais = (c.baixa?.municipios || 0) - top.length;
  const linhas = top.map((x, k) => `<div class="hc-rank">
    <div class="hc-rank-topo"><span><b>${k + 1}</b> ${esc(x.nome)} <small>${plural(x.pacientes || 0, 'paciente', 'pacientes')}</small></span><b class="mono">${esc(curto(x.v5))}</b></div>
    <div class="bq-trilho"><i data-hc-w="${f1(100 * (x.v5 || 0) / max)}"></i></div></div>`).join('');
  return cartao('Baixa por município', `${linhas}${demais > 0 ? `<p class="bq-nota">Os demais ${plural(demais, 'município', 'municípios')} somam ${esc(curto(resto))}, em 5 anos.</p>` : ''}`, { sub: 'em 5 anos · a parte de cada município' });
}

function dispersao(d) {
  // o polo (Cuiabá e Várzea Grande) e o que fica fora dele, pelos pacientes de cada município (dados do mapa)
  const m = d.mapa || [];
  const polos = ['Cuiabá', 'Várzea Grande'];
  const total = m.reduce((s, x) => s + (x.pacientes || 0), 0);
  const polo = m.filter(x => polos.includes(x.n)).reduce((s, x) => s + (x.pacientes || 0), 0);
  const fora = m.filter(x => (x.pacientes || 0) > 0 && !polos.includes(x.n));
  const pct = total ? Math.round(100 * polo / total) : 0;
  return `<div class="hc-disp">
    <div><small>polo Cuiabá e Várzea Grande</small><b>${pct}%</b><span>${plural(polo, 'paciente', 'pacientes')}</span></div>
    <div><small>fora do polo</small><b>${num(total - polo)}</b><span>em ${plural(fora.length, 'município', 'municípios')}</span></div></div>`;
}

function custoAno(d) {
  const s = d.custo_ano || [];
  if (!s.length) return '';
  const W = 340, H = 150, L0 = 8, R = 8, T = 18, B = 20;
  const valor = x => (x.parcial ? x.projecao || x.valor : x.valor);
  const max = Math.max(1, ...s.map(valor)), bw = (W - L0 - R) / s.length, y = v => T + (H - T - B) * (1 - v / max);
  const barras = s.map((x, k) => {
    const cx = L0 + k * bw;
    const proj = x.parcial && x.projecao ? `<rect x="${f1(cx + bw * 0.18)}" y="${f1(y(x.projecao))}" width="${f1(bw * 0.64)}" height="${f1(y(x.valor) - y(x.projecao))}" class="hc-proj"/>` : '';
    return `${proj}<rect x="${f1(cx + bw * 0.18)}" y="${f1(y(x.valor))}" width="${f1(bw * 0.64)}" height="${f1(Math.max(0.5, H - B - y(x.valor)))}" class="hc-barra${x.parcial ? ' parcial' : ''}"/>
      <text x="${f1(cx + bw / 2)}" y="${f1(y(valor(x)) - 4)}" class="bq-svg-rot" text-anchor="middle">${esc(curto(valor(x)).replace('R$ ', ''))}${x.parcial && x.projecao ? '*' : ''}</text>
      <text x="${f1(cx + bw / 2)}" y="${H - 6}" class="bq-svg-eixo" text-anchor="middle">${x.ano}</text>`;
  }).join('');
  const ult = s[s.length - 1];
  return cartao('Custo por ano', `<svg viewBox="0 0 ${W} ${H}" class="bq-svg" role="img" aria-label="Custo do home care por ano">${barras}</svg>
    ${ult?.parcial && ult.projecao ? `<p class="bq-nota">* ${ult.ano}: ${esc(curto(ult.valor))} até hoje e ${esc(curto(ult.projecao))} até dezembro, com os de hoje seguindo.</p>` : ''}`,
  { sub: 'pela diária vigente × dias de atendimento' });
}
function conta(d) {
  const c = d.conta || {}, b = c.baixa || {}, k = c.cascata || {};
  if (!k.total) return '';
  const degrau = (rot, v, cls, qtd) => `<div class="linha"><span class="tx"><b>${esc(rot)}</b>${qtd ? `<small>${esc(qtd)}</small>` : ''}</span><span class="dir mono ${cls}">${esc(v)}</span></div>`;
  return cartao('De quem é a conta', `<div class="bq-grade"><div><small>baixa complexidade · município</small><b>${esc(curto(b.ano))}/ano</b><span class="hc-sub">${plural(b.pacientes || 0, 'paciente', 'pacientes')} em ${plural(b.municipios || 0, 'município', 'municípios')}</span></div>
      <div><small>a recuperar em 5 anos</small><b>${esc(curto(b.v5))}</b><span class="hc-sub">metade: ${esc(curto(b.metade))}</span></div>
      <div><small>prescreve em 12 meses</small><b>${esc(curto(b.prescreve_12))}</b><span class="hc-sub">em 24: ${esc(curto(b.prescreve_24))}</span></div>
      <div><small>visitas do SAD (5 anos)</small><b>${esc(curto(c.sad?.v5))}</b><span class="hc-sub">${plural(c.sad?.pacientes || 0, 'paciente', 'pacientes')}</span></div></div>
    <div class="secao"><h2>A conta por ano</h2></div><div class="lista">${degrau('Hoje', curto(k.total), '')}${degrau('− baixa ao município', curto(k.baixa), '')}
      ${degrau('− repactuar ao preço do ano', curto(k.repactuar), '', plural(k.repactuar_qtd || 0, 'paciente', 'pacientes'))}
      ${degrau('− altas indicadas', curto(k.altas), '', plural(k.altas_qtd || 0, 'paciente', 'pacientes'))}${degrau('Fica com o Estado', curto(k.fica), '')}</div>
    `,  { sub: 'últimos 5 anos · o requerimento a cada município suspende a prescrição', id: 'hc-conta' });
}
function perfil(d) {
  const cx = (d.complexidade || []).filter(x => x.qtd);
  const emp = d.empresas || [];
  const max = Math.max(1, ...cx.map(x => x.dia));
  const lin = cx.map(x => `<div class="linha"><span class="tx"><b>${esc(x.nome)}</b><small>${plural(x.qtd, 'paciente', 'pacientes')}</small><i class="bq-trilho"><i data-hc-w="${f1(100 * x.dia / max)}"></i></i></span>
    <span class="dir mono">${esc(curto(x.dia))}<small>/dia</small></span></div>`).join('');
  const le = emp.map(x => `<div class="linha"><span class="tx"><b>${esc(x.nome)}</b><small>${plural(x.qtd, 'paciente', 'pacientes')}</small></span><span class="dir mono">${esc(String(x.pct).replace('.', ','))}%</span></div>`).join('');
  return `${lin ? `<div class="secao"><h2>Por complexidade</h2><small>custo por dia</small></div><div class="lista">${lin}</div>` : ''}
    ${le ? `<details class="hc-det"><summary class="secao"><h2>Empresas</h2><small>${plural(d.empresas_total || emp.length, 'empresa', 'empresas')} · parte do custo</small></summary><div class="lista">${le}</div></details>` : ''}`;
}
function visao(d) {
  const modos = Object.entries(MODOS).map(([k, m]) => [k, m[0]]);
  return `${heroi(d)}${providencia(d)}${baixaRanking(d)}
    ${cartao('Onde estão', mapaSvg(d) + dispersao(d), { sub: 'município de residência', extra: pilulas('modo', E.modo, modos) })}
    ${conta(d)}${custoAno(d)}${perfil(d)}`;
}

// -- Atenção -------------------------------------------------------------------------------------------------------------
function itemAtencao(i, cor) {
  const temLista = false;  // PAINEL WEB: sem lista de processos
  const destino = i.filtro?.aba === 'conta' ? 'data-hc-ir="conta"' : temLista ? `data-hc-item="${esc(i.id)}"` : '';
  return `<${destino ? 'button type="button"' : 'div'} class="cartao${destino ? ' toque' : ''} hc-item" ${destino}>
    <div class="hc-item-topo"><b>${esc(i.titulo)}</b><span class="etq ${cor}">${num(i.qtd)} ${esc(i.unidade || '')}</span></div>
    ${i.valor ? `<div class="hc-item-valor mono">${esc(curto(i.valor))}${i.valor_24 ? ` <small>(${esc(curto(i.valor_24))} em 24 meses)</small>` : ''}</div>` : ''}
    ${i.detalhe ? `<p>${esc(i.detalhe)}</p>` : ''}${destino ? `<span class="hc-ver">${i.filtro?.aba === 'conta' ? 'Ver de quem é a conta' : 'Ver os processos'} <i class="chev"></i></span>` : ''}</${destino ? 'button' : 'div'}>`;
}
function atencao(d) {
  const at = d.atencao || [];
  if (!at.length) return '<div class="vazio"><b>Nada na Atenção agora</b>Nenhum prazo, alta, óbito ou bloqueio pedindo providência.</div>';
  const m = d.monitoro || {};
  return `${m.processos ? `<p class="bq-nota">${plural(m.processos, 'processo', 'processos')} com prazo no MONITORO · ${num(m.vencidos || 0)} vencido(s) · ${num(m.agora || 0)} em até 2 dias</p>` : ''}
    ${FAIXAS.map(([k, nome, cor]) => {
    const itens = at.filter(i => i.faixa === k);
    return itens.length ? `<div class="secao"><h2>${nome}</h2><small>${plural(itens.length, 'item', 'itens')}</small></div>${itens.map(i => itemAtencao(i, cor)).join('')}` : '';
  }).join('')}`;
}

// -- Lista ---------------------------------------------------------------------------------------------------------------
// com o filtro de prazo, a ordem "maior diária" vira "prazo mais próximo" (como o "Ver os processos" do painel)
const ordem = () => (E.filtro.prazo && E.ordem === 'dia' ? 'prazo' : E.ordem);
const consulta = () => ({ ...E.filtro, q: E.q, ordem: ordem(), pagina: E.pagina });
function cartaoLinha(x) {
  const pz = x.prazo ? diasAte(x.prazo) : null;
  const etq = [x.prazo && `<span class="etq ${x.prazo_faixa === 'vencido' || x.prazo_faixa === 'agora' ? 'coral' : x.prazo_faixa === 'semana' ? 'ambar' : 'agua'}">prazo ${esc(dataCurta(x.prazo))}${pz != null && pz < 0 ? ' · vencido' : ''}</span>`,
    x.alta && `<span class="etq azul">alta indicada${x.espera_alta ? ` há ${num(x.espera_alta)} d` : ''}</span>`,
    x.obito && '<span class="etq coral">óbito</span>', x.bloqueios && `<span class="etq ambar">${plural(x.bloqueios, 'bloqueio', 'bloqueios')} · ${esc(curto(x.bloqueios_valor))}</span>`,
    x.acima && '<span class="etq petroleo">acima do preço do ano</span>', !x.ativo && '<span class="etq">encerrado</span>'].filter(Boolean).join('');
  const alvo = x.valido ? `href="#/homecare/processo/${esc(x.cnj_digitos)}"` : '';
  return `<${alvo ? 'a' : 'div'} class="cartao${alvo ? ' toque' : ''} hc-proc" ${alvo}><div class="hc-proc-topo"><span class="cnj"><span>${esc(x.cnj || 'sem nº de processo')}</span></span><b class="mono">${esc(inteiro(x.dia))}<small>/dia</small></b></div>
    <div class="hc-proc-onde">${esc([x.municipio, x.cx_nome, x.empresa].filter(Boolean).join(' · '))}</div>
    ${etq ? `<div class="etqs">${etq}</div>` : ''}</${alvo ? 'a' : 'div'}>`;
}
// o topo da Lista (o filtro que veio da Atenção, os rápidos, a busca e a ordem) e, à parte, o corpo: a busca não se redesenha
// enquanto se digita, só o corpo
function listaTopo() {
  const filtroAtencao = E.rapido === null ? `<div class="bq-dica">Filtro da Atenção: <b>${esc(E.rotulo || 'lista filtrada')}</b> · <button type="button" class="hc-link" data-hc-limpar="1">tirar o filtro ✕</button></div>` : '';
  return `${filtroAtencao}<div class="chips claros hc-chips">${RAPIDOS.map(([k, rot]) => `<button type="button" class="chip${E.rapido === k ? ' ativo' : ''}" data-hc-rapido="${k}">${esc(rot)}</button>`).join('')}</div>
    <label class="busca">${ic('busca')}<input type="search" inputmode="numeric" placeholder="parte do nº do processo" value="${esc(E.q)}" data-hc-busca="1" aria-label="Buscar pelo nº do processo"></label>
    <div class="hc-ordem">${pilulas('ordem', ordem(), ORDENS)}</div>`;
}
function listaCorpo() {
  if (!L) return carregando();
  const corpo = (L.itens || []).map(cartaoLinha).join('') || '<div class="vazio"><b>Nenhum processo com estes filtros</b></div>';
  const pag = L.paginas > 1 ? `<div class="hc-pag"><button type="button" class="botao sec" data-hc-pagina="${L.pagina - 1}" ${L.pagina <= 1 ? 'disabled' : ''}>‹</button>
    <span class="mono">${num(L.pagina)} de ${num(L.paginas)}</span><button type="button" class="botao sec" data-hc-pagina="${L.pagina + 1}" ${L.pagina >= L.paginas ? 'disabled' : ''}>›</button></div>` : '';
  return `<div class="secao"><h2>${plural(L.total || 0, 'processo', 'processos')}</h2>${L.soma_dia ? `<small>${esc(curto(L.soma_dia))}/dia em atendimento</small>` : ''}</div>${corpo}${pag}`;
}
const listaAba = () => `${listaTopo()}<div id="hc-lista-corpo">${listaCorpo()}</div>`;

// -- a ficha do processo -------------------------------------------------------------------------------------------------
const MARCO = { admissao: 'agua', alta_indicada: 'azul', alta: 'verde', obito: 'coral', fim: '', bloqueio: 'ambar', prazo: 'coral' };
function ficha(f) {
  const r = f.registros || [];
  // número e data em monoespaçada; texto (município, empresa, comarca…) na letra do app
  const campo = (rot, v, texto = true) => (v || v === 0 ? `<div><small>${rot}</small><b${texto ? ' class="hc-tx"' : ''}>${esc(v)}</b></div>` : '');
  const regs = r.map((x, k) => cartao(r.length > 1 ? `Registro ${k + 1} de ${r.length}` : 'Na planilha da SES', `<div class="bq-grade">
      ${campo('município de residência', x.municipio)}${campo('complexidade', x.cx_nome)}${campo('diária', reais(x.dia), false)}${campo('empresa', x.empresa)}
      ${campo('admissão', dataLonga(x.admissao), false)}${campo('dias de atendimento', x.dias != null ? num(x.dias) : '', false)}${campo('situação', x.situacao || x.status)}
      ${campo('comarca', [x.comarca, x.vara].filter(Boolean).join(' · '))}${campo('ERS', x.ers)}${campo('faixa etária', x.faixa_etaria)}
      ${campo('tipo de contrato', x.tipo_contrato)}${campo('processo SIGADoc', x.processo_sigadoc, false)}</div>
      <div class="etqs">${x.ativo ? '<span class="etq agua">em atendimento</span>' : '<span class="etq">encerrado</span>'}${x.alta ? '<span class="etq azul">alta indicada</span>' : ''}${x.obito ? '<span class="etq coral">óbito</span>' : ''}${x.acima ? '<span class="etq petroleo">acima do preço do ano</span>' : ''}</div>`)).join('');
  const pz = (f.prazos || []).map(p => `<div class="linha"><span class="tx"><b>${p.origem === 'intimacao' ? 'Intimação pendente' : 'Tarefa aberta'}</b><small>${esc(p.tipo || '')}</small></span>
    <span class="dir mono${(diasAte(p.fatal) ?? 9) <= 2 ? ' hc-pz-perto' : ''}">${esc(dataLonga(p.fatal))}</span></div>`).join('');
  const tempo = (f.marcos || []).map(m => `<li class="hc-t-${MARCO[m.tipo] ?? ''}"><span class="mono">${esc(dataLonga(m.data))}</span>${esc(m.texto)}</li>`).join('');
  const bl = f.bloqueios || [];
  return `${regs}${pz ? `<div class="secao"><h2>Prazos no MONITORO</h2><small>o fatal</small></div><div class="lista">${pz}</div>` : ''}
    ${tempo ? cartao('Linha do tempo', `<ol class="hc-tempo">${tempo}</ol>`) : ''}
    ${bl.length ? `<div class="secao"><h2>Bloqueios</h2><small>${plural(bl.length, 'bloqueio', 'bloqueios')} · ${esc(curto(f.bloqueios_total))}</small></div>
      <div class="lista">${bl.slice().reverse().map(b => `<div class="linha"><span class="tx"><b class="mono">${esc(reais(b.valor))}</b><small>${esc([b.comarca, b.fonte].filter(Boolean).join(' · '))}</small></span><span class="dir mono">${esc(dataLonga(b.data))}</span></div>`).join('')}</div>` : ''}
    ${f.tjmt ? `<a class="cartao toque hc-link" href="${esc(f.tjmt)}" target="_blank" rel="noopener">Consulta Processual do TJMT (pública, sem login) <span class="chev"></span></a>` : ''}
    <p class="hc-fonte">Fonte: planilha da SES (Home Care), Bloqueômetro e MONITORO, pelo nº do processo.</p>`;
}
async function abrirFicha(tela, numero, vivo) {
  tela.innerHTML = `<header class="topo"><div class="topo-linha"><a class="voltar escuro" href="#/homecare">Home Care</a></div>
    <div class="topo-linha"><h1 class="hc-titulo"><span class="mono">${esc(cnj(numero))}</span></h1></div></header><main>${carregando()}</main>`;
  const corpo = tela.querySelector('main');
  try {
    const f = await api('homecare/processo', { numero });
    if (!vivo()) return;
    corpo.innerHTML = ficha(f);
  } catch (e) {
    if (vivo()) corpo.innerHTML = falha(e);
  }
}

// -- montagem ------------------------------------------------------------------------------------------------------------
function topo() {
  return `<header class="topo"><div class="topo-linha"><h1 class="hc-titulo">${AREA.homecare ? ladrilho(AREA.homecare) : ic('casa')}Home Care</h1></div>
    <div class="segmento" role="tablist">${ABAS.map(([id, nome]) => `<button role="tab" data-hc-aba="${id}" class="${id === E.aba ? 'ativo' : ''}" aria-selected="${id === E.aba}">${nome}${id === 'atencao' ? '<span class="hc-ponto" hidden></span>' : ''}</button>`).join('')}</div>
    <div class="sub-topo"><span id="hc-faixa"></span></div></header>`;
}
function aplicar(corpo) {
  corpo.querySelectorAll('[data-hc-w]').forEach(i => { i.style.width = `${i.dataset.hcW}%`; });
}
function desenhar(tela) {
  const corpo = tela.querySelector('main');
  if (!D) return;
  tela.querySelector('#hc-faixa').textContent = rotLeitura(D);
  const agora = (D.atencao || []).some(i => i.faixa === 'agora');
  tela.querySelector('.hc-ponto')?.toggleAttribute('hidden', !agora);
  tela.querySelectorAll('[data-hc-aba]').forEach(x => { const on = x.dataset.hcAba === E.aba; x.classList.toggle('ativo', on); x.setAttribute('aria-selected', String(on)); });
  if (D.vazio) { corpo.innerHTML = '<div class="vazio"><b>A planilha da SES ainda não foi lida</b>No Mac, a aba Home Care liga a planilha Google da SES (o SEAL lê sozinho de 5 em 5 minutos).</div>'; return; }
  corpo.innerHTML = (E.aba === 'atencao' ? atencao(D) : E.aba === 'lista' ? listaAba() : visao(D)) + (E.aba === 'lista' ? '' : fonte(D));
  aplicar(corpo);
}
async function carregarLista(tela, vivo) {
  L = null;
  const caixa = () => (E.aba === 'lista' ? tela.querySelector('#hc-lista-corpo') : null);
  if (caixa()) caixa().innerHTML = carregando();
  const minha = JSON.stringify(consulta());
  const r = await api('homecare/lista', consulta());
  if (!vivo() || minha !== JSON.stringify(consulta())) return;  // outro filtro foi pedido no meio: vale o último
  L = r;
  if (caixa()) caixa().innerHTML = listaCorpo();
}
async function garantirMapa(tela, vivo) {
  if (MAPA) return;
  try { MAPA = await api('bloqueometro/mapa'); } catch (e) {
    if (vivo()) tela.querySelector('.bq-mapa-espera')?.replaceWith(Object.assign(document.createElement('div'), { className: 'aviso', textContent: `O mapa não carregou: ${e.message || e}` }));
    return;
  }
  if (vivo() && E.aba === 'visao') desenhar(tela);
}
// rapido: a chave do filtro rápido ('' = todos); null = o filtro veio de um item da Atenção (aparece com o título e o ✕)
function irParaLista(tela, vivo, filtro, rapido, rotulo = '') {
  Object.assign(E, { aba: 'lista', filtro, rapido, rotulo, pagina: 1, q: '' });
  L = null;
  desenhar(tela);
  window.scrollTo(0, 0);
  carregarLista(tela, vivo).catch(e => { if (vivo()) tela.querySelector('main').innerHTML = falha(e); });
}

export async function abrir(tela, partes, vivo) {
  if (partes[1] === 'processo' && partes[2]) return abrirFicha(tela, partes[2], vivo);
  tela.innerHTML = topo() + '<main></main>';
  const corpo = tela.querySelector('main');
  const erro = e => { if (vivo()) corpo.innerHTML = falha(e); };
  tela.querySelector('.segmento').addEventListener('click', ev => {
    const b = ev.target.closest('[data-hc-aba]');
    if (!b || b.dataset.hcAba === E.aba) return;
    E.aba = b.dataset.hcAba;
    desenhar(tela);
    window.scrollTo(0, 0);
    if (E.aba === 'lista' && !L) carregarLista(tela, vivo).catch(erro);
  });
  corpo.addEventListener('click', ev => {
    const el = sel => ev.target.closest(sel);
    let b;
    if ((b = el('[data-hc-aba]'))) { E.aba = b.dataset.hcAba; desenhar(tela); window.scrollTo(0, 0); return; }
    if ((b = el('[data-hc-modo]'))) { E.modo = b.dataset.hcModo; desenhar(tela); return; }
    if ((b = el('[data-hc-mun]'))) { E.mun = E.mun === b.dataset.hcMun ? '' : b.dataset.hcMun; desenhar(tela); return; }
    if ((b = el('[data-hc-ir]'))) { E.aba = 'visao'; desenhar(tela); tela.querySelector('#hc-conta')?.scrollIntoView({ block: 'start', behavior: 'smooth' }); return; }
    if ((b = el('[data-hc-item]'))) {
      const i = (D?.atencao || []).find(x => x.id === b.dataset.hcItem);
      if (i) irParaLista(tela, vivo, { ...i.filtro }, null, i.titulo);
      return;
    }
    if ((b = el('[data-hc-rapido]'))) {
      const k = b.dataset.hcRapido;
      irParaLista(tela, vivo, k ? { [k]: k === 'prazo' ? 'todos' : '1', ...(k === 'obito' || k === 'prazo' ? { situacao: 'todos' } : {}) } : {}, k);
      return;
    }
    if ((b = el('[data-hc-limpar]'))) { irParaLista(tela, vivo, {}, ''); return; }
    if ((b = el('[data-hc-ordem]'))) {
      E.ordem = b.dataset.hcOrdem; E.pagina = 1;
      tela.querySelector('.hc-ordem').innerHTML = pilulas('ordem', ordem(), ORDENS);
      carregarLista(tela, vivo).catch(erro);
      return;
    }
    if ((b = el('[data-hc-pagina]'))) { E.pagina = Math.max(1, +b.dataset.hcPagina); window.scrollTo(0, 0); carregarLista(tela, vivo).catch(erro); }
  });
  let espera = 0;
  corpo.addEventListener('input', ev => {
    if (!ev.target.matches('[data-hc-busca]')) return;
    clearTimeout(espera);
    espera = setTimeout(() => { E.q = ev.target.value.replace(/\D/g, ''); E.pagina = 1; carregarLista(tela, vivo).catch(erro); }, 450);
  });
  corpo.innerHTML = carregando();
  try {
    D = await api('homecare');
    if (!vivo()) return;
    desenhar(tela);
    garantirMapa(tela, vivo);
    if (E.aba === 'lista') carregarLista(tela, vivo).catch(erro);
  } catch (e) { erro(e); }
}
