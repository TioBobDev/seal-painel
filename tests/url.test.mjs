import test from 'node:test';
import assert from 'node:assert/strict';
process.env.URL_PUBLICA = 'https://painel.exemplo.gov.br';
delete process.env.ORIGENS_EXTRAS;
const U = await import('../src/lib/url.ts');

test('só o endereço oficial é aceito; sem cabeçalho Origin vale o oficial', () => {
  assert.equal(U.origemDoPedido('https://painel.exemplo.gov.br'), 'https://painel.exemplo.gov.br');
  assert.equal(U.origemDoPedido(null), 'https://painel.exemplo.gov.br');
  for (const ruim of ['http://10.15.22.45:3000', 'https://malvado.example', 'https://painel.exemplo.gov.br.malvado.example', 'null']) assert.equal(U.origemDoPedido(ruim), null);
});
test('ORIGENS_EXTRAS libera só o que está na lista (para teste)', () => {
  process.env.ORIGENS_EXTRAS = ' http://10.15.22.45:3000/ , http://192.168.1.5:3000 ';
  assert.equal(U.origemDoPedido('http://10.15.22.45:3000'), 'http://10.15.22.45:3000');
  assert.equal(U.origemDoPedido('http://192.168.1.5:3000'), 'http://192.168.1.5:3000');
  assert.equal(U.origemDoPedido('http://10.15.22.46:3000'), null);
  delete process.env.ORIGENS_EXTRAS;
});
