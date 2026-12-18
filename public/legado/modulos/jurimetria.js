// Jurimetria no painel web: a "Previsão" do SEAL em versão de totais. Depois de uma decisão de certo tipo, o que veio na decisão
// seguinte (bloqueio, reiteração, multa…), no lote inteiro e por órgão. É FREQUÊNCIA no lote do SIGADoc, não o que vai acontecer
// num processo. Nada de juiz (nome ou números) nem de frases-modelo: o SEAL não publica. Dados: api('jurimetria').
import { api, esc, num, ic, topoArea, carregando, falha } from '../app.js';

const n0 = v => Math.max(0, Math.trunc(Number(v) || 0));
const lista = v => (Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []);
const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const pc = x => (typeof x === 'number' && Number.isFinite(x) ? `${Math.round(100 * Math.min(1, Math.max(0, x)))}%` : '—');
let estado = { situacao: '', evento: '' };

function base(x) {
  const t = obj(x);
  if (!n0(t.n)) return 'sem base';
  return `${num(n0(t.k))} de ${num(n0(t.n))} pares em ${num(n0(t.procs))} processo${n0(t.procs) === 1 ? '' : 's'} · entre ${pc(t.li)} e ${pc(t.ls)}${t.indicio ? ' · indício' : ''}`;
}

function barra(rotulo, t, extra = '') {
  const x = obj(t), p = typeof x.p === 'number' ? x.p : 0;
  const nivel = p >= 0.4 ? ' alto' : p >= 0.2 ? ' medio' : '';
  return `<div class="prob${nivel}"><div class="r"><span>${rotulo}</span><b>${n0(x.n) ? pc(x.p) : '—'}</b></div>
    <div class="trilho"><i data-w="${Math.round(100 * Math.min(1, Math.max(0, p)))}"></i></div><small class="nota">${esc(base(x))}${extra}</small></div>`;
}

function desenhar(corpo, d) {
  if (d.existe === false) { corpo.innerHTML = '<div class="vazio"><b>Ainda sem previsão</b>O SEAL ainda não calculou a previsão.</div>'; return; }
  const m = obj(d.meta), sem = new Set(Array.isArray(m.sem_poder) ? m.sem_poder : []);
  const eventos = lista(d.eventos), situacoes = Array.isArray(d.situacoes) ? d.situacoes : [];
  if (!estado.situacao || !situacoes.includes(estado.situacao)) estado.situacao = situacoes.includes('ordem com ameaça de bloqueio') ? 'ordem com ameaça de bloqueio' : (situacoes[0] || '');
  if (!estado.evento || !eventos.some(e => e.codigo === estado.evento)) estado.evento = eventos[0]?.codigo || '';
  const rotEv = c => eventos.find(e => e.codigo === c)?.rotulo || c;
  const geral = lista(d.geral).find(s => s.situacao === estado.situacao) || {};
  const porOrgao = obj(obj(d.orgaos)[estado.situacao])[estado.evento] || { orgaos: [] };
  const sel = (nome, rot, ops, atual) => `<div class="form-campo"><label for="jur-${nome}">${rot}</label><select id="jur-${nome}" data-jur="${nome}">${ops.map(([v, r]) =>
    `<option value="${esc(v)}"${v === atual ? ' selected' : ''}>${esc(r)}</option>`).join('')}</select></div>`;
  corpo.innerHTML = `<div class="aviso-forte info">${ic('grafico')}<div><b>Como ler</b>${esc(d.aviso || 'É a frequência, no lote do SIGADoc, do que veio na decisão seguinte; não diz o que vai acontecer num processo.')}</div></div>
    <div class="cartao">${sel('situacao', 'Depois de', situacoes.map(s => [s, s]), estado.situacao)}
      ${sel('evento', 'veio na decisão seguinte', eventos.map(e => [e.codigo, e.rotulo]), estado.evento)}</div>
    <div class="cartao"><div class="titulo-cartao"><b>No lote inteiro</b></div>
      <p class="nota">Depois de "${esc(estado.situacao)}", o que veio na decisão seguinte (${num(n0(geral.n))} pares, ${num(n0(geral.procs))} processos):</p>
      ${eventos.map(e => barra(esc(e.rotulo), obj(geral.eventos)[e.codigo], sem.has(e.codigo) ? ' · sem poder de previsão' : '')).join('')}
      ${typeof geral.dias === 'number' ? `<div class="numero-grande">${num(Math.round(geral.dias))}<small>dias até a decisão seguinte (mediana)</small></div>` : ''}</div>
    <div class="secao"><h2 class="grande">Por órgão</h2><small>${esc(rotEv(estado.evento))}</small></div>
    <p class="nota">Só órgãos com processos bastantes para não identificar um caso; os maiores primeiro.</p>
    ${lista(porOrgao.orgaos).map(x => `<div class="cartao"><div class="titulo-cartao"><b>${esc(x.nome)}</b>${typeof x.dias === 'number' ? `<span class="etq">${num(Math.round(x.dias))} dias</span>` : ''}</div>
      ${barra('o que aconteceu', x)}
      <div class="par"><span>Previsão pela cadeia aprovada</span><span class="mono">${porOrgao.com_poder === false ? 'sem poder de previsão' : pc(x.previsao)}</span></div></div>`).join('')
      || '<div class="vazio"><b>Nenhum órgão com processos bastantes</b></div>'}
    ${m.gerado ? `<p class="nota">Calculada em ${esc(String(m.gerado).slice(0, 16).replace('T', ' '))} · ${num(n0(m.pares_teste))} pares de teste em ${num(n0(m.processos_teste))} processos.</p>` : ''}`;
  corpo.querySelectorAll('.trilho i').forEach(i => { i.style.width = `${i.dataset.w}%`; });
}

export async function abrir(tela, _partes, vivo) {
  tela.innerHTML = topoArea({ nome: 'Jurimetria', icone: 'grafico', sub: 'O passo seguinte, no lote inteiro e por órgão', voltar: '/painel/inicio', rotulo: 'Início' }) + `<main>${carregando()}</main>`;
  const corpo = tela.querySelector('main');
  let d;
  try { d = await api('jurimetria'); } catch (e) { if (vivo()) corpo.innerHTML = falha(e); return; }
  if (!vivo()) return;
  desenhar(corpo, d);
  corpo.addEventListener('change', ev => {
    const s = ev.target.closest('[data-jur]');
    if (!s) return;
    estado[s.dataset.jur] = s.value;
    desenhar(corpo, d);
  });
}
