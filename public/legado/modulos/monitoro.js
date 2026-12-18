// MONITORO no painel web: SÓ TOTAIS (nada de número de processo, teor, tarefa ou ação). É uma tela nova, no visual do SEAL
// no celular (cartões, números em monoespaçada, topo petróleo). A tela de trabalho do MONITORO continua só no SEAL.
// Dados: api('monitoro/painel'), o resumo que o SEAL publica.
import { api, esc, num, dataCurta, dataLonga, carregando, falha, plural, ladrilho, AREA } from '../app.js';

const SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
let D = null;

function topo() {
  return `<header class="topo topo-escuro"><div class="topo-linha">
      <span class="mo-logo">${AREA.monitoro ? ladrilho(AREA.monitoro) : ''}<span class="monitoro-palavra" aria-label="MONITORO">MONIT<b>O</b>RO</span></span>
    </div></header>
    <div class="faixa" id="faixa">carregando…</div>`;
}

const kpi = (rot, n, pe, cor) => `<div class="cartao kpi ${cor}"><div class="rot"><span>${rot}</span><i class="ponto"></i></div><div class="num">${num(n || 0)}</div><div class="pe">${pe}</div></div>`;

function barras(itens, { max = null } = {}) {
  const m = max || Math.max(1, ...itens.map(x => x.qtd || 0));
  return itens.map(x => `<div class="mo-barra-g"><span>${esc(x.rotulo)}</span><i data-w="${Math.round(100 * (x.qtd || 0) / m)}"></i><b class="mono">${num(x.qtd || 0)}</b></div>`).join('');
}

function agenda(d) {
  const dias = d.agenda || [];
  if (!dias.length) return '';
  const W = 340, H = 140, L = 8, R = 8, T = 16, B = 26;
  const max = Math.max(1, ...dias.map(x => x.fatais));
  const bw = (W - L - R) / dias.length, y = v => T + (H - T - B) * (1 - v / max);
  const barrasSvg = dias.map((x, k) => {
    const cx = L + k * bw, dt = new Date(x.data + 'T12:00:00'), fim = dt.getDay() === 0 || dt.getDay() === 6;
    return `<rect x="${(cx + bw * 0.16).toFixed(1)}" y="${y(x.fatais).toFixed(1)}" width="${(bw * 0.68).toFixed(1)}" height="${Math.max(0.5, H - B - y(x.fatais)).toFixed(1)}" rx="2" fill="${x.data === d.hoje ? '#E5484D' : fim ? '#C3CBD3' : '#0E7C72'}"/>
      ${x.fatais ? `<text x="${(cx + bw / 2).toFixed(1)}" y="${(y(x.fatais) - 3).toFixed(1)}" class="bq-svg-rot" text-anchor="middle">${x.fatais}</text>` : ''}
      <text x="${(cx + bw / 2).toFixed(1)}" y="${H - 14}" class="bq-svg-eixo" text-anchor="middle">${SEMANA[dt.getDay()][0].toUpperCase()}</text>
      <text x="${(cx + bw / 2).toFixed(1)}" y="${H - 3}" class="bq-svg-eixo" text-anchor="middle">${dataCurta(x.data).slice(0, 2)}</text>`;
  }).join('');
  const total = dias.reduce((s, x) => s + x.fatais, 0);
  return `<section class="cartao bq-cartao"><div class="bq-cab"><h3>Prazos fatais nos próximos dias</h3><small>${plural(total, 'prazo', 'prazos')} em ${dias.length} dias</small></div>
    <svg viewBox="0 0 ${W} ${H}" class="bq-svg" role="img" aria-label="Quantidade de prazos fatais por dia">${barrasSvg}</svg>
    <p class="nota">vermelho = hoje · cinza = fim de semana</p></section>`;
}

function desenhar(tela) {
  const corpo = tela.querySelector('main'), p = D.pulso || {};
  const t = D.indicadores?.tarefas || {}, it = D.indicadores?.intimacoes || {}, cf = D.conferir || {}, ob = D.obrigacoes || {}, ft = D.fontes || {};
  const f = tela.querySelector('#faixa');
  f.innerHTML = `${num(p.na_fila || 0)} na fila · <span class="q">${num(p.vencem_hoje || 0)}</span> vencem hoje · <span class="q">${num(p.vencidas || 0)}</span> vencidas aqui · `
    + `<span class="v">${num(p.chegaram_vencidas || 0)}</span> chegaram vencidas · ${num(p.spa_na_fila || 0)} no SPA`;
  const grupos = Object.entries(ob.grupos || {}).filter(([, n]) => n).map(([k, n]) => ({ rotulo: ob.rotulos?.[k] || k, qtd: n }));
  corpo.innerHTML = `
    <div class="grade2">${kpi('Vencem hoje', t.fatal_hoje, plural(t.hoje || 0, 'tarefa hoje', 'tarefas hoje'), 'c-coral')}
      ${kpi('Vencidas', t.fatal_vencida, plural(t.atrasadas || 0, 'atrasada', 'atrasadas'), 'c-coral')}
      ${kpi('Na fila', it.pendentes, plural(it.sem_processo || 0, 'sem processo', 'sem processo'), 'c-petroleo')}
      ${kpi('Esta semana', t.fatal_semana, plural(t.futuras || 0, 'futura', 'futuras'), 'c-agua')}</div>
    ${agenda(D)}
    ${cf.total ? `<div class="cartao"><div class="mo-conf-tit">A conferir · ${num(cf.total)}</div><p class="nota">capturas que pedem um olhar: só uma fonte, divergentes, prazo em horas</p>
      ${barras(cf.por_motivo || [])}</div>` : ''}
    ${(ft.itens || []).length ? `<div class="cartao"><div class="mo-conf-tit">Checagem das fontes</div>${ft.itens.map(x => `<div class="mo-fonte"><i class="mo-pt ${x.estado === 'ok' || x.completa ? 'verde' : x.estado === 'falhou' ? 'coral' : 'ambar'}"></i>
        <span>${esc(x.nome || x.fonte)}</span><small class="mono">${esc(x.ultima ? dataCurta(String(x.ultima).slice(0, 10)) + ' ' + String(x.ultima).slice(11, 16) : '—')}</small></div>`).join('')}
      ${D.checagem ? `<p class="nota mono">${num(D.checagem.confirmadas || 0)} confirmadas · ${num(D.checagem.so_uma_fonte || 0)} só uma fonte · ${num(D.checagem.divergentes || 0)} divergentes</p>` : ''}</div>` : ''}
    ${ob.total ? `<div class="cartao"><div class="mo-conf-tit">Cumprimento das ordens · ${num(ob.abertas || 0)} abertas de ${num(ob.total)}</div>${barras(grupos)}</div>` : ''}
    <p class="bq-fonte">Totais do MONITORO · ${D.atualizado ? `lido em ${esc(dataLonga(String(D.atualizado).slice(0, 10)))}` : ''} · o trabalho com os processos fica no SEAL</p>`;
  corpo.querySelectorAll('.mo-barra-g i[data-w]').forEach(i => { i.style.width = i.dataset.w + '%'; });
}

export async function abrir(tela, _partes, vivo) {
  tela.innerHTML = topo() + '<main></main>';
  const corpo = tela.querySelector('main');
  corpo.innerHTML = carregando();
  try {
    D = await api('monitoro/painel');
    if (vivo()) desenhar(tela);
  } catch (e) { if (vivo()) corpo.innerHTML = falha(e); }
}
