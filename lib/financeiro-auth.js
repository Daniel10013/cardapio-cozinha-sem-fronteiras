// Acesso do FINANCEIRO (só do dono): senha própria e sessão separada da do painel da equipe.
import bcrypt from 'bcryptjs';
import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { getConfig, setConfig } from './config';

const COOKIE = 'fin_session';
const DURACAO_SEG = 60 * 60 * 4; // 4 horas
export const SENHA_MINIMA = 6;

function chave() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 16) throw new Error('SESSION_SECRET não configurado.');
  return new TextEncoder().encode(secret);
}

// Esqueceu a senha? Criar no Railway a variável FINANCEIRO_RESET com um valor novo (ex.: a data de hoje):
// a senha é apagada uma vez e a página pede para criar outra.
async function hashSalvo() {
  const reset = process.env.FINANCEIRO_RESET;
  if (reset && (await getConfig('financeiro_reset')) !== reset) {
    await setConfig('financeiro_password_hash', '');
    await setConfig('financeiro_reset', reset);
  }
  return (await getConfig('financeiro_password_hash')) || '';
}

export async function temSenhaFinanceiro() {
  return !!(await hashSalvo());
}

export async function definirSenhaFinanceiro(senha) {
  await setConfig('financeiro_password_hash', bcrypt.hashSync(senha, 10));
}

export async function conferirSenhaFinanceiro(senha) {
  const hash = await hashSalvo();
  return !!hash && bcrypt.compareSync(String(senha || ''), hash);
}

export async function criarSessaoFinanceiro() {
  const token = await new SignJWT({ fin: true })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${DURACAO_SEG}s`)
    .sign(chave());
  const store = await cookies();
  store.set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: DURACAO_SEG,
    path: '/',
  });
}

export async function destruirSessaoFinanceiro() {
  const store = await cookies();
  store.delete(COOKIE);
}

export async function financeiroAutenticado() {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, chave());
    return payload.fin === true; // a sessão da equipe não serve aqui
  } catch {
    return false;
  }
}

export async function requireFinanceiro() {
  return (await financeiroAutenticado()) ? null : Response.json({ erro: 'Não autenticado' }, { status: 401 });
}
