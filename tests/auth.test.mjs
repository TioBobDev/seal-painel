// node --test tests/   (Node 22+: lê .ts direto)
import test from 'node:test';
import assert from 'node:assert/strict';

process.env.SESSAO_SEGREDO = 'segredo-de-teste-com-mais-de-32-caracteres-ok';
process.env.GOOGLE_CLIENT_ID = 'cliente-teste.apps.googleusercontent.com';
const S = await import('../src/lib/sessao.ts');
const G = await import('../src/lib/google.ts');

test('sessão assinada volta igual e vence', () => {
  const t = S.criarSessao('Ana@Exemplo.com', 1000);
  assert.equal(S.verificar(t, 1000 + 60).email, 'ana@exemplo.com');
  assert.equal(S.verificar(t, 1000 + S.DURACAO_SESSAO_S + 1), null);
});
test('sessão adulterada, truncada ou de outro segredo é recusada', () => {
  const t = S.criarSessao('ana@exemplo.com');
  const [c, s] = t.split('.');
  const falso = Buffer.from(JSON.stringify({ email: 'chefe@exemplo.com', exp: 9e9 })).toString('base64url');
  for (const ruim of [`${falso}.${s}`, `${c}.${s.slice(0, -2)}AA`, c, '', 'a.b.c', `${c}.${s}.x`, 'x'.repeat(5000), undefined, null]) assert.equal(S.verificar(ruim), null);
  process.env.SESSAO_SEGREDO = 'outro-segredo-diferente-com-mais-de-32-caracteres';
  assert.equal(S.verificar(t), null);
  process.env.SESSAO_SEGREDO = 'segredo-de-teste-com-mais-de-32-caracteres-ok';
});
test('segredo curto não é aceito', () => {
  const antigo = process.env.SESSAO_SEGREDO; process.env.SESSAO_SEGREDO = 'curto';
  assert.throws(() => S.criarSessao('a@b.c')); process.env.SESSAO_SEGREDO = antigo;
});
test('sessão nova só vale se for posterior à última troca de senha', () => {
  const t = S.verificar(S.criarSessao('ana@exemplo.com', 5000), 5001);
  assert.ok(S.sessaoVigente(t, null));
  assert.ok(S.sessaoVigente(t, 5000 * 1000));          // criada no mesmo segundo da troca: vale
  assert.ok(!S.sessaoVigente(t, 5001 * 1000));         // a troca veio depois: cai
});

const idt = c => `a.${Buffer.from(JSON.stringify(c)).toString('base64url')}.c`;
const ok = { iss: 'https://accounts.google.com', aud: 'cliente-teste.apps.googleusercontent.com', exp: 2000, nonce: 'n1', email: 'Ana@Exemplo.com', email_verified: true };
test('id_token: confere emissor, destinatário, validade, nonce e e-mail', () => {
  assert.deepEqual(G.declaracoes(idt(ok), 'n1', 1000), { email: 'ana@exemplo.com', emailVerificado: true });
  assert.equal(G.declaracoes(idt({ ...ok, email_verified: false }), 'n1', 1000).emailVerificado, false);
  for (const [mud, msg] of [[{ iss: 'https://falso.com' }, /emissor/], [{ aud: 'outro' }, /destinat/], [{ exp: 500 }, /vencido/], [{ nonce: 'x' }, /nonce/], [{ email: undefined }, /sem e-mail/]])
    assert.throws(() => G.declaracoes(idt({ ...ok, ...mud }), 'n1', 1000), msg);
  assert.throws(() => G.declaracoes('so.duas', 'n1'));
});
test('PKCE: o desafio é o SHA-256 do verificador', () => {
  assert.equal(G.desafioPKCE('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'), 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
});
test('sessão guarda como a pessoa entrou', () => {
  assert.equal(S.verificar(S.criarSessao('a@b.co')).via, 'senha');
  assert.equal(S.verificar(S.criarSessao('a@b.co', undefined, 'google')).via, 'google');
});
