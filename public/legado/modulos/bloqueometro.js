// Bloqueômetro no iPhone (0.330.0): os gráficos e o mapa do painel do Mac, em versão de celular, em quatro abas:
//   Visão — o recorte ("desde que assumimos" ou o período escolhido), a leitura em frases, a evolução por mês (as fontes
//           empilhadas, a média móvel de 12 meses e a marca "assumimos"), a régua de anos e meses, os alertas e os últimos;
//   Mapa — MT com um círculo na sede de cada comarca (valor, quantidade, valor médio ou variação), a ficha da comarca tocada
//          (com as varas) e o ranking. O desenho de MT é o do painel (bloqueometro-mt.js, 142 municípios do IBGE), servido
//          pelo próprio Mac em /api/iphone/bloqueometro/mapa: nada é redesenhado aqui, e o viewBox guarda a proporção;
//   Ritmo — a corrida do acumulado por ano, cada mês contra o mesmo mês do ano anterior (com os atípicos), o calendário de
//           calor com os picos e o volume × valor típico;
//   Composição — a rosca por categoria, a natureza (saúde × RPV × fora), o funil das situações e a ponte do que mudou.
// As mesmas contas e cores do painel (bloqueometro-cartoes.js): subiu = vermelho (pior), caiu = azul (melhor), sempre com o
// sinal; as fontes e as categorias com a cor fixa delas. Valores em CENTAVOS. A página não aceita estilo escrito no HTML: tamanhos que
// dependem do dado vão em atributos do SVG ou pelo CSSOM.
import { api, esc, num, dataCurta, dataLonga, carregando, falha, plural, ladrilho, AREA, ic } from '../app.js';

// -- formatos (centavos) -----------------------------------------------------------------------------------------------
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MESES_LONGOS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const reais = c => (c == null ? '—' : ((Number(c) || 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }));
const curto = c => {
  const v = (Number(c) || 0) / 100, a = Math.abs(v), s = v < 0 ? '−' : '';
  if (a >= 1e9) return `${s}R$ ${(a / 1e9).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} bi`;
  if (a >= 1e6) return `${s}R$ ${(a / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi`;
  if (a >= 1e3) return `${s}R$ ${(a / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 0 })} mil`;
  return `${s}R$ ${a.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}`;
};
const varia = (a, b) => (b ? 100 * (a - b) / b : null);
const pct = v => (v == null || !isFinite(v) ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`);
const pc = (v, casas = 0) => `${(v ?? 0).toLocaleString('pt-BR', { maximumFractionDigits: casas })}%`;
const rotMes = (a, m) => `${MESES[m - 1]}/${String(a).slice(2)}`;
const f1 = x => Math.round(x * 10) / 10;
// sobe = pior (vermelho), cai = melhor (azul): sempre com a seta e o sinal, nunca só a cor (como no painel)
const chip = (v, txt = '') => (v == null ? '' : `<span class="bq-chip ${v > 0 ? 'pior' : 'melhor'}">${v > 0 ? '▲' : '▼'} ${pct(v)}${txt ? ` ${txt}` : ''}</span>`);

const COR_FONTE = { tesouro: '#24679A', '56124-X': '#C2652A', '1042968-9': '#8A6BB8', outra: '#8C95A6' };
const CURTO_FONTE = { tesouro: 'Tesouro', '56124-X': '56124-X', '1042968-9': '1042968-9', outra: 'Outra' };
const ORDEM_FONTES = ['tesouro', '56124-X', '1042968-9', 'outra'];
const CAT = [
  ['medicamento', 'Medicamentos', '#2A78D6'], ['procedimento', 'Procedimentos, exames e consultas', '#EB6834'],
  ['internacao', 'Internação e UTI', '#1BAF7A'], ['insumo', 'Insumos e nutrição', '#EDA100'], ['home_care', 'Home care', '#E87BA4'],
  ['terapia', 'Terapias e tratamentos', '#008300'], ['outros', 'Outros (RPV, não saúde, sem identificação)', '#4A3AA7'],
  ['sem_tipo', 'Sem tipo na planilha', '#C5CCD3'],
];
const DOBRA = { rpv: 'outros', nao_saude: 'outros', outro: 'outros', sem_identificacao: 'outros' };
const COR_NAT = { saude: '#0E7C72', rpv: '#123B40', fora: '#94A3B8' };
const ORDEM_SIT = ['determinado', 'efetivado', 'levantado', 'contas', 'devolvido', 'revertido'];
const plano = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

// -- estado da tela ----------------------------------------------------------------------------------------------------
const ABAS = [['visao', 'Visão'], ['mapa', 'Mapa'], ['ritmo', 'Ritmo'], ['composicao', 'Composição']];
const E = { aba: 'visao', q: {}, recorte: 'gestao', metrica: 'valor', sel: '', ponte: 'fonte', anos: null, anoCal: null, todas: false };
let D = null, MAPA = null;  // os dados do período e o desenho de MT (este, uma vez por sessão)

const recorteDe = d => d?.recortes?.[E.recorte] || d?.recortes?.periodo || d?.recortes?.gestao || null;
const marcoDe = d => (d?.marco ? { ano: +d.marco.slice(0, 4), mes: +d.marco.slice(5, 7) } : null);
const rotRecorte = r => {
  if (!r?.de) return '';
  const { de, ate } = r;
  if (de.slice(0, 7) === ate.slice(0, 7)) return `${MESES[+de.slice(5, 7) - 1]}/${de.slice(0, 4)}`;
  return `${MESES[+de.slice(5, 7) - 1]}/${de.slice(2, 4)} a ${MESES[+ate.slice(5, 7) - 1]}/${ate.slice(2, 4)}`;
};
const rotAnterior = r => (r?.de && r.de.slice(0, 4) === r.ate.slice(0, 4) ? `os mesmos meses de ${+r.de.slice(0, 4) - 1}` : 'o mesmo período do ano anterior');
const cartao = (tit, corpo, { sub = '', extra = '', id = '' } = {}) =>
  `<section class="cartao bq-cartao"${id ? ` id="${id}"` : ''}><div class="bq-cab"><h3>${tit}</h3>${sub ? `<small>${sub}</small>` : ''}</div>${extra}${corpo}</section>`;
const pilulas = (nome, atual, opcoes) => `<div class="bq-pilulas" role="group">${opcoes.map(([v, rot]) =>
  `<button type="button" class="bq-pil${v === atual ? ' ativa' : ''}" data-bq-${nome}="${esc(v)}" aria-pressed="${v === atual}">${esc(rot)}</button>`).join('')}</div>`;

function seletorRecorte(d) {
  const rs = d?.recortes || {};
  const ops = [];
  if (rs.gestao) ops.push(['gestao', 'Desde que assumimos']);
  if (rs.periodo) ops.push(['periodo', `Período escolhido (${rs.periodo.rotulo || rotRecorte(rs.periodo)})`]);
  return ops.length > 1 ? pilulas('recorte', E.recorte, ops) : '';
}

// -- a leitura em frases (a mesma lógica da leitura estratégica do painel, enxuta) ----------------------------------------
function atipicos(d) {
  const s = d.serie || [], out = [];
  const med = a => { const b = [...a].sort((x, y) => x - y), k = b.length >> 1; return b.length % 2 ? b[k] : (b[k - 1] + b[k]) / 2; };
  for (let i = 12; i < s.length; i++) {
    if (s[i].parcial) continue;
    const jan = s.slice(i - 12, i).map(m => m.valor), md = med(jan), mad = med(jan.map(v => Math.abs(v - md)));
    if (!mad) continue;
    const z = 0.6745 * (s[i].valor - md) / mad;
    if (Math.abs(z) > 3.5) out.push({ i, m: s[i] });
  }
  return out;
}
function ultimoCompleto(d) {
  const s = d.serie || [];
  for (let i = s.length - 1; i >= 0; i--) {
    if (s[i].parcial) continue;
    const ant = s.find(x => x.ano === s[i].ano - 1 && x.mes === s[i].mes);
    return { m: s[i], i, ant, v: ant ? varia(s[i].valor, ant.valor) : null };
  }
  return null;
}
function leituraFontes(r) {
  const fs = Object.entries(r.fontes || {}).map(([f, x]) => ({ f, a: x.atual?.valor || 0, b: x.anterior?.valor || 0 })).map(x => ({ ...x, d: x.a - x.b }));
  const dt = fs.reduce((s, x) => s + x.d, 0);
  if (!fs.length || !dt) return '';
  const motor = [...fs].sort((x, y) => (dt < 0 ? x.d - y.d : y.d - x.d))[0];
  const partes = [];
  if (motor && Math.abs(motor.d) / Math.abs(dt) > 0.6) partes.push(`a ${dt < 0 ? 'queda' : 'alta'} vem quase toda da <b>${esc(CURTO_FONTE[motor.f] || motor.f)}</b> (${pct(varia(motor.a, motor.b))}, ${curto(Math.abs(motor.d))} ${dt < 0 ? 'a menos' : 'a mais'})`);
  const tes = fs.find(x => x.f === 'tesouro');
  if (tes && tes !== motor && tes.b) { const vt = varia(tes.a, tes.b); partes.push(`o <b>Tesouro</b> ${Math.abs(vt) < 5 ? 'ficou estável' : vt > 0 ? 'subiu' : 'caiu'} (${pct(vt)})`); }
  const nova = fs.find(x => !x.b && x.a);
  if (nova) partes.push(`a conta <b>${esc(CURTO_FONTE[nova.f] || nova.f)}</b> não existia no mesmo período do ano anterior`);
  return partes.length ? `Por fonte: ${partes.join('; ')}.` : '';
}
function leitura(d) {
  const g = d.recortes?.gestao, itens = [];
  if (g) {
    const v = varia(g.total.valor, g.anterior.valor);
    itens.push(['resultado', 'Resultado', `Desde que assumimos (${rotRecorte(g)}): <b>${curto(g.total.valor)}</b> em ${num(g.total.qtd)} bloqueios${v == null ? '.' : `, <b class="${v > 0 ? 'bq-pior' : 'bq-melhor'}">${pct(v)}</b> sobre ${rotAnterior(g)} (${curto(g.anterior.valor)}).`}`]);
    const fx = leituraFontes(g);
    if (fx) itens.push(['atencao', 'Atenção', fx]);
  }
  const ult = ultimoCompleto(d);
  if (ult) {
    const at = atipicos(d).filter(x => x.i >= (d.serie.length - 4));
    const mes = MESES_LONGOS[ult.m.mes - 1];
    itens.push(['ritmo', 'Ritmo', `${mes[0].toUpperCase() + mes.slice(1)}/${ult.m.ano}: <b>${curto(ult.m.valor)}</b>${ult.ant ? `, <b class="${ult.v > 0 ? 'bq-pior' : 'bq-melhor'}">${pct(ult.v)}</b> sobre ${rotMes(ult.m.ano - 1, ult.m.mes)}` : ''}.
      ${at.length ? `Fora do padrão recente: ${at.map(x => `${rotMes(x.m.ano, x.m.mes)} (${curto(x.m.valor)})`).join(', ')}.` : 'Nenhum dos últimos meses está fora do padrão dos 12 anteriores.'}`]);
  }
  const base = g || d.recortes?.periodo;
  if (base?.processos?.grupos?.length) {
    const rein = base.processos.grupos.slice(2), n = rein.reduce((s, x) => s + x.processos, 0), v = rein.reduce((s, x) => s + x.valor, 0);
    const top = base.processos.top?.[0];
    if (n) itens.push(['alavanca', 'Alavanca', `<b>${num(n)} processos</b> tiveram 3 ou mais bloqueios e somam ${curto(v)} (${pc(100 * v / Math.max(1, base.total.valor))} do valor)${top ? `; o mais reincidente (${esc(top.comarca || 'comarca não informada')}) teve ${num(top.qtd)}` : ''}.`]);
    const st = (base.categorias || []).find(c => c.chave === 'sem_tipo');
    if (st && st.valor / Math.max(1, base.total.valor) > 0.15) itens.push(['dado', 'Dado', `<b>${pc(100 * st.valor / base.total.valor)} do valor</b> está <b>sem tipo</b> na planilha da SES: sem isso não dá para dizer o que mais se bloqueia.`]);
  }
  if (!itens.length) return '';
  return cartao('O que os números dizem', `<ul class="bq-leitura">${itens.map(([k, rot, t]) => `<li class="bq-l-${k}"><span>${rot}</span><p>${t}</p></li>`).join('')}</ul>`,
    { sub: 'calculado a cada leitura · sempre contra o mesmo período do ano anterior' });
}

// -- Visão ---------------------------------------------------------------------------------------------------------------
function heroi(d) {
  const r = recorteDe(d), k = d.kpis || {};
  if (!r) return '';
  const v = varia(r.total.valor, r.anterior.valor);
  return `<section class="cartao heroi bq-heroi">${seletorRecorte(d)}
    <div class="rot"><span>bloqueado ${E.recorte === 'gestao' && d.recortes?.gestao ? 'desde que assumimos' : 'no período'} · ${esc(rotRecorte(r))}</span></div>
    <div class="valor">${esc(reais(r.total.valor))}</div>
    ${v != null ? `<div>${chip(v, `sobre ${rotAnterior(r)}`)}</div>` : ''}
    <div class="grade3"><div class="mini"><b>${num(r.processos?.n ?? r.total.qtd)}</b><small>processos</small></div>
      <div class="mini"><b>${esc(curto(r.mediana))}</b><small>mediana</small></div>
      <div class="mini"><b>${esc(curto(k.hoje?.valor || 0))}</b><small>hoje (${num(k.hoje?.qtd || 0)})</small></div></div></section>`;
}

// a evolução: os últimos 24 meses, as fontes empilhadas, a média móvel de 12 meses e o marco
function evolucao(d) {
  const s = d.serie || [], ini = Math.max(0, s.length - 24), jan = s.slice(ini);
  if (!jan.length) return '';
  const marco = marcoDe(d), W = 340, H = 170, L = 34, R = 6, T = 16, B = 20;
  const max = Math.max(1, ...jan.map(m => m.valor));
  const bw = (W - L - R) / jan.length, y = v => T + (H - T - B) * (1 - v / max);
  const iMarco = marco ? jan.findIndex(m => m.ano === marco.ano && m.mes === marco.mes) : -1;
  const faixa = iMarco >= 0 ? `<rect x="${f1(L + iMarco * bw)}" y="${T - 10}" width="${f1(W - R - L - iMarco * bw)}" height="${H - T - B + 10}" fill="#2EC4B6" fill-opacity=".09"/>
    <line x1="${f1(L + iMarco * bw)}" x2="${f1(L + iMarco * bw)}" y1="${T - 10}" y2="${H - B}" stroke="#0E9C8A" stroke-dasharray="3 3"/>
    <text x="${f1(L + iMarco * bw + 3)}" y="${T - 2}" class="bq-svg-marco">assumimos</text>` : '';
  const barras = jan.map((m, k) => {
    let acc = 0;
    const fs = ORDEM_FONTES.filter(f => m.fontes?.[f]).map(f => {
      const v = m.fontes[f], y1 = y(acc + v), y0 = y(acc);
      acc += v;
      return `<rect x="${f1(L + k * bw + bw * 0.14)}" y="${f1(y1)}" width="${f1(bw * 0.72)}" height="${f1(Math.max(0.5, y0 - y1))}" fill="${COR_FONTE[f]}"${m.parcial ? ' fill-opacity=".55"' : ''}/>`;
    }).join('');
    const dica = `${rotMes(m.ano, m.mes)}${m.parcial ? ' (até o corte)' : ''}: ${curto(m.valor)} · ${num(m.qtd)} bloqueio(s)${ORDEM_FONTES.filter(f => m.fontes?.[f]).map(f => ` · ${CURTO_FONTE[f]} ${curto(m.fontes[f])}`).join('')}`;
    const rot = m.mes === 1 || k === 0 || k === jan.length - 1 ? `<text x="${f1(L + k * bw + bw / 2)}" y="${H - 6}" class="bq-svg-eixo" text-anchor="middle">${rotMes(m.ano, m.mes)}</text>` : '';
    return `<g class="bq-toque" data-bq-dica="${esc(dica)}">${fs}<rect x="${f1(L + k * bw)}" y="${T}" width="${f1(bw)}" height="${H - T - B}" fill="transparent"/></g>${rot}`;
  }).join('');
  // a média móvel de 12 meses (sobre a série inteira, mostrada na janela)
  const mm = jan.map((m, k) => { const i = ini + k; if (i < 11) return null; const w = s.slice(i - 11, i + 1); return w.reduce((a, x) => a + x.valor, 0) / 12; });
  const pts = mm.map((v, k) => (v == null ? null : `${f1(L + k * bw + bw / 2)},${f1(y(v))}`)).filter(Boolean).join(' ');
  const linha = pts ? `<polyline points="${pts}" fill="none" stroke="#F59E0B" stroke-width="1.8" stroke-linejoin="round"/>` : '';
  const eixo = `<text x="${L - 4}" y="${T + 4}" class="bq-svg-eixo" text-anchor="end">${esc(curto(max).replace('R$ ', ''))}</text><line x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}" stroke="#E2E8F0"/>`;
  const tot = {};
  for (const m of jan) for (const f of ORDEM_FONTES) if (m.fontes?.[f]) tot[f] = (tot[f] || 0) + m.fontes[f];
  const soma = Object.values(tot).reduce((a, b) => a + b, 0) || 1;
  const leg = ORDEM_FONTES.filter(f => tot[f]).map(f => `<span><i data-bq-cor="${COR_FONTE[f]}"></i>${esc(d.nomes_fontes?.[f] ? CURTO_FONTE[f] : f)} <b>${esc(curto(tot[f]))}</b> ${pc(100 * tot[f] / soma)}</span>`).join('');
  return cartao('Evolução por mês', `<svg viewBox="0 0 ${W} ${H}" class="bq-svg" role="img" aria-label="Bloqueios por mês, últimos ${jan.length} meses, por fonte">${faixa}${eixo}${barras}${linha}</svg>
    <div class="bq-dica" aria-live="polite">Toque numa barra para ver o mês.</div>
    <div class="bq-legenda">${leg}<span><i data-bq-cor="#F59E0B"></i>média de 12 meses</span></div>`, { sub: `${rotMes(jan[0].ano, jan[0].mes)} a ${rotMes(jan[jan.length - 1].ano, jan[jan.length - 1].mes)} · por fonte` });
}

// a régua: os anos e os meses do ano escolhido (com a barrinha do valor); tocar troca o período escolhido
function regua(d) {
  const s = d.serie || [];
  const anos = [...new Set(s.map(m => m.ano))];
  if (!anos.length) return '';
  const anoQ = Number(E.q.ano) || (E.q.ano === 0 ? 0 : +String(d.periodo_ate || d.corte || '').slice(0, 4) || anos[anos.length - 1]);
  const mesQ = E.q.ano === 0 ? -1 : E.q.mes === undefined ? +String(d.periodo_de || '').slice(5, 7) : Number(E.q.mes);
  const doAno = s.filter(m => m.ano === (anoQ || anos[anos.length - 1]));
  const max = Math.max(1, ...doAno.map(m => m.valor));
  const chipsAno = [...anos.map(a => [String(a), String(a), a === anoQ]), ['0', 'Tudo', E.q.ano === 0]].map(([v, rot, on]) =>
    `<button type="button" class="bq-pil${on ? ' ativa' : ''}" data-bq-ano="${v}" aria-pressed="${on}">${rot}</button>`).join('');
  const meses = anoQ ? `<div class="bq-meses">${[0, ...MESES.map((_, i) => i + 1)].map(m => {
    const x = m ? doAno.find(y => y.mes === m) : null, h = x ? Math.max(6, Math.round(100 * x.valor / max)) : 0;
    const on = m === 0 ? mesQ === 0 : mesQ === m;
    return `<button type="button" class="bq-mes${on ? ' ativa' : ''}${m && !x ? ' vazio' : ''}" data-bq-mes="${m}" aria-pressed="${on}" ${m && !x ? 'disabled' : ''}>
      ${m ? `<i data-bq-h="${h}"></i>` : '<i class="ano"></i>'}<span>${m ? MESES[m - 1] : 'ano'}</span></button>`;
  }).join('')}</div>` : '';
  return cartao('Período', `<div class="bq-pilulas">${chipsAno}</div>${meses}`, { sub: `${dataLonga(d.periodo_de)} → ${dataLonga(d.periodo_ate)}` });
}

function cartaoBloqueio(b) {
  const tags = [b.objeto_nome && `<span class="etq azul">${esc(b.objeto_nome)}</span>`,
    b.fonte_nome && `<span class="etq ambar">${esc(b.fonte_nome)}</span>`,
    b.situacao_nome && `<span class="etq ${b.situacao === 'efetivado' ? 'petroleo' : b.situacao === 'levantado' || b.situacao === 'contas' ? 'verde' : ''}">${esc(b.situacao_nome)}</span>`,
    !b.sigadoc && '<span class="etq coral">sem nº do SIGADoc</span>'].filter(Boolean).join('');
  return `<div class="cartao blq"><div><div class="v">${esc(reais(b.valor))}</div>
      <div class="onde">${esc([b.comarca, b.vara].filter(Boolean).join(' · '))}</div><div class="proc">${esc(b.processo || '')}</div></div>
    <div class="dir"><span class="quando">${esc(dataCurta(b.data_bloqueio))}</span>${tags}</div></div>`;
}

function visao(d) {
  // os alertas numa linha só, que abre ao tocar (três deles ocupavam a primeira tela inteira)
  const al = d.alertas || [], altos = al.filter(a => a.grau === 'alto').length;
  const alertas = al.length ? `<details class="bq-alertas${altos ? ' alto' : ''}"><summary>${plural(al.length, 'alerta', 'alertas')}${altos ? ` · ${num(altos)} alto${altos > 1 ? 's' : ''}` : ''}</summary>
    <ul>${al.map(a => `<li>${esc(a.texto)}</li>`).join('')}</ul></details>` : '';
  // PAINEL WEB: o publicador não envia a lista caso a caso (d.lista ausente): a seção some em vez de dizer "nenhum bloqueio"
  const ultimos = Array.isArray(d.lista) ? `<div class="secao"><h2 class="grande">Últimos bloqueios</h2><small>${plural(d.lista_total || 0, 'no período', 'no período')}</small></div>
    ${d.lista.slice(0, 12).map(cartaoBloqueio).join('') || '<div class="vazio"><b>Nenhum bloqueio no período</b></div>'}` : '';
  return `${alertas}${heroi(d)}${leitura(d)}${evolucao(d)}${regua(d)}${ultimos}`;
}

// -- Mapa ----------------------------------------------------------------------------------------------------------------
function pontosMapa(r) {
  const sede = Object.fromEntries((MAPA?.municipios || []).map(m => [plano(m.n), m]));
  const zeradas = E.metrica === 'variacao' ? (r.comarcas?.zeradas || []).map(z => ({ ...z, valor: 0, qtd: 0, zerada: true })) : [];
  const pontos = [], fora = [];
  for (const c of [...(r.comarcas?.todos || []), ...zeradas]) {
    const m = sede[plano(c.nome)];
    const x = { ...c, medio: c.qtd ? c.valor / c.qtd : 0, delta: c.valor - (c.ant || 0), varia: c.ant ? varia(c.valor, c.ant) : null };
    (m ? pontos : fora).push(m ? { ...x, m } : x);
  }
  return { pontos, fora };
}
const medidaDe = x => (E.metrica === 'qtd' ? x.qtd : E.metrica === 'medio' ? x.medio : E.metrica === 'variacao' ? Math.abs(x.delta) : x.valor);
// a cor do círculo vem da folha (bq-bolha + a classe da medida), com uma variante para o modo escuro
const classeDe = x => (E.metrica === 'variacao' ? (x.delta > 0 ? 'sobe' : 'cai') : E.metrica === 'qtd' ? 'm-qtd' : E.metrica === 'medio' ? 'm-medio' : 'm-valor');

function mapaSvg(r) {
  if (!MAPA) return '<div class="bq-mapa-espera">Carregando o mapa de MT…</div>';
  const { pontos, fora } = pontosMapa(r);
  const max = Math.max(1, ...pontos.map(medidaDe));
  const raio = x => 2.5 + 24 * Math.sqrt(medidaDe(x) / max);  // a mesma escala do painel
  const sedes = new Set(pontos.map(p => p.m.c));
  const base = MAPA.municipios.map(m => `<path d="${m.d}" class="bq-mun${sedes.has(m.c) ? ' sede' : ''}"/>`).join('');
  const ord = [...pontos].sort((a, b) => medidaDe(b) - medidaDe(a));
  const circ = ord.slice().reverse().map(p => `<circle cx="${p.m.x}" cy="${p.m.y}" r="${f1(raio(p))}" class="bq-bolha ${classeDe(p)}${p.nome === E.sel ? ' sel' : ''}" data-bq-comarca="${esc(p.nome)}"/>`).join('');
  const postos = [];  // os nomes das maiores, sem encavalar
  const nomes = ord.slice(0, 6).map(p => {
    const x = p.m.x + raio(p) + 3, w = p.nome.length * 6.2;
    let y = p.m.y + 4;
    while (postos.some(q => Math.abs(q.y - y) < 12 && x < q.x + q.w && q.x < x + w)) y += 12;
    postos.push({ x, y, w });
    return `<text x="${f1(x)}" y="${f1(y)}" class="bq-mapa-n">${esc(p.nome)}</text>`;
  }).join('');
  const txt = E.metrica === 'variacao' ? 'tamanho = quanto mudou; vermelho subiu, azul caiu' : `tamanho = ${E.metrica === 'qtd' ? 'quantidade' : E.metrica === 'medio' ? 'valor médio' : 'valor bloqueado'}`;
  const foraTxt = [...fora.filter(x => x.valor).map(x => `${x.nome} ${curto(x.valor)}`), ...(r.comarcas?.sem?.valor ? [`sem comarca ${curto(r.comarcas.sem.valor)}`] : [])];
  return `<svg viewBox="0 0 ${MAPA.w} ${MAPA.h}" class="bq-mapa" role="img" aria-label="Mapa de Mato Grosso: bloqueios por comarca (${esc(txt)})">${base}${circ}${nomes}</svg>
    <div class="bq-nota">${esc(txt)} · círculo na sede da comarca${foraTxt.length ? ` · fora do mapa: ${esc(foraTxt.join(' · '))}` : ''}</div>`;
}

function fichaComarca(r) {
  const c = (r.comarcas?.todos || []).find(x => x.nome === E.sel);
  if (!c) return '';
  const tot = r.total.valor || 1, v = c.ant ? varia(c.valor, c.ant) : null;
  const varas = (r.varas?.[c.nome] || []).map(x => `<div class="linha"><span class="tx"><b>${esc(x.nome)}</b><small>${plural(x.qtd, 'bloqueio', 'bloqueios')}</small></span><span class="dir mono">${esc(curto(x.valor))} <small>${pc(100 * x.valor / Math.max(1, c.valor))}</small></span></div>`).join('');
  return `<section class="cartao bq-ficha" id="bq-ficha"><div class="bq-cab"><h3>${esc(c.nome)}</h3><button type="button" class="bq-fechar" data-bq-fechar="1" aria-label="Fechar">✕</button></div>
    <div class="bq-grade"><div><small>valor</small><b>${esc(reais(c.valor))}</b></div><div><small>bloqueios</small><b>${num(c.qtd)}</b></div>
      <div><small>valor médio</small><b>${esc(curto(c.qtd ? c.valor / c.qtd : 0))}</b></div><div><small>sobre ${esc(rotAnterior(r))}</small><b>${v == null ? 'sem antes' : chip(v)}</b></div></div>
    <div class="bq-nota">${pc(100 * c.valor / tot, 1)} do valor do recorte${c.inferida ? ` · ${pc(100 * c.inferida / Math.max(1, c.valor))} pela comarca do foro (o Tesouro não traz a comarca)` : ''}</div>
    ${varas ? `<div class="secao"><h2>Varas com mais bloqueio</h2><small>pelos meses do recorte</small></div><div class="lista">${varas}</div>` : ''}</section>`;
}

function ranking(r) {
  const todos = [...(r.comarcas?.todos || [])].sort((a, b) => b.valor - a.valor), max = Math.max(1, ...todos.map(c => c.valor));
  const mostra = E.todas ? todos : todos.slice(0, 10);
  const linhas = mostra.map((c, i) => `<button type="button" class="linha bq-rank${c.nome === E.sel ? ' sel' : ''}" data-bq-comarca="${esc(c.nome)}">
    <span class="bq-pos mono">${i + 1}</span><span class="tx"><b>${esc(c.nome)}</b><small>${plural(c.qtd, 'bloqueio', 'bloqueios')}</small><i class="bq-trilho"><i data-bq-w="${f1(100 * c.valor / max)}"></i></i></span>
    <span class="dir"><span class="mono">${esc(curto(c.valor))}</span>${c.ant ? chip(varia(c.valor, c.ant)) : '<span class="bq-chip novo">novo</span>'}</span></button>`).join('');
  return `<div class="secao"><h2>Comarcas</h2><small>${num(r.comarcas?.n || todos.length)} com bloqueio · por valor</small></div>
    <div class="lista">${linhas || '<div class="vazio"><b>Nenhuma comarca no recorte</b></div>'}</div>
    ${todos.length > 10 ? `<button type="button" class="mais-pagina" data-bq-todas="1">${E.todas ? 'Mostrar só as 10 maiores' : `Ver as ${num(todos.length)} comarcas`}</button>` : ''}`;
}

function mapaAba(d) {
  const r = recorteDe(d);
  if (!r) return '<div class="vazio"><b>Sem análise neste período</b></div>';
  const tot = r.total.valor || 1, top3 = [...(r.comarcas?.todos || [])].sort((a, b) => b.valor - a.valor).slice(0, 3), s3 = top3.reduce((a, x) => a + x.valor, 0);
  const metricas = [['valor', 'Valor'], ['qtd', 'Quantidade'], ['medio', 'Valor médio'], ['variacao', 'Variação']];
  return `${seletorRecorte(d) ? `<div class="bq-topo-pilulas">${seletorRecorte(d)}</div>` : ''}
    ${cartao('Onde bloqueia', mapaSvg(r), { sub: top3.length ? `${top3.map(x => esc(x.nome)).join(', ').replace(/, ([^,]*)$/, ' e $1')} somam ${pc(100 * s3 / tot)} do valor` : '', extra: pilulas('metrica', E.metrica, metricas) })}
    ${fichaComarca(r)}${ranking(r)}`;
}

// -- Ritmo ---------------------------------------------------------------------------------------------------------------
function corrida(d) {
  const s = d.serie || [];
  if (!s.length) return '';
  const ult = s[s.length - 1], anos = [...new Set(s.map(m => m.ano))], marco = marcoDe(d);
  if (!E.anos) E.anos = new Set(anos.slice(-4));
  const acc = {};
  for (const a of anos) {
    const meses = s.filter(m => m.ano === a), pts = [0];
    let soma = 0;
    for (let mes = 1; mes <= 12; mes++) {
      if (a === ult.ano && mes > ult.mes) break;
      const m = meses.find(x => x.mes === mes);
      if (!m && mes < (meses[0]?.mes || 1)) { pts.push(null); continue; }
      soma += m?.valor || 0;
      pts.push(soma);
    }
    acc[a] = pts;
  }
  const atual = ult.ano, ant = atual - 1, k = acc[atual].length - 1;
  const vis = anos.filter(a => E.anos.has(a) || a === atual);
  const W = 340, H = 190, L = 40, R = 82, T = 12, B = 20;  // à direita, o rótulo do fim de cada linha ("2025 R$ 269,2 mi")
  const max = Math.max(1, ...vis.flatMap(a => acc[a].filter(v => v != null)));
  const x = i => L + (W - L - R) * i / 12, y = v => T + (H - T - B) * (1 - v / max);
  const cor = a => (a === atual ? '#0E7C72' : a === ant ? '#4A6580' : '#C3CBD3');
  const linhas = vis.sort((a, b) => (a === atual) - (b === atual) || (a === ant) - (b === ant)).map(a => {
    const p = acc[a].map((v, i) => (v == null ? null : `${f1(x(i))},${f1(y(v))}`)).filter(Boolean);
    const fim = acc[a].length - 1, vf = acc[a][fim];
    return `<polyline points="${p.join(' ')}" fill="none" stroke="${cor(a)}" stroke-width="${a === atual ? 3 : a === ant ? 2 : 1.3}" stroke-linejoin="round" stroke-linecap="round"/>
      ${vf != null && (a === atual || a === ant) ? `<circle cx="${f1(x(fim))}" cy="${f1(y(vf))}" r="${a === atual ? 3.5 : 2.5}" fill="${cor(a)}"/><text x="${f1(x(fim) + 5)}" y="${f1(y(vf) + 4)}" class="bq-svg-rot">${a} ${esc(curto(vf))}</text>` : ''}`;
  }).join('');
  const mk = marco && marco.ano === atual ? `<line x1="${f1(x(marco.mes - 1))}" x2="${f1(x(marco.mes - 1))}" y1="${T}" y2="${H - B}" stroke="#0E9C8A" stroke-dasharray="3 3"/><text x="${f1(x(marco.mes - 1) + 3)}" y="${T + 8}" class="bq-svg-marco">assumimos</text>` : '';
  const eixo = MESES.map((m, i) => `<text x="${f1(x(i + 1) - (W - L - R) / 24)}" y="${H - 6}" class="bq-svg-eixo" text-anchor="middle">${m[0].toUpperCase()}</text>`).join('')
    + `<text x="${L - 4}" y="${T + 4}" class="bq-svg-eixo" text-anchor="end">${esc(curto(max).replace('R$ ', ''))}</text><line x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}" stroke="#E2E8F0"/>`;
  const noPonto = a => acc[a]?.[Math.min(k, acc[a].length - 1)];
  const v = acc[ant] ? varia(noPonto(atual), noPonto(ant)) : null;
  const frase = v == null ? '' : `<p class="bq-frase">${atual} está <b class="${v > 0 ? 'bq-pior' : 'bq-melhor'}">${pct(v)}</b> ${v > 0 ? 'acima' : 'abaixo'} de ${ant} no mesmo ponto do ano (${MESES[k - 1] || ''}).</p>`;
  const chips = anos.map(a => `<button type="button" class="bq-pil${vis.includes(a) ? ' ativa' : ''}${a === atual ? ' fixa' : ''}" data-bq-anoc="${a}" aria-pressed="${vis.includes(a)}"${a === atual ? ' disabled' : ''}><i data-bq-cor="${cor(a)}"></i>${a}</button>`).join('');
  return cartao('Corrida do acumulado', `<svg viewBox="0 0 ${W} ${H}" class="bq-svg" role="img" aria-label="Valor acumulado de janeiro a dezembro, por ano">${mk}${eixo}${linhas}</svg>${frase}
    <div class="bq-pilulas">${chips}</div>`, { sub: 'cada ano de janeiro a dezembro' });
}

function mesAMes(d) {
  const s = d.serie || [];
  const com = s.map((m, i) => ({ m, i, ant: s.find(x => x.ano === m.ano - 1 && x.mes === m.mes) })).filter(x => !x.m.parcial && x.ant?.valor).slice(-12);
  if (!com.length) return '';
  const at = new Set(atipicos(d).map(x => x.i)), CAP = 150;
  const linhas = com.map(x => {
    const v = varia(x.m.valor, x.ant.valor), w = Math.min(CAP, Math.abs(v)) / CAP * 50;
    return `<div class="bq-div" data-bq-dica="${esc(`${MESES_LONGOS[x.m.mes - 1]}/${x.m.ano}: ${curto(x.m.valor)} · ${MESES_LONGOS[x.m.mes - 1]}/${x.m.ano - 1}: ${curto(x.ant.valor)}`)}">
      <span class="bq-div-m mono">${rotMes(x.m.ano, x.m.mes)}${at.has(x.i) ? ' <b class="bq-atipico" title="fora do padrão dos 12 meses anteriores">!</b>' : ''}</span>
      <span class="bq-div-trilho"><i class="${v > 0 ? 'sobe' : 'cai'}" data-bq-w="${f1(w)}"></i></span>
      <span class="bq-div-v mono ${v > 0 ? 'bq-pior' : 'bq-melhor'}">${pct(v)}</span></div>`;
  }).join('');
  const abaixo = com.filter(x => x.m.valor < x.ant.valor).length;
  return cartao('Mês contra o mesmo mês do ano anterior', `<div class="bq-divs">${linhas}</div>
    <div class="bq-dica" aria-live="polite">${abaixo} de ${com.length} meses abaixo do ano anterior${at.size ? ' · “!” = mês fora do padrão' : ''}</div>`, { sub: '▲ vermelho subiu · ▼ azul caiu' });
}

function calendario(d) {
  const dias = d.dias || {};
  const anos = [...new Set(Object.keys(dias).map(x => +x.slice(0, 4)))].sort();
  if (!anos.length) return '';
  const ano = anos.includes(E.anoCal) ? E.anoCal : anos[anos.length - 1];
  const max = Math.max(1, ...Object.entries(dias).filter(([k]) => +k.slice(0, 4) === ano).map(([, v]) => v[0]));
  const picosAno = (d.picos || []).filter(p => +String(p.data).slice(0, 4) === ano);
  const destaque = new Set(picosAno.slice(0, 3).map(p => p.data));
  const metade = (m0, m1) => {  // um semestre: colunas = semanas, linhas = dias da semana (dom → sáb)
    const ini = new Date(Date.UTC(ano, m0, 1)), fim = new Date(Date.UTC(ano, m1, 0));
    const off = ini.getUTCDay(), n = Math.round((fim - ini) / 864e5) + 1, cols = Math.ceil((n + off) / 7);
    const C = 11.5, G = 2;
    let cel = '';
    for (let i = 0; i < n; i++) {
      const dt = new Date(ini.getTime() + i * 864e5), iso = dt.toISOString().slice(0, 10), v = dias[iso];
      const k = i + off, cx = Math.floor(k / 7), cy = k % 7, t = v ? Math.max(0.18, Math.sqrt(v[0] / max)) : 0;
      cel += `<rect x="${cx * (C + G)}" y="${cy * (C + G) + 12}" width="${C}" height="${C}" rx="2" fill="${v ? '#0E7C72' : '#EDF2F2'}"${v ? ` fill-opacity="${f1(t)}"` : ''}${destaque.has(iso) ? ' stroke="#D04A3F" stroke-width="1.6"' : ''}${v ? ` class="bq-toque" data-bq-dica="${esc(`${dataLonga(iso)}: ${curto(v[0])} · ${num(v[1])} bloqueio(s)`)}"` : ''}/>`;
    }
    const rotMeses = Array.from({ length: m1 - m0 }, (_, j) => {
      const p = new Date(Date.UTC(ano, m0 + j, 1)), k = Math.round((p - ini) / 864e5) + off;
      return `<text x="${Math.floor(k / 7) * (C + G)}" y="9" class="bq-svg-eixo">${MESES[m0 + j]}</text>`;
    }).join('');
    return `<svg viewBox="0 0 ${cols * (C + G)} ${7 * (C + G) + 12}" class="bq-svg bq-cal" role="img" aria-label="Calendário de ${MESES_LONGOS[m0]} a ${MESES_LONGOS[m1 - 1]} de ${ano}">${rotMeses}${cel}</svg>`;
  };
  const picos = picosAno.slice(0, 5).map(p => `<div class="linha"><span class="tx"><b class="mono">${esc(dataLonga(p.data))}</b><small>${esc(p.comarca || 'comarca não informada')} · ${plural(p.qtd, 'bloqueio', 'bloqueios')}</small></span><span class="dir mono">${esc(curto(p.valor))}</span></div>`).join('');
  const chips = anos.length > 1 ? `<div class="bq-pilulas">${anos.map(a => `<button type="button" class="bq-pil${a === ano ? ' ativa' : ''}" data-bq-anocal="${a}" aria-pressed="${a === ano}">${a}</button>`).join('')}</div>` : '';
  return cartao(`Calendário de ${ano}`, `${chips}${metade(0, 6)}${metade(6, 12)}
    <div class="bq-dica" aria-live="polite">Toque num dia. Contorno vermelho = os 3 maiores picos do ano.</div>
    <div class="bq-escala"><span>menos</span>${[0.18, 0.4, 0.62, 0.85, 1].map(t => `<i data-bq-op="${t}"></i>`).join('')}<span>mais</span></div>
    ${picos ? `<div class="secao"><h2>Maiores picos</h2></div><div class="lista">${picos}</div>` : ''}`, { sub: 'cada quadrado é um dia' });
}

function ticket(d) {
  const t = d.ticket || {}, ks = Object.keys(t).sort().slice(-18);
  if (!ks.length) return '';
  const W = 340, H = 150, L = 34, R = 8, T = 10, B = 20, meio = 64;
  const maxQ = Math.max(1, ...ks.map(k => t[k][0])), maxV = Math.max(1, ...ks.map(k => t[k][4] ?? 0));
  const bw = (W - L - R) / ks.length;
  const yq = q => T + (meio - T) * (1 - q / maxQ), yv = v => meio + 14 + (H - B - meio - 14) * (1 - v / maxV);
  const barras = ks.map((k, i) => `<rect x="${f1(L + i * bw + bw * 0.2)}" y="${f1(yq(t[k][0]))}" width="${f1(bw * 0.6)}" height="${f1(meio - yq(t[k][0]))}" rx="1.5" fill="#9CCFC9" class="bq-toque"
    data-bq-dica="${esc(`${rotMes(+k.slice(0, 4), +k.slice(5, 7))}: ${num(t[k][0])} bloqueio(s) · típico ${curto(t[k][3])} (metade entre ${curto(t[k][2])} e ${curto(t[k][4])})`)}"/>`).join('');
  const faixa = ks.map((k, i) => `${f1(L + i * bw + bw / 2)},${f1(yv(t[k][4] ?? 0))}`).join(' ') + ' ' + ks.slice().reverse().map((k, j) => `${f1(L + (ks.length - 1 - j) * bw + bw / 2)},${f1(yv(t[k][2] ?? 0))}`).join(' ');
  const med = ks.map((k, i) => `${f1(L + i * bw + bw / 2)},${f1(yv(t[k][3] ?? 0))}`).join(' ');
  const rot = ks.map((k, i) => (+k.slice(5, 7) === 1 || i === 0 || i === ks.length - 1 ? `<text x="${f1(L + i * bw + bw / 2)}" y="${H - 6}" class="bq-svg-eixo" text-anchor="middle">${rotMes(+k.slice(0, 4), +k.slice(5, 7))}</text>` : '')).join('');
  return cartao('Volume × valor típico', `<svg viewBox="0 0 ${W} ${H}" class="bq-svg" role="img" aria-label="Quantidade de bloqueios por mês e o valor típico">
    <text x="${L - 4}" y="${T + 6}" class="bq-svg-eixo" text-anchor="end">${num(maxQ)}</text><text x="${L - 4}" y="${meio + 22}" class="bq-svg-eixo" text-anchor="end">${esc(curto(maxV).replace('R$ ', ''))}</text>
    ${barras}<polygon points="${faixa}" fill="#2EC4B6" fill-opacity=".18"/><polyline points="${med}" fill="none" stroke="#0E7C72" stroke-width="2"/>${rot}</svg>
    <div class="bq-dica" aria-live="polite">Barras: bloqueios por mês. Linha: o valor típico (mediana); faixa: a metade do meio (25% a 75%).</div>`, { sub: 'últimos 18 meses' });
}

const ritmo = d => `${corrida(d)}${mesAMes(d)}${calendario(d)}${ticket(d)}`;

// -- Composição ----------------------------------------------------------------------------------------------------------
function rosca(r) {
  const tot = r.total.valor || 1, g = {};
  for (const c of r.categorias || []) {
    const k = DOBRA[c.chave] || c.chave, x = g[k] || (g[k] = { valor: 0, qtd: 0, ant: 0 });
    x.valor += c.valor; x.qtd += c.qtd; x.ant += c.ant || 0;
  }
  const itens = CAT.filter(([k]) => g[k]?.valor).map(([k, nome, cor]) => ({ k, nome, cor, ...g[k] }));
  if (!itens.length) return cartao('O que se bloqueia', '<div class="vazio"><b>Sem categorias neste recorte</b></div>');
  const cx = 100, cy = 100, R1 = 88, R0 = 58;
  let ang = -Math.PI / 2;
  const arcos = itens.map(it => {
    const a = 2 * Math.PI * it.valor / tot, a0 = ang, a1 = ang + a - (itens.length > 1 ? 0.012 : 0);
    ang += a;
    const p = (rr, t) => `${f1(cx + rr * Math.cos(t))},${f1(cy + rr * Math.sin(t))}`, grande = a1 - a0 > Math.PI ? 1 : 0;
    const dd = a >= 2 * Math.PI - 0.001
      ? `M${p(R1, 0)} A${R1},${R1} 0 1 1 ${p(R1, Math.PI)} A${R1},${R1} 0 1 1 ${p(R1, 0)} M${p(R0, 0)} A${R0},${R0} 0 1 0 ${p(R0, Math.PI)} A${R0},${R0} 0 1 0 ${p(R0, 0)}`
      : `M${p(R1, a0)} A${R1},${R1} 0 ${grande} 1 ${p(R1, a1)} L${p(R0, a1)} A${R0},${R0} 0 ${grande} 0 ${p(R0, a0)} Z`;
    return `<path d="${dd}" fill="${it.cor}" fill-rule="evenodd" class="bq-toque" data-bq-dica="${esc(`${it.nome}: ${curto(it.valor)} · ${pc(100 * it.valor / tot, 1)} · ${num(it.qtd)} bloqueio(s)`)}"/>`;
  }).join('');
  const leg = itens.map(it => `<div class="linha"><i class="bq-quad" data-bq-cor="${it.cor}"></i><span class="tx"><b>${esc(it.nome)}</b><small>${esc(curto(it.valor))} · ${plural(it.qtd, 'bloqueio', 'bloqueios')}</small></span>
    <span class="dir"><b class="mono">${pc(100 * it.valor / tot)}</b>${it.ant && it.k !== 'sem_tipo' ? chip(varia(it.valor, it.ant)) : ''}</span></div>`).join('');
  return cartao('O que se bloqueia', `<svg viewBox="0 0 200 200" class="bq-svg bq-rosca" role="img" aria-label="Composição por categoria">${arcos}
      <text x="100" y="96" text-anchor="middle" class="bq-svg-centro">${esc(curto(tot))}</text><text x="100" y="116" text-anchor="middle" class="bq-svg-eixo">${num(r.total.qtd)} bloqueios</text></svg>
    <div class="bq-dica" aria-live="polite">Toque numa fatia.</div><div class="lista">${leg}</div>`, { sub: rotRecorte(r) });
}

function natureza(d) {
  const nat = d.naturezas || {}, tot = Object.values(nat).reduce((a, x) => a + (x?.valor || 0), 0);
  if (!tot) return '';
  const partes = Object.entries(nat).filter(([, x]) => x?.valor);
  return cartao('Natureza', `<div class="bq-empilhada">${partes.map(([k, x]) => `<i data-bq-w="${f1(100 * x.valor / tot)}" data-bq-cor="${COR_NAT[k] || '#94A3B8'}" title="${esc(x.nome || k)}"></i>`).join('')}</div>
    <div class="bq-legenda">${partes.map(([k, x]) => `<span><i data-bq-cor="${COR_NAT[k] || '#94A3B8'}"></i>${esc(x.nome || k)} <b>${pc(100 * x.valor / tot)}</b> ${esc(curto(x.valor))}</span>`).join('')}</div>`,
  { sub: `no período escolhido · ${esc(curto(tot))}` });
}

function situacoes(d) {
  const ps = d.por_situacao || {}, nomes = d.situacoes || {};
  const etapas = ORDEM_SIT.filter(k => ps[k]?.qtd);
  if (!etapas.length) {  // o cartão fica, com o aviso: as planilhas ainda não trazem o acompanhamento das situações
    return cartao('Situação dos bloqueios', `<div class="bq-nota">Nenhum bloqueio do período tem situação registrada ainda (${ORDEM_SIT.map(k => esc(nomes[k] || k)).join(' → ')}).</div>`,
      { sub: 'do determinado à devolução' });
  }
  const tons = ['#94A3B8', '#123B40', '#0E7C72', '#1BAF7A', '#10B981', '#047857'];
  return cartao('Situação dos bloqueios', `<div class="bq-funil">${etapas.map(k => `<div class="bq-etapa" data-bq-cor="${tons[ORDEM_SIT.indexOf(k)]}">
      <small>${esc(nomes[k] || k)}</small><b class="mono">${num(ps[k].qtd)}</b><span class="mono">${esc(curto(ps[k].valor))}</span></div>`).join('<span class="bq-seta" aria-hidden="true">→</span>')}</div>`,
  { sub: 'do determinado à devolução' });
}

function itensPonte(r) {
  if (E.ponte === 'categoria') {
    const g = {};
    for (const c of r.categorias || []) { const k = DOBRA[c.chave] || c.chave; g[k] = (g[k] || 0) + (c.valor - (c.ant || 0)); }
    return CAT.filter(([k]) => g[k]).map(([k, nome]) => ({ nome: nome.split(',')[0], d: g[k] }));
  }
  if (E.ponte === 'comarca') return (r.comarcas?.todos || []).map(c => ({ nome: c.nome, d: c.valor - (c.ant || 0) }))
    .concat((r.comarcas?.zeradas || []).map(z => ({ nome: z.nome, d: -(z.ant || 0) })));
  return ORDEM_FONTES.filter(f => r.fontes?.[f]).map(f => ({ nome: CURTO_FONTE[f], d: (r.fontes[f].atual?.valor || 0) - (r.fontes[f].anterior?.valor || 0) }));
}

// a ponte: do mesmo período do ano anterior ao recorte, degrau por degrau (fecha nos dois totais: "demais e ajustes")
function ponte(r) {
  const a0 = r.anterior?.valor || 0, a1 = r.total?.valor || 0;
  if (!a0 && !a1) return '';
  let itens = itensPonte(r).filter(x => x.d).sort((x, y) => Math.abs(y.d) - Math.abs(x.d));
  const maiores = itens.slice(0, 5), resto = (a1 - a0) - maiores.reduce((s, x) => s + x.d, 0);
  itens = [...maiores, ...(Math.abs(resto) >= 100 ? [{ nome: 'demais e ajustes', d: resto, demais: true }] : [])];
  let acc = a0;
  const pontos = [a0, a1];
  const passos = itens.map(x => { const de = acc; acc += x.d; pontos.push(de, acc); return { ...x, de, ate: acc }; });
  const lo = Math.min(0, ...pontos), hi = Math.max(...pontos) || 1, esc1 = v => 100 * (v - lo) / (hi - lo);
  const barra = (rot, de, ate, cls, valor) => `<div class="bq-ponte-l"><span class="bq-ponte-r">${esc(rot)}</span>
    <span class="bq-ponte-t"><i class="${cls}" data-bq-x="${f1(esc1(Math.min(de, ate)))}" data-bq-w="${f1(Math.max(0.6, Math.abs(esc1(ate) - esc1(de))))}"></i></span><span class="bq-ponte-v mono">${valor}</span></div>`;
  const motor = maiores[0];
  const frase = motor ? `<p class="bq-frase">${a1 > a0 ? 'A alta' : 'A queda'} de <b>${esc(curto(Math.abs(a1 - a0)))}</b> veio sobretudo de <b>${esc(motor.nome)}</b> (${motor.d > 0 ? '+' : '−'}${esc(curto(Math.abs(motor.d)).replace('−', ''))}).</p>` : '';
  return cartao('Por que mudou', `${pilulas('ponte', E.ponte, [['fonte', 'por fonte'], ['categoria', 'por categoria'], ['comarca', 'por comarca']])}
    <div class="bq-ponte">${barra(r.de_ant ? rotRecorte({ de: r.de_ant, ate: r.ate_ant }) : rotAnterior(r), 0, a0, 'base', esc(curto(a0)))}
      ${passos.map(p => barra(p.nome, p.de, p.ate, p.demais ? 'demais' : p.d > 0 ? 'sobe' : 'cai', `${p.d > 0 ? '+' : '−'}${esc(curto(Math.abs(p.d)).replace('−', ''))}`)).join('')}
      ${barra(rotRecorte(r), 0, a1, 'fim', esc(curto(a1)))}</div>${frase}`, { sub: 'sobe = vermelho · cai = azul' });
}

function composicao(d) {
  const r = recorteDe(d);
  return `${seletorRecorte(d) ? `<div class="bq-topo-pilulas">${seletorRecorte(d)}</div>` : ''}${r ? rosca(r) : ''}${natureza(d)}${situacoes(d)}${r ? ponte(r) : ''}`;
}

// -- montagem ------------------------------------------------------------------------------------------------------------
function topo() {
  return `<header class="topo"><div class="topo-linha"><h1 class="bq-titulo">${AREA.bloqueometro ? ladrilho(AREA.bloqueometro) : ic('cadeado')}Bloqueômetro</h1></div>
    <div class="segmento" role="tablist">${ABAS.map(([id, nome]) => `<button role="tab" data-bq-aba="${id}" class="${id === E.aba ? 'ativo' : ''}" aria-selected="${id === E.aba}">${nome}</button>`).join('')}</div>
    <div class="sub-topo"><span class="mono" id="bq-faixa"></span></div></header>`;
}

// tamanhos e cores que dependem do dado: pelo CSSOM (a política da página não aceita estilo escrito no HTML)
function aplicar(corpo) {
  corpo.querySelectorAll('[data-bq-w]').forEach(i => { i.style.width = `${i.dataset.bqW}%`; });
  corpo.querySelectorAll('[data-bq-x]').forEach(i => { i.style.left = `${i.dataset.bqX}%`; });
  corpo.querySelectorAll('[data-bq-h]').forEach(i => { i.style.height = `${i.dataset.bqH}%`; });
  corpo.querySelectorAll('[data-bq-cor]').forEach(i => { i.style.setProperty('--bq-cor', i.dataset.bqCor); });
  corpo.querySelectorAll('[data-bq-op]').forEach(i => { i.style.opacity = i.dataset.bqOp; });
  // a faixa de pílulas rola até a escolhida (o ano atual ficava escondido à direita)
  corpo.querySelectorAll('.bq-pilulas').forEach(f => { const a = f.querySelector('.ativa:not(.fixa)') || f.querySelector('.ativa'); if (a && a.offsetLeft + a.offsetWidth > f.clientWidth) f.scrollLeft = a.offsetLeft - 12; });
}

function desenhar(tela) {
  const corpo = tela.querySelector('main');
  if (!D) return;
  tela.querySelector('#bq-faixa').textContent = `${dataLonga(D.periodo_de)} → ${dataLonga(D.periodo_ate)}${D.corte ? ` · dados até ${dataLonga(D.corte)}` : ''}${D.atualizado ? ` · lido ${String(D.atualizado).slice(11, 16)}` : ''}`;
  corpo.innerHTML = E.aba === 'mapa' ? mapaAba(D) : E.aba === 'ritmo' ? ritmo(D) : E.aba === 'composicao' ? composicao(D) : visao(D);
  corpo.insertAdjacentHTML('beforeend', '<p class="bq-fonte">Planilhas de bloqueios do financeiro da SES · comparações sempre com o mesmo período do ano anterior</p>');
  aplicar(corpo);
}

async function carregar(tela, vivo) {
  const corpo = tela.querySelector('main');
  corpo.innerHTML = carregando();
  D = await api('bloqueometro/graficos', E.q);
  if (!vivo()) return;
  if (!D.recortes?.[E.recorte]) E.recorte = D.recortes?.gestao ? 'gestao' : 'periodo';
  desenhar(tela);
}

async function garantirMapa(tela, vivo) {
  if (MAPA) return;
  try { MAPA = await api('bloqueometro/mapa'); } catch (e) { if (vivo()) tela.querySelector('.bq-mapa-espera')?.replaceWith(Object.assign(document.createElement('div'), { className: 'aviso', textContent: `O mapa não carregou: ${e.message || e}` })); return; }
  if (vivo() && E.aba === 'mapa') desenhar(tela);
}

export async function abrir(tela, _partes, vivo) {
  tela.innerHTML = topo() + '<main></main>';
  const corpo = tela.querySelector('main');
  const recarregar = () => carregar(tela, vivo).catch(e => { if (vivo()) corpo.innerHTML = falha(e); });
  tela.querySelector('.segmento').addEventListener('click', ev => {
    const b = ev.target.closest('[data-bq-aba]');
    if (!b || b.dataset.bqAba === E.aba) return;
    E.aba = b.dataset.bqAba;
    tela.querySelectorAll('[data-bq-aba]').forEach(x => { x.classList.toggle('ativo', x === b); x.setAttribute('aria-selected', String(x === b)); });
    desenhar(tela);
    window.scrollTo(0, 0);
    if (E.aba === 'mapa') garantirMapa(tela, vivo);
  });
  corpo.addEventListener('click', ev => {
    const t = ev.target;
    const el = (sel) => t.closest(sel);
    let b;
    if ((b = el('[data-bq-recorte]'))) { E.recorte = b.dataset.bqRecorte; desenhar(tela); return; }
    if ((b = el('[data-bq-metrica]'))) { E.metrica = b.dataset.bqMetrica; desenhar(tela); return; }
    if ((b = el('[data-bq-ponte]'))) { E.ponte = b.dataset.bqPonte; desenhar(tela); return; }
    if ((b = el('[data-bq-anocal]'))) { E.anoCal = +b.dataset.bqAnocal; desenhar(tela); return; }
    if ((b = el('[data-bq-anoc]'))) { const a = +b.dataset.bqAnoc; if (E.anos.has(a)) E.anos.delete(a); else E.anos.add(a); desenhar(tela); return; }
    if ((b = el('[data-bq-todas]'))) { E.todas = !E.todas; desenhar(tela); return; }
    if ((b = el('[data-bq-fechar]'))) { E.sel = ''; desenhar(tela); return; }
    if ((b = el('[data-bq-comarca]'))) {
      E.sel = E.sel === b.dataset.bqComarca ? '' : b.dataset.bqComarca;
      desenhar(tela);
      tela.querySelector(E.sel ? '#bq-ficha' : '.bq-mapa')?.scrollIntoView({ block: 'start', behavior: 'smooth' });  // para abaixo do topo fixo (scroll-margin)
      return;
    }
    if ((b = el('[data-bq-ano]'))) { const a = +b.dataset.bqAno; E.q = a ? { ano: a, mes: 0 } : { ano: 0 }; recarregar(); return; }
    if ((b = el('[data-bq-mes]'))) {
      const m = +b.dataset.bqMes, a = Number(E.q.ano) || +String(D?.periodo_ate || '').slice(0, 4);
      E.q = { ano: a, mes: m };
      recarregar();
      return;
    }
    if ((b = el('[data-bq-dica]'))) {  // toque num ponto de gráfico: a explicação na linha logo abaixo dele
      const dica = b.closest('.bq-cartao')?.querySelector('.bq-dica');
      if (dica) dica.textContent = b.dataset.bqDica;
    }
  });
  await recarregar();
}
