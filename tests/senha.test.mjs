import test from 'node:test';
import assert from 'node:assert/strict';
const P = await import('../src/lib/senha.ts');

test('hash confere a senha certa e recusa a errada; cada hash tem sal próprio', async () => {
  const h = await P.gerarHash('Minha-Senha-Forte-9');
  assert.ok(!h.includes('Minha-Senha'));
  assert.ok(await P.conferirSenha('Minha-Senha-Forte-9', h));
  assert.ok(!(await P.conferirSenha('minha-senha-forte-9', h)));
  assert.notEqual(h, await P.gerarHash('Minha-Senha-Forte-9'));
});
test('hash estragado ou de formato estranho nunca confere', async () => {
  for (const ruim of ['', 'x', 's1$a$b', 's2$1$1$1$a$b', 's1$32768$8$1$AAAA$']) assert.equal(await P.conferirSenha('qualquer', ruim), false);
  assert.equal(await P.conferirSenha('x'.repeat(500), await P.gerarHash('Abcdefgh-123')), false);
});
test('regras da senha', () => {
  assert.match(P.validarSenha('Curta1!'), /10 caracteres/);
  assert.match(P.validarSenha('somenteminusculas'), /3 desses tipos/);
  assert.match(P.validarSenha('Ana.Silva-2026', 'ana.silva@pge.mt.gov.br'), /e-mail/);
  assert.match(P.validarSenha('Senha12345!x'), /fácil/);
  assert.match(P.validarSenha('x'.repeat(200)), /no máximo/);
  assert.equal(P.validarSenha('Cavalo-Azul-77', 'ana@pge.mt.gov.br'), null);
});
test('a senha provisória gerada já cumpre as regras e não se repete', () => {
  const vistas = new Set();
  for (let i = 0; i < 200; i++) { const s = P.gerarProvisoria(); assert.equal(P.validarSenha(s), null, s); assert.ok(!/[0OIl1]/.test(s)); vistas.add(s); }
  assert.equal(vistas.size, 200);
});
test('freio por endereço', async () => {
  const L = await import('../src/lib/limite.ts'); L._zerarLimite();
  for (let i = 0; i < 30; i++) assert.ok(L.podeTentar('1.1.1.1', 1000));
  assert.ok(!L.podeTentar('1.1.1.1', 2000)); assert.ok(L.podeTentar('2.2.2.2', 2000));
  assert.ok(L.podeTentar('1.1.1.1', 1000 + 16 * 60_000));
});
