// Senhas: scrypt do próprio Node (sem biblioteca). Nunca se guarda a senha, só o hash com sal único.
import { randomBytes, randomInt, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';

const N = 2 ** 15, R = 8, P = 1, TAM = 64;
export const MIN_SENHA = 10, MAX_SENHA = 128;

const derivar = (senha: string, sal: Buffer, n = N, r = R, p = P) =>
  new Promise<Buffer>((ok, erro) => scryptCb(senha.normalize('NFKC'), sal, TAM, { N: n, r, p, maxmem: 128 * n * r * 2 }, (e, k) => (e ? erro(e) : ok(k))));

export async function gerarHash(senha: string): Promise<string> {
  const sal = randomBytes(16);
  return `s1$${N}$${R}$${P}$${sal.toString('base64url')}$${(await derivar(senha, sal)).toString('base64url')}`;
}

export async function conferirSenha(senha: string, guardado: string): Promise<boolean> {
  const [v, n, r, p, sal, hash] = guardado.split('$');
  if (v !== 's1' || !sal || !hash || senha.length > MAX_SENHA) return false;
  const esperado = Buffer.from(hash, 'base64url');
  const calculado = await derivar(senha, Buffer.from(sal, 'base64url'), Number(n), Number(r), Number(p));
  return calculado.length === esperado.length && timingSafeEqual(calculado, esperado);
}

// hash de uma senha que ninguém tem: serve para gastar o mesmo tempo quando o e-mail não existe (não revela quem é cadastrado)
let falso: Promise<string> | null = null;
export const hashFalso = () => (falso ??= gerarHash(randomBytes(12).toString('hex')));

const COMUNS = ['1234567890', 'senha12345', 'password12', 'qwertyuiop', 'abcdefghij', 'mudar12345', 'painel1234', 'sealpainel'];
/** null = serve; senão, o motivo (em português, para mostrar à pessoa). */
export function validarSenha(nova: string, email = ''): string | null {
  if (nova.length < MIN_SENHA) return `A senha precisa ter pelo menos ${MIN_SENHA} caracteres.`;
  if (nova.length > MAX_SENHA) return `A senha pode ter no máximo ${MAX_SENHA} caracteres.`;
  const baixa = nova.toLowerCase();
  const local = email.split('@')[0]?.toLowerCase();
  if (local && local.length >= 4 && baixa.includes(local)) return 'A senha não pode conter o seu e-mail.';
  if (COMUNS.some(c => baixa.includes(c)) || /^(.)\1+$/.test(nova)) return 'Essa senha é fácil demais de adivinhar.';
  if ([/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter(rx => rx.test(nova)).length < 3) return 'Use letras maiúsculas e minúsculas, números e símbolos (pelo menos 3 desses tipos).';
  return null;
}

const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
/** Senha provisória legível (sem 0/O, 1/l/I), com os 3 tipos exigidos; a pessoa troca no 1º acesso. */
export function gerarProvisoria(): string {
  const pega = (s: string) => s[randomInt(s.length)];
  const letras = Array.from({ length: 10 }, () => pega(ALFABETO));
  const lista = [...letras, pega('23456789'), pega('23456789'), pega('@#%+='), pega('ABCDEFGHJKLMNPQRSTUVWXYZ')];
  for (let i = lista.length - 1; i > 0; i--) { const j = randomInt(i + 1); [lista[i], lista[j]] = [lista[j], lista[i]]; }
  return lista.join('');
}
