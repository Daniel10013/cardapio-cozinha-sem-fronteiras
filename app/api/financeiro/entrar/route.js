// Entrar no financeiro, criar a senha pela primeira vez, trocar a senha e sair.
import { verifyPassword, statusBloqueio, registrarTentativaFalha, limparTentativas } from '@/lib/auth';
import { getClientIp } from '@/lib/ip';
import {
  SENHA_MINIMA,
  temSenhaFinanceiro,
  definirSenhaFinanceiro,
  conferirSenhaFinanceiro,
  criarSessaoFinanceiro,
  destruirSessaoFinanceiro,
  requireFinanceiro,
} from '@/lib/financeiro-auth';

const erro = (mensagem, status) => Response.json({ erro: mensagem }, { status });
const curta = (s) => String(s || '').length < SENHA_MINIMA;

// Body: { acao: 'entrar', senha } | { acao: 'criar', senhaPainel, nova } | { acao: 'trocar', atual, nova } | { acao: 'sair' }
export async function POST(request) {
  const body = await request.json().catch(() => ({}));

  if (body?.acao === 'sair') {
    await destruirSessaoFinanceiro();
    return Response.json({ ok: true });
  }

  // 5 senhas erradas = 10 minutos de espera (contado à parte do painel da equipe)
  const ip = 'fin:' + getClientIp(request);
  const bloqueio = await statusBloqueio(ip);
  if (bloqueio.bloqueado) return erro(`Muitas tentativas erradas. Tente de novo em ${bloqueio.minutosRestantes} minuto(s).`, 429);
  const falhou = async (mensagem) => {
    await registrarTentativaFalha(ip);
    return erro(mensagem, 401);
  };

  if (body?.acao === 'criar') {
    if (await temSenhaFinanceiro()) return erro('A senha do financeiro já foi criada.', 409);
    if (!body.senhaPainel || !(await verifyPassword(body.senhaPainel))) return falhou('Senha do painel incorreta.');
    if (curta(body.nova)) return erro(`A senha nova precisa ter pelo menos ${SENHA_MINIMA} caracteres.`, 400);
    if (await verifyPassword(body.nova)) return erro('Escolha uma senha diferente da senha do painel.', 400);
    await definirSenhaFinanceiro(body.nova);
  } else if (body?.acao === 'trocar') {
    const naoAutenticado = await requireFinanceiro();
    if (naoAutenticado) return naoAutenticado;
    if (!(await conferirSenhaFinanceiro(body.atual))) return falhou('Senha atual incorreta.');
    if (curta(body.nova)) return erro(`A senha nova precisa ter pelo menos ${SENHA_MINIMA} caracteres.`, 400);
    await definirSenhaFinanceiro(body.nova);
  } else if (!(await conferirSenhaFinanceiro(body?.senha))) {
    return falhou('Senha incorreta.');
  }

  await limparTentativas(ip);
  await criarSessaoFinanceiro();
  return Response.json({ ok: true });
}
