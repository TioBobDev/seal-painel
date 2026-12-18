// node --test tests/   (Node 22+: lê .ts direto). Sem rede: o fetch é falso.
import test from 'node:test';
import assert from 'node:assert/strict';

const D = await import('../src/lib/drive.ts');
const C = { clientId: 'i', clientSecret: 's', refreshToken: 'r', fileId: 'F1' };

function falso(respostas) {
  const chamadas = [];
  const f = async (url, init) => {
    chamadas.push({ url: String(url), init });
    const r = respostas.shift();
    if (r instanceof Error) throw r;
    return new Response(r.corpo, { status: r.status ?? 200 });
  };
  f.chamadas = chamadas;
  return f;
}
const token = { corpo: JSON.stringify({ access_token: 'AT', expires_in: 3600 }) };

test('credencial só existe com os 4 valores', () => {
  assert.equal(D.credencialDoAmbiente({}), null);
  assert.equal(D.credencialDoAmbiente({ PAINEL_DRIVE_CLIENT_ID: 'a', PAINEL_DRIVE_CLIENT_SECRET: 'b', PAINEL_DRIVE_REFRESH_TOKEN: 'c' }), null);
  assert.equal(D.credencialDoAmbiente({ PAINEL_DRIVE_CLIENT_ID: 'a', PAINEL_DRIVE_CLIENT_SECRET: 'b', PAINEL_DRIVE_REFRESH_TOKEN: 'c', PAINEL_DRIVE_FILE_ID: 'd' }).fileId, 'd');
});

test('lê o arquivo com o token e guarda por 30 segundos', async () => {
  D._zerar();
  const f = falso([token, { corpo: '{"a":1}' }]);
  assert.equal(await D.lerDoDrive(C, f, 1_000_000), '{"a":1}');
  assert.match(f.chamadas[1].url, /files\/F1\?alt=media$/);
  assert.equal(f.chamadas[1].init.headers.Authorization, 'Bearer AT');
  assert.equal(await D.lerDoDrive(C, f, 1_000_000 + 10_000), '{"a":1}'); // do guardado: sem nova chamada
  assert.equal(f.chamadas.length, 2);
});

test('depois de 30 segundos pergunta de novo, reaproveitando o token', async () => {
  D._zerar();
  const f = falso([token, { corpo: '{"a":1}' }, { corpo: '{"a":2}' }]);
  await D.lerDoDrive(C, f, 1_000_000);
  assert.equal(await D.lerDoDrive(C, f, 1_000_000 + 31_000), '{"a":2}');
  assert.equal(f.chamadas.length, 3);
});

test('Drive fora do ar: serve a última cópia boa; sem cópia, falha', async () => {
  D._zerar();
  await assert.rejects(D.lerDoDrive(C, falso([new Error('rede')]), 1));
  D._zerar();
  const f = falso([token, { corpo: '{"a":1}' }, { corpo: 'x', status: 503 }]);
  await D.lerDoDrive(C, f, 1_000_000);
  assert.equal(await D.lerDoDrive(C, f, 1_000_000 + 60_000), '{"a":1}');
});

test('resposta que não é JSON inteiro não vira cópia boa', async () => {
  D._zerar();
  await assert.rejects(D.lerDoDrive(C, falso([token, { corpo: '{"a":' }]), 1));
});
