// Cadastro no MySQL de verdade (o banco local). Rodar com:  node --env-file=.env.local --test tests/
// Usa só e-mails "@teste.local" e apaga tudo no fim.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';

const tem = !!process.env.DATABASE_URL;
const U = tem ? await import('../src/lib/usuarios.ts') : null;
const D = tem ? await import('../src/lib/db.ts') : null;
const S = tem ? await import('../src/lib/senha.ts') : null;
const opt = { skip: tem ? false : 'sem DATABASE_URL' };
const ADM = 'chefe-teste@teste.local', ANA = 'ana-teste@teste.local';
const dados = (o = {}) => ({ email: ANA, nome: 'Ana', ativo: true, admin: false, areas: ['homecare'], ...o });

async function limpar() { if (tem) { await D.banco().query("DELETE FROM usuarios WHERE email LIKE '%@teste.local'"); await D.banco().query("DELETE FROM registro WHERE quem LIKE '%@teste.local' OR alvo LIKE '%@teste.local%'"); } }
if (tem) await limpar();
after(async () => { await limpar(); if (tem) await D.fecharBanco(); });

test('cadastrar devolve senha provisória que entra e exige troca', opt, async () => {
  const adm = await U.salvar('x@teste.local', dados({ email: ADM, admin: true, areas: ['bloqueometro', 'homecare', 'monitoro'] }));
  assert.ok(adm.ok && adm.provisoria);
  const r = await U.salvar(ADM, dados({ areas: ['homecare', 'inventada'] }));
  assert.ok(r.ok && S.validarSenha(r.provisoria) === null);
  const e = await U.autenticar('ANA-teste@teste.local', r.provisoria);
  assert.deepEqual([e.ok, e.trocarSenha], [true, true]);
  const a = await U.acessoDe(ANA);
  assert.deepEqual([a.ativo, a.admin, a.areas, a.trocarSenha], [true, false, ['homecare'], true]);
  assert.ok(U.podeVer(a, 'homecare') && !U.podeVer(a, 'bloqueometro'));
  globalThis.provisoria = r.provisoria;
});
test('senha errada, e-mail inexistente e inativo respondem igual', opt, async () => {
  for (const [em, se] of [[ANA, 'errada'], ['ninguem@teste.local', 'qualquer'], ['', '']]) assert.deepEqual(await U.autenticar(em, se), { ok: false, motivo: 'credenciais' });
});
test('5 senhas erradas bloqueiam, mesmo a certa; depois do prazo volta', opt, async () => {
  const t = new Date();
  let n = 0, motivo;
  do { motivo = (await U.autenticar(ANA, 'errada' + n, t)).motivo; n++; } while (motivo === 'credenciais' && n < 10);
  assert.equal(motivo, 'bloqueado');
  assert.ok(n <= U.MAX_TENTATIVAS + 1, 'bloqueou no limite');                      // (uma tentativa errada já veio do teste anterior)
  assert.equal((await U.autenticar(ANA, globalThis.provisoria, t)).motivo, 'bloqueado');
  const depois = new Date(t.getTime() + (U.BLOQUEIO_MIN + 1) * 60_000);
  assert.equal((await U.autenticar(ANA, globalThis.provisoria, depois)).ok, true);
});
test('trocar senha: confere a atual, aplica as regras e derruba sessões antigas', opt, async () => {
  assert.equal((await U.trocarSenha(ANA, 'errada', 'Cavalo-Azul-77')).ok, false);
  assert.match((await U.trocarSenha(ANA, globalThis.provisoria, 'curta')).erro, /10 caracteres/);
  assert.match((await U.trocarSenha(ANA, globalThis.provisoria, globalThis.provisoria)).erro, /diferente|conter/);
  assert.equal((await U.trocarSenha(ANA, globalThis.provisoria, 'Cavalo-Azul-77')).ok, true);
  assert.equal((await U.autenticar(ANA, globalThis.provisoria)).ok, false);
  const e = await U.autenticar(ANA, 'Cavalo-Azul-77');
  assert.deepEqual([e.ok, e.trocarSenha], [true, false]);
 
  assert.ok((await U.acessoDe(ANA)).sessaoDesde > 0);
});
test('redefinir gera outra provisória, exige troca e derruba sessões', opt, async () => {
  const r = await U.redefinirSenha(ADM, ANA);
  assert.ok(r.ok);
  assert.equal((await U.autenticar(ANA, 'Cavalo-Azul-77')).ok, false);
  assert.equal((await U.autenticar(ANA, r.provisoria)).trocarSenha, true);
  assert.equal((await U.redefinirSenha(ADM, 'nao-existe@teste.local')).ok, false);
});
test('desativar: sem áreas e sem poderes; entrar não funciona mais', opt, async () => {
  const r = await U.salvar(ADM, dados({ ativo: false, admin: true }));
  assert.ok(r.ok);
  const a = await U.acessoDe(ANA);
  assert.deepEqual([a.ativo, a.admin, a.areas], [false, false, []]);
  assert.equal((await U.autenticar(ANA, 'qualquer-coisa')).ok, false);
});
test('Google: só o e-mail cadastrado e ativo entra (sem diferenciar maiúsculas)', opt, async () => {
  await U.salvar(ADM, dados({ email: 'gui-teste@teste.local', ativo: true }));
  assert.deepEqual(await U.entrarPeloGoogle('GUI-teste@teste.local'), { ok: true, email: 'gui-teste@teste.local' });
  assert.equal((await U.entrarPeloGoogle('desconhecido@teste.local')).motivo, 'sem-acesso');
  await U.salvar(ADM, dados({ email: 'gui-teste@teste.local', ativo: false }));
  assert.equal((await U.entrarPeloGoogle('gui-teste@teste.local')).motivo, 'sem-acesso');
  assert.equal((await U.entrarPeloGoogle('')).ok, false);
});
test('e-mail inválido é recusado; nome é limpo', opt, async () => {
  for (const e of ['', 'sem-arroba', 'a@b', 'a b@c.com']) assert.equal((await U.salvar(ADM, dados({ email: e }))).ok, false);
  await U.salvar(ADM, dados({ email: 'bia-teste@teste.local', nome: '<b>Bia</b>\n' + 'x'.repeat(200) }));
  const bia = (await U.listar()).find(u => u.email === 'bia-teste@teste.local');
  assert.ok(!/[<>\n]/.test(bia.nome) && bia.nome.length <= 80);
});
test('ninguém se desativa, se tira de admin ou se remove; sempre sobra um admin', opt, async () => {
  assert.equal((await U.salvar(ADM, dados({ email: ADM, admin: false, areas: [] }))).ok, false);
  assert.equal((await U.salvar(ADM, dados({ email: ADM, ativo: false, admin: true }))).ok, false);
  assert.equal((await U.remover(ADM, ADM)).ok, false);
  // o último administrador do banco (se for o único) não pode sair, nem por outro
  await U.salvar(ADM, dados({ email: 'dani-teste@teste.local', admin: true }));
  const [[n]] = await D.banco().query('SELECT COUNT(*) n FROM usuarios WHERE admin = 1 AND ativo = 1 AND email NOT LIKE "%@teste.local"');
  if (Number(n.n) === 0) {
    assert.equal((await U.remover('dani-teste@teste.local', ADM)).ok, true);          // sobra a Dani
    assert.equal((await U.remover(ADM, 'dani-teste@teste.local')).ok, false);          // ela é a última
  }
  assert.equal((await U.remover(ADM, ANA)).ok, true);
  assert.equal(await U.acessoDe(ANA), null);
});
test('histórico guarda quem fez o quê, sem senha', opt, async () => {
  const h = await U.historico(100);
  assert.ok(h.some(x => x.acao === 'cadastrou') && h.every(x => x.quando && x.quem && x.acao));
  assert.ok(!JSON.stringify(h).match(/Cavalo-Azul|provisoria/i));
});
test('banco fora do ar: ninguém entra', opt, async () => {
  const antigo = process.env.DATABASE_URL;
  await D.fecharBanco();
  process.env.DATABASE_URL = 'mysql://x:y@127.0.0.1:1/nada';
  assert.equal(await U.acessoDe('qualquer@teste.local'), null);
  assert.equal((await U.autenticar('qualquer@teste.local', 'x')).motivo, 'indisponivel');
  process.env.DATABASE_URL = antigo; await D.fecharBanco();
});
